import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  CommercialSessionErrorCode,
  CommercialSessionGateway,
  CommercialSessionIdentity,
} from "../../data/commercial/SupabaseCommercialSessionClient.ts";
import { CommercialSessionError } from "../../data/commercial/SupabaseCommercialSessionClient.ts";
import {
  ManagedOwnerSessionContext,
  type ManagedOwnerSessionValue,
} from "./ManagedOwnerSessionContext.ts";

function errorCode(error: unknown): CommercialSessionErrorCode {
  return error instanceof CommercialSessionError ? error.code : "AUTH_REQUEST_FAILED";
}

export function ManagedOwnerSessionProvider({
  children,
  gateway,
}: {
  readonly children: ReactNode;
  readonly gateway: CommercialSessionGateway;
}) {
  const [phase, setPhase] = useState<ManagedOwnerSessionValue["phase"]>("checking");
  const [operation, setOperation] = useState<ManagedOwnerSessionValue["operation"]>("idle");
  const operationRef = useRef<ManagedOwnerSessionValue["operation"]>("idle");
  const [identity, setIdentity] = useState<CommercialSessionIdentity | null>(null);
  const [sessionErrorCode, setSessionErrorCode] = useState<CommercialSessionErrorCode | null>(null);

  useEffect(() => {
    let mounted = true;
    const unsubscribe = gateway.subscribe((nextIdentity) => {
      if (!mounted) return;
      setIdentity(nextIdentity);
      setPhase(nextIdentity === null ? "anonymous" : "authenticated");
      setSessionErrorCode(null);
    });
    void gateway.read().then((nextIdentity) => {
      if (!mounted) return;
      setIdentity(nextIdentity);
      setPhase(nextIdentity === null ? "anonymous" : "authenticated");
      setSessionErrorCode(null);
    }).catch((error: unknown) => {
      if (!mounted) return;
      setPhase("error");
      setSessionErrorCode(errorCode(error));
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [gateway]);

  const signIn = useCallback(async (email: string, password: string): Promise<void> => {
    if (operationRef.current !== "idle") return;
    operationRef.current = "signing-in";
    setOperation("signing-in");
    setSessionErrorCode(null);
    try {
      const nextIdentity = await gateway.signIn(email, password);
      setIdentity(nextIdentity);
      setPhase("authenticated");
    } catch (error: unknown) {
      setIdentity(null);
      setPhase("anonymous");
      setSessionErrorCode(errorCode(error));
      throw error;
    } finally {
      operationRef.current = "idle";
      setOperation("idle");
    }
  }, [gateway]);

  const signOut = useCallback(async (): Promise<void> => {
    if (operationRef.current !== "idle") return;
    operationRef.current = "signing-out";
    setOperation("signing-out");
    setSessionErrorCode(null);
    try {
      await gateway.signOut();
      setIdentity(null);
      setPhase("anonymous");
    } catch (error: unknown) {
      setSessionErrorCode(errorCode(error));
      throw error;
    } finally {
      operationRef.current = "idle";
      setOperation("idle");
    }
  }, [gateway]);

  const value = useMemo<ManagedOwnerSessionValue>(() => ({
    phase,
    operation,
    identity,
    errorCode: sessionErrorCode,
    signIn,
    signOut,
  }), [identity, operation, phase, sessionErrorCode, signIn, signOut]);

  return <ManagedOwnerSessionContext.Provider value={value}>
    {children}
  </ManagedOwnerSessionContext.Provider>;
}
