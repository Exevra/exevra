---
title: GitHub Action
description: Run Exevra against fresh JUnit reports in a pull-request workflow.
---

Prepare a reviewed baseline and install the project's test tools before Exevra runs. The Action receives the configuration path and mode, then runs the command in `.exevra.yml`.

## Maven project

This example uses a Maven configuration created with `exevra init --maven`. Commit the reviewed `.exevra.yml` and `.exevra/baseline.json` before enabling the workflow. Replace Java 21 with the version your project needs.

```yaml
name: Test execution integrity

on:
  pull_request:

permissions:
  contents: read

jobs:
  exevra:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-java@dded0888837ed1f317902acf8a20df0ad188d165 # v5.0.0
        with:
          distribution: temurin
          java-version: '21'
          cache: maven
      - uses: Exevra/exevra@v0.7.1
        with:
          config: .exevra.yml
          mode: enforce
```

`fetch-depth: 0` gives pull-request checks the base commit needed for watched-path comparison. `persist-credentials: false` prevents the repository command from inheriting checkout credentials. The Action uses GitHub's Node 24 runtime. The Maven project does not need an npm dependency or an `npm ci` step. The configured Maven command runs inside the Action, so adding another test step would run tests again.

## npm project

For a project whose configured command uses npm, install its locked dependencies before the Action:

```yaml
- uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
  with:
    node-version: 22
- run: npm ci
- uses: Exevra/exevra@v0.7.1
  with:
    config: .exevra.yml
    mode: enforce
```

Include a checkout step before these steps. Install any other tools required by your configured command.

Use a versioned release such as `Exevra/exevra@v0.7.1`. Use `uses: ./` only when testing a checked-out copy of Exevra itself.

In `enforce` mode, error findings fail the Action. Warning findings produce annotations without failing it. `advisory` keeps all findings nonblocking. The Action adds a report to the GitHub job summary with execution totals, findings, and suite counts compared with the baseline. Suite names appear in the report; individual test names remain private unless `identity_details: names` is enabled. The report uses the public Exevra logo and does not require a write token or call the GitHub API.

## Matrix jobs

The Action runs the configured command, so use the CLI collector after matrix jobs have uploaded and downloaded their JUnit artifacts. `aggregate` never runs or cleans `command`; it reads only the explicit artifact layout from `aggregation`.

See [Matrix and shard aggregation](../matrix-aggregation/) for a complete matrix upload/download example and the required missing-shard behavior.
