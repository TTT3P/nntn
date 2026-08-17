# Cookbook Static Preview Release Boundary

## Purpose

This lane proves the web framework without waiting for complete SOP, DOCX, handwriting, GLASS, Ingredient Master, or production database content.

```bash
npm ci
npm run build:preview
```

The output is `dist/` and is intended for a static host at `/nntn-cookbook/`.

## Preview contract

- Runtime is explicitly `fixture-demo`; missing or unknown runtime still fails closed.
- The browser reads only versioned fixture files bundled into the site.
- No Supabase, database, auth, secret, local vault, server middleware, or production provider is required.
- Recipe edit, ingredient replacement, and Food Cost routes are unavailable.
- Recipe library, recipe detail, Work, Print, branch/menu, measurement knowledge, and settings layouts remain reviewable where their fixture data permits.
- Incomplete or unresolved content stays visible as incomplete; Preview never invents values.

The Preview artifact is not a production release, shared multi-user system, authoritative recipe publication, or migration approval.

## Content can arrive later

Framework readiness and content readiness are independent gates. Owner-approved source data can be imported after the UI contract is stable. Unit normalization such as grams to tablespoons/teaspoons belongs to a later explicit Measurement Knowledge decision; origin quantities remain preserved.

## Production gate remains separate

Production still requires the managed owner transport, trusted identity binding, provider resources/secrets, signed kitchen access, three-document backup/restore rehearsal, staging security/concurrency/expiry evidence, actual-device print acceptance, and explicit deploy/cutover approval. No Preview result waives those gates.

## Low-RAM execution rule

Do not start Vite, Playwright, Chrome, Chromium, or OCR on the low-RAM Mac. Build verification may run locally as a bounded process. Any interactive server/browser verification runs on the designated Windows/remote QA machine and is stopped after evidence is captured.
