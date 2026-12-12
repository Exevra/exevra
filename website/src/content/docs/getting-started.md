---
title: Getting started
description: Install Exevra, record a JUnit test baseline, and check for missing tests in CI.
head:
  - tag: title
    content: Get Started with Exevra | JUnit Test Checks
---

Exevra checks your test run against a reviewed baseline. You need Node 22 or later, even for non-Node projects, and a POSIX system with Bash.

## Install Exevra

Open a terminal in the root of the repository you want to protect. Install the CLI as a development dependency:

```sh
npm install --save-dev \
  @exevra-dev/cli@latest
```

## Choose your framework

Choose one setup option below. Initialization runs your tests, writes `.exevra.yml`, and records a baseline when the run succeeds. It does not overwrite an existing configuration.

- [Node.js and Vitest](#nodejs-and-vitest)
- [Maven](#maven)
- [Gradle](#gradle)
- [pytest](#pytest)
- [Custom JUnit command](#custom-junit-command)

### Node.js and Vitest

For a Node project with a `package.json` test script, let Exevra detect the package manager, test framework, command, and JUnit output:

```sh
npx exevra init
```

For Vitest, Exevra configures JUnit output in its generated command without editing `package.json`. If it cannot configure a reporter safely, use a [custom JUnit command](#custom-junit-command). See the [CLI guide](../guides/cli/) for details.

[Continue to your first check →](#run-your-first-check)

### Maven

For Maven projects that use the standard Surefire and/or Failsafe report directories, run:

```sh
npx exevra init --maven
```

This runs `mvn verify` and reads standard Surefire and Failsafe reports. Custom report directories are not detected. See [supported frameworks](../reference/supported-frameworks/) and [Maven filter policies](../guides/troubleshooting/#maven-filter-policies) for details.

[Continue to your first check →](#run-your-first-check)

### Gradle

For Gradle multi-project builds that use standard JUnit XML output, run:

```sh
npx exevra init --gradle
```

This runs `gradle test` and reads standard JUnit reports from the root and declared projects. Custom report locations are not inferred. See [configuration](../reference/configuration/) for multi-project details.

[Continue to your first check →](#run-your-first-check)

### pytest

For pytest, install pytest in your Python environment and run:

```sh
npx exevra init --pytest
```

This runs `python3 -m pytest` with JUnit output. For other Python environments or report paths, see the [CLI guide](../guides/cli/).

[Continue to your first check →](#run-your-first-check)

### Custom JUnit command

If your runner produces JUnit XML, supply its command and report path. For example:

```sh
npx exevra init \
  --command "npm test -- \
    --reporter=junit \
    --outputFile=out.xml" \
  --report out.xml
```

Replace the example command and path with your runner’s JUnit command and output path.

[Continue to your first check →](#run-your-first-check)

## Run your first check

Review `.exevra.yml` and `.exevra/baseline.json`. Confirm the command and reports represent the tests you expect to run, then commit both files with your project. A baseline records what ran; it does not determine whether the initial run was complete.

Run the check locally:

```sh
npx exevra check
```

A clean check reports `EXEVRA PASSED`. If an expected report is missing, Exevra reports `EXEVRA BLOCKED` and includes a `REPORT_MISSING` finding. Review any findings before updating the baseline.

A local check can also report that changed-file comparison is unavailable because no base ref was supplied. This notice does not make the check fail; Exevra still checks the fresh reports against the baseline. To compare watched paths, pass a Git ref with `--base-ref`; see [Generic CI](../guides/generic-ci/).

Exevra clears configured report paths before running the command, so old reports cannot satisfy the check. Once it works locally, add it to [GitHub Actions](../guides/github-action/) or [another CI system](../guides/generic-ci/).

To see a missing suite caught in a real project, explore the [Spring Boot demo](https://github.com/Exevra/demo-spring-boot#inspect-the-failure).

## If initialization needs attention

If the first test run fails, produces no valid JUnit reports, or executes zero tests, Exevra leaves `.exevra.yml` in place without creating a baseline. Fix the test command or report configuration, then run:

```sh
npx exevra record \
  --config .exevra.yml
```

Review the new baseline before committing it. If initialization reports a policy finding or another error, see [Troubleshooting](../guides/troubleshooting/) and the [CLI guide](../guides/cli/).
