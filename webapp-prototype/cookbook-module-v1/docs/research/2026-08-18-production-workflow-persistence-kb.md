# Production workflow persistence knowledge base

**Date:** 2026-08-18
**Scope:** Menu R&D, Pricing, Menu Production and Branch Commercial only. Cookbook V6,
Ingredient Master and Recipe Revision Ledger keep their existing managed-current contract.

## Question

Should the four product workflows be persisted as more Vercel Blob documents or as
relational records in the existing Supabase Postgres project?

## Current repository evidence

- The Cookbook module already treats V6 Cookbook, Ingredient Master and Recipe Revision
  Ledger as three whole current documents with compare-and-swap semantics.
- Product workflows have separate identities and relationships: Recipe Revision, Sales
  Item, Price Set, Branch Assignment, Channel Configuration, Menu Version and Rollout Task.
- Branch/channel screens need selective queries and uniqueness by branch, channel and
  Sales Item; Menu Version must retain frozen item order and approved prices; every owner
  transition retains actor and timestamp.
- Root `schema_v2.sql` and `schema_v3.sql` expose older stock tables to `anon`. Those
  policies are historical stock behavior and are not safe defaults for owner-only pricing,
  menu or approval data.

## Current production-state findings

An independent read-only review of project `emjqulzikpxorvpaaiww` on 2026-08-18 verified:

- `sales_ops` exists with ten tables, but its current purpose is POS import and analytics,
  including FoodStory channel summaries and menu mapping. It is not the owner-authored
  lifecycle source for Price Sets, Menu Versions or Branch assignments.
- There is no canonical Branch table and no first-class Channel dimension. Channel values in
  POS summaries are observations from an import source, not stable commercial identities.
- Existing inspected policies grant all authenticated users row access through permissive
  `authenticated_all` policies. The project has no owner/member/role table and no inspected
  users carry a trusted role in JWT `app_metadata`.
- `user_metadata.display_name` exists but is user-editable and therefore cannot authorize an
  owner transition.

These facts make a dedicated schema, canonical commercial identity decision and trusted
owner membership prerequisite work—not optional implementation polish.

## Primary-source findings

### Supabase Postgres

- Supabase exposes a full Postgres database and recommends the Data API for browser
  clients. Database functions can be called through that API, so one function can perform
  a state transition and audit write atomically.
- Tables in an exposed schema must have Row Level Security enabled. Grants decide whether
  `anon`, `authenticated` or `service_role` can reach an object, while RLS policies decide
  which rows that role may read or mutate.
- Authorization facts should come from trusted identity/app metadata, not user-editable
  user metadata. Service-role credentials must never be shipped to the browser.
- Policy columns should be indexed, and policies should name the target role.

Sources:

- [Supabase Database overview](https://supabase.com/docs/guides/database/overview)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api)
- [Supabase Database Functions](https://supabase.com/docs/guides/database/functions)

### Vercel Blob

- Blob conditional writes support optimistic concurrency through `ifMatch`/ETag.
- Overwritten objects can remain cached for at least 60 seconds; Vercel recommends unique
  paths for many write-heavy use cases.
- Blob fits bounded whole-document current truth, but selective relational queries,
  foreign keys, uniqueness across branch/channel/item and multi-row transitions would
  have to be reimplemented in application code.

Source: [Vercel Blob conditional writes](https://vercel.com/docs/vercel-blob#conditional-writes)

## Decision support

| Concern | Vercel Blob whole documents | Supabase Postgres |
| --- | --- | --- |
| Whole Cookbook snapshot + CAS | Strong fit; already implemented | Possible but duplicates the accepted document contract |
| Branch/channel/item query | Requires loading/indexing documents in application code | Native relational query and indexes |
| Cross-identity integrity | Application validation only | Foreign keys, unique constraints and check constraints |
| Atomic state + audit transition | One document rewrite; coarse conflict scope | Transactional function/RPC over related rows |
| Browser authorization | Requires a trusted server adapter | Auth + grants + RLS, still behind a module adapter |
| Concurrent editors | ETag on the whole object | Row/version-level optimistic concurrency |

## Recommended boundary

1. Keep the three managed-current kitchen documents in private Vercel Blob. Do not move
   them merely to make the new workflow storage uniform.
2. Persist Product workflow identities in Supabase Postgres under a dedicated schema. Do not
   mix owner-authored workflow truth into the existing `sales_ops` import/analytics schema or
   inherit its current grants and policies.
3. Put every lifecycle mutation behind named database functions that check expected
   revision/state, append audit evidence and return the committed aggregate. Browser code
   calls a Cookbook-owned adapter; domain modules never import Supabase or read environment.
4. Keep customer projections separate from internal cost/fee/margin rows. Public menu
   access, if added later, should read a deliberately narrow published projection rather
   than granting public reads to owner tables.
5. Do not apply SQL until table ownership, trusted owner identity mapping,
   branch/channel source-of-truth and rollback target are approved. The accepted local
   contract is not database-write authority.

## Owner decision — 2026-08-18

TINE accepted the recommended foundation:

- dedicated schema `cookbook_commercial`, isolated from `sales_ops` grants and policies;
- canonical Branch and Channel records before Product workflow foreign keys;
- trusted owner membership keyed by `auth.uid()`, with user-editable metadata excluded from
  authorization.

The first local implementation is a vendor-neutral parser/readiness contract only. Supabase's
current guidance also supports two later migration constraints: grant only the required Data API
surface rather than broad defaults, and keep any `security definer` authorization helper in an
unexposed schema with an explicit empty `search_path`.

## Remaining release decisions before an applied migration

- exact schema owner and least-privilege grant matrix;
- exact initial `auth.uid()` values to provision as owners through a trusted administrative path;
- whether roles beyond `owner` are needed in the first production release;
- retention policy for rejected experiments and retired prices/menus;
- whether published customer menu projection is served by PostgREST, a server function or
  static output;
- staging project/branch, backup/restore target and rollback owner.
