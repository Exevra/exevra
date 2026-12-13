---
title: Supported frameworks
description: Test frameworks that Exevra can verify through JUnit XML reports.
---

The commands use the standalone executable. For an npm installation, use `npx exevra` wherever they show `exevra`.

Exevra runs the configured POSIX command, reads fresh JUnit XML or supported JUnit Platform Open Test Reporting events, and compares them with the reviewed baseline.

## Built-in setup

These integrations have Exevra setup paths that discover the runner and configure or locate its standard reports:

| Ecosystem | Setup |
| --- | --- |
| Vitest | `exevra init` adds JUnit reporter flags without editing `package.json` |
| Maven Surefire/Failsafe | `exevra init --maven` reads the standard report directories in the root and declared child modules; writes `filter_policy: warn` |
| Gradle | `exevra init --gradle` reads standard JUnit reports in the root and declared projects |
| pytest | `exevra init --pytest` runs pytest and configures JUnit output |

## Explicit JUnit configuration

Other ecosystems work when their JUnit reporter or converter is configured explicitly:

| Ecosystem | JUnit output | Setup |
| --- | --- | --- |
| Jest | `jest-junit` | Explicit command/config |
| Playwright | JUnit reporter | Explicit command/config |
| Mocha | `mocha-junit-reporter` | Explicit command/config |
| Cypress | JUnit reporter/plugin | Explicit command/config |
| Go test | `go-junit-report` or equivalent | Explicit converter |
| .NET xUnit/NUnit/MSTest | JUnit-compatible logger | Explicit logger/config |
| PHPUnit | `--log-junit` | Explicit command/config |
| RSpec | JUnit formatter | Explicit formatter/config |

This is a compatibility contract, not a framework whitelist. If a runner does not emit JUnit XML, add its reporter or a converter, then point `reports` at the generated file or pattern. Exevra does not call framework APIs, and it currently requires a POSIX/Bash runtime.

Kotlin and JUnit projects using Gradle's standard `build/test-results/test/TEST-*.xml` output can use the built-in Gradle setup. Use explicit configuration when the Gradle project writes reports somewhere else.

## JUnit Platform Open Test Reporting

Exevra can read the JUnit Platform's event-based Open Test Reporting 0.2 XML when explicitly configured. The report preserves parameterized-class display names, which may identify combinations more accurately than positional indexes in Surefire's normal XML. For example, with JUnit Platform 1.14.3, add the following test dependency and Surefire configuration to the test module:

```xml
<dependency>
  <groupId>org.junit.platform</groupId>
  <artifactId>junit-platform-reporting</artifactId>
  <version>1.14.3</version>
  <scope>test</scope>
</dependency>
```

```xml
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-surefire-plugin</artifactId>
  <configuration>
    <properties>
      <configurationParameters>
        junit.platform.reporting.open.xml.enabled = true
        junit.platform.reporting.output.dir = target/open-test-report
      </configurationParameters>
    </properties>
  </configuration>
</plugin>
```

Keep the reporting dependency aligned with the project's JUnit Platform version. Configure Exevra explicitly with your usual test command and `reports: [target/open-test-report/open-test-report.xml]`. The built-in Maven preset reads Surefire/Failsafe `TEST-*.xml`, not this file. Do not collect both report formats for the same test run: that would count the tests twice. Parallel test forks need separate output directories and explicitly configured report paths; a single output file must not be shared by competing forks.

Exevra currently accepts event-based version 0.2 reports containing JUnit type metadata and Java class sources. It rejects incomplete events, unsupported node types, missing Java class sources, and unsuccessful containers because their missing descendants cannot be counted safely. Aborted tests count as skipped. It does not read the hierarchical Open Test Reporting format or interpret parameter values independently of display names. Unique, stable names are essential: indexed, duplicated, renamed, or truncated names can cause ambiguous or misleading identity comparisons.

Identity comparison warns by default. To display missing combinations, set `identity_details: names` and record a new reviewed baseline; names are stored in that baseline. Set `identity: enforce` to make identity changes blocking. Switching report formats changes suite and test identities, so review and record a fresh baseline. See [Identity drift](../identity-drift/).

For Maven-marked configurations, Exevra also checks the configured command for `-Dtest`, `-Dit.test`, `-Dgroups`, `-DexcludedGroups`, `-DskipTests`, `-Dmaven.test.skip`, and `-DskipITs`. The default `maven.filter_policy` is `warn`; `off` suppresses `TEST_FILTERED`, `warn` reports it and continues execution, and `enforce` reports it before report cleanup or command execution. Only flag names are rendered. Detection is a conservative lexical check, not complete shell or Maven parsing, and does not apply to non-Maven configurations.
