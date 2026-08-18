import type { Session, SupabaseClient } from "@supabase/supabase-js";

export type CommercialSessionErrorCode =
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_REQUEST_FAILED";

export class CommercialSessionError extends Error {
  readonly code: CommercialSessionErrorCode;

  constructor(code: CommercialSessionErrorCode) {
    super(code);
    this.name = "CommercialSessionError";
    this.code = code;
  }
}

export interface CommercialSessionIdentity {
  readonly authUserId: string;
  readonly email: string | null;
}

export interface CommercialSessionGateway {
  read(): Promise<CommercialSessionIdentity | null>;
  subscribe(listener: (identity: CommercialSessionIdentity | null) => void): () => void;
  signIn(email: string, password: string): Promise<CommercialSessionIdentity>;
  signOut(): Promise<void>;
}

function projectSession(session: Session | null): CommercialSessionIdentity | null {
  if (session === null) return null;
  return {
    authUserId: session.user.id,
    email: session.user.email ?? null,
  };
}

function requestFailure(message: string): CommercialSessionError {
  return new CommercialSessionError(
    /invalid login credentials/iu.test(message)
      ? "AUTH_INVALID_CREDENTIALS"
      : "AUTH_REQUEST_FAILED",
  );
}

export class SupabaseCommercialSessionClient implements CommercialSessionGateway {
  private readonly supabase: SupabaseClient;

  constructor(supabase: SupabaseClient) {
    this.supabase = supabase;
  }

  async read(): Promise<CommercialSessionIdentity | null> {
    const { data, error } = await this.supabase.auth.getSession();
    if (error !== null) throw requestFailure(error.message);
    return projectSession(data.session);
  }

  subscribe(listener: (identity: CommercialSessionIdentity | null) => void): () => void {
    const { data } = this.supabase.auth.onAuthStateChange((_event, session) => {
      listener(projectSession(session));
    });
    return () => data.subscription.unsubscribe();
  }

  async signIn(email: string, password: string): Promise<CommercialSessionIdentity> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error !== null) throw requestFailure(error.message);
    const identity = projectSession(data.session);
    if (identity === null) throw new CommercialSessionError("AUTH_REQUEST_FAILED");
    return identity;
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();
    if (error !== null) throw requestFailure(error.message);
  }
}
