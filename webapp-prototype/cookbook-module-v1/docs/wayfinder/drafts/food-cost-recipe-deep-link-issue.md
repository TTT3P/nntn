# Issue draft — Adopt stable URLs across Cookbook workflows

Target: `TTT3P/nntn`
Project: `NNTN Cookbook — Ingredient & Food Cost` (#5)
Labels: `enhancement`, `wayfinder:task`
Published: [GitHub issue #35](https://github.com/TTT3P/nntn/issues/35)

## Parent

[Wayfinder: NNTN Cookbook Ingredient Master + Food Cost](https://github.com/TTT3P/nntn/issues/22)

## What to build

Adopt one app-wide Routing & Deep-Link Contract so every Cookbook resource or repeatable view has a stable URL. The contract covers durable resource identities, shareable URL state, Refresh, Back/Forward, not-found behavior, active navigation and the boundary between addressable state and transient UI.

Food Cost is the first implemented tracer bullet at `#/food-cost/:recipeId`. Print workspace state, Food Cost filters and the safe Ingredient Replacement pair are now implemented locally. Future Ingredient, Measurement Knowledge, Branch, Sales Item, Price Set and Menu Version slices must add their resource routes when their domain designs are approved. Do not create fake entity routes before real data exists.

## Acceptance criteria

- [ ] The canonical route registry and path-versus-query rules are documented and linked from the active design/roadmap.
- [ ] Directly opening a valid Food Cost recipe URL displays that recipe; selection, Refresh, Back and Forward follow the URL.
- [ ] Print workspace state can be reopened from a deterministic URL without changing Cookbook data or auto-printing.
- [ ] Food Cost search/filter state is shareable without adding a history entry for every keystroke.
- [ ] Unknown resource identities and invalid URL state fail closed with human-readable recovery.
- [ ] Future resource implementations cannot close without detail-route and browser-history tests.
- [ ] No Cookbook, Ingredient Master, Stock, Supabase or production data is written.
- [ ] Unit, router and actual-browser regression tests cover each completed route slice.

## Blocked by

None for the Food Cost and Print slices. Future entity routes are blocked by their approved entity designs.

## Durable specification

`webapp-prototype/cookbook-module-v1/docs/superpowers/specs/2026-08-13-app-wide-routing-deep-link-contract.md`
