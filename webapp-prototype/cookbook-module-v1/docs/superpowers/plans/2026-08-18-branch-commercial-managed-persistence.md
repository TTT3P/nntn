# Branch Commercial Managed Persistence

**Status:** Local implementation; database migration authored but not applied, 2026-08-18
**Decision owner:** TINE
**Applies after:** Commercial Foundation, Sales Catalog M4 and Pricing M5

## Outcome

Persist branch menu assignments and dated branch/channel commercial facts without
copying Recipe or Sales Item content, while preserving owner-only approval,
optimistic concurrency and reconstructable audit history.

## Contract

1. Recipe and Sales Item remain branch-agnostic. Assignment stores only canonical
   `branchId`, `effectiveFrom` and Sales Item IDs.
2. Assignment items use database FKs to `sales_item.id`; Recipe references are not
   introduced in this layer.
3. Commercial Configuration references one Assignment plus canonical branch and
   channel IDs. Adjustments and overhead retain the exact business facts accepted
   by the existing domain kernel.
4. Draft create/replace is available to trusted owner or automation membership;
   approval is owner-only. Authority, actor and timestamps are server-derived.
5. Every mutation is revision-guarded and writes one full post-state audit snapshot
   in the same transaction. Direct browser DML is unavailable.
6. Approved records are immutable. A correction is a new record/effective period,
   not an in-place rewrite.
7. The effective record is the approved record with the latest `effectiveFrom` not
   after the requested time. Duplicate effective dates in the same scope fail closed.
8. Managed adapter/provider availability alone does not open the Branch Commercial
   route. The route remains closed until a managed UI integration is supplied.

## Verification

- domain tests cover revision increments, immutable approvals and deterministic
  effective-record selection;
- adapter tests cover exact response shape, audit replay, fixed RPC arguments,
  sanitized errors and absence of client actor/authority/time;
- provider tests cover initial load, post-command refresh and last-good retention;
- migration contract tests pin tables, FKs, RPC-only writes, RLS, authority split,
  revision guards, millisecond timestamps and audit invariants;
- no Supabase branch or production main apply is part of this commit.
