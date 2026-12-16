# Cookbook Phase 1 Runbook

## Legacy SOP migration audit

The first audit is read-only. It compares an explicitly supplied legacy
Cookbook snapshot with an explicitly supplied V6 document by exact recipe
code. It never matches by display name and never writes either input.

```bash
npm run audit:sop-migration -- \
  --legacy <legacy-snapshot.json> \
  --v6 <current-v6.json> \
  --out <audit-report.json>
```

The report separates four method states:

1. legacy method exists and V6 is empty: migration candidate;
2. both sources have methods: manual comparison, never overwrite;
3. V6 method exists and legacy is empty: keep V6;
4. neither source has a method: owner/kitchen input remains required.

Duplicate or missing recipe codes fail closed. The report records SHA-256 for
both inputs so a review can be tied to exact bytes.

## Origin-first evidence boundary

The rendered 81-recipe snapshot remains a lossy UI audit only. The migration
baseline is now the immutable origin inventory plus a separate authenticated,
read-only raw PostgREST export. Data from either source is evidence presented
to the domain decision process; it does not define Recipe, Kitchen Quantity,
or conversion policy.

Authority order:

1. dated owner confirmation;
2. verified kitchen handwriting/scan;
3. owner-designated true-original DOCX;
4. compiled reference;
5. legacy web database baseline.

Legacy `qty_g`/`unit` values are retained as
`legacy_derived_untraced`. They are not recovered origin quantities. A label
such as `ชต.` may be proposed as `ช้อนโต๊ะ` without changing the physical
quantity. Grams↔spoons, mass↔volume, package/piece, and raw↔cooked conversion
requires approved evidence for the exact ingredient specification.

## 2026-08-14 read-only capture

Evidence directory (gitignored): `node_modules/.cache/phase1-evidence/`.

| Artifact | SHA-256 | Evidence |
|---|---|---|
| `origin-source-manifest.json` | `3b1193bbafe69ba6f673ef7f6b2e3714ddc9ca12be2fd5bef7e18a6acd688f70` | 134 source files: 31 origin candidates, 10 references, 93 frozen baselines |
| `origin-extraction.json` | `eb3d541b1469096f9f72293baf33907879ed1ab5d31ac772b2c24c71abc4309f` | 1,155 exact text blocks; 22 scan PDFs have no reliable text layer before relationship reconciliation |
| `origin-coverage.json` | `08384aaba798cde7109a15c4527063058140d7f7172001031e228ead58ebf6a5` | catalog 85: 82 found by explicit code, 3 not found; two V6-only identities separate |
| `legacy-cookbook-raw.json` | `32d981fde9325df0d4a3e76d0d64afab8411c90ab8a918e2e3397d7930a3cc03` | 112 recipes, 544 BOM rows, 158 ingredients, 36 SOP rows |
| `legacy-sop-migration-audit-raw.json` | `1b28cdd0ca4a45a0e8019467985d9b321a1f65ea25d83c69674e32441b1d96e9` | raw DB ↔ V6 exact-code SOP audit |
| `2026-08-14-source-identities.json` | `d5746c535041a6af0f335c227e325cad98ba3c702e97ea325626b898badd087a` | 66 owner-confirmed DOCX section identities; identity only, no quantity approval or mutation |
| `2026-08-15-origin-review-decisions.json` | `a6f4ae5979e2354fd0342677427fb95ec419171473877a15c46688bcbad8a60b` | 61 source-led owner decisions, including the final Recipe Master/menu-configuration taxonomy, Glass branch assignments, and RCP-064–066 promotions explicitly transferred to the Sales/Menu layer. All 87 identities remain covered; missing facts remain explicit; dry-run only |
| `structured-origin-evidence.owner-run8.json` | `006b3fba71af06396101c5d2f5c88d056a7849aafae448c06cfeeb19f7c1be2e` | 66 owner-assigned sections across 8 DOCX sources; zero owner DOCX sources remain identity-unassigned |
| `compiled-legacy-quantity-comparison.owner-run5.json` | `600271f55b7f67bddeecb72f6962913c17ed6c1af6eafa3faf75f7bfa3484338` | exact recipe-code + line-number comparison; 484 exact, 1 stored difference, 2 origin-only, 11 DB-only |
| `cookbook-reconciliation.owner-run7.json` | `54da399de2098854594c444ac366fa36c117c0d429687c26a8a6fdbaca24b628` | origin-first review queue with exact origin-manifest lineage for safe OCR reuse |
| `origin-to-v6-dry-run.owner-run7.json` | `37d22a635c94aa37507078ed982565a84adad09736366fc7746fc053efe36bd5` | zero applied changes; current V6 source bytes unchanged at `96775abb...1695` |
| `owner-decisions-to-v6-dry-run.owner-run13.json` | `8a0b9b7fc42d03803b8a1829256a7674fdb2b8dcdb4c19a48c828242319fb0e8` | historical local proposal for 360 confirmed edits across 27 recipes. **Do not promote its RCP-022/RCP-022-M shape:** the owner subsequently confirmed that picanha origin and 100/200-gram size are Sales Item/Recipe Configuration choices sharing one kitchen SOP, not separate Recipe Masters. Its structured doneness-table rendering remains valid evidence. Current V6 source bytes, database, publication, and deployment remain untouched |
| `owner-decisions-to-v6-dry-run.owner-run14.json` | `00b1eb89b72354ce187f6dd38d8bcd35dee6ebd392d8da0985cd1d2b7454f5b1` | historical local proposal before the complete noodle-component DOCX methods were accepted; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run15.json` | `edfa7fe13c43f2fa6e710090f45349ffc93f4bdd29ccc9672c8672ef210409f4` | historical local proposal before RCP-020 batch confirmation; retained for audit |
| `owner-decisions-to-v6-dry-run.owner-run16.json` | `f6d9c06e412ec617e64783d739cf7ab680707d7e54408260b2881f5a96694a32` | historical local proposal before RCP-021 service-seasoning confirmation; retained for audit |
| `owner-decisions-to-v6-dry-run.owner-run17.json` | `24eb6eed05923ea5757cd5254dfc460f66a2b558d594cbe8444963c522e88c8e` | historical local proposal before the owner explicitly preserved the `หอมอินเดีย 10 g` identity; retained for audit |
| `owner-decisions-to-v6-dry-run.owner-run18.json` | `d9e3515dc4820e4f8a5617a45cb40cd4d9db74db0c5bd9669e061e6b38a7ef91` | historical local proposal before the RCP-021 dine-in/delivery handling confirmation; retained for audit |
| `owner-decisions-to-v6-dry-run.owner-run19.json` | `0e0a739ac7e6be1ddb7297880bc90e38086f614af4dcef66114b0646aa076f29` | historical local proposal before the dumpling system was fully owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run20.json` | `fd89be00fed4f2fd8ad1aab48cd90bded800eb77605b68286a84be57a1d51678` | historical local proposal before RCP-025 was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run21.json` | `38946aa072452df9753b878f97c84d0e9a17c59ca78304db157a7b64c6a6b9b2` | historical local proposal before RCP-024A was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run22.json` | `de163d96e8b23115d62f739bf819defc506b32ac10014dee1d6c7a251269b832` | historical local proposal before RCP-030 was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run23.json` | `2321943ece805518836683f916dd32c3c11a7680ed823110e3e84721f9acaa01` | historical local proposal before RCP-031 was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run24.json` | `c297771b6f2e97e59eecca5a3bc0979f2660a7ded303a4e8051f6051a3aada76` | historical local proposal before RCP-032 was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run25.json` | `877972ef406a90b61fc050488370f0370b329c89b278f87f57a694a69e09eea4` | historical local proposal before RCP-033 was owner-confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run26.json` | `eb4e633552006d8df949f0e570849de01f5d3e6e2e20cb3833f9860ca01a0176` | historical local proposal before the RCP-034 separate-braise relationship was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run27.json` | `2b774cc6fcba8bb593efe532d5423940da63852ca969ac04a479b2dc3b181296` | historical local proposal before the flexible-batch, broth-to-cover, and approximately 45-minute RCP-034 rules were confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run28.json` | `a55b458ef1f308d547212e869fcc7f0d58b2280b2c48b1cb908a85836b345597` | historical local proposal before RCP-037 water restoration; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run29.json` | `32e58a5ed11a77caf942be392a60801770a147192d416560037fe53828b55f9a` | historical local proposal before RCP-038 water and chili identities were confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run30.json` | `dd2fd68c4c05fc0680bc8a75fdcabfca35d2a488c690efb2dac17073b86856c7` | historical local proposal before RCP-040 coconut-milk measurement and soybean-oil identity were confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run31.json` | `d519aafac9121425a40f809edabcc1a837d2bd1b11ada75781358e63e070aab3` | historical local proposal before the RCP-041 sellable-set composition was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run32.json` | `c6c4ef9ed46cf9b03f532eb415cdefc45690aa82b79fa99187dfe66d9eb9e268` | historical local proposal before the RCP-043 per-bowl composition was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run33.json` | `51198e31577595efcbb3588c2cca7538a89741127acc31f62919d44de9cb6e2d` | historical local proposal before the RCP-044–RCP-047 size-choice configuration policy was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run34.json` | `7826c9abfd28c78c54d8ddedc1f7b0d550f78980dcada95122378ec6bb967f16` | historical local proposal before the RCP-048 no-noodle configuration policy was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run35.json` | `8abc71c315297a63f3def2c373dce192d3f7d67948a96855fe5ca54c9111e23a` | historical local proposal before RCP-049 was confirmed as the shared egg-fried-rice procedure owner; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run36.json` | `d2cf559f849b479bc03a5762afdbf485b88d229deefe0ab4a47377fd674a74f9` | historical local proposal before the RCP-051 gyudon-plus-onsen-egg configuration policy was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run37.json` | `5838da3672ff1babca9a4963e8d93d7ea35de1ac3e19d44ed30b78353c7a3b6e` | historical local proposal before the RCP-052–RCP-054 side-dish configuration policy was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run38.json` | `7b14a7c82181f0b054e0b8dee3f2808631e6860534060cf2c3fd72cc9a376964` | historical local proposal before RCP-056 pan-frying and unmeasured oil were confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run39.json` | `5e0bac2d3dd94d2d2bbad2d8b460f389d8ae2c474e4ec1496b28c0fc3ed2ebef` | historical local proposal before the RCP-057 four-skewer portion was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run40.json` | `9f32abf31257cf5fb565b8c05439fab0d5dc64f0b963520598a555eb3461ba58` | historical local proposal before the RCP-057 scoring, gas-grill, and separate-dip method was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run41.json` | `6e1af8f2a39ae38a9866f00c56a0faf3f058c81ca3d3c05bbcb5e6b76765a04a` | historical local proposal before RCP-057's separate dip was identified as the existing RCP-024A น้ำจิ้มเกี๊ยว component; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run42.json` | `4f0282027b3d8586b7f621da9a7f25afe17a17e6c4a455504b9b734ab1e8af3f` | historical local proposal before the current RCP-059 omelet formula and method were confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run43.json` | `b9c4e399f0fdb395197de1d5794565018b9f5611254925fb17f14b511d679a43` | historical local proposal before the owner confirmed that no current egg recipe uses salt; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run44.json` | `6f8295b968deabe6eb36fab874472dc86dd23e15684808c9b361a116e673d321` | historical local proposal before the owner confirmed RCP-060/RCP-061 as one shared fried-egg procedure with doneness configuration; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run45.json` | `1c313a5f4d304140a1586425249e48bf32e8428e0ef4cacdbc1f69f9fe030016` | historical local proposal before the current RCP-062 ingredient formula was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run46.json` | `a34d6c7967b438882c1d4c269b4076b41a9eadaab359911aee9cd5f32d6fad57` | historical local proposal before the RCP-062 yolk-only, covered, 30-minute pickling method was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run47.json` | `87c362d3b2a9ca20b5dd6480a0e6ee751ed28dc5aab1e4bf61378fef9620deaf` | historical local proposal before the RCP-063 Seagull egg-cooker process was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run48.json` | `e18170b178fa3aca304f3077ad5fa1b568355541b757fba6ff9849c25d07194a` | historical local proposal before RCP-064–RCP-066 were explicitly classified as promotion entries to skip from Cookbook recipe migration; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run49.json` | `59e053703332f2b06cda224f348bc6aae2c4770109cf767aece00192c7bd7537` | historical local proposal before RCP-068 was confirmed as a 200 g cooked-rice Sales/Menu Configuration; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run50.json` | `b629dbd2187798f0392ec37588e7107ed359b4cd37d1c8b86115c9ab2ade74b3` | historical local proposal before the current SRCP-002 nine-line ingredient formula was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run51.json` | `4c5b2760415788d9aaf6096443c138901daeec37805c0da58fb9b9e7f0f2b1e4` | historical local proposal before the SRCP-002 low-heat simmer method was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run52.json` | `098ac64f87c68d7538cc399d1237ad65b1874a93e0f0e1b69ffaf1687fa60767` | historical local proposal before the detailed SRCP-002 simmer endpoint and 2–3 minute finish were accepted; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run53.json` | `3d3119bd63ef0eced5defe93b92b169f86d2b03fd21b4d07874d27bf1280f2a1` | historical local proposal before the SRCP-017 soup-integration relationship was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run54.json` | `4941773881a2afabb86c3aa353973eb59d2c56d322a73e8d85ac51861e39d617` | historical local proposal before the SRCP-018 mixing and storage method was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run55.json` | `7d07ce2344db10da74320e0cb15c0fdc9efe6806ce578d84012135f6175bfad8` | historical local proposal before the SRCP-007 fried-garlic-oil co-product relationship was confirmed; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run56.json` | `798bd7c05995c1547461f59f176520c13b9d5fafb9b3907e176ed6ef2ee6aa60` | historical local proposal before the RCP-007 and SRCP-008 retirement/supersession cleanup; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run57.json` | `d3d2aca32cc5a3d486d7b95bf51d1bc29901f80ba277c59bbd97a5ff26b9a687` | historical local proposal before the final SRCP-014/SRCP-015 decision-code coverage and explicit RCP-058 deferred-recipe marker; retained only for audit |
| `owner-decisions-to-v6-dry-run.owner-run58.json` | `5dd562b0b7411ed8810f564130dbc6209b04225c3d479b9c0b769e0cdd3405c4` | historical deterministic local proposal: 557 confirmed edits, 87/87 recipe identities covered by owner decisions, zero unresolved requests, and zero unmapped decisions. Current V6 source bytes, database, publication, and deployment remained untouched |
| `owner-decisions-to-v6-dry-run.owner-run59.json` | `e44f3556dc07e51aef867269678f8cdeac2bf2dd9477bc4e150ab20f470c41e5` | historical deterministic proposal after the exact Japanese-rice wording/storage update; 557 edits, zero unresolved/unmapped, and no real V6/database mutation |
| `owner-v6-acceptance.owner-run1.json` | `716bb5cc59b7e20ff25b1f5bc644e557ca8c12d22121148a8972acb33c64ba49` | accepted local candidate manifest: 87 recipes, 349 ingredient lines, 85 active, 84 accepted candidates, RCP-058 explicitly deferred, and RCP-007/SRCP-008 retained as inactive lineage. Per-recipe ingredient counts let the generic readiness framework detect silent line loss without hardcoding restaurant data |
| `cookbook-v6-candidate.owner-run1.json` | `53e36ad7d015ae4c1a5359845b0922aeebfa9778b5dc81f26cf0cd26d38d0ac9` | canonical candidate V6 bytes generated from owner-run58; evidence-cache only and not installed over the real V6 source |
| `phase1-readiness.owner-run1.json` | `49dd06fab069e65ab899e042d5c9bfcd97e2002e3380c399ff80cb2e03ff2e17` | expected non-zero read-only result against the isolated candidate: identity/counts match, 0 unresolved ingredient decisions, 0 missing provenance, 10 unresolved blockers, 30 missing methods, 65 missing yields, and 68 accepted recipes not ready. Exit `1`; no document mutation |
| `owner-v6-candidate-rehearsal.owner-run1.json` | `596ac39269d04d8505d94f78ae0608b0b6d76b219014b16a4a176b5af8150203` | isolated temporary-filesystem rehearsal: candidate import/export byte-identical at `53e36ad...d0ac9`, rollback restored base SHA `96775abb...1695`, and the temporary store was removed |
| `owner-v6-acceptance.owner-run2.json` | `16e3d284dc28f8123159bef8e99a64e5ca6362cb140142ebb54d30a464e553b1` | historical accepted manifest for owner-run59: 87 recipes, 349 lines, 84 accepted, one deferred, two retired |
| `cookbook-v6-candidate.owner-run2.json` | `ad59623d76c1ddbcecacc1be21f64342105aad713e531708d353abcb4bd59be8` | historical canonical candidate with the exact Japanese-rice update; evidence-cache only |
| `phase1-readiness.owner-run2.json` | `d57aaeb59e107760b033b2595be9de0d21191f4990288c7562fa88ecf7af1683` | identity/counts remain exact; readiness stays 10 blockers, 30 missing methods, 65 missing yields, 68 not-ready because the prior candidate already contained the formula/method and only wording/storage was corrected |
| `owner-v6-candidate-rehearsal.owner-run2.json` | `82601599fc5b934b430e037a21311dde5ef699c3f7e29f80ea71f009089c22f4` | isolated import/export byte-identical at `ad59623d...9be8`; rollback restored real-base SHA `96775abb...1695`; no real source write |
| `owner-decisions-to-v6-dry-run.owner-run60.json` | `972c5546ab7cfeee1cf644144d657ca93c5a1a94f6ecfad941f5072d147150b9` | historical deterministic proposal after owner-confirmed SRCP-004/005/006 formulas: 571 edits, zero unresolved/unmapped, and no real V6/database mutation |
| `owner-v6-acceptance.owner-run3.json` | `6287c197888023fd834b8b7bc3415bd6251c4f013130bbdbef26e29ea7b703ea` | historical accepted manifest for owner-run60: 87 recipes, 362 lines, 84 accepted, one deferred, two retired |
| `cookbook-v6-candidate.owner-run3.json` | `611b75cad0c35e147d51c342e9236ea108f08c50b42d4e464946631b4cf59996` | historical canonical candidate with exact SRCP-004/005/006 BOMs and the SRCP-005/SRCP-007 co-product boundary; evidence-cache only |
| `phase1-readiness.owner-run3.json` | `2556b59117f7de0e4a167ae96d54e2cad4a6b99ad96cc7d1160135f479f5e28f` | identity/counts match at 87 recipes and 362 lines; 10 blockers, 30 missing methods, 65 missing yields, and 68 not-ready remain |
| `owner-v6-candidate-rehearsal.owner-run3.json` | `0ce604d82cc434343ceb6e6bc57dde2c7bb215765dc7072869a6d7cee5a8248c` | isolated import/export byte-identical at `611b75ca...9996`; rollback restored real-base SHA `96775abb...1695`; no real source write |
| `owner-decisions-to-v6-dry-run.owner-run63.json` | `8b567ec440d7984f1fa8d7556a027c104f360c14598bca301e2ea4c09709a962` | historical deterministic proposal before blocker resolution kind became explicit; 577 edits, zero unresolved/unmapped decisions, and no real V6/database mutation |
| `owner-v6-acceptance.owner-run6.json` | `3bd444ce59ec221d839ab10715caabebe6a2c7480da124b154c906d07c054753` | historical accepted manifest for owner-run63: 87 recipes, 362 lines, 84 accepted, one deferred, two retired |
| `cookbook-v6-candidate.owner-run6.json` | `d444d9abc6c0e614c28b1ad80563d58456cc6eacc7b28e67ce80651728e2e312` | historical candidate before the fail-open missing-method readiness correction; evidence-cache only |
| `phase1-readiness.owner-run6.json` | `26e2eb888422264209c6edd5a3ff524d85756ba5443de8412044d1ed14a89a31` | historical queue before typed blocker resolution kinds; counts were 6 blockers, 30 missing methods, 64 missing yields, and 66 not-ready recipes |
| `owner-v6-candidate-rehearsal.owner-run6.json` | `eca6d70fe4a24065a90a81a707c0cb968fca1d2482ec82367546c549cf741da1` | historical isolated import/export rehearsal for owner-run6; no real source write |
| `owner-decisions-to-v6-dry-run.owner-run64.json` | `fbe25365c54201d555097850de6df8285d698982ec40b56e4ec9480da4577fcb` | historical deterministic proposal before typed Recipe Master/menu-configuration backfill: 577 edits, zero unresolved/unmapped decisions, and no real V6/database mutation |
| `owner-v6-acceptance.owner-run7.json` | `dd17348290ee589f57f111561bb1def45dde0bd4ff1e6547268834acaa7749f9` | historical manifest before Glass records were explicitly deferred to the Sales/Menu layer: 87 recipes, 362 lines, 84 accepted, one deferred, two retired |
| `cookbook-v6-candidate.owner-run7.json` | `75ae17c1e090bab90f2245dceeb84f84e29532623e9ae45684a1aecc8feec7ef` | historical canonical candidate before typed role/config backfill; evidence-cache only |
| `phase1-readiness.owner-run7.json` | `87905ab26e5dcad696318e81b57c38031b1a2898770e451d24f3a9bdf9805e7f` | historical pre-backfill queue: 6 blockers, 30 missing methods, 64 missing yields, 0 configuration issues, and 66 not-ready recipes |
| `owner-v6-candidate-rehearsal.owner-run7.json` | `bd3158c2fc760e5c6b3aeb9a5b6621531fe5f6ca2eef246fa1ac451514e4e234` | historical isolated rehearsal before typed role/config backfill; no real source write |
| `owner-decisions-to-v6-dry-run.owner-run66.json` | `1fb85ee3d906b227f2e536a9708fe6e004b2405ff6eff2f75e4500314936b5f4` | current deterministic proposal: 664 edits, zero unresolved/unmapped decisions, 68 Recipe Masters and 19 typed menu configurations, with no real V6/database mutation |
| `owner-v6-acceptance.owner-run9.json` | `4855b7921c542bec3a18dae5b576e186d86176a520f3644c7b9f428791acff6e` | current manifest: 87 recipes, 362 lines, 77 accepted, eight explicitly deferred (RCP-058, four Glass records, and RCP-064–066 promotions), and two retired |
| `cookbook-v6-candidate.owner-run9.json` | `7b0d79815ea9098bdec0adce2e5100879b0d317a94b553348551fe3eaf4c7f07` | current canonical candidate with additive typed roles/configurations and no branch or promotion authoring inside Cookbook; evidence-cache only |
| `phase1-readiness.owner-run9.json` | `635e0663d0c609d667eeee55c051acf70eceb4adacbfc435e08afb4884f09a1d` | current fail-closed audit queue: 6 blockers, 11 missing methods, 45 missing yields, 11 named configuration issues, and 58 not-ready recipes |
| `owner-v6-candidate-rehearsal.owner-run9.json` | `8eee374150fbfea3316d8c81c9b69dc289cc53e003641fac29c53a2644f797e1` | isolated import/export byte-identical at `7b0d7981...7f07`; rollback restored real-base SHA `96775abb...1695`; no real source write |
| `cookbook-artifact-tool-rehearsal.owner-run1.json` | `2d394833549812964d2745e871c9d67d2df25aba347bda8433c2cb7e5bfe293f` | synthetic five-artifact seed/export/restore rehearsal only: set A `cfc6db36...fc31e`, changed-current set B `6441a6c5...a392`, and exact rollback/export returned set A. No real V5, V6, Ingredient Master, Revision Ledger, provider, or database was used |
| `scan-ocr-candidates.json` | `c8a676f64335539528ec83e4a23a438c3b4e7a97d011387fbe19740220ed25e0` | Thai+English OCR drafts for all 21 untranscribed scan sources: 23/23 pages non-empty; every page remains `needs_review` |
| `origin-owner-review-pack.owner-run5.json` | `9d72605ca923fb61f57f0f2d0808e66840a1118ad76ba61a85f3bbce7f6f9e06` | all 952 unresolved entries grouped into 85 recipe cards plus 38 global source cards; OCR reused only after manifest/source identity checks |

The 23 scan pages were subsequently opened one at a time using direct
embedded-image extraction and compared visually with the OCR drafts. The
durable correction/ambiguity ledger is
[`handoffs/2026-08-14-origin-scan-visual-review.md`](handoffs/2026-08-14-origin-scan-visual-review.md).
That review found three owner decision groups and does not change the OCR
artifact, approve a page, or mutate V6. The owner resolved all three groups on
2026-08-14; the ledger records the selected values while retaining the losing
page/value evidence.

The eight owner DOCX files were then segmented into owner-confirmed
source-section identities without accepting name-only matches. The decision
ledger is
[`handoffs/2026-08-14-origin-source-identity-review.md`](handoffs/2026-08-14-origin-source-identity-review.md).
The 66 machine-readable decisions pin each source SHA and exact boundary;
source or locator drift fails closed. No owner DOCX identity remains unassigned.
The owner confirmed the dated V3 spice block as the updated `RCP-007B [70g]`
formula; the older DOCX ingredient quantities remain lineage-only, but the owner
confirmed on 2026-08-16 that its preparation method applies to the V3 formula.
V3 is not scaled into `RCP-007 [20g]`. The owner also confirmed on 2026-08-15 that garlic frying is
one Preparation Run producing two Co-products: `SRCP-005` fried garlic and
`SRCP-007` garlic oil. Inputs must not be duplicated as two independent
production batches.

The subsequent owner review decisions are stored separately at
`src/migration/cookbookOrigin/owner-decisions/2026-08-15-origin-review-decisions.json`.
The artifact is source-led rather than shaped as V6 edits, validates duplicate
decision ids and fail-closed policy, and grants no V6 mutation, database write,
publication, or deployment authority. It is an input to the decision-to-V6
compiler for deterministic local proposals, not permission to apply changes.

Every inventory, extraction, raw export, reconciliation, and dry-run artifact
was produced twice and compared byte-for-byte. The two raw database reads were
identical during the export window. No mutation method or request body is
implemented by the exporter.

### Raw versus rendered parity

All 112 raw recipe rows are accounted for before display filtering:

- 81 rendered;
- 16 packaging recipes excluded by `PKG-%`;
- 11 inactive/deprecated rows;
- 3 set/deal rows;
- 1 active row with `category = null`, excluded by PostgREST `neq` semantics.

The 81 rendered identities exactly equal the previous browser snapshot. The
raw SOP audit covers all 112 database recipes and matches 85 coded V6 recipes:
25 legacy-method candidates, 9 manual comparisons, 2 V6-only methods, and 49
missing in both. The remaining V6 identities without codes stay a separate
two-item review denominator.

## Reproduction commands

Credentials are environment-only and must never be passed as arguments or
written into evidence files. `sop_steps` requires an authenticated user JWT in
addition to the public anon API key because of RLS.

```bash
SUPABASE_URL=... \
SUPABASE_ANON_KEY=... \
SUPABASE_ACCESS_TOKEN=... \
npm run export:legacy-cookbook -- \
  --output node_modules/.cache/phase1-evidence/legacy-cookbook-raw.json

npm run audit:sop-migration -- \
  --legacy node_modules/.cache/phase1-evidence/legacy-cookbook-raw.json \
  --v6 <current-v6.json> \
  --out node_modules/.cache/phase1-evidence/legacy-sop-migration-audit-raw.json

npm run structure:origins -- \
  --manifest node_modules/.cache/phase1-evidence/origin-source-manifest.json \
  --extraction node_modules/.cache/phase1-evidence/origin-extraction.json \
  --coverage node_modules/.cache/phase1-evidence/origin-coverage.json \
  --owner-decisions src/migration/cookbookOrigin/owner-decisions/2026-08-14-source-identities.json \
  --output node_modules/.cache/phase1-evidence/structured-origin-evidence.owner-run8.json

npm run compare:origin-legacy-quantities -- \
  --structured-origin node_modules/.cache/phase1-evidence/structured-origin-evidence.owner-run8.json \
  --legacy node_modules/.cache/phase1-evidence/legacy-cookbook-raw.json \
  --output node_modules/.cache/phase1-evidence/compiled-legacy-quantity-comparison.owner-run5.json

npm run build:origin-reconciliation -- \
  --catalog src/data/catalog/recipe-catalog-85.json \
  --coverage node_modules/.cache/phase1-evidence/origin-coverage.json \
  --extraction node_modules/.cache/phase1-evidence/origin-extraction.json \
  --structured-origin node_modules/.cache/phase1-evidence/structured-origin-evidence.owner-run8.json \
  --quantity-comparison node_modules/.cache/phase1-evidence/compiled-legacy-quantity-comparison.owner-run5.json \
  --legacy node_modules/.cache/phase1-evidence/legacy-cookbook-raw.json \
  --audit node_modules/.cache/phase1-evidence/legacy-sop-migration-audit-raw.json \
  --output node_modules/.cache/phase1-evidence/cookbook-reconciliation.owner-run7.json

npm run propose:origin-to-v6 -- \
  --v6 <current-v6.json> \
  --reconciliation node_modules/.cache/phase1-evidence/cookbook-reconciliation.owner-run7.json \
  --output node_modules/.cache/phase1-evidence/origin-to-v6-dry-run.owner-run7.json

npm run propose:owner-decisions-to-v6 -- \
  --base-dry-run node_modules/.cache/phase1-evidence/origin-to-v6-dry-run.owner-run8.json \
  --owner-decisions src/migration/cookbookOrigin/owner-decisions/2026-08-15-origin-review-decisions.json \
  --output node_modules/.cache/phase1-evidence/owner-decisions-to-v6-dry-run.owner-run66.json

npm run build:owner-v6-acceptance -- \
  --dry-run node_modules/.cache/phase1-evidence/owner-decisions-to-v6-dry-run.owner-run66.json \
  --owner-decisions src/migration/cookbookOrigin/owner-decisions/2026-08-15-origin-review-decisions.json \
  --manifest-output node_modules/.cache/phase1-evidence/owner-v6-acceptance.owner-run9.json \
  --candidate-output node_modules/.cache/phase1-evidence/cookbook-v6-candidate.owner-run9.json

npm run rehearse:owner-v6-candidate -- \
  --base-dry-run node_modules/.cache/phase1-evidence/origin-to-v6-dry-run.owner-run8.json \
  --candidate node_modules/.cache/phase1-evidence/cookbook-v6-candidate.owner-run9.json \
  --output node_modules/.cache/phase1-evidence/owner-v6-candidate-rehearsal.owner-run9.json

npm run check:phase1-readiness -- \
  --input node_modules/.cache/phase1-evidence/cookbook-v6-candidate.owner-run9.json \
  --manifest node_modules/.cache/phase1-evidence/owner-v6-acceptance.owner-run9.json \
  --output node_modules/.cache/phase1-evidence/phase1-readiness.owner-run9.json

npm run ocr:origins -- \
  --root <CookBook-origin-root> \
  --manifest node_modules/.cache/phase1-evidence/origin-source-manifest.json \
  --structured-origin node_modules/.cache/phase1-evidence/structured-origin-evidence.json \
  --pdftoppm /opt/homebrew/bin/pdftoppm \
  --tesseract /opt/homebrew/bin/tesseract \
  --tessdata node_modules/.cache/phase1-evidence/tessdata \
  --output node_modules/.cache/phase1-evidence/scan-ocr-candidates.json

npm run build:origin-review-pack -- \
  --reconciliation node_modules/.cache/phase1-evidence/cookbook-reconciliation.owner-run7.json \
  --dry-run node_modules/.cache/phase1-evidence/origin-to-v6-dry-run.owner-run7.json \
  --ocr-candidates node_modules/.cache/phase1-evidence/scan-ocr-candidates.json \
  --output node_modules/.cache/phase1-evidence/origin-owner-review-pack.owner-run5.json
```

## Exact artifact transfer and no-dual-write procedure

The Task 8 tools operate on exactly five explicitly named artifacts: frozen V4,
accepted V5, current V6, Ingredient Master, and Recipe Revision Ledger. They
have no vault defaults. Every source path and expected SHA-256 is mandatory;
all five inputs are read, hashed, and validated before the first write. Frozen
V4/V5 bytes can be created once or left unchanged but cannot be replaced.
Restore can replace only the three current documents and requires the exact
set confirmation `RESTORE:<target>:<set-sha>`.

The current CLI uses a directory-backed isolated store. `--target-environment`
is an audited label, not a Vercel binding. These commands therefore prove the
transfer contract only; they do **not** create or mutate staging/production
resources. Do not point them at the real accepted V5/current V6/Ingredient
Master/Revision Ledger until TINE separately authorizes a migration rehearsal.

```bash
# Test the fail-closed contract and the isolated full-cycle rehearsal.
npm run test:cookbook-artifacts

# Isolated seed. Fill every placeholder explicitly; no path is inferred.
npm run import:cookbook-artifacts -- \
  --target-environment isolated-rehearsal \
  --store-root <isolated-store-directory> \
  --receipt-output <seed-receipt.json> \
  --mode seed \
  --frozen-v4-path <frozen-v4.json> \
  --frozen-v4-sha256 <sha256> \
  --accepted-v5-path <accepted-v5.json> \
  --accepted-v5-sha256 <sha256> \
  --current-v6-path <current-v6.json> \
  --current-v6-sha256 <sha256> \
  --ingredient-master-path <ingredient-master.json> \
  --ingredient-master-sha256 <sha256> \
  --recipe-revisions-path <recipe-revisions.json> \
  --recipe-revisions-sha256 <sha256>

# Export and immediately compare every artifact SHA with the seed receipt.
npm run export:cookbook-artifacts -- \
  --target-environment isolated-rehearsal \
  --store-root <isolated-store-directory> \
  --output-root <verified-export-directory> \
  --receipt-output <export-receipt.json>

# Restore a previously exported exact set. Use that set's five explicit paths
# and hashes plus its set SHA; the three current documents use CAS writes.
npm run import:cookbook-artifacts -- \
  --target-environment isolated-rehearsal \
  --store-root <isolated-store-directory> \
  --receipt-output <restore-receipt.json> \
  --mode restore \
  --restore-confirmation RESTORE:isolated-rehearsal:<set-sha> \
  --frozen-v4-path <backup/frozen-v4.json> \
  --frozen-v4-sha256 <sha256> \
  --accepted-v5-path <backup/accepted-v5.json> \
  --accepted-v5-sha256 <sha256> \
  --current-v6-path <backup/current-v6.json> \
  --current-v6-sha256 <sha256> \
  --ingredient-master-path <backup/ingredient-master.json> \
  --ingredient-master-sha256 <sha256> \
  --recipe-revisions-path <backup/recipe-revisions.json> \
  --recipe-revisions-sha256 <sha256>
```

When a real managed adapter is separately approved, the cutover sequence is:

1. freeze Cookbook editing and identify the single authoritative writer;
2. export accepted V5 plus the exact current V6/Ingredient Master/Revision set;
3. verify every source SHA and import the isolated staging target;
4. immediately export staging and compare all five hashes byte-for-byte;
5. create set B, restore set A, and verify the exact three-current-document
   rollback while both frozen baseline hashes remain unchanged;
6. obtain explicit deployment/cutover approval;
7. stop the old writer before enabling the managed writer;
8. verify one controlled write/read/export cycle and its revision receipts;
9. only then retire the local write path and reopen editing.

Any mismatch, stale CAS, incomplete receipt, provider outage, or failed restore
stops the cutover. Keep or return to the previous single writer; never operate
the local and managed writers concurrently. Production additionally requires
the exact flag `--production-confirmation PRODUCTION:<target>` and still needs
separate human approval.

### Browser-gate portability note — 2026-08-17

The authoritative Linux CI gate is green (`100 passed / 2 skipped`). A later
CROO Windows slice reported only `print-layout` sheet 4 with 23 px vertical
overflow. The source does not bundle `Noto Sans Thai`; Windows fell back to
`Leelawadee UI`, whose metrics invalidate the harness's zero-tolerance
`scrollHeight === clientHeight` comparison for that environment. A font-order
probe passed without a product layout change. This is recorded as
environment-specific evidence, not a Cookbook defect, and no layout source was
changed. Optional backlog: bundle Noto Sans Thai with `@font-face` when
cross-machine deterministic PDF typography becomes a required gate.

## Current gate: isolated rehearsal complete; NO-GO for managed staging or production

### Local-server constraint

Do not start a local Vite/browser server on this Mac by default. Before any
browser gate that requires a server, consult CROO or Riddler through MAW for
the approved Windows/SSH execution path, confirm the exact process owner and
port, and retain an explicit stop/cleanup command. The gate must run in small
sequential slices to respect the operator's low-RAM constraint; OCR and a local
server must not run concurrently.

The migration workflow intentionally applies **zero real-store writes** and preserves the current
V6 source SHA. The current owner proposal contains 577 approved dry-run edits,
but `v6SourceBytesChanged` remains false because the proposal is written only to
the evidence cache. Origin text is now structured for 82 recipes. Owner-confirmed DOCX
boundaries add 66 source records, 384 raw quantity candidates, and 284 method
candidates without approving them. Together with the latest compiled baseline,
the review queue exposes 858 quantity and 424 method candidates plus 76
handwriting amendment lines. The 952-entry owner review pack is the immutable
pre-decision queue and therefore deliberately still shows every original open
entry; it must not be quoted as the current residual count after the 59 owner
decisions. Entries remain visible rather than being filled with web values. No owner DOCX source remains
identity-unassigned; 16 unit/amendment rows remain recipe/specification
unassigned, 21 scan PDFs still require transcript acceptance, and three catalog
recipes have no explicit-code origin match. All 23 pages across those 21 scan
sources now have Thai+English OCR candidate text attached to the review pack;
OCR spelling and quantities still require page-level review and are never
accepted automatically. The separate 23-page kitchen handwriting scan is no
longer misclassified as untranscribed: its explicit `transcription_of`
relationship to the reviewed-round-2 Markdown transcript is retained as one
separate page-level review item.

For review ergonomics, the owner pack groups those 952 entries without
discarding any into 85 recipe decision cards and 38 global source decision
cards. Every card remains `pending_owner_review`; exact quantity agreement is
only a batch-review signal and never an automatic approval. The pack highlights
the one stored-value conflict and preserves the 2 origin-only plus 11
database-only line records as separate evidence.

The compiled V3 baseline and current raw database agree exactly on 484 of 487
parsed lines. One stored value changed, two printed lines no longer exist, and
11 database rows are newer/unmatched. This comparison is historical lineage,
not proof that the compiled value is the original kitchen quantity.

GO requires all of the following. The local 87-recipe acceptance manifest and
isolated import/export/rollback rehearsal are complete; managed staging, browser
acceptance, and production authorization are not:

1. every source hash still verifies;
2. every field is approved, explicitly unresolved, not applicable, or
rejected with a decision record;
3. every costing conversion cites approved specification-bound evidence;
4. freeform methods have explicit `prep`/`cook`/`service` decisions;
5. an accepted 87-recipe/362-line manifest exists and the read-only audit checker reaches exit 0 before a future data promotion — **manifest/checker complete locally; candidate currently exits 1 with 58 accepted recipes not ready**;
6. import, immediate export/hash comparison, and rollback rehearsal are completed in an isolated store — **complete locally**; managed staging and owner acceptance remain;
7. production resources, publication, and deployment receive separate
   explicit approval.

This runbook does not authorize Supabase writes, managed-store publication,
resource creation, staging import, production cutover, or deployment.

## Blocker lifecycle and actionable readiness checkpoint — 2026-08-17

- The generic V6 edit boundary now supports exact `blocker-resolve` and
  `blocker-message-update` operations. Resolution fails closed on an unknown,
  duplicate, or already-resolved blocker code; blank notes/messages and
  non-canonical timestamps are rejected; the original blocker message is
  preserved in resolution history. Resolution kind is explicit:
  `evidence_supplied` or `not_applicable`.
- Owner evidence closes four stale `missing_method` blockers: RCP-007B,
  RCP-026, SRCP-017, and SRCP-018. SRCP-017 now records the exact non-separate
  yield `ใช้ทั้งหมดกับน้ำซุป RCP-002 จำนวน 1 batch (ไม่มีผลผลิตแยก)`. The
  SRCP-018 source-conflict blocker remains open only for weighed final yield and
  shelf life. Japanese-rice blocker text now retains only the unconfirmed cooker
  program and weighed cooked yield.
- Direct low-memory DOCX inspection used embedded XML only—no OCR, browser, or
  local server. `ซุปก๋วยเตี๋ยว V3.docx` and
  `เครื่องเทศ+เครื่องปรุง-ห้ามแก้ไข.docx` contain component ingredient lists
  and confirmed component methods but do not supply the missing RCP-002 soup
  order or SRCP-001V2 secret-sauce mixing method.
  `ข้าวขยำเนื้อแดดเดียว.docx` contains assembly instructions, not the missing
  RCP-009 meat preparation, storage, or weighed dried yield. Those blockers
  therefore remain open rather than receiving inferred content.
- The readiness receipt now emits an `issues` queue with exact recipe IDs and
  blocker objects. A resolved `missing_method` is not an N/A waiver unless its
  typed resolution kind is exactly `not_applicable`; deleting supplied method
  steps therefore makes readiness fail again. Owner-run66 applies 664
  deterministic edits with zero unresolved/unmapped decisions. Owner-run9
  contains 87 recipes and 362 lines, with 68 Recipe Masters and 19 typed menu
  configurations; its current residual queue is 6 unresolved blockers, 11
  missing methods, 45 missing yields, 11 named configuration issues, and 58
  not-ready recipes.
- The six blocker records are: RCP-002 method; RCP-009 preparation/storage/dried
  yield; SRCP-001V2 method; SRCP-018 weighed yield/shelf life; Japanese-rice
  cooker program/weighed cooked yield; and jasmine-rice cooker program/time/rest/
  weighed cooked yield. The additive typed layer now distinguishes Recipe Masters
  from `size`, `portion`, `set`, `variant`, and `costing_aggregate` menu
  configurations while preserving legacy pre-field documents exactly. Cookbook
  contains no branch dimension: the four `-M`/Glass records are typed with null
  config kind and explicitly deferred to the Sales/Menu migration. Source-backed
  RCP-051 components and RCP-068 parent/portion are recorded. Missing noodle and
  variant parents remain named audit issues rather than guesses. RCP-064–066 are
  promotions, not Cookbook recipes, and are explicitly deferred to Sales/Menu.
- Fresh framework evidence passes `13 files / 229 tests`; Node acceptance and
  readiness gates pass `16/16`; targeted ESLint, TypeScript, and production build
  pass. Candidate rehearsal is byte-identical at
  `7b0d79815ea9098bdec0adce2e5100879b0d317a94b553348551fe3eaf4c7f07`
  and rolls back to `96775abb...1695`. Real V6, database, managed store,
  publication, and deployment remain untouched.

## Framework-first kitchen fill-back checkpoint — 2026-08-17

- Recipe data authoring is intentionally paused. The current delivery target is
  the reusable operator framework, not making the audit checker green by
  inventing methods, yields, parents, or deal components.
- Home, Recipe Library, Recipe Detail, Work sheets, and Print Center use one
  kitchen-facing completeness vocabulary: `ข้อมูลครบ` or `ข้อมูลยังไม่ครบ`,
  followed by the exact missing fields (ingredient list, quantity, component
  recipe, method, yield, or owner review).
- Print Center can include incomplete recipes. Missing-method sheets and booklet
  pages provide ruled `ครัวเติม...` space so the kitchen can write the current
  method/yield on paper; capture into the data store is a later operation.
- This operator completeness view is not the migration/deployment gate. The
  strict Phase-1 checker remains available as a read-only audit tool, but its
  missing-data queue no longer blocks completion of the framework itself.
- Spoon units recorded by the kitchen are preserved as operational source text.
  Food-cost conversions may coexist separately and must not overwrite the
  kitchen-facing tablespoon/teaspoon instruction.
