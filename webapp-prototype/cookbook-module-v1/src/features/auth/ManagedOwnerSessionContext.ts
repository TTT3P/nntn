import { createContext, useContext } from "react";
import type {
  CommercialSessionErrorCode,
  CommercialSessionIdentity,
} from "../../data/commercial/SupabaseCommercialSessionClient.ts";

export interface ManagedOwnerSessionValue {
  readonly phase: "checking" | "anonymous" | "authenticated" | "error";
  readonly operation: "idle" | "signing-in" | "signing-out";
  readonly identity: CommercialSessionIdentity | null;
  readonly errorCode: CommercialSessionErrorCode | null;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

export const ManagedOwnerSessionContext = createContext<ManagedOwnerSessionValue | null>(null);

export function useManagedOwnerSession(): ManagedOwnerSessionValue {
  const context = useContext(ManagedOwnerSessionContext);
  if (context === null) throw new Error("MANAGED_OWNER_SESSION_PROVIDER_REQUIRED");
  return context;
}
