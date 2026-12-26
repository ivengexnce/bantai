import crypto from 'crypto';
import { ActionAuditEntry, ToolRiskLevel } from '@bantai/shared';
import { stateStore } from '../state/state_store.service';
import { learningService } from '../learning/learning.service';

const AUDIT_KEY_PREFIX = 'agent_audit:';
const AUDIT_TTL_MS = 90 * 24 * 3600 * 1000;
const MAX_AUDIT_ENTRIES = 100;

/**
 * Durable per-user audit trail of autonomous tool executions, approvals,
 * parameter modifications, rejections, and MFA step-up blocks.
 */
export class ActionAuditService {
  private getKey(userId: string): string {
    return `${AUDIT_KEY_PREFIX}${userId}`;
  }

  public summarizeParameters(args: Record<string, unknown>): string {
    try {
      const sanitized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(args || {})) {
        if (typeof v === 'string') {
          const scrubbed = learningService.scrubPII(v).cleanText;
          sanitized[k] = scrubbed.length > 120 ? `${scrubbed.slice(0, 120)}...` : scrubbed;
        } else {
          sanitized[k] = v;
        }
      }
      return JSON.stringify(sanitized);
    } catch {
      return '{}';
    }
  }

  public async record(entry: Omit<ActionAuditEntry, 'id' | 'timestamp'>): Promise<ActionAuditEntry> {
    const fullEntry: ActionAuditEntry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry
    };

    const existing = (await stateStore.get<ActionAuditEntry[]>(this.getKey(entry.userId))) || [];
    const next = [fullEntry, ...existing].slice(0, MAX_AUDIT_ENTRIES);
    await stateStore.set(this.getKey(entry.userId), next, AUDIT_TTL_MS);
    return fullEntry;
  }

  public async listAuditLogs(userId: string): Promise<ActionAuditEntry[]> {
    return (await stateStore.get<ActionAuditEntry[]>(this.getKey(userId))) || [];
  }

  public async purgeUserAuditLogs(userId: string): Promise<void> {
    await stateStore.delete(this.getKey(userId));
  }
}

export function buildPreFlightPreview(toolName: string, args: Record<string, unknown>): string {
  switch (toolName) {
    case 'email_connector': {
      const action = String(args.action || 'draft');
      if (action === 'send') {
        return `Outbound Email -> To: ${String(args.to || '(missing)')} | Subject: "${String(args.subject || '')}"`;
      }
      return `Email ${action} -> To: ${String(args.to || 'undisclosed')} | Subject: "${String(args.subject || '')}"`;
    }
    case 'sandbox_code_executor': {
      const snippet = String(args.code || '').replace(/\s+/g, ' ').slice(0, 96);
      return `Isolated Node --permission Subprocess (env: {}): ${snippet}`;
    }
    case 'calendar_connector':
      return `Calendar ${String(args.action || 'view')}: "${String(args.title || 'Event')}" (${String(args.startTime || '')})`;
    case 'github_connector':
      return `GitHub ${String(args.action || 'list_repos')} -> ${args.owner ? `${args.owner}/${args.repo}` : 'account'}${args.title ? `: "${String(args.title)}"` : ''}`;
    case 'notion_connector':
      return `Notion ${String(args.action || 'search')}${args.title ? `: "${String(args.title)}"` : ''}`;
    case 'slack_connector':
      return `Slack ${String(args.action || 'post_message')}${args.channel ? ` (#${String(args.channel).replace(/^#/, '')})` : ''}`;
    case 'task_manager':
      return `Task ${String(args.action || 'list')}: "${String(args.title || args.taskId || '')}"`;
    case 'reminder_scheduler':
      return `Reminder "${String(args.title || '')}" at ${String(args.scheduledTime || '')}`;
    default:
      return `${toolName}(${Object.keys(args || {}).join(', ')})`;
  }
}

export function resolveRiskLevel(toolName: string, args?: Record<string, unknown>): ToolRiskLevel {
  if (toolName === 'sandbox_code_executor') return 'high';
  if (toolName === 'email_connector' && args?.action === 'send') return 'high';
  if (
    toolName === 'github_connector' &&
    (args?.action === 'create_issue' || args?.action === 'comment_issue')
  ) {
    return 'high';
  }
  if (toolName === 'notion_connector' && args?.action === 'create_page') return 'high';
  if (toolName === 'slack_connector' && args?.action === 'post_message') return 'high';
  if (
    toolName === 'email_connector' ||
    toolName === 'task_manager' ||
    toolName === 'reminder_scheduler' ||
    toolName === 'calendar_connector'
  ) {
    return 'medium';
  }
  return 'low';
}

export const actionAuditService = new ActionAuditService();
