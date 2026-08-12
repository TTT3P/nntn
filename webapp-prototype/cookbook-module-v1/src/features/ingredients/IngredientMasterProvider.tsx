import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { IngredientMasterClient } from "../../data/ingredients/IngredientMasterClient";
import type { IngredientMasterSnapshot } from "../../domain/ingredients/types";

export type IngredientMasterState = "loading" | "ready" | "error" | "missing";

export interface IngredientMasterContextValue {
  snapshot: IngredientMasterSnapshot | null;
  revision: string | null;
  state: IngredientMasterState;
  readLatest(): ReturnType<IngredientMasterClient["load"]>;
}

const unavailableRead = async (): ReturnType<IngredientMasterClient["load"]> => {
  throw new Error("INGREDIENT_MASTER_CLIENT_UNAVAILABLE");
};
const missingValue: IngredientMasterContextValue = {
  snapshot: null,
  revision: null,
  state: "missing",
  readLatest: unavailableRead,
};
const Context = createContext<IngredientMasterContextValue>(missingValue);

interface SettledIngredientMaster {
  client: IngredientMasterClient;
  value: IngredientMasterContextValue;
}

export function IngredientMasterProvider({
  children,
  client,
}: {
  children: ReactNode;
  client: IngredientMasterClient;
}) {
  const [settled, setSettled] = useState<SettledIngredientMaster | null>(null);
  const requestsRef = useRef(new WeakMap<IngredientMasterClient, ReturnType<IngredientMasterClient["load"]>>());

  useEffect(() => {
    let active = true;
    let request = requestsRef.current.get(client);
    if (request === undefined) {
      request = client.load();
      requestsRef.current.set(client, request);
    }
    void request.then((loaded) => {
      if (active) setSettled({
        client,
        value: {
          snapshot: loaded.snapshot,
          revision: loaded.revision,
          state: "ready",
          readLatest: () => client.load(),
        },
      });
    }).catch(() => {
      if (active) setSettled({
        client,
        value: { snapshot: null, revision: null, state: "error", readLatest: () => client.load() },
      });
    });
    return () => { active = false; };
  }, [client]);

  const value = settled?.client === client ? settled.value : {
    snapshot: null,
    revision: null,
    state: "loading" as const,
    readLatest: () => client.load(),
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIngredientMaster(): IngredientMasterContextValue {
  return useContext(Context);
}
