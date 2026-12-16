# Owner Feedback Knowledge Base — Pricing, Branch Assignment and Menu Print

**Date:** 2026-08-17
**Scope:** Validate four owner-observed product gaps against current source,
product contracts and external primary evidence before implementation.

## Executive decision

The owner feedback is directionally correct. It does not require changing the
existing identity model: recipes and Sales Items remain branch-agnostic; outlet
availability, channel route, Price Set and printed layout remain separate facts.

Implementation order:

1. ship chosen price endings `0`, `5` and `9` without weakening the calculated
   minimum-price floor;
2. retain the current Recipe Editor grid fix and verify it visually rather than
   adding another layout workaround;
3. design branch assignment plus branch/channel commercial configuration as a
   new layer;
4. design multiple print templates after branch configuration has a stable
   contract.

## 1. Recipe Editor conditional unit field

### Current evidence

`RecipeEditor.tsx` keeps the conditional `หน่วยอื่น` input inside the unit
column. `recipe-editor.css` aligns all ingredient columns from the top and the
existing regression pins the four-column definition. This is the correct repair:
the optional field may add height to one row without shifting the first control
in adjacent columns.

### Knowledge comparison

- W3C WCAG guidance requires controls to retain identifiable labels and content
  to reflow without unnecessary horizontal scrolling. It does not require every
  repeated row to have identical height. Sources:
  [Labels or Instructions](https://www.w3.org/WAI/WCAG21/Understanding/labels-or-instructions.html),
  [Reflow](https://www.w3.org/WAI/WCAG21/Understanding/reflow).
- Therefore the current nested unit column is preferable to inserting an empty
  fake field in every row. Remaining acceptance is visual: rows with standard
  and custom units must preserve common top alignment at desktop and stack to
  one column on mobile.

**Verdict:** source already contains the minimal fix; do not add another layout
abstraction. Keep a browser visual check in the acceptance queue.

## 2. Price rounding and chosen endings

### Distinct policies

- `round_up 5` means the next multiple of five and may end in `0` or `5`.
- chosen ending `5` means the next price whose last whole-baht digit is `5`.
- `round_up 10` and chosen ending `0` produce the same number for whole-baht
  prices, but retain different owner intent and should remain distinguishable in
  the policy/audit model.
- chosen ending `9` remains another explicit owner choice.

All policies round upward from the calculated minimum. None may lower a proposal
below an active cost, contribution or margin constraint.

### Knowledge comparison

Original research finds that 9-ending effects exist but vary by context and can
be small at final purchase, while large retail datasets also contain meaningful
0-ending prices. The system should expose endings as owner policies, not label
one ending as universally optimal:

- [Evaluating the ending-9 pricing strategy along the online shopping funnel](https://journals.sagepub.com/doi/10.1111/poms.14045)
- [More Than a Penny's Worth: Left-Digit Bias and Firm Pricing](https://academic.oup.com/restud/article/90/5/2612/6931812)
- [The Impact and Determinants of Nine-Ending Pricing in Grocery Retailing](https://doi.org/10.1016/j.jretai.2011.07.002)
- [Price endings: Magic and math](https://doi.org/10.1108/10610420610703702)

**Verdict:** generalize the current hard-coded `ending_9` into a chosen-ending
policy supporting `0 | 5 | 9`; retain exact and increment rounding.

## 3. Overhead and branch/channel configuration

### Current gap

The local pricing tracer supports fixed THB and percentage-of-sales commercial
adjustments. It does not yet represent a monthly overhead pool, allocation basis,
forecast volume, branch assignment or branch/channel-scoped Price Set.

### Knowledge comparison

- Apicbase keeps a shared library and links existing recipes/menus to outlets;
  assigning a menu makes its recipes available to that outlet rather than
  requiring branch-specific recipe copies. It also documents outlet-specific
  selling prices. Sources:
  [Linking Items to Outlets](https://support.apicbase.com/help/linking-ingredients-recipes-and-menus-to-outlets-in-apicbase),
  [Create a new recipe](https://support.apicbase.com/help/create-a-new-recipe).
- Oracle Simphony separates enterprise/property/revenue-center configuration and
  supports menu levels for different prices on one menu item. Source:
  [Oracle Simphony Essentials Configuration Guide](https://docs.oracle.com/en/industries/food-beverage/simphony/sslcg/F44995_08.pdf).
- Formal allocation systems distinguish fixed source amounts, source pools and
  allocation percentages rather than forcing all overhead into a sales rate.
  Source:
  [Oracle Project Costing — Cost Allocations](https://docs.oracle.com/en/cloud/saas/project-management/24b/oapjc/using-project-costing.pdf).

### Required NNTN boundary

- `BranchMenuAssignment`: branch selects existing Sales Items/Menu Version;
- `ChannelRoute`: identifies dine-in, POS or delivery platform route;
- `CommercialConfiguration`: dated branch/channel fees, taxes and adjustments;
- `OverheadScenario`: one of fixed THB/item, percentage of sales, or monthly pool
  allocated by an explicit forecast driver;
- `PriceSet`: consumes those projections but never rewrites Recipe Cost;
- historical effective dates remain immutable so current settings cannot rewrite
  prior profitability.

**Verdict:** the current 5% field is a valid example, not the final model. Build
this as a separate domain slice; do not add `branchId` to Recipe Master.

## 4. A4/A3, orientation and multi-column menu print

### Knowledge comparison

- CSS Paged Media defines A4/A3 and portrait/landscape through `@page size`.
  Source: [CSS Paged Media Module Level 3](https://www.w3.org/TR/css-page-3/).
- CSS Multi-column defines explicit `column-count`/`column-width`; CSS
  Fragmentation defines `break-inside: avoid` to keep one menu item together
  across pages or columns. Sources:
  [CSS Multi-column Layout](https://www.w3.org/TR/css-multicol-1/),
  [CSS Fragmentation Module](https://www.w3.org/TR/css-break-3/).
- Chrome supports `@page` but browser print support is not identical across all
  paged-media features, so each template needs rendered browser/PDF evidence.
  Source:
  [Chrome — Add content to print page margins](https://developer.chrome.com/blog/print-margins).
- The print tracer bundles Noto Sans Thai from the official Google Fonts
  repository under its included SIL Open Font License so Windows, macOS and CI
  do not silently substitute fonts with different Thai metrics. Source:
  [Google Fonts repository](https://github.com/google/fonts/tree/main/ofl/notosansthai).

### Required NNTN boundary

`MenuLayoutTemplate` is presentation configuration attached to an immutable Menu
Version output. It may select:

- paper size: A4 or A3;
- orientation: portrait or landscape;
- one or more columns;
- one full-page panel or multiple repeated panels per sheet;
- typography, spacing and item density within tested limits.

Changing a layout template must not change customer name, description, order or
approved price. Ten items fitting one page is an acceptance result, not a fixed
business invariant; Thai copy length and option prices determine actual density.

**Verdict:** implement as a separately testable template system, not conditional
CSS embedded directly in Menu Version content.

## Unresolved evidence

- Real per-branch fee contracts, tax handling and effective dates;
- the initial monthly overhead pools and allocation drivers;
- which branches share identical content and Price Sets;
- exact approved template matrix and minimum readable type size;
- physical-printer/PDF acceptance across the devices NNTN will actually use.

These are configuration inputs. They do not block the domain identities above
and must not be invented from the local evaluation fixture.
