import {
  parseRecipeRevisionLedger,
  validateRecipeRevisionLedgerTransition,
} from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { RecipeRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";
import type { RecipeRevisionStore } from "./RecipeRevisionStore.ts";

export class InMemoryRecipeRevisionStore implements RecipeRevisionStore {
  #ledger: RecipeRevisionLedger | null;
  #revisionNumber: number;

  constructor(initialLedger: RecipeRevisionLedger | null = null) {
    this.#ledger = initialLedger === null ? null : parseRecipeRevisionLedger(initialLedger);
    this.#revisionNumber = initialLedger === null ? 0 : 1;
  }

  async read(): Promise<{ ledger: RecipeRevisionLedger; revision: string } | null> {
    if (this.#ledger === null) return null;
    return {
      ledger: structuredClone(this.#ledger),
      revision: this.revision(),
    };
  }

  async compareAndSwap(input: {
    expectedRevision: string | null;
    nextLedger: RecipeRevisionLedger;
  }): Promise<{ revision: string }> {
    const currentRevision = this.#ledger === null ? null : this.revision();
    if (input.expectedRevision !== currentRevision) {
      throw new Error("STALE_RECIPE_REVISION_LEDGER");
    }
    const next = validateRecipeRevisionLedgerTransition(this.#ledger, input.nextLedger);
    this.#revisionNumber += 1;
    this.#ledger = next;
    return { revision: this.revision() };
  }

  private revision(): string {
    return `rev-${this.#revisionNumber}`;
  }
}
