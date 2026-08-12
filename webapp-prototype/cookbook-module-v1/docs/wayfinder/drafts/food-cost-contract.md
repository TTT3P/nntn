## Question

What exact Food Cost calculation contract should NNTN approve for direct ingredients and recursive component recipes, including yield/waste, purchase-to-kitchen conversion, price effective dates, rounding, missing or stale inputs, selling price, Food Cost percentage and gross margin?

The answer must distinguish exact source facts from derived values, fail closed when conversion evidence is missing, and define examples whose expected results can become executable tests.

## Prerequisite

This question starts only after the NNTN Stock Connector and Purchase Pack contract is approved and indexed. It must consume separate purchase-unit label, net-content quantity/unit, dated price and conversion evidence. It must not calculate from ambiguous `qty_per_pack` or import `cost_per_unit_v1` as authoritative.

Golden examples must include:

- a 3.2 L liquid pack costed in `ml` without inventing grams;
- an egg tray costed per `ฟอง` without requiring grams;
- a kilogram dry-seasoning pack whose `ช้อนชา` recipe quantity remains blocked until ingredient-specific spoon-to-gram evidence exists.
