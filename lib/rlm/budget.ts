export interface BudgetLimits {
  maxSteps: number;
  maxSubCalls: number;
  maxTokens: number;
  maxMs: number;
}

export const DEFAULT_LIMITS: BudgetLimits = {
  maxSteps: 25,
  maxSubCalls: 40,
  maxTokens: 400_000,
  maxMs: 5 * 60_000,
};

interface UsageLike {
  inputTokens?: number;
  outputTokens?: number;
}

export class Budget {
  readonly limits: BudgetLimits;
  private _steps = 0;
  private _subCalls = 0;
  private _tokens = 0;
  private readonly startedAt: number;

  constructor(limits: Partial<BudgetLimits> = {}) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.startedAt = Date.now();
  }

  get steps() {
    return this._steps;
  }
  get subCalls() {
    return this._subCalls;
  }
  get tokens() {
    return this._tokens;
  }
  get elapsedMs() {
    return Date.now() - this.startedAt;
  }

  addStep() {
    this._steps++;
  }

  addSubCalls(n = 1) {
    this._subCalls += n;
  }

  addTokens(usage: UsageLike | undefined) {
    this._tokens += (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0);
  }

  exceeded(): string | null {
    const l = this.limits;
    if (this._steps >= l.maxSteps) return `max steps reached (${this._steps}/${l.maxSteps})`;
    if (this._subCalls >= l.maxSubCalls)
      return `max sub-calls reached (${this._subCalls}/${l.maxSubCalls})`;
    if (this._tokens >= l.maxTokens)
      return `token budget reached (${this._tokens}/${l.maxTokens})`;
    if (this.elapsedMs >= l.maxMs)
      return `time limit reached (${Math.round(this.elapsedMs / 1000)}s/${Math.round(l.maxMs / 1000)}s)`;
    return null;
  }

  canSubCall(n = 1): boolean {
    return this._subCalls + n <= this.limits.maxSubCalls;
  }

  remainingSubCalls(): number {
    return Math.max(0, this.limits.maxSubCalls - this._subCalls);
  }

  remainingSteps(): number {
    return Math.max(0, this.limits.maxSteps - this._steps);
  }

  snapshot() {
    return {
      steps: this._steps,
      subCalls: this._subCalls,
      tokens: this._tokens,
      elapsedMs: this.elapsedMs,
      limits: this.limits,
    };
  }
}
