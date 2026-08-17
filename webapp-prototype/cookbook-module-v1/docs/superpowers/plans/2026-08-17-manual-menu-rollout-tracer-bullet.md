# Manual Menu Rollout Tracer Bullet

**Status:** Local tracer complete, 2026-08-17
**Decision owner:** TINE
**Source contract:** `../specs/2026-08-16-sales-catalog-pricing-menu-rd-design.md`, section 11
**Product/UI contract:** `../../DESIGN.md` — Manual Menu Rollout

## Outcome

After a Menu Version is published, an owner or operator can see one explicit
manual task per selected branch/channel, enter the external listing SKU, and
confirm the task with an actor and timestamp. The workflow records local
evaluation evidence only; it never calls a platform API or claims that an
external system was updated automatically.

## In scope

- a pure manual-rollout domain tied to one immutable published snapshot;
- explicit branch and channel identity for every task;
- pending and completed task states with actor, timestamp, external SKU and an
  optional screenshot asset reference;
- stable named errors for invalid input, duplicate targets, authority,
  timestamps and repeated completion;
- a local-only owner checklist on the existing Menu Production page;
- automated domain and UI regression evidence.

## Out of scope

- Grab, FoodStory, LINE MAN or another external API call;
- real branch/channel identifiers, real external SKUs or production screenshots;
- managed/database persistence, provider binding, credentials or deployment;
- read-back verification from a platform API;
- Availability Override, Campaign and settlement import.

## Invariants

1. A rollout references one published Menu Version snapshot and cannot rewrite it.
2. Every task identifies one explicit branch/channel pair; duplicate pairs fail.
3. Missing branch, channel, external SKU, actor or canonical timestamp fails
   closed rather than becoming an empty/default fact.
4. Automation may prepare a rollout but cannot confirm an external task.
5. A completed task is immutable and cannot be completed twice.
6. Every accepted change appends actor and timestamp audit evidence.
7. Local evaluation targets are visibly labelled and never presented as real
   restaurant rollout state.

## Acceptance criteria

- creating a rollout clones its snapshot identity and target inputs;
- empty or duplicate targets fail with stable `MenuRolloutError` codes;
- owner and operator may complete a pending task with a non-empty external SKU;
- automation, non-monotonic time and repeated completion fail closed;
- completing one task does not mutate the previous rollout value or other tasks;
- the UI appears only after publication, shows progress and keeps every pending
  target visible;
- a blank SKU cannot enable confirmation;
- completion renders a non-colour-only status and retained confirmation facts;
- focused tests, full low-RAM tests, ESLint, TypeScript, build and diff-check pass.

## Delivery order

1. Write failing domain tests for identity, validation, authority, audit and
   immutability.
2. Implement the pure rollout domain only far enough to pass those tests.
3. Add a failing Menu Production UI test for post-publication rollout and blank
   SKU handling.
4. Add the local checklist using existing Cookbook patterns and tokens.
5. Run final gates and independent read-only review. Production integration
   remains behind CP6/CP7 and separate release authorization.

## Completion evidence

- the pure rollout domain rejects incomplete or duplicate targets, non-canonical
  or non-monotonic time, automated confirmation and repeated completion;
- the owner UI stays hidden until publication, requires a trimmed external SKU,
  retains confirmation facts and labels the checklist as unsaved local evidence;
- focused rollout/menu tests, the full low-RAM Vitest suite, repository ESLint,
  forced TypeScript, Vite production build and `git diff --check` pass;
- independent read-only review returned `APPROVED` across snapshot isolation,
  target identity, authority/audit, UI honesty, design quality and regression
  coverage;
- no database, managed provider, external channel, deployment or production
  data was accessed or changed.
