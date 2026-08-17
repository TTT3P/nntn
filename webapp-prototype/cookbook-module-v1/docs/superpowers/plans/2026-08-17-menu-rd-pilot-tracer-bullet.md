# Menu R&D and Pilot Tracer Bullet

**Status:** Complete local tracer, 2026-08-17
**Decision owner:** TINE
**Product/UI contract:** `../../DESIGN.md` — Menu R&D and Pilot
**Source contract:** `../specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`

## Outcome

One local Menu Development Project can preserve append-only experiment revisions,
collect tasting ballots without hiding group disagreement, accept an experiment
through an explicit human decision and evaluate a bounded Pilot without allowing
unfinished work or KPI completion to publish anything automatically.

## In scope

- Idea → Experiment → Tasting → Approved Recipe → Priced → Pilot Sale → Published → Retired lifecycle;
- paused and cancelled outcomes that remain auditable;
- exact ingredient and method differences from a referenced starting recipe;
- minimum tasting ballot plus optional attributes, purchase intent and blind code;
- group-specific tasting summaries for owner, kitchen and trial customer;
- fail-closed acceptance and Pilot readiness with named issue codes;
- owner-only recipe acceptance and Pilot publication decision;
- local-only provider, addressable owner route and responsive evaluation UI;
- domain, UI, route, type, lint and build verification.

## Not in this slice

- real recipe content, real restaurant KPI targets or production prices;
- mutation of Cookbook V6, approved Recipe Revision or production Menu Version;
- AI-generated recipe changes, automatic approval or automatic publication;
- Supabase schema, managed provider, deployment or external-channel write;
- final analytics, image upload or sales-settlement ingestion.

## Invariants

1. Experiment Revision is separate from Recipe Revision and never mutates its starting recipe.
2. Every experiment change is explicit; missing facts remain missing and fail closed where required.
3. Experiment revisions are append-only and retain actor plus monotonic timestamp.
4. Tasting groups remain separate; one combined average cannot replace group evidence.
5. Automation may summarize or prepare drafts but cannot accept a recipe or decide a Pilot.
6. Paused, cancelled, rejected or unfinished experiments never project into kitchen or print surfaces.
7. Pilot KPI completion never publishes; an owner decision is always required.
8. Accepted recipe and published-menu outputs are requests/projections into existing lifecycles, not direct writes.
9. Pilot observations retain an explicit cycle identity so a later Pilot cannot mix KPI evidence from an earlier cycle.

## Acceptance

- invalid lifecycle jumps throw stable domain errors;
- submitting an incomplete experiment to tasting reports exact missing facts;
- a tasting ballot outside 1–10 or optional 1–5 scales is rejected;
- summaries preserve separate owner, kitchen and trial-customer groups;
- non-owner and automation acceptance/publication attempts fail;
- Pilot cannot start until all applicable readiness facts are evidenced;
- meeting every success measure leaves Pilot in review until the owner decides;
- customer/kitchen projections contain no unfinished experiment;
- local UI exposes loading, empty/error/blocker/disabled/success states and has no production side effects.

## Delivery checkpoints

1. **Design contract** — user, primary action, responsive hierarchy and all interaction states fixed in `docs/DESIGN.md`.
2. **Domain kernel** — lifecycle, append-only revisions, tasting evidence, readiness and owner decisions.
3. **Owner tracer UI** — project/revision view, tasting ballot and Pilot decision surface.
4. **Local seam** — evaluation-only provider with no managed or database dependency.
5. **Verification** — targeted tests, full low-RAM gates and external browser evidence when its lane is available.

## Current evidence

- Checkpoint 1 is specified in the active project design and follows the shared
  design handbook for data hierarchy, form proximity, mobile triage, focus and
  explicit loading/empty/error/disabled/success behavior.
- Pricing-to-Menu visual QA is queued with CROO; the current Windows environment
  has no browser-capture lane, so this is an explicit external evidence gap and
  does not justify opening a heavy Mac preview server.
- The domain kernel, local provider, owner UI, route and management navigation are
  implemented. A passing path covers tasting → recipe request → approved recipe
  link → approved price link → Pilot → owner publication decision → Menu Version
  draft request. Unfinished experiments have no kitchen/print projection.
- Pilot observations are keyed to an explicit cycle and the UI filters current
  evidence by that identity, closing the independent review's only LOW finding.
- Independent read-only review by `1:nntn` is APPROVED. Fresh focused verification
  passes `4 files / 74 tests`; full low-RAM verification passes `113 files / 1,541
  tests`; ESLint, forced TypeScript, Vite build and `git diff --check` pass.
- Pricing-to-Menu browser QA was reassigned to `1:nntn` and is now PASS at desktop
  `1440 × 900` and mobile `390 × 844`, including the internal-pricing leak check.
  Browser capture for this new R&D surface remains a separate follow-up; no heavy
  Mac preview server was opened for this slice.
