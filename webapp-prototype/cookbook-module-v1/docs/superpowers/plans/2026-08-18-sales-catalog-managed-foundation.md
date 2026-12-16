# Sales Catalog Managed Foundation

**Status:** Local domain contract and managed adapter/provider are complete. M4
migrations passed an authorized disposable-branch rehearsal. Production-main
apply, managed workflow binding and deployment remain separately authorized
release steps.

## Outcome

Create the branch-agnostic Sales Item identity that Pricing, Branch Commercial
Configuration and Menu Version can reference without copying Recipe facts or
inventing branch-specific recipes.

This is the first dependency in the Product workflow persistence sequence:

```text
Sales Item
→ Price Set
→ Branch Menu Assignment
→ Menu Version
```

Menu R&D remains a separate workflow and may request a Sales Item only after its
recipe has passed the existing human approval path.

## Evidence and fit

- The accepted NNTN product design keeps Recipe, Sales Item, Branch assignment,
  Channel, Price Set and Menu Version as separate identities.
- Square's official Catalog API likewise distinguishes a general item from exact
  sellable variations, options, location behavior and price-bearing records. NNTN
  does not copy Square's schema, but the separation confirms that a sellable
  identity should not be hidden inside Recipe or Branch data:
  <https://developer.squareup.com/docs/catalog-api/what-it-does>
- Recipe documents currently live in Vercel Blob. There is no Recipe table in
  `cookbook_commercial`, so Recipe references remain validated stable strings;
  the database must not invent a foreign key to a table that does not exist.
- Supabase recommends RLS on exposed tables, explicit grants and careful review of
  `SECURITY DEFINER` functions. Product writes therefore remain owner-gated RPCs
  with no direct write policy:
  <https://supabase.com/docs/guides/api/securing-your-api>
  and <https://supabase.com/docs/guides/database/functions>.

## Settled domain decisions

1. **Sales Item is branch-agnostic.** Branch and Channel never appear in this
   record. Branch availability belongs to Branch Menu Assignment; fees and
   overhead belong to Price Set or Branch Commercial Configuration.
2. **The lifecycle is `draft → approved → retired`, not `published`.** Publishing
   belongs exclusively to Menu Version. A retired item may return only to `draft`
   and must be approved again.
3. **Content is editable only while draft.** An approved or retired item cannot be
   edited in place. Reopening creates a new draft revision; approval is an explicit
   owner action after the change.
4. **The internal code is globally unique and immutable.** It is not an external
   POS SKU. External identifiers remain branch/channel rollout facts.
5. **Sales Item pins Recipe Master plus Recipe Configuration, not Recipe Revision.**
   Approval resolves both stable references against the current Blob document.
   Price Set must later pin the exact Recipe Revision and Cost Snapshot used for
   its calculation; Menu Version freezes the exact Recipe Revision and approved
   Price Set shown to customers.
6. **Missing or stale Recipe references fail closed.** Rename is safe when stable
   IDs do not change. If a referenced Recipe or required Configuration is missing,
   the item cannot be approved, repriced or added to a new Menu Version. Historical
   frozen Menu Versions remain readable.
7. **Configuration is conditional data, not a sentinel.** `null` is valid only
   when the referenced Recipe has no selectable configuration. Approval requires
   resolver evidence stating whether a configuration is required and, if so, that
   the selected Configuration exists.
8. **Every mutation is revision-guarded and audited.** Timestamps are strictly
   increasing. The future RPC audit detail must retain the before/after content or
   equivalent revision snapshot so later changes remain reconstructable.

## Local contract slice

Add one pure Sales Catalog domain module with tests for:

- stable identity, immutable code and defensive cloning;
- automation creating or replacing a draft but never approving, reopening or
  retiring it;
- exact Recipe-reference evidence at approval;
- configuration-required and unresolved-reference failure modes;
- draft-only content edits;
- strict monotonic timestamps and revision increments;
- allowed lifecycle transitions and direct `retired → approved` rejection;
- duplicate identity/code rejection when parsing a catalog snapshot.

This slice adds no UI, Supabase SDK import, environment lookup, SQL, branch,
credential, managed route, production record, deploy or cutover.

## Database contract and branch rehearsal

The schema owner confirmed that production `cookbook_commercial` currently contains
only the Commercial Foundation and has no Sales Item table. The authored M4 contract
adds a current Sales Item record plus audit facts with these corrections to the
initial packet:

- state values are `draft | approved | retired`;
- the code cannot change after create;
- content update is allowed only in `draft`;
- `approved` and `retired` reopen to `draft` before editing;
- no direct `retired → approved` transition;
- Recipe references are validated text, never fake database foreign keys;
- later commercial tables use real intra-schema foreign keys to `sales_item.id`;
- Price Set owns Recipe Revision and Cost Snapshot pinning.

The migration/RPC brief was reviewed independently before database apply. The
authorized live verification used a disposable Supabase branch and deleted it
immediately after the final independent read-back.

The managed adapter follows the amended M4 packet:

- trusted membership roles are `owner | automation`; draft create/replace accepts
  either member role, while approve/reopen/retire remains owner-only;
- Commercial Foundation accepts both trusted roles but readiness still requires
  at least one `owner`; an automation-only membership never makes the owner
  surface ready;
- client authority, actor and timestamps are never accepted as RPC arguments;
- writable text is canonicalized before RPC and every response is parsed through
  the exact Sales Catalog contract;
- audit details, lifecycle, latest content and canonical millisecond timestamps
  are verified fail-closed on read;
- the App can mount the managed Sales Catalog provider only in `managed-owner`,
  but no Pricing, Menu Production or Branch Commercial route becomes available
  merely because this dependency is present.

## Stop condition

The local domain contract, managed adapter/provider, tests, DESIGN entry and
independent review pass. M4 SQL may be authored and rehearsed only on an authorized
disposable branch. Stop before production-main apply, PostgREST exposure, real
membership seed, managed-route release or deployment until each release step receives
its own authorization.

## Verification checkpoint

- focused Sales Catalog tests: 15/15 passed;
- full Vitest regression: 126 files, 1,688 tests passed;
- ESLint, TypeScript build, production Vite build and `git diff --check` passed;
- independent nntn contract review: APPROVED, 8/8 checks;
- no SQL, Supabase mutation, managed route, credential, production record or
  deployment was added in this slice.

Managed adapter/provider checkpoint:

- exact SELECT/RPC allowlist, stable sanitized errors and no automatic retry;
- last-good data retention with explicit retry after load or transition failure;
- Settings reports only honest item counts and does not expose internal IDs,
  recipe references, database terms or blocked workflow routes;
- managed-slice review suite: 8 files, 76 tests passed;
- full Vitest regression: 128 files, 1,716 tests passed;
- ESLint, TypeScript build, production Vite build and `git diff --check` passed;
- independent nntn managed-slice review: APPROVED, 8/8 checks;
- M4 SQL was authored as two ordered migrations: trusted automation membership,
  followed by Sales Item tables, RPCs, RLS, canonicalization and append-only audit
  invariants;
- exact migration bytes passed independent static review and applied only to an
  authorized disposable Supabase branch;
- SQL-level behavior, Auth/PostgREST through the actual managed adapter, optimistic
  concurrency, authority, RLS, Unicode/UTF-16 canonicalization, millisecond timestamp
  parity and audit reconstruction all passed;
- the disposable branch was independently read back and deleted; production main was
  not applied, exposed or mutated.
