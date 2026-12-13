---
title: When Maven passes with missing tests
description: Reproduce a missing Maven Surefire test suite and see how Exevra detects the missing JUnit report.
---

The commands use the standalone executable. For an npm installation, use `npx exevra` wherever they show `exevra`.

A successful Maven build tells you the selected tests passed. It does not prove that every test suite you expected was selected. A Surefire include filter can accidentally exclude a test class while the remaining tests still pass.

The [Exevra Spring Boot demo](https://github.com/Exevra/demo-spring-boot) shows this failure with two test classes. Its baseline records both suites; a separate branch filters out `GreetingFormatterTest`.

## Reproduce the difference

Clone the demo and run its normal test command:

```sh
git clone https://github.com/Exevra/demo-spring-boot.git
cd demo-spring-boot
mvn test
```

On the main branch, Maven runs both test classes and Surefire writes JUnit XML under `target/surefire-reports/`. The repository contains an Exevra configuration and a reviewed baseline for that run.

Switch to the demo branch and run Maven again:

```sh
git checkout demo/broken-test-discovery
mvn test
```

The remaining tests pass, so Maven reports a successful build. The [demo workflow](https://github.com/Exevra/demo-spring-boot#inspect-the-failure) runs Exevra against the baseline and fails because an expected suite report is missing. Inspect the branch and its workflow for the exact configuration and output.

From the broken branch, run the standalone executable against the committed configuration and baseline:

```sh
exevra check
```

Exevra runs the configured Maven command again. Maven succeeds, but Exevra exits with code `1` and reports the missing suite:

```text
EXEVRA BLOCKED
[REPORT_MISSING] Required report was not produced: .../TEST-io.exevra.demo.GreetingFormatterTest.xml
```

The path is shortened here. Switch back to `main` and run `exevra check` again to see the complete run pass. Install the standalone executable first using [Getting started](../../getting-started/#standalone-executable).

## Apply the check to your project

Install Exevra and run `exevra init --maven` in a project using standard Surefire or Failsafe report paths. Initialization runs `mvn verify` and records the suites it observes. Review the command, reports, and baseline before committing them: the baseline cannot tell whether your first run was complete. Then run `exevra check` locally and add it to CI.

The demo uses `mvn test`; the automatic Maven setup uses `mvn verify`. Check that the generated command matches the tests you want to protect. Custom report directories require explicit configuration.

Exevra checks execution evidence; it cannot prove test quality or protect a baseline or workflow from an author who can modify them. See the [security boundary](../../reference/security/).

[Get started](../../getting-started/) · [Configure the GitHub Action](../github-action/) · [Troubleshoot missing reports](../troubleshooting/#missing-module-reports)
