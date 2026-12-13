---
title: Baselines
description: Review and deliberately update the committed execution contract.
---

The baseline records the configured command, report paths, suite counts, and test-identity information from a known-good run. Commit it with `.exevra.yml`; together they are the reviewable execution contract.

Create a new baseline with `record`. Re-record only when a reviewer has accepted the execution change.

## Choose a review workflow

Use `diff` followed by `record --write` when a second test run is acceptable. `diff` shows the change without writing the baseline. `record` runs tests again, so the recorded result can differ from the run you reviewed. Review the resulting Git diff.

Use `propose` followed by `accept` when you want to accept the candidate from the same test run. `accept` verifies the supplied fingerprint and project snapshot without rerunning tests. See [Review and accept a candidate](../cli/#review-and-accept-a-candidate) for the commands and snapshot limits.

## Review and re-record

From your project root, run these commands with the [standalone executable](../../getting-started/#standalone-executable):

```sh
exevra diff --config .exevra.yml
exevra record --config .exevra.yml --write
git diff -- .exevra.yml .exevra/baseline.json
```

If you installed Exevra through npm, use `npx exevra` in place of `exevra` in the first two commands.

`diff` runs the configured command, refreshes the configured reports, and shows a safe delta against the committed baseline. It reports only command/report change booleans plus suite added, removed, or executed/skipped count changes. It never rewrites `.exevra.yml` or `.exevra/baseline.json`, and it never exposes raw command text, report contents, or selector values.

Use `record --write` only after a reviewer has accepted that delta. It runs the configured test command again and records that new run, so review the resulting Git diff.

New baselines store sorted per-test SHA-256 fingerprints, including duplicates. Suites with skips also store the fingerprints of the skipped tests. This lets Exevra detect a test that stopped running even if a different test started running in its place.

Identity findings, including `TESTS_NEWLY_SKIPPED`, are warnings by default. Set the suite's `identity` policy to `enforce` if the finding should block a check in enforce mode. Count and minimum policies can block separately.

Older schema-v1 baselines remain valid. If you see `SKIP_BASELINE_INCOMPLETE`, verify which tests should run before recording a new baseline. An existing skip can become the expected behavior if you record it without checking.

`identity_details: names` stores readable canonical identifiers only for suites with that effective policy. Moving a suite from `counts` to `names` needs another reviewed re-record before removed names can be shown. See [Identity drift](../../reference/identity-drift/) before opting in.

Do not treat a baseline update as evidence that a change is safe. Review the command, report paths, policy, generated suite data, and the code that can affect test discovery.
