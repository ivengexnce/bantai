import {
  AgentExecutionPlan,
  AgentPlanStep,
  TOOL_NAMES
} from '@bantai/shared';
import { toolRegistryService } from './tool_registry.service';
import { actionAuditService, buildPreFlightPreview, resolveRiskLevel } from './audit.service';
import { mongoUserService } from '../database/mongo.service';
import { verifyTotpToken } from '../../utils/totp';
import { stateStore } from '../state/state_store.service';
import crypto from 'crypto';

const PLAN_KEY_PREFIX = 'agent_plan:';
const PLAN_TTL_MS = 30 * 24 * 3600 * 1000;

export class AgentPlannerService {
  private async savePlan(plan: AgentExecutionPlan): Promise<void> {
    await stateStore.set(`${PLAN_KEY_PREFIX}${plan.planId}`, plan, PLAN_TTL_MS);
  }

  private async loadPlan(planId: string): Promise<AgentExecutionPlan | null> {
    return await stateStore.get<AgentExecutionPlan>(`${PLAN_KEY_PREFIX}${planId}`);
  }

  async listPlans(userId: string): Promise<AgentExecutionPlan[]> {
    return stateStore
      .listByPrefixSync<AgentExecutionPlan>(PLAN_KEY_PREFIX)
      .map(entry => entry.value)
      .filter(p => p && p.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async purgeUserPlans(userId: string): Promise<void> {
    const entries = stateStore.listByPrefixSync<AgentExecutionPlan>(PLAN_KEY_PREFIX);
    for (const entry of entries) {
      if (entry.value?.userId === userId) {
        await stateStore.delete(entry.key);
      }
    }
  }

  private enrichSteps(steps: AgentPlanStep[]): AgentPlanStep[] {
    return steps.map(step => ({
      ...step,
      riskLevel: step.riskLevel || resolveRiskLevel(step.toolName, step.arguments),
      previewSummary: step.previewSummary || buildPreFlightPreview(step.toolName, step.arguments)
    }));
  }

  /**
   * Analyze user request and generate an executable multi-step plan
   */
  async createPlan(userId: string, conversationId: string, goal: string): Promise<AgentExecutionPlan> {
    const steps = this.enrichSteps(this.decomposeGoalIntoSteps(goal));

    const plan: AgentExecutionPlan = {
      planId: crypto.randomUUID(),
      userId,
      conversationId,
      goal,
      steps,
      currentStepIndex: 0,
      status: 'planning',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // If step 0 requires approval, set status to waiting_approval
    if (steps.length > 0 && steps[0].requiresApproval) {
      plan.status = 'waiting_approval';
    } else {
      plan.status = 'executing';
    }

    await this.savePlan(plan);
    return plan;
  }

  /**
   * Create a single-step approval plan when live chat invokes a sensitive tool.
   */
  async createDirectToolPlan(
    userId: string,
    conversationId: string,
    goal: string,
    toolName: string,
    args: Record<string, unknown>,
    rationale: string
  ): Promise<AgentExecutionPlan> {
    const step: AgentPlanStep = {
      stepIndex: 0,
      action: `Execute ${toolName}`,
      toolName,
      arguments: args,
      requiresApproval: true,
      riskLevel: resolveRiskLevel(toolName, args),
      previewSummary: buildPreFlightPreview(toolName, args),
      rationale,
      status: 'pending'
    };

    const plan: AgentExecutionPlan = {
      planId: crypto.randomUUID(),
      userId,
      conversationId,
      goal,
      steps: [step],
      currentStepIndex: 0,
      status: 'waiting_approval',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    await this.savePlan(plan);
    return plan;
  }

  /**
   * Execute the plan step-by-step
   */
  async executePlan(planId: string, userId: string): Promise<AgentExecutionPlan> {
    const plan = await this.loadPlan(planId);
    if (!plan || plan.userId !== userId) {
      throw new Error('Plan not found or unauthorized');
    }

    while (plan.currentStepIndex < plan.steps.length) {
      const step = plan.steps[plan.currentStepIndex];

      // If approval is required and step is not yet marked approved, pause
      if (step.requiresApproval && step.status !== 'approved') {
        plan.status = 'waiting_approval';
        plan.updatedAt = new Date().toISOString();
        await this.savePlan(plan);
        return plan;
      }

      const wasApproved = step.status === 'approved';
      step.status = 'in_progress';
      await this.savePlan(plan);

      const execResult = await toolRegistryService.executeTool(
        step.toolName,
        step.arguments,
        { userId, conversationId: plan.conversationId, userApproved: wasApproved }
      );

      if (execResult.requiresApproval) {
        step.status = 'pending';
        step.requiresApproval = true;
        plan.status = 'waiting_approval';
        plan.updatedAt = new Date().toISOString();
        await this.savePlan(plan);
        return plan;
      }

      const riskLevel = step.riskLevel || resolveRiskLevel(step.toolName, step.arguments);
      if (!execResult.success) {
        step.status = 'failed';
        step.error = execResult.error;
        plan.status = 'failed';
        plan.updatedAt = new Date().toISOString();
        await actionAuditService.record({
          userId,
          planId: plan.planId,
          conversationId: plan.conversationId,
          toolName: step.toolName,
          riskLevel,
          decision: wasApproved ? 'approved' : 'auto_executed',
          parametersSummary: actionAuditService.summarizeParameters(step.arguments),
          outcome: 'failed'
        });
        await this.savePlan(plan);
        return plan;
      }

      step.status = 'completed';
      step.result = execResult.data;
      await actionAuditService.record({
        userId,
        planId: plan.planId,
        conversationId: plan.conversationId,
        toolName: step.toolName,
        riskLevel,
        decision: wasApproved ? 'approved' : 'auto_executed',
        parametersSummary: actionAuditService.summarizeParameters(step.arguments),
        outcome: 'success'
      });
      plan.currentStepIndex++;
    }

    plan.status = 'completed';
    plan.updatedAt = new Date().toISOString();
    await this.savePlan(plan);
    return plan;
  }

  /**
   * Provide explicit user approval for a sensitive step (supports parameter overrides + TOTP step-up).
   */
  async approveStep(
    planId: string,
    stepIndex: number,
    userId: string,
    approved: boolean,
    modifiedParameters?: Record<string, unknown>,
    totpCode?: string
  ): Promise<AgentExecutionPlan> {
    const plan = await this.loadPlan(planId);
    if (!plan || plan.userId !== userId) throw new Error('Plan not found or unauthorized');

    const step = plan.steps[stepIndex];
    if (!step) throw new Error(`Step ${stepIndex} not found in plan`);

    if (approved) {
      if (modifiedParameters && typeof modifiedParameters === 'object') {
        const safeMerged: Record<string, unknown> = { ...step.arguments };
        for (const [k, v] of Object.entries(modifiedParameters)) {
          if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
            safeMerged[k] = typeof v === 'string' ? v.slice(0, 4000) : v;
          }
        }
        step.arguments = safeMerged;
        step.previewSummary = buildPreFlightPreview(step.toolName, safeMerged);
      }

      const riskLevel = resolveRiskLevel(step.toolName, step.arguments);
      if (riskLevel === 'high') {
        const user = await mongoUserService.findById(userId);
        if (user?.mfaEnabled && user.mfaSecret) {
          const totpCheck = totpCode ? verifyTotpToken(user.mfaSecret, totpCode) : { valid: false };
          if (!totpCheck.valid) {
            await actionAuditService.record({
              userId,
              planId: plan.planId,
              conversationId: plan.conversationId,
              toolName: step.toolName,
              riskLevel,
              decision: 'blocked_mfa',
              parametersSummary: actionAuditService.summarizeParameters(step.arguments),
              outcome: 'pending_approval'
            });
            throw new Error('Valid 6-digit authenticator (TOTP) code required for high-risk action.');
          }
        }
      }

      step.status = 'approved';
      await this.savePlan(plan);
      return await this.executePlan(planId, userId);
    } else {
      step.status = 'skipped';
      plan.status = 'failed';
      step.error = 'User rejected authorization for this step.';
      plan.updatedAt = new Date().toISOString();
      await actionAuditService.record({
        userId,
        planId: plan.planId,
        conversationId: plan.conversationId,
        toolName: step.toolName,
        riskLevel: resolveRiskLevel(step.toolName, step.arguments),
        decision: 'rejected',
        parametersSummary: actionAuditService.summarizeParameters(step.arguments),
        outcome: 'failed'
      });
      await this.savePlan(plan);
      return plan;
    }
  }

  /**
   * Goal decomposition heuristics
   */
  private decomposeGoalIntoSteps(goal: string): AgentPlanStep[] {
    const lower = goal.toLowerCase();
    const steps: AgentPlanStep[] = [];

    // Case 1: Complex task with reminder + task management
    if (lower.includes('task') && lower.includes('remind')) {
      steps.push({
        stepIndex: 0,
        action: 'Create pending task record in user registry',
        toolName: TOOL_NAMES.TASK_MANAGER,
        arguments: { action: 'create', title: goal, priority: 'high' },
        requiresApproval: false,
        rationale: 'Persist the requested task before scheduling reminders.',
        status: 'pending'
      });
      steps.push({
        stepIndex: 1,
        action: 'Schedule corresponding notification reminder',
        toolName: TOOL_NAMES.REMINDER_SCHEDULER,
        arguments: {
          title: `Reminder: ${goal}`,
          scheduledTime: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
          timezone: 'Asia/Kolkata'
        },
        requiresApproval: false,
        rationale: 'Ensure user receives proactive notification.',
        status: 'pending'
      });
      return steps;
    }

    // Case 2: Code analysis / calculation
    if (lower.includes('calculate') || lower.includes('math') || lower.includes('solve')) {
      const stripped = goal.replace(/[^0-9+\-*/().\s%]/g, '').trim();
      steps.push({
        stepIndex: 0,
        action: 'Perform exact mathematical calculation',
        toolName: TOOL_NAMES.CALCULATOR,
        arguments: { expression: stripped || '1+1' },
        requiresApproval: false,
        rationale: 'Compute deterministic result without hallucination.',
        status: 'pending'
      });
      return steps;
    }

    // Case 3: Email drafting / sending
    if (lower.includes('email') || lower.includes('mail')) {
      const emailMatch = goal.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const targetRecipient = emailMatch?.[0] || 'team@example.com';
      steps.push({
        stepIndex: 0,
        action: 'Create email draft',
        toolName: TOOL_NAMES.EMAIL_CONNECTOR,
        arguments: { action: 'draft', to: targetRecipient, subject: 'Update from BANTAI', body: goal },
        requiresApproval: false,
        rationale: 'Prepare email draft for user review.',
        status: 'pending'
      });
      if (lower.includes('send')) {
        steps.push({
          stepIndex: 1,
          action: 'Send authorized email',
          toolName: TOOL_NAMES.EMAIL_CONNECTOR,
          arguments: { action: 'send', to: targetRecipient, subject: 'Update from BANTAI', body: goal },
          requiresApproval: true, // Sensitive operation
          rationale: 'Never send outgoing communication without explicit approval.',
          status: 'pending'
        });
      }
      return steps;
    }

    // Case 4: Calendar event generation (.ics)
    if (lower.includes('calendar') || lower.includes('meeting') || lower.includes('schedule')) {
      const start = new Date(Date.now() + 24 * 3600 * 1000);
      const end = new Date(start.getTime() + 3600 * 1000);
      steps.push({
        stepIndex: 0,
        action: 'Create calendar event & exportable .ics invite',
        toolName: TOOL_NAMES.CALENDAR_CONNECTOR,
        arguments: {
          action: 'create',
          title: goal,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          description: `Generated by BANTAI Agent Planner: ${goal}`
        },
        requiresApproval: false,
        rationale: 'Create structured calendar record and downloadable RFC 5545 .ics invite.',
        status: 'pending'
      });
      return steps;
    }

    // Case 5: Sandboxed JavaScript execution (high-risk gated)
    if (lower.includes('execute js') || lower.includes('run code') || lower.includes('sandbox')) {
      const codeBlock = goal.match(/```(?:js|javascript|ts)?\n?([\s\S]*?)```/i)?.[1]?.trim();
      const exprSnippet = codeBlock || `const goal = ${JSON.stringify(goal)}; goal;`;
      steps.push({
        stepIndex: 0,
        action: 'Execute JavaScript in OS-isolated --permission subprocess',
        toolName: TOOL_NAMES.SANDBOX_CODE_EXECUTOR,
        arguments: { code: exprSnippet },
        requiresApproval: true,
        rationale: 'Code execution runs in an isolated subprocess with empty env and explicit user approval.',
        status: 'pending'
      });
      return steps;
    }

    // Case 5b: External GitHub connector goals
    if (lower.includes('github')) {
      const repoMatch = goal.match(/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)/);
      if (lower.includes('issue') && (lower.includes('create') || lower.includes('open') || lower.includes('file'))) {
        steps.push({
          stepIndex: 0,
          action: 'Create GitHub issue',
          toolName: TOOL_NAMES.GITHUB_CONNECTOR,
          arguments: {
            action: 'create_issue',
            owner: repoMatch?.[1] || '',
            repo: repoMatch?.[2] || '',
            title: goal.replace(/^.*?\b(?:create|open|file)\b[^:]*:\s*/i, '').slice(0, 120) || 'Issue from BANTAI',
            body: goal
          },
          requiresApproval: true,
          rationale: 'Creating external GitHub issues requires explicit user confirmation.',
          status: 'pending'
        });
        return steps;
      }
      steps.push({
        stepIndex: 0,
        action: repoMatch ? `List issues in ${repoMatch[1]}/${repoMatch[2]}` : 'List GitHub repositories',
        toolName: TOOL_NAMES.GITHUB_CONNECTOR,
        arguments: repoMatch
          ? { action: 'list_issues', owner: repoMatch[1], repo: repoMatch[2] }
          : { action: 'list_repos' },
        requiresApproval: false,
        rationale: 'Inspect connected GitHub account safely (read-only).',
        status: 'pending'
      });
      return steps;
    }

    // Case 5c: External Notion connector goals
    if (lower.includes('notion')) {
      if (lower.includes('create') || lower.includes('write') || lower.includes('add page')) {
        steps.push({
          stepIndex: 0,
          action: 'Create Notion page',
          toolName: TOOL_NAMES.NOTION_CONNECTOR,
          arguments: {
            action: 'create_page',
            parentType: 'page',
            parentId: '',
            title: goal.slice(0, 100),
            content: goal
          },
          requiresApproval: true,
          rationale: 'Confirm target Notion Parent Page ID and title before creating external page.',
          status: 'pending'
        });
        return steps;
      }
      steps.push({
        stepIndex: 0,
        action: 'Search Notion workspace',
        toolName: TOOL_NAMES.NOTION_CONNECTOR,
        arguments: { action: 'search', query: goal.replace(/notion/gi, '').trim() },
        requiresApproval: false,
        rationale: 'Search connected Notion pages and databases.',
        status: 'pending'
      });
      return steps;
    }

    // Case 5d: External Slack connector goals
    if (lower.includes('slack')) {
      steps.push({
        stepIndex: 0,
        action: 'Post message to Slack',
        toolName: TOOL_NAMES.SLACK_CONNECTOR,
        arguments: {
          action: 'post_message',
          channel: '',
          text: goal
        },
        requiresApproval: true,
        rationale: 'Posting external Slack messages mandates explicit user approval.',
        status: 'pending'
      });
      return steps;
    }

    // Default: Retrieval + task synthesis
    steps.push({
      stepIndex: 0,
      action: 'Retrieve relevant personal knowledge context',
      toolName: TOOL_NAMES.RAG_RETRIEVAL,
      arguments: { query: goal, topK: 3 },
      requiresApproval: false,
      rationale: 'Ground the plan in user specific knowledge.',
      status: 'pending'
    });

    return steps;
  }
}

export const agentPlannerService = new AgentPlannerService();
