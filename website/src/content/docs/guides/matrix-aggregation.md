---
title: Matrix and shard aggregation
description: Check downloaded JUnit artifacts without running tests again.
---

Use `aggregate` when test shards run in separate CI jobs. Your CI provider uploads each shard's JUnit reports; a collector job downloads them into the configured layout, then Exevra evaluates their combined suites against the existing baseline.

Exevra does not call a provider API, download artifacts, infer matrix values, run `command`, or clean report files in this mode. The collector is CI-neutral: artifact transfer remains the workflow's responsibility.

## Configure the expected shards

This example assumes a single-module Maven project with exactly two test classes, `AlphaTest` and `BetaTest`, which normally run together under `mvn verify`. From the project root, initialize Exevra with the full run:

```sh
exevra init --command "mvn verify" --report "target/surefire-reports/TEST-*.xml"
```

Review the command, reports, and baseline to confirm both classes ran. The matrix runs one class per job, so the combined reports represent the same tests as the baseline. Replace the class selection and report paths with those for your project.

Keep the normal baseline, command, reports, and policy. Add `aggregation` with one artifact root, explicit shard IDs, and report paths relative to each shard.

```yaml
version: 1
baseline: .exevra/baseline.json
command: mvn verify
reports:
  - target/surefire-reports/TEST-*.xml
aggregation:
  root: artifacts/shards
  shards:
    - unit-alpha
    - unit-beta
  reports:
    - target/surefire-reports/TEST-*.xml
policy:
  default:
    min_executed: 1
    max_drop_percent: 0
```

After download, the collector workspace must contain this layout:

```text
artifacts/shards/
  unit-alpha/
    target/surefire-reports/TEST-*.xml
  unit-beta/
    target/surefire-reports/TEST-*.xml
```

`aggregation.root`, its report paths, and every shard ID are validated as safe relative paths. A shard ID is one directory name, not a path.

## Collect the reports

The generic sequence is:

1. Run tests in each shard job and upload its JUnit report directory as an artifact.
2. In one collector job, download each named artifact into `aggregation.root/<shard>`.
3. Run `exevra aggregate` from the configuration root.

```sh
exevra aggregate --config .exevra.yml
exevra aggregate --config .exevra.yml --mode advisory
exevra aggregate --config .exevra.yml --format json
exevra aggregate --config .exevra.yml --format github-actions
```

For npm installations, use `npx exevra` in place of `exevra`. `enforce` is the default mode. `text` is the default format. The command has no `--base-ref` because changed-file comparison is unavailable for aggregate checks.

## GitHub Actions example

The matrix job uses Java 21 and selects one class per shard. It uploads the report directory after a successful test run. The collector downloads each artifact into the configured shard directory and runs a pinned CLI through npm. This collector needs Node.js, but the Maven project does not need a package.json or Exevra as a project dependency.

```yaml
name: Aggregate test reports
on:
  pull_request:
permissions:
  contents: read
jobs:
  tests:
    strategy:
      fail-fast: false
      matrix:
        include:
          - shard: unit-alpha
            test: AlphaTest
          - shard: unit-beta
            test: BetaTest
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-java@dded0888837ed1f317902acf8a20df0ad188d165 # v5.0.0
        with:
          distribution: temurin
          java-version: '21'
          cache: maven
      - run: mvn verify "-Dtest=$TEST_CLASS"
        env:
          TEST_CLASS: ${{ matrix.test }}
      - uses: actions/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02 # v4.6.2
        with:
          name: exevra-${{ matrix.shard }}
          path: target/surefire-reports

  collect:
    needs: tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 22
      - uses: actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093 # v4.3.0
        with:
          name: exevra-unit-alpha
          path: artifacts/shards/unit-alpha/target/surefire-reports
      - uses: actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093 # v4.3.0
        with:
          name: exevra-unit-beta
          path: artifacts/shards/unit-beta/target/surefire-reports
      - run: npx --yes --package @exevra-dev/cli@0.7.1 exevra aggregate --config .exevra.yml --format github-actions
```

GitHub skips the collector if a required test job fails because `collect` depends on `tests`. The failed test job still fails the workflow. The example uploads reports only for successful jobs, so Exevra does not diagnose missing artifacts in this failure path. To collect results after failures, arrange conditional uploads and downloads explicitly and preserve test-job failures.

Use the shard IDs and artifact destinations from your configuration. This is a CLI step, not the Exevra Action: the Action runs `command`, while `aggregate` deliberately does not.

## Incomplete evidence

Every configured shard directory and report pattern is required. A missing shard produces `SHARD_MISSING`; a missing report in a present shard produces `REPORT_MISSING`; and a shard containing only skipped tests produces `SHARD_NO_TESTS_EXECUTED`. These are error findings, so `enforce` exits 1 before baseline evaluation. Malformed XML and unsafe paths are operational errors and exit 2.

When every shard is present and has executed tests, Exevra combines their suites by suite name and applies the usual baseline, count, drop, and identity checks. Baseline counts and identities must represent the combined run. Repeating the same suite on multiple JDKs can inflate the aggregate relative to a single-run baseline, and a count from one JDK can mask a missing test on another. To protect each JDK independently, run a separate baseline check per JDK. See [Configuration](../../reference/configuration/) and [Output and exit codes](../../reference/output-and-exit-codes/) for the full contract.
