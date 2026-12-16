## Question

What production persistence, revision and price-refresh boundary will preserve approved recipes and costs while allowing Cookbook-local editing and later read-only price synchronization from Stock?

Decide document versus normalized tables, revision/effective-date semantics, optimistic concurrency, audit/restore, backup, single-account auth/session behavior and adapter contracts. The design must remain isolated from Stock V1/V2 deployment and mutation paths.
