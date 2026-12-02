import fs from 'fs';
import path from 'path';
import {
  EvalBenchmarkReport,
  LearningGovernanceSummary,
  MIN_ADAPTER_PROMOTION_SCORE,
  ModelAdapterEntry,
  ModelRegistryState
} from '@bantai/shared';
import { config } from '../../config/env';
import { stateStore } from '../state/state_store.service';
import { learningService } from './learning.service';

export const OLLAMA_MODEL_OVERRIDE_KEY = 'governance:active_ollama_target:';

function writeJsonAtomic(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const json = JSON.stringify(payload, null, 2);
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, json, { encoding: 'utf8', mode: 0o600 });
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.writeFileSync(filePath, json, { encoding: 'utf8', mode: 0o600 });
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup error
    }
  }
}

/**
 * Closed-loop LoRA / Ollama Model Governance Service.
 * Coordinates buffer telemetry, held-out benchmark scorecards, regression-gated
 * adapter promotion, Modelfile generation, and instant active-version rollback.
 */
export class ModelGovernanceService {
  private registryFile: string;
  private evalReportFile: string;
  private modelfilesDir: string;

  constructor(
    baseDir: string = process.env.DATA_DIR || config.dataDir,
    repoRoot: string = process.cwd()
  ) {
    const resolvedData = path.resolve(baseDir);
    const repoRegistry = path.resolve(repoRoot, 'models', 'model_registry.json');
    const repoEval = path.resolve(repoRoot, 'training', 'eval_report.json');
    const defaultDataRegistry = path.join(resolvedData, 'model_registry.json');

    // In test environments with isolated temp DATA_DIR, keep registry mutations out of repo files.
    const isTestEnv = process.env.NODE_ENV === 'test';
    this.registryFile = isTestEnv || !fs.existsSync(path.dirname(repoRegistry))
      ? defaultDataRegistry
      : repoRegistry;
    this.evalReportFile = repoEval;
    this.modelfilesDir = path.join(resolvedData, 'generated_modelfiles');
  }

  public getRegistryState(): ModelRegistryState {
    if (fs.existsSync(this.registryFile)) {
      try {
        return JSON.parse(fs.readFileSync(this.registryFile, 'utf8')) as ModelRegistryState;
      } catch {
        // fall through to clean baseline state
      }
    }

    const now = new Date().toISOString();
    return {
      active_version: 'v1.0-default',
      models: {
        'v1.0-default': {
          adapter_id: 'bantai-bhai',
          base_model: 'Qwen/Qwen2.5-3B-Instruct',
          status: 'ACTIVE',
          registered_at: now,
          eval_score: 72.0,
          dataset_version: 'bantai_dataset_v1',
          rollback_target: null
        }
      },
      history: []
    };
  }

  public readLatestEvalReport(): EvalBenchmarkReport | null {
    if (!fs.existsSync(this.evalReportFile)) return null;
    try {
      return JSON.parse(fs.readFileSync(this.evalReportFile, 'utf8')) as EvalBenchmarkReport;
    } catch {
      return null;
    }
  }

  public buildModelfileContent(version: string, entry: ModelAdapterEntry): string {
    const is3B = entry.base_model.toLowerCase().includes('3b');
    const ollamaBase = is3B ? 'qwen2.5:3b' : 'qwen2.5:7b';
    return [
      `# BANTAI Auto-Generated Governance Modelfile (${version})`,
      `# Adapter ID: ${entry.adapter_id} | Dataset: ${entry.dataset_version} | Eval Score: ${entry.eval_score}%`,
      `FROM ${ollamaBase}`,
      '',
      'PARAMETER temperature 0.6',
      'PARAMETER top_p 0.85',
      'PARAMETER repeat_penalty 1.15',
      'PARAMETER stop "<|im_start|>"',
      'PARAMETER stop "<|im_end|>"',
      '',
      'SYSTEM """You are BANTAI (Apna Model. Apna Dimaag. Apna AI.), a self-hosted bilingual AI assistant engineered for accurate coding, structured RAG reasoning, and safe user-approved tool execution in clean English and natural Hindi/Hinglish."""'
    ].join('\n');
  }

  public registerAdapter(params: {
    version: string;
    baseModel: string;
    evalScore: number;
    datasetVersion: string;
    adapterId?: string;
  }): ModelRegistryState {
    if (!/^[a-zA-Z0-9._-]{1,64}$/.test(params.version)) {
      throw new Error('Invalid adapter version format.');
    }

    const state = this.getRegistryState();
    const prevActive = state.active_version || null;
    state.models[params.version] = {
      adapter_id: params.adapterId || `bantai-${params.version}`,
      base_model: params.baseModel,
      status: 'APPROVED',
      registered_at: new Date().toISOString(),
      eval_score: Number(params.evalScore.toFixed(2)),
      dataset_version: params.datasetVersion,
      rollback_target: prevActive
    };
    state.history.push({
      action: 'REGISTER',
      version: params.version,
      timestamp: new Date().toISOString()
    });
    writeJsonAtomic(this.registryFile, state);
    return state;
  }

  public async promoteVersion(
    version: string,
    force: boolean = false
  ): Promise<{ registry: ModelRegistryState; modelfilePath: string; modelfileContent: string }> {
    const state = this.getRegistryState();
    const target = state.models[version];
    if (!target) {
      throw new Error(`Adapter version '${version}' is not registered.`);
    }

    const current = state.models[state.active_version];
    if (!force) {
      if (target.eval_score < MIN_ADAPTER_PROMOTION_SCORE) {
        throw new Error(
          `Promotion blocked by evaluation gate: '${version}' scored ${target.eval_score}% (minimum required: ${MIN_ADAPTER_PROMOTION_SCORE}%).`
        );
      }
      if (current && current.eval_score > 0 && target.eval_score + 2 < current.eval_score) {
        throw new Error(
          `Promotion blocked by regression guard: '${version}' (${target.eval_score}%) regresses below active '${state.active_version}' (${current.eval_score}%).`
        );
      }
    }

    const prevVersion = state.active_version;
    if (prevVersion && state.models[prevVersion] && prevVersion !== version) {
      state.models[prevVersion].status = 'ARCHIVED';
    }
    target.status = 'ACTIVE';
    if (!target.rollback_target && prevVersion && prevVersion !== version) {
      target.rollback_target = prevVersion;
    }
    state.active_version = version;
    state.history.push({
      action: 'PROMOTE',
      from_version: prevVersion,
      to_version: version,
      timestamp: new Date().toISOString()
    });

    writeJsonAtomic(this.registryFile, state);

    const modelfileContent = this.buildModelfileContent(version, target);
    if (!fs.existsSync(this.modelfilesDir)) {
      fs.mkdirSync(this.modelfilesDir, { recursive: true, mode: 0o700 });
    }
    const modelfilePath = path.join(this.modelfilesDir, `Modelfile.${version}`);
    fs.writeFileSync(modelfilePath, modelfileContent, { encoding: 'utf8', mode: 0o600 });

    const logicalSlot = target.base_model.toLowerCase().includes('3b') ? 'bantai-chhotu' : 'bantai-bhai';
    await stateStore.set(`${OLLAMA_MODEL_OVERRIDE_KEY}${logicalSlot}`, target.adapter_id);

    return { registry: state, modelfilePath, modelfileContent };
  }

  public async rollbackVersion(explicitTarget?: string): Promise<ModelRegistryState> {
    const state = this.getRegistryState();
    const current = state.active_version;
    const targetVersion = explicitTarget || state.models[current]?.rollback_target || '';

    if (!targetVersion || !state.models[targetVersion]) {
      throw new Error(`No valid rollback target available from '${current}'.`);
    }

    state.models[current].status = 'ROLLED_BACK';
    state.models[targetVersion].status = 'ACTIVE';
    state.active_version = targetVersion;
    state.history.push({
      action: 'ROLLBACK',
      from_version: current,
      to_version: targetVersion,
      timestamp: new Date().toISOString()
    });
    writeJsonAtomic(this.registryFile, state);

    const restored = state.models[targetVersion];
    const logicalSlot = restored.base_model.toLowerCase().includes('3b') ? 'bantai-chhotu' : 'bantai-bhai';
    if (targetVersion === 'v1.0-default') {
      await stateStore.delete(`${OLLAMA_MODEL_OVERRIDE_KEY}${logicalSlot}`);
    } else {
      await stateStore.set(`${OLLAMA_MODEL_OVERRIDE_KEY}${logicalSlot}`, restored.adapter_id);
    }

    return state;
  }

  public getGovernanceSummary(userId?: string): LearningGovernanceSummary {
    const registry = this.getRegistryState();
    const activeEntry = registry.models[registry.active_version] || Object.values(registry.models)[0];
    return {
      bufferStats: learningService.getBufferStats(userId),
      registry,
      latestEvalReport: this.readLatestEvalReport(),
      modelfilePreview: activeEntry
        ? this.buildModelfileContent(registry.active_version, activeEntry)
        : ''
    };
  }
}

export const modelGovernanceService = new ModelGovernanceService();
