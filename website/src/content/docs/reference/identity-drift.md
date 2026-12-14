---
title: Identity drift
description: Compare suite test identities while controlling enforcement and detail exposure.
---

For a suite present in both the baseline and current JUnit reports, Exevra compares per-test fingerprints when available and otherwise uses the legacy aggregate test-identity hash. `identity: off` disables that comparison, `warn` emits a warning, and `enforce` emits an error. Omitted `identity` is `warn`. Count and minimum policies still govern suites that exist only on one side.

## When a test starts skipping

Suppose `login` ran and `logout` was skipped in the reviewed run. On the next run, `login` is skipped and `logout` runs. Both reports list the same two tests, with one execution and one skip. Exevra reports `TESTS_NEWLY_SKIPPED` for the suite because `login` stopped running.

The finding follows the suite's `identity` policy. The default warns, `enforce` blocks in enforce mode, and `off` leaves only the independent execution checks. A previously skipped test starting to run is fine. A brand-new skipped test counts as an added identity. The JSON finding includes `newlySkippedTestCount`.

New baselines store `skippedTestIdHashes` for suites with skips. Existing per-test fingerprints are sufficient if every test ran in the baseline. If Exevra lacks the information to compare skips, it warns with `SKIP_BASELINE_INCOMPLETE` even under `identity: enforce`. Review a known-good run and [update the baseline](../../guides/baselines/) before relying on skip detection.

Exevra combines reports by suite name. When several tests share the same class and name, only changes in the number of executions for that identity are distinguishable. A swap between identical IDs across shards can remain invisible.

## Identity details

`identity_details: counts` is the default. New baselines contain a sorted multiset of per-test SHA-256 fingerprints, so Exevra can report missing and added counts. Duplicate canonical identifiers remain duplicated in this comparison. Someone who can guess an identifier can test that guess against the fingerprints.

`identity_details: names` additionally records a sorted multiset of raw canonical identifiers for that effective suite policy. Use it only where committing those identifiers is acceptable. If the baseline lacks per-test fingerprints and a current identifier contains a newline, Exevra cannot verify identity safely: it reports a warning or error according to the identity policy. Re-record and review the baseline to add fingerprints. Baselines without recorded names remain count-only until re-recorded.

When names are available, text output lists up to 20 names per category for missing, added and newly skipped tests. It groups names by suite, escapes control characters and reports how many it omitted. Exevra keeps test names out of JSON, GitHub Actions annotations and ordinary Action logs. The Action shows opted-in names in its escaped job summary.

See [Baselines](../../guides/baselines/) for the required re-record workflow.
