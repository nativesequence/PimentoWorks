import type { CostLedgerEntry } from '../../../packages/schemas/src/index.ts';

export class CostTracker {
  public readonly budgetCapUsd: number;
  private spentUsd = 0;
  private readonly entries: CostLedgerEntry[] = [];

  constructor(budgetCapUsd: number) {
    if (!Number.isFinite(budgetCapUsd) || budgetCapUsd < 0) {
      throw new Error(`Invalid budgetCapUsd: ${budgetCapUsd}`);
    }
    this.budgetCapUsd = Number(budgetCapUsd.toFixed(4));
  }

  public get totalSpentUsd(): number {
    return Number(this.spentUsd.toFixed(4));
  }

  public get remainingUsd(): number {
    return Math.max(0, Number((this.budgetCapUsd - this.spentUsd).toFixed(4)));
  }

  public canSpend(estimatedCostUsd: number): boolean {
    if (estimatedCostUsd < 0 || !Number.isFinite(estimatedCostUsd)) return false;
    return this.spentUsd + estimatedCostUsd <= this.budgetCapUsd + 1e-9;
  }

  public record(entry: CostLedgerEntry): void {
    if (entry.costUsd > 0 && !this.canSpend(entry.costUsd)) {
      this.entries.push({
        ...entry,
        costUsd: 0,
        status: 'budget_exceeded',
        note: `Blocked: estimated $${entry.costUsd.toFixed(4)} exceeds remaining budget $${this.remainingUsd.toFixed(4)}`
      });
      return;
    }
    this.spentUsd = Number((this.spentUsd + entry.costUsd).toFixed(4));
    this.entries.push({
      ...entry,
      costUsd: Number(entry.costUsd.toFixed(4))
    });
  }

  public toLedger() {
    return {
      budgetCapUsd: this.budgetCapUsd,
      totalSpentUsd: this.totalSpentUsd,
      entries: [...this.entries]
    };
  }
}
