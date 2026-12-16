import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { RecipeRevisionStore } from "../../data/revisions/RecipeRevisionStore.ts";
import type { RecipeRevisionLedger } from "../../domain/ingredients/recipeRevisionLedger.ts";

export type RecipeRevisionState = "loading" | "ready" | "error";

export interface RecipeRevisionContextValue {
  ledger: RecipeRevisionLedger;
  revision: string | null;
  state: RecipeRevisionState;
  store: RecipeRevisionStore;
  reload(): Promise<void>;
}

function emptyLedger(): RecipeRevisionLedger {
  return { schemaVersion: "1.0.0", generatedAt: "1970-01-01T00:00:00.000Z", records: [] };
}

const Context = createContext<RecipeRevisionContextValue | null>(null);

export function RecipeRevisionProvider({
  children,
  store,
}: {
  children: ReactNode;
  store: RecipeRevisionStore;
}) {
  const generationRef = useRef(0);
  const [value, setValue] = useState<Omit<RecipeRevisionContextValue, "store" | "reload">>({
    ledger: emptyLedger(),
    revision: null,
    state: "loading",
  });

  const reload = useCallback(async (): Promise<void> => {
    const generation = ++generationRef.current;
    setValue({ ledger: emptyLedger(), revision: null, state: "loading" });
    try {
      const loaded = await store.read();
      if (generation !== generationRef.current) return;
      setValue({
        ledger: loaded?.ledger ?? emptyLedger(),
        revision: loaded?.revision ?? null,
        state: "ready",
      });
    } catch {
      if (generation !== generationRef.current) return;
      setValue({ ledger: emptyLedger(), revision: null, state: "error" });
    }
  }, [store]);

  useEffect(() => {
    let active = true;
    const generation = ++generationRef.current;
    void store.read().then((loaded) => {
      if (!active || generation !== generationRef.current) return;
      setValue({
        ledger: loaded?.ledger ?? emptyLedger(),
        revision: loaded?.revision ?? null,
        state: "ready",
      });
    }).catch(() => {
      if (!active || generation !== generationRef.current) return;
      setValue({ ledger: emptyLedger(), revision: null, state: "error" });
    });
    return () => {
      active = false;
      if (generationRef.current === generation) generationRef.current += 1;
    };
  }, [store]);

  return <Context.Provider value={{ ...value, store, reload }}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRecipeRevisions(): RecipeRevisionContextValue {
  const context = useContext(Context);
  if (context === null) throw new Error("useRecipeRevisions must be used within RecipeRevisionProvider");
  return context;
}
