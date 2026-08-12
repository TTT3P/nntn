import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types";

export type IngredientMasterState = "loading" | "ready" | "error" | "missing";

export interface IngredientMasterContextValue {
  snapshot: IngredientMasterSnapshot | null;
  revision: string | null;
  state: IngredientMasterState;
}

const missingValue: IngredientMasterContextValue = { snapshot: null, revision: null, state: "missing" };
const Context = createContext<IngredientMasterContextValue>(missingValue);

export function IngredientMasterProvider({
  children,
  client,
}: {
  children: ReactNode;
  client: IngredientMasterClient;
}) {
  const [value, setValue] = useState<IngredientMasterContextValue>({ snapshot: null, revision: null, state: "loading" });
  const requestRef = useRef<{ client: IngredientMasterClient; request: ReturnType<IngredientMasterClient["load"]> } | null>(null);

  useEffect(() => {
    let active = true;
    setValue({ snapshot: null, revision: null, state: "loading" });
    const request = requestRef.current?.client === client
      ? requestRef.current.request
      : client.load();
    requestRef.current = { client, request };
    void request.then((loaded) => {
      if (active) setValue({ snapshot: loaded.snapshot, revision: loaded.revision, state: "ready" });
    }).catch(() => {
      if (active) setValue({ snapshot: null, revision: null, state: "error" });
    });
    return () => { active = false; };
  }, [client]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIngredientMaster(): IngredientMasterContextValue {
  return useContext(Context);
}
