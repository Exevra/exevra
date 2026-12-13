<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="website/src/assets/exevra-folded-trace-dark.svg">
    <img src="website/src/assets/exevra-folded-trace.svg" width="96" alt="Exevra logo">
  </picture>
</p>

<h1 align="center">Exevra</h1>
<p align="center"><strong>Prove your test run.</strong></p>

<p align="center">
  <a href="https://github.com/Exevra/exevra/actions/workflows/ci.yml"><img src="https://github.com/Exevra/exevra/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://www.npmjs.com/package/@exevra-dev/cli"><img src="https://img.shields.io/npm/v/%40exevra-dev%2Fcli.svg" alt="npm version"></a>
</p>

Exevra catches missing or unexpected changes in test execution, even when your test command passes. It runs your configured test command, reads fresh JUnit XML reports, and compares them with a reviewed baseline.

[Getting started](https://exevra.github.io/exevra/getting-started/) · [Documentation](https://exevra.github.io/exevra/) · [Spring Boot demo](https://github.com/Exevra/demo-spring-boot)

## Real-world examples

The maintainers of Apache Pinot and CIB seven documented how tests stopped running even though CI passed. Thanks to their detailed reports and fixes, we could replay both cases independently.

| Project and CI scope | Tests run before | Tests run after | Exevra replay |
| --- | ---: | ---: | --- |
| [Apache Pinot](https://github.com/apache/pinot/pull/19651) · Integration set 2 | 430 | 1 | 46 missing classes |
| [CIB seven](https://github.com/cibseven/cibseven/pull/552) · Four Maven modules | 231 | 113 | 23 missing classes |

We rebuilt JUnit reports from public CI logs. The counts exclude skipped tests. In our replays, Exevra passed both earlier runs and blocked both affected runs.

In [Apache Camel](https://github.com/apache/camel/pull/27527), two test classes stayed green while overridden JUnit methods went undiscovered. We reproduced the original 2020 migration for one class. Maven passed while its test count fell from 15 to 8, and Exevra blocked the affected report against a baseline from the preceding revision.

These examples don’t imply that the projects use or endorse Exevra.

[Inspect the original CI jobs, fixes, and replay method](https://exevra.github.io/exevra/real-world-incidents/).

## See it work

The [Spring Boot demo](https://github.com/Exevra/demo-spring-boot) has a baseline containing two test suites. Its [broken test-discovery branch](https://github.com/Exevra/demo-spring-boot/tree/demo/broken-test-discovery) excludes `GreetingFormatterTest` with a Maven Surefire filter.

| Check | Result |
| --- | --- |
| Maven | **Build succeeds** because the remaining tests pass. |
| Exevra | **CI fails** because an expected suite report is missing. |

[Explore the demo and reproduce the failure](https://github.com/Exevra/demo-spring-boot#inspect-the-failure).

## Get started

Exevra needs Bash and your project's test tools. Run the commands from your repository root.

### 1. Install

**Linux or macOS without Node.js** — install the standalone executable:

```sh
curl -fsSL https://exevra.github.io/exevra/install.sh | sh
```

Use `exevra` wherever this guide shows `npx exevra`. See the [standalone guide](https://exevra.github.io/exevra/getting-started/#standalone-executable) to inspect the script first or install manually.

**npm with Node.js 22 or later**

```sh
npm install --save-dev @exevra-dev/cli@latest
```

### 2. Initialize

Choose the command for your project:

| Project | Command |
| --- | --- |
| Node.js with Vitest | `npx exevra init` |
| Maven with standard Surefire/Failsafe reports | `npx exevra init --maven` |
| Gradle with standard JUnit reports | `npx exevra init --gradle` |
| pytest | `npx exevra init --pytest` |

Initialization runs your tests, writes `.exevra.yml`, and records a baseline when the run succeeds. For other runners, provide a JUnit-producing command and report path:

```sh
npx exevra init \
  --command "npm test -- --reporter=junit --outputFile=artifacts/junit.xml" \
  --report artifacts/junit.xml
```

Replace the example command and path with your runner's settings. See the [setup guide](https://exevra.github.io/exevra/getting-started/) for framework details and recovery steps.

### 3. Review and check

Review `.exevra.yml` and `.exevra/baseline.json`, confirm the command and reports cover the tests you expect, and commit both files. Then run:

```sh
npx exevra check
```

> [!IMPORTANT]
> The first baseline records what ran during initialization. It cannot detect a suite that was already missing, so review the initial test run before relying on future comparisons.

A clean check reports `EXEVRA PASSED`. A missing required report produces `EXEVRA BLOCKED` with a `REPORT_MISSING` finding. See [troubleshooting](https://exevra.github.io/exevra/guides/troubleshooting/) if initialization or a check needs attention.

## Add to GitHub Actions

After committing your configuration and baseline, add a job like this to your workflow:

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
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 22
      - run: npm ci
      - uses: Exevra/exevra@v0.7.0
        with:
          config: .exevra.yml
          mode: enforce
```

This example assumes an npm project. Install the dependencies and tools required by your own configured test command before running Exevra. The Action executes that command and adds a report to the job summary. For other CI systems or tests split across jobs, see [generic CI](https://exevra.github.io/exevra/guides/generic-ci/) and [matrix aggregation](https://exevra.github.io/exevra/guides/matrix-aggregation/).

## How it works

1. **Run** the configured test command and collect fresh JUnit reports.
2. **Compare** suite execution with the reviewed baseline and policy.
3. **Report** missing reports, zero execution, count drops, and changes in test identities.

Use `npx exevra doctor` to inspect the configured check, `npx exevra diff` to review baseline changes, or `npx exevra propose` and `npx exevra accept` to review and accept the same test run. See the [CLI guide](https://exevra.github.io/exevra/guides/cli/) and [baseline guide](https://exevra.github.io/exevra/guides/baselines/) for details.

Exevra supports standard Maven, Gradle, Vitest, and pytest setups. Other runners can work with an explicit command that produces JUnit XML. JUnit Platform's event-based Open Test Reporting XML is also supported with explicit configuration. See [supported frameworks](https://exevra.github.io/exevra/reference/supported-frameworks/) for the compatibility details.

## What Exevra checks

Exevra checks execution evidence. It does not assess test quality, assertions, code correctness, or deployment safety. By default, identity comparison uses fingerprints and reports counts rather than raw test names; readable names can be enabled for protected suites.

Exevra runs your configured command with the permissions of the CI job. Protect changes to your workflow, configuration, and baseline. See the [security reference](https://exevra.github.io/exevra/reference/security/) for the trust boundary.
