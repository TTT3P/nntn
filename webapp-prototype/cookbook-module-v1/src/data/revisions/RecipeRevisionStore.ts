import type { RecipeRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";

export interface RecipeRevisionStore {
  read(): Promise<{ ledger: RecipeRevisionLedger; revision: string } | null>;
  compareAndSwap(input: {
    expectedRevision: string | null;
    nextLedger: RecipeRevisionLedger;
  }): Promise<{ revision: string }>;
}
