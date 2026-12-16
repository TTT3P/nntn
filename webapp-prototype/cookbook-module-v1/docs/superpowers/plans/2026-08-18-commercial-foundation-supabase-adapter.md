# Commercial Foundation Supabase Adapter

**Status:** Implementation and independent review approved; production-main verification prohibited, 2026-08-18
**Decision owner:** TINE
**Platform contract:** `vault/nntn/Departments/Platform/cookbook-integration-packet-2026-08-18.md`

## 1. Outcome

Bind the accepted Commercial Foundation contract to the live Supabase schema without implying
that Menu R&D, Pricing, Menu Production or Branch Commercial workflow persistence exists. The
slice succeeds when an authenticated owner session can load canonical membership, Branch and
Channel facts and can create or update Branch/Channel identities through the exact RPC contract.

## 2. Scope

- strict parsing of the exact PostgREST membership, Branch and Channel row shapes;
- a Supabase-backed client that reads through RLS and writes only through
  `rpc_branch_upsert` / `rpc_channel_upsert`;
- optimistic-concurrency input using the revision most recently read from the server;
- sanitized access, authorization, conflict, response and network failures;
- a managed React provider with loading, ready, saving, stale-with-warning and error states;
- configuration validation for `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`;
- unit/component evidence using fakes only; no request to production main.

## 3. Explicit exclusions

- no SQL, migration, grant, RLS, seed, service-role credential or database mutation;
- no test write against the production-main Supabase project;
- no managed route for Menu R&D, Pricing, Menu Production or Branch Commercial;
- no invented owner, Branch, Channel, display label, status or revision;
- no workflow table/RPC design in this slice;
- no deployment or production-readiness claim.

## 4. Invariants

1. The browser may use only the publishable key plus a verified authenticated-user session.
2. Authorization remains server-enforced by RLS/RPC; UI state never grants authority.
3. Direct INSERT/UPDATE/DELETE is absent from the adapter. Every mutation uses the named RPC.
4. Actor and audit time are never accepted from client input.
5. A stale revision returns a named conflict and requires a fresh read; it is never retried as an
   unconditional overwrite.
6. Unknown/malformed response fields fail closed and response bodies or tokens never appear in
   user-facing errors.
7. Four workflow capabilities remain unavailable in managed-owner until their own concrete
   provider routes and persistence contracts exist.
8. The adapter mirrors the database contract exactly: membership has `user_id`, `role` and
   `created_at`; Branch/Channel have `id`, `code`, `name`, `revision`, `created_at` and
   `updated_at`. Row existence means active; no status or member display name is invented.

## 5. Test-first acceptance

- configuration rejects missing keys, service-role-shaped keys and non-HTTPS/non-Supabase origins;
- read queries select allowlisted fields from the `cookbook_commercial` schema;
- non-owner/expired-session errors are named and sanitized;
- create sends `p_id=null` and `p_expected_revision=null`;
- update sends the exact current revision and no actor/time fields;
- bare UUID success is validated; malformed UUID is rejected;
- exact Postgres conflict messages map to one stale-revision error;
- provider retains the last good snapshot during a failed transition and exposes retry;
- managed product navigation remains closed because this provider does not bind workflow routes.

## 6. Verification and stop condition

Run focused Vitest with one worker, targeted ESLint, forced TypeScript, production build and
`git diff --check`. Request an independent read-only review from `nntn` against the integration
packet. Live read/write evidence is deferred to a separately authorized disposable Supabase
branch with synthetic owner credentials; cleanup is discarding that branch. This slice does not
add a sign-in UI, so managed use still requires an existing authenticated Supabase session.

## 7. Official reference check

- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys): publishable/legacy
  anon keys are browser-side keys; secret/service-role keys bypass RLS and must not enter frontend
  code.
- [Supabase JavaScript initialization](https://supabase.com/docs/reference/javascript/initializing):
  custom schemas must be exposed, and the browser client supports persisted sessions and token
  refresh.
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
  and [Securing the Data API](https://supabase.com/docs/guides/api/securing-your-api): grants gate
  object access and RLS gates rows; browser UI state is not an authorization boundary.
- [Supabase JavaScript RPC](https://supabase.com/docs/reference/javascript/rpc): cross-schema
  Postgres functions are invoked through the schema-scoped client with named arguments.
