import type { IngredientMasterSnapshot } from "../../domain/ingredients/types.ts";

export const INGREDIENT_MASTER_ENDPOINT = "/__cookbook/ingredient-master";

export interface LoadedIngredientMaster {
  snapshot: IngredientMasterSnapshot;
  revision: string;
}

export interface IngredientMasterClient {
  load(): Promise<LoadedIngredientMaster>;
}
