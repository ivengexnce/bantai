import { MessageSignals } from '@bantai/shared';

export const QUALITY_EXPORT_THRESHOLD = 0.75;

export interface QualityScoreInput {
  copied?: boolean;
  thumbs?: 'up' | 'down';
  userContinuedNextTurn?: boolean;
  nextTurnComplained?: boolean;
  agentStepApproved?: boolean;
  regeneratedAway?: boolean;
  stopEarly?: boolean;
  hasCorrection?: boolean;
}

const COMPLAINT_PHRASE_PATTERNS: RegExp[] = [
  /\b(ye\s+galat\s+hai|galat\s+(hai|bata|jawab|code)|wrong\s+answer|incorrect|not\s+correct)\b/i,
  /\b(nahi\s+samjh[ae]|samajh\s+nahi\s+aay[ae]|didn'?t\s+understand|makes\s+no\s+sense)\b/i,
  /\b(not\s+working|doesn'?t\s+work|did\s*n'?t\s+work|kaam\s+nahi\s+kar\s+rah[ae]|still\s+failing|still\s+broken)\b/i,
  /\b(do\s+(it\s+)?again|try\s+again|phir\s+se|dobara\s+(batao|likho|try)|rewrite\s+(this|it)|fix\s+this)\b/i,
  /\b(error\s+aa\s+rah[ae]|getting\s+(an?\s+)?error|throwing\s+(an?\s+)?error|failed\s+with)\b/i
];

const ERROR_TRACEBACK_PATTERN =
  /(?:^|\n)\s*(?:TypeError|SyntaxError|ReferenceError|RangeError|ValueError|KeyError|AttributeError|ImportError|ModuleNotFoundError|AssertionError|ZeroDivisionError|IndentationError):|Traceback \(most recent call last\):|\b(?:ENOENT|ECONNREFUSED|EACCES|ERR_MODULE_NOT_FOUND)\b/m;

/**
 * Compute normalized turn quality score in [0.0, 1.0] combining explicit feedback and implicit actions.
 */
export function computeTurnQualityScore(input: QualityScoreInput): number {
  // User-authored correction supplies an explicit DPO chosen answer even when original turn failed
  if (input.hasCorrection) {
    return 0.92;
  }

  let score = 0.5;
  if (input.copied) score += 0.35;
  if (input.thumbs === 'up') score += 0.3;
  if (input.userContinuedNextTurn && !input.nextTurnComplained) score += 0.25;
  if (input.agentStepApproved) score += 0.25;

  if (input.regeneratedAway) score -= 0.35;
  if (input.stopEarly) score -= 0.3;
  if (input.thumbs === 'down' || input.nextTurnComplained) score -= 0.4;

  const clamped = Math.max(0, Math.min(1, score));
  return Math.round(clamped * 100) / 100;
}

/**
 * Convenience converter from stored Firestore message signals + optional feedback rating to quality score.
 */
export function scoreFromMessageSignals(
  signals?: MessageSignals,
  thumbs?: 'up' | 'down',
  hasCorrection: boolean = false
): number {
  return computeTurnQualityScore({
    copied: signals?.copied,
    thumbs,
    userContinuedNextTurn: signals?.userContinuedNextTurn,
    nextTurnComplained: signals?.nextTurnComplained,
    agentStepApproved: signals?.agentStepApproved,
    regeneratedAway: Boolean(signals?.replacedByMessageId),
    stopEarly: signals?.stopEarly,
    hasCorrection
  });
}

/**
 * Heuristic detector for follow-up user turns expressing dissatisfaction or pasting runtime errors.
 */
export function detectNextTurnComplaint(nextUserMessage: string): boolean {
  const text = (nextUserMessage || '').trim();
  if (!text) return false;

  if (ERROR_TRACEBACK_PATTERN.test(text)) {
    return true;
  }
  return COMPLAINT_PHRASE_PATTERNS.some(rx => rx.test(text));
}
