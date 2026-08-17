# Commercial Foundation Contract

**Status:** Approved direction by TINE; local contract implementation only
**Date:** 2026-08-18
**Decision source:** ADR-0002 plus TINE approval of the recommended defaults

## Outcome

Define one vendor-neutral, fail-closed contract for the minimum production identities needed
before Product workflow adapters can be bound:

- trusted owner membership keyed by Supabase Auth `auth.uid()`;
- canonical Branch identities;
- canonical Channel identities.

The contract succeeds when invalid or incomplete foundation data cannot be described as ready,
and when domain or UI code can consume the same parsed snapshot without importing Supabase.

## Accepted decisions

1. Product workflow persistence uses the dedicated `cookbook_commercial` schema.
2. Branch and Channel are first-class canonical identities. POS summaries are observations and
   cannot serve as foreign-key targets.
3. Owner authority comes from a trusted membership record keyed by `auth.uid()`. User-editable
   metadata cannot authorize a transition.

## In scope

- strict TypeScript contract and parser for members, branches and channels;
- exact-key validation, canonical UUID validation and stable identifier validation;
- duplicate identity/code rejection;
- named readiness issues for no active owner, Branch or Channel;
- a vendor-neutral read port for a later managed adapter;
- tests for valid, invalid, duplicate and incomplete snapshots;
- DESIGN, ADR and HANDOFF updates.

## Out of scope

- SQL migration, grants, RLS policy or database function;
- Supabase SDK/client, credential, environment variable or network request;
- production user/role mutation;
- seeding real Branch or Channel records;
- enabling a managed product route;
- deployment, backup, restore or cutover.

## Contract rules

- Snapshot schema version is explicit and exact.
- `authUserId` is a canonical lowercase non-nil UUID and is unique.
- Initial privileged role vocabulary contains only `owner`; adding operator roles requires a
  later explicit authorization decision.
- IDs and codes are lowercase stable identifiers, not display labels.
- Display names are presentation only and cannot be used as identity or authorization.
- Inactive records remain parseable lineage but do not satisfy readiness.
- Empty collections are valid incomplete input and produce named readiness issues.
- Malformed and duplicate records fail parsing; they are never reduced to readiness warnings.

## Verification

1. Write failing tests for valid parsing, exact-key/UUID/identifier rejection, duplicates,
   incomplete readiness and defensive cloning.
2. Implement the smallest parser, readiness evaluator and read port that satisfy the tests.
3. Run focused Vitest with one worker/no file parallelism.
4. Run targeted ESLint, forced TypeScript, production build and `git diff --check`.
5. Obtain independent read-only review before commit.

## Stop condition

Stop after the local contract is verified. Do not author deployable SQL or bind a managed route
until the migration/staging/rollback brief receives its own release authorization.
