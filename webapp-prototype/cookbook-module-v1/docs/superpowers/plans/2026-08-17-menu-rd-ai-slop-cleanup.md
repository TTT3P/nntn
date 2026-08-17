# Menu R&D/Pilot AI Slop Cleanup

**Status:** In progress, 2026-08-17
**Scope owner:** current Cookbook lane
**Behavior contract:** `../../DESIGN.md` — Menu R&D and Pilot

## Scope

- `src/domain/menuDevelopment/*`
- `src/features/menuDevelopment/*`
- the Menu R&D route/navigation deltas in `src/app/AppShell*` and `src/app/router*`
- tests and delivery notes for this bounded slice only

Unrelated Cookbook, migration, pricing, menu-production and persistence changes in
the shared dirty worktree are out of scope and must not be reverted or reformatted.

## Behavior lock

- Pre-cleanup focused baseline passes `4 files / 74 tests`.
- Preserve lifecycle/readiness/authority/request-only behavior already approved by
  `1:nntn`.
- Add a regression for the owner-action error boundary: a non-monotonic clock must
  show the existing actionable UI error and leave the project in tasting rather
  than escape from a React state updater.
- Extend the fixture-runtime navigation regression so a local-only R&D link cannot
  appear where its provider is unavailable.

## Smells and ordered passes

### Fallback resolution gate

1. `LocalMenuDevelopmentProvider` uses `?? ""` for missing current revision and
   Pilot cycle. **Masking fallback slop:** it converts an impossible local state
   into an empty identity and relies on a downstream domain error. Replace with an
   explicit local-state failure before calling the domain.
2. `safeAction` catches synchronous exceptions, while provider actions currently
   throw from React state-updater callbacks. **Masking error-boundary slop:** the UI
   appears to promise an actionable error but cannot reliably catch that path.
   Compute the next domain state synchronously, then commit it.
3. Timestamp parsing catch in the domain and typed `not_applicable` evidence are
   **grounded fail-safe/domain states**. Keep them: invalid timestamp returns false
   and missing evidence is not swallowed.
4. AppShell's generic active-label fallback is outside this feature boundary and is
   a grounded unknown-route presentation fallback. Leave unchanged.

### Pass 1 — dead code deletion

- Remove the R&D reduced-motion CSS override because this slice defines no motion
  or smooth scrolling for it to disable.
- Keep `published`/retire and paused states as intentional CP8 lifecycle extension
  seams; they are typed domain contract, not temporary bypasses.

### Pass 2 — duplicate removal

- Consolidate provider domain-state commits so each action does not repeat a
  masking updater path.
- Keep domain validators separate when they enforce different invariants; do not
  introduce a generic validation framework.

### Pass 3 — naming and error handling

- Rename the page action wrapper to describe its user-visible result.
- Make impossible provider state errors explicit and stable.
- Reformat dense single-line JSX only inside the R&D feature so section hierarchy,
  labels and actions are reviewable without changing DOM meaning.

### Pass 4 — test reinforcement

- Run focused R&D/domain/route/navigation tests after every selected pass.
- Run forced TypeScript, targeted/full ESLint, full low-RAM Vitest, Vite build and
  `git diff --check` before completion.

## UI/design findings

- Repetitive cards/gradients/default AI colors: none in this slice.
- Section shadows use the existing Cookbook token and match the active product
  pattern; retain.
- Revision-history buttons currently represent only the single evaluation revision.
  Multi-revision selection is a future behavior slice, not a cleanup change; do not
  invent a second experiment merely to demonstrate it.

## Parking lot

- Resume from paused and external Menu Version published-linkback remain explicit
  future lifecycle work from the approved tracer review.
- Browser screenshot QA for the R&D surface remains external follow-up; no Mac
  server will be opened by this cleanup.

## Exit condition

The masking fallbacks are removed, error presentation is regression-locked, dead
CSS is deleted, focused/full quality gates pass, independent review approves the
cleanup, and no local server or temporary artifact remains.

## Execution evidence — 2026-08-17

- Behavior-lock tests reproduced both defects before the production repair:
  fixture runtime exposed the local-only R&D link, and a non-monotonic owner
  transition escaped the page action boundary instead of rendering an alert.
- Provider transitions now calculate the next domain state synchronously before
  committing React state. Missing revision and Pilot-cycle identities raise
  explicit local-state errors rather than becoming empty strings.
- The page action boundary now catches those synchronous domain failures, the
  fixture navigation excludes Menu R&D, dense JSX is split into focused panels,
  and the unused reduced-motion rule is deleted.
- Fresh final focused verification passes `4 files / 76 tests`. Fresh final
  full low-RAM verification passes `113 files / 1,543 tests` with one worker and no file
  parallelism. Full ESLint, forced TypeScript, Vite production build (`121`
  modules) and `git diff --check` pass.
- A scoped boundary scan finds no network, database, browser-storage or dynamic
  evaluation call in Menu R&D. Ports `4173` and `5173` are clear. Real V6 remains
  `182093` bytes with SHA-256
  `96775abb92580182e4c9b4bb324d199a8bf4bb043b572170e379276119031695`.
- Independent read-only review by `1:nntn` approved the cleanup. Its one LOW
  navigation finding was closed by allowing the local Menu R&D link only when
  `runtime.source === "local-filesystem"`; fixture and managed-owner navigation
  now match the route guard. The read-only delta review approved the closure with
  no remaining findings.
