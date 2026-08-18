# Menu Version Managed Persistence

**Status:** local implementation only; no production apply
**Decision owner:** TINE
**Depends on:** M4 Sales Catalog, M5 Pricing, M6 Branch Commercial

## Outcome

Persist the existing Menu Version lifecycle in `cookbook_commercial` without
opening a managed route or exposing a customer publication endpoint. A published
record freezes exactly the approved customer facts and internal provenance IDs;
it never recalculates price or copies costing internals.

## Contract

1. Menu Version, Sales Item, Sales Item Price, Price Set, Branch Assignment and
   Campaign remain separate identities.
2. Draft items reference approved central Sales Items and approved price entries.
   Recipe Revision remains a validated external reference because Recipe is Blob SoT.
3. Member may create, replace and submit a draft. Only owner may approve, schedule,
   publish or retire. Authority, actor and time are server-derived.
4. Every mutation uses optimistic revision, row locking and append-only audit.
5. Publish creates one immutable snapshot containing customer facts plus provenance
   IDs. It excludes Recipe Cost, Cost Snapshot, fees, overhead, margin, readiness
   evidence and override reasons.
6. Managed reads are exact and fail-closed: lifecycle replay, item equality, audit
   equality and frozen-snapshot equality must all hold.
7. Adapter/provider wiring stays internal. Navigation and route remain unavailable
   until migration rehearsal and a separate release gate pass.

## Persistence shape

- `menu_version` — UUID identity, server sequence `version_number`, lifecycle,
  title/layout, effective/published/retired timestamps, optimistic `revision`,
  created/updated timestamps.
- `menu_version_item` — ordered frozen draft facts; FK to `sales_item`, `price_set`
  and `sales_item_price`, validated external Recipe Revision/category/asset refs,
  customer copy/price and readiness attestation.
- `menu_version_audit` — append-only, one full post-state detail per revision with
  server actor/authority/time.
- `menu_publication` — exactly one immutable customer-safe snapshot per published
  Menu Version. Retirement never rewrites it.

The normalized item row remains the source for relational checks. Audit detail and
publication JSON are deterministic server projections, not independent client input.

## RPC surface

Fixed authenticated RPC allowlist only:

1. `rpc_menu_version_create`
2. `rpc_menu_version_replace_draft`
3. `rpc_menu_version_submit_review`
4. `rpc_menu_version_approve`
5. `rpc_menu_version_schedule`
6. `rpc_menu_version_publish`
7. `rpc_menu_version_retire`

Create/replace/submit require trusted membership. Approve/schedule/publish/retire
require owner. Every transition locks the row, checks expected revision and writes
current state plus audit atomically. Publish additionally inserts the immutable
publication snapshot in the same transaction.

## Readiness boundary

PostgreSQL can prove exact JSON shape, positive stored price, FK coherence, approved
Sales Item/price entry, active Price Set, and an approved branch assignment for the
same Price Set branch containing the Sales Item. It cannot resolve Blob Recipe/SOP/safety evidence; those readiness
fields are an owner attestation computed by the application and retained in audit.
Approval requires every attested state to be accepted and every relational dependency
to still be ready at the time of the RPC.

## Knowledge-base check

The schema uses PostgreSQL primary/foreign-key and unique constraints for actual
relational identities, `SELECT … FOR UPDATE` plus expected revision for concurrent
transitions, and Supabase RLS with narrow `SECURITY DEFINER` RPCs for browser writes.
These follow the official PostgreSQL constraints/locking model and Supabase RLS/
database-function guidance; they do not justify a production cutover by themselves.

- https://www.postgresql.org/docs/current/ddl-constraints.html
- https://www.postgresql.org/docs/current/sql-select.html
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/database/functions

## Verification

- domain, adapter and provider regression tests;
- migration contract tests for FK/RLS/RPC/audit/snapshot boundaries;
- TypeScript, ESLint, production build and `git diff --check`;
- independent Codex review;
- disposable Supabase branch rehearsal before any main apply.
