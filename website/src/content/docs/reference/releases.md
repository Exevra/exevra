---
title: Releases
description: Track the implemented behavior in Exevra v0 releases.
---

## v0.7.2

Updates runtime, build, and documentation dependencies and GitHub Actions, and refreshes the bundled Action. Existing configurations and baselines remain compatible.

## v0.7.1

Makes missing and added test identities easier to read in CLI text output and GitHub Action job summaries. Parameterized test hierarchies are displayed without internal separators or extra JSON escaping. Readable names still require `identity_details: names`.

Existing configurations and baselines remain compatible; identity comparisons, JSON output, and exit codes are unchanged. Scripts that parse human-readable CLI output may need updating. Includes a [reproducible Jackson Avro experiment](https://github.com/Exevra/exevra/tree/main/examples/jackson-avro-proof) demonstrating a missing parameter combination.

## v0.7.0

Adds standalone Linux and macOS executables for x64 and ARM64 with SHA-256 checksums. The CLI bundles its runtime so Java and Python projects can run Exevra without installing Node.js.

Exevra can now detect when a different test is skipped even if the skip count stays the same. If you see `SKIP_BASELINE_INCOMPLETE`, [review a known-good run](../../guides/baselines/) before replacing the baseline.

Adds support for the JUnit Platform's event-based Open Test Reporting XML, including parameterized class display names when present. This requires explicit report configuration and a newly reviewed baseline; see [supported frameworks](../supported-frameworks/#junit-platform-open-test-reporting) for setup and limitations. Adds a standalone install script, expanded CI and baseline guides, and documented incident reproductions.

## v0.6.1

Fixes JSON output when test commands write to stdout, detects directory changes during candidate review, and honors Gradle settings file precedence. Updates dependencies and GitHub Actions.

## v0.6.0

Adds a GitHub Actions run report with suite comparisons and a guided baseline review flow. The new `propose` and `accept` commands let users review and accept a candidate from one test run, with freshness checks and explicit generated-output exclusions. Updates root and documentation dependencies and GitHub Actions.

## v0.5.0

Adds pytest initialization and strengthens report collection, cleanup, and watched-path checks. Protected-suite patterns now use RE2; projects with protected suites must review their patterns and set `policy.pattern_engine: re2` before upgrading. Lookaround and backreferences are unsupported, and Unicode matching can differ.

## v0.4.5

Updates dependencies and GitHub Actions, and strengthens report handling, path validation, test identity checks, and output safety. The release also automates version references and release creation.

## v0.4.4

Updates the bundled Undici dependency to 6.29.0, CodeQL Action to 4.38.1, and the documentation dependencies devalue, source-map-js, sharp, smol-toml, and Undici. Refreshes the generated GitHub Action bundle. Existing version-1 configurations and schema-version-1 baselines remain compatible; no migration is required.

## v0.4.3

Updates the YAML runtime dependency, Node.js type definitions, Astro and Starlight documentation dependencies, and CodeQL Action. Refreshes the bundled GitHub Action and preserves compatibility with existing version-1 configurations and schema-version-1 baselines.

## v0.4.2

Patch release with no behavior changes. Updates the published CLI and GitHub Action version references while preserving compatibility with existing version-1 configurations and schema-version-1 baselines.

## v0.4.1

Improves Maven multi-module onboarding by recognizing common test sources, current-build compiled test classes, and direct non-profile `testOutputDirectory` declarations. Build-only modules no longer create false `REPORT_MISSING` findings, while test-bearing modules still require fresh standard Surefire or Failsafe evidence. Existing version-1 configurations and baselines remain compatible.

## v0.4.0

Adds read-only execution review with `exevra diff` and staged diagnostics with `exevra doctor`. `diff` compares a fresh run with the reviewed baseline without writing configuration or baseline files. `doctor` reports configuration, execution intent, command, reports, baseline, and evaluation stages. Both support text, JSON, and GitHub Actions output.

Adds first-class Gradle onboarding with `exevra init --gradle`, including standard JUnit report discovery for root and declared multi-project builds. Missing or unreadable project reports remain visible as integrity findings.

Extends Maven onboarding to recursively discover declared modules and collect standard Surefire and Failsafe reports per test-bearing module, including either report family when present. Missing or unreadable test-bearing module evidence is reported instead of being silently ignored.

Adds Maven test-filter integrity checks for `-Dtest`, `-Dit.test`, `-Dgroups`, `-DexcludedGroups`, `-DskipTests`, `-Dmaven.test.skip`, and `-DskipITs`. The `off`, `warn`, and `enforce` policies make intentional filtering explicit without exposing selector values.

Hardens every output path—including GitHub Action annotations and job summaries—to omit raw commands, selector values, test identifiers, and report contents. The repository now dogfoods Exevra in CI, enforces coverage thresholds, verifies the generated Action bundle, and validates the published package from an empty consumer.

See the [upgrade guide](../../guides/upgrading/) for the migration checklist.

## v0.3.1

Refreshes the bundled GitHub Action with `@vercel/ncc` 0.45.0. The release keeps the existing CLI and Action behavior while updating the generated Node 24 bundle and its build tooling.

## v0.3.0

Adds zero-argument `exevra init` for Node projects. It detects the package manager, common test frameworks, and existing JUnit output from `package.json`; Vitest projects receive safe JUnit reporter flags in the generated Exevra command without changing `package.json`. Projects that need unsupported reporter configuration receive an explicit fallback error.

The release CI validates the integration against real Vitest, Jest with `jest-junit`, and Playwright projects. Jest and Playwright remain explicit-configuration integrations; the zero-argument setup path is intentionally limited to reporter configurations Exevra can prove safe.

## v0.2.0

Adds CI-neutral `exevra aggregate` for explicit matrix and shard report collection. The command reads already-downloaded JUnit artifacts, combines their suites, evaluates the existing baseline, and never reruns or cleans the configured test command. It supports text, JSON, and GitHub Actions output and reports missing shards, missing reports, and zero-test shards.

## v0.1.2

Adds `exevra init --maven`, which runs `mvn verify` and configures standard Surefire and Failsafe `TEST-*.xml` report patterns. The directories are optional independently, so Maven projects with unit tests only, integration tests only, or both can initialize without custom configuration. Multi-module projects use literal `<module>` declarations from `pom.xml`; profiles, properties, plugins, and custom Maven report directories remain unsupported.

Adds global `exevra --help` and `exevra -h` usage output.

## v0.1.1

Fixes CLI startup through package-manager bin symlinks. Installed `exevra` and `npx --package=@exevra-dev/cli exevra` now run the CLI instead of exiting silently.

## v0.1.0

`exevra init` creates an explicit JUnit execution contract in one step: it writes a new configuration, runs the supplied test command, and records the first baseline. It accepts only `--command`, `--report`, and an optional `--config`; it never overwrites an existing configuration.

Initialization rejects configuration, baseline, and report path collisions or unsafe symlinks before writing files or invoking the test command. To avoid Unicode filesystem aliases, v0 accepts ASCII characters only in the configuration filename and report path; the containing workspace directory may still use non-ASCII characters. If the first run fails, the configuration remains for correction, but no baseline is created.

This first release includes the local CLI and GitHub Action workflow: a configured Bash command, fresh JUnit XML reports, committed schema-v1 baselines, suite execution-count policy, watched-path signal checks, text/JSON/GitHub Actions output, advisory mode, and per-suite test-identity comparison.

New baselines store individual fingerprint multisets. `identity_details: counts` reports missing and added counts, while `identity_details: names` permits bounded readable identifiers only in CLI text and the Action job summary for explicitly configured suites.
