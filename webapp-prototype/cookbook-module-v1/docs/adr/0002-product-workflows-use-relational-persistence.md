# ADR-0002: Product workflows use relational persistence

**Status:** Accepted — local contract approved; migration and deployment remain gated
**Date:** 2026-08-18

## Context

Cookbook current truth is three bounded documents with whole-document CAS. The newer Menu
R&D, Pricing, Menu Production and Branch Commercial modules contain separate identities,
branch/channel assignment, cross-record references and owner-only lifecycle transitions.
They now work as Local Tracers but have no production persistence adapter.

## Decision

- Preserve private Vercel Blob for the three existing managed-current Cookbook documents.
- Use Supabase Postgres for Product workflow aggregates and their relationships.
- Use the dedicated `cookbook_commercial` schema rather than placing owner-authored lifecycle
  truth in the existing `sales_ops` import/analytics schema.
- Create canonical Branch and Channel identities before workflow foreign keys. POS import
  summaries remain observations, not commercial identity tables.
- Establish trusted owner membership keyed by `auth.uid()`. User-editable metadata cannot
  authorize a Product workflow transition.
- Put vendor calls behind Cookbook-owned store interfaces and adapters.
- Execute state changes through transactional database functions that require expected
  revision/state and append actor/time audit evidence in the same transaction.
- Require authenticated owner authorization through grants and RLS; never expose a service
  credential in the browser.
- Expose customer menus only through a narrow published projection that omits Recipe Cost,
  fees, overhead, margin, readiness and internal identity references.

This decision chooses the persistence family and seam only. It does not choose table names,
apply SQL, create a Supabase resource, bind production identity or authorize deployment.
It also does not invent Branch or Channel foreign keys before canonical dimensions exist.

## Alternatives considered

### One Vercel Blob per workflow aggregate

Rejected for the production default. It preserves CAS but moves foreign-key, uniqueness,
query and multi-record transaction behavior into application code and creates coarse
conflicts for branch/channel editing.

### One combined product-workflow Blob document

Rejected. It couples independent identities, makes every edit conflict with unrelated
workflows and turns a growing relational system into a single rewrite hotspot.

### Move all Cookbook current documents into Postgres

Rejected for this phase. It replaces an accepted and tested managed-current contract without
solving a current defect. Product workflows may use another adapter without forcing current
kitchen documents to migrate.

## Consequences

- A production adapter needs schema/RLS/RPC design and staging evidence before routes can be
  enabled for `managed-owner`.
- Trusted owner identity is a hard prerequisite. The current project has no owner/role
  membership source that an owner-only RLS policy can safely consume.
- Canonical Branch and Channel identity is a hard prerequisite for relational foreign keys.
  Until that model exists, domain identifiers remain validated strings and no migration may
  claim referential integrity to POS summary tables.
- Local adapters remain useful as the second adapter at each store seam and for deterministic
  tests.
- Database functions become part of the lifecycle interface and require migration tests,
  concurrency tests, rollback evidence and read-back verification.
- The runtime capability contract remains fail-closed until those adapters are actually
  injected; the ADR alone never enables a route.

## Accepted foundation decisions

1. Schema name: `cookbook_commercial`; it does not inherit `sales_ops` grants or policies.
2. Branch and Channel: canonical first-class records; no transitional POS-summary foreign keys.
3. Trusted authority: membership keyed by `auth.uid()` with the initial privileged role
   vocabulary limited to `owner`.

The vendor-neutral foundation contract may now be implemented locally. A deployable migration,
RLS policy, database function, production adapter or route binding still requires a separate
migration brief naming staging, backup, restore, rollback and deployment owners. No production
resource mutation is authorized by this ADR.

## Evidence

See [`2026-08-18-production-workflow-persistence-kb.md`](../research/2026-08-18-production-workflow-persistence-kb.md).
