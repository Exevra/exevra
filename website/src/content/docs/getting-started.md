---
title: Getting started
description: Install Exevra, record a JUnit test baseline, and check for missing tests in CI.
head:
  - tag: title
    content: Get Started with Exevra | JUnit Test Checks
---

Exevra checks your test run against a reviewed baseline. You need Bash and your project's test tools.

## Install Exevra

Choose the [standalone executable](#standalone-executable) for a machine without Node.js or [install with npm](#install-with-npm) to pin Exevra in your project.

### Standalone executable

On Linux or macOS, install the latest standalone release:

~~~sh
curl -fsSL https://exevra.github.io/exevra/install.sh | sh
~~~

The installer verifies the archive's SHA-256 checksum and installs the executable to `~/.local/bin`. Add that directory to your PATH if it is not already present. It stores licenses under `~/.local/share/exevra/licenses/`. To select a release, download the script and set `EXEVRA_VERSION` when running it. You can also inspect it before execution:

~~~sh
curl -fsSLo install-exevra.sh https://exevra.github.io/exevra/install.sh
less install-exevra.sh
sh install-exevra.sh
~~~

To install a specific release, use `EXEVRA_VERSION=0.7.0 sh install-exevra.sh`. Set `EXEVRA_INSTALL_DIR` to choose a different executable directory. The selected release must contain the standalone archives.

<details>
<summary>Install manually from a release archive</summary>

Follow these steps to install without the script.

Download the archive and its matching `.sha256` file from [GitHub Releases](https://github.com/Exevra/exevra/releases). Use `uname -sm` to choose the right archive.

| System | Archive ending |
| --- | --- |
| Linux x86_64 | `linux-x64.tar.gz` |
| Linux aarch64 | `linux-arm64.tar.gz` |
| macOS Apple silicon | `darwin-arm64.tar.gz` |
| macOS Intel | `darwin-x64.tar.gz` |

Linux builds target glibc. The macOS executable is ad hoc signed and has no Apple notarization. If Gatekeeper blocks it, use the npm package.

In a new directory containing just the two downloaded files, verify the checksum. On Linux run `sha256sum -c *.sha256`. On macOS run `shasum -a 256 -c *.sha256`. Continue only if the result is `OK`.

~~~sh
tar -xzf exevra-*.tar.gz
mkdir -p "$HOME/.local/bin"
install -m 755 exevra "$HOME/.local/bin/"
export PATH="$HOME/.local/bin:$PATH"
exevra --help
~~~

Keep the included licenses with your installation. Add the `export` line to your shell profile if needed.

</details>

The commands below use the standalone executable. If you install with npm, replace `exevra` with `npx exevra`.

### Install with npm

With Node.js 22 or later, install the CLI as a development dependency from your repository root.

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
exevra init
```

For Vitest, Exevra configures JUnit output in its generated command without editing `package.json`. If it cannot configure a reporter safely, use a [custom JUnit command](#custom-junit-command). See the [CLI guide](../guides/cli/) for details.

[Continue to your first check →](#run-your-first-check)

### Maven

For Maven projects that use the standard Surefire and/or Failsafe report directories, run:

```sh
exevra init --maven
```

This runs `mvn verify` and reads standard Surefire and Failsafe reports. Custom report directories are not detected. See [supported frameworks](../reference/supported-frameworks/) and [Maven filter policies](../guides/troubleshooting/#maven-filter-policies) for details.

[Continue to your first check →](#run-your-first-check)

### Gradle

For Gradle multi-project builds that use standard JUnit XML output, run:

```sh
exevra init --gradle
```

This runs `gradle test` and reads standard JUnit reports from the root and declared projects. Custom report locations are not inferred. See [configuration](../reference/configuration/) for multi-project details.

[Continue to your first check →](#run-your-first-check)

### pytest

For pytest, install pytest in your Python environment and run:

```sh
exevra init --pytest
```

This runs `python3 -m pytest` with JUnit output. For other Python environments or report paths, see the [CLI guide](../guides/cli/).

[Try an async test that pytest skips when its plugin is unavailable](../guides/pytest-skipped-async/).

[Continue to your first check →](#run-your-first-check)

### Custom JUnit command

If your runner produces JUnit XML, supply its command and report path. For example:

```sh
exevra init \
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
exevra check
```

A clean check reports `EXEVRA PASSED`. If an expected report is missing, Exevra reports `EXEVRA BLOCKED` and includes a `REPORT_MISSING` finding. Review any findings before updating the baseline.

A local check can also report that changed-file comparison is unavailable because no base ref was supplied. This notice does not make the check fail; Exevra still checks the fresh reports against the baseline. To compare watched paths, pass a Git ref with `--base-ref`; see [Generic CI](../guides/generic-ci/).

Exevra clears configured report paths before running the command, so old reports cannot satisfy the check. Once it works locally, add it to [GitHub Actions](../guides/github-action/) or [another CI system](../guides/generic-ci/).

To see a missing suite caught in a real project, explore the [Spring Boot demo](https://github.com/Exevra/demo-spring-boot#inspect-the-failure).

## If initialization needs attention

If the first test run fails, produces no valid JUnit reports, or executes zero tests, Exevra leaves `.exevra.yml` in place without creating a baseline. Fix the test command or report configuration, then run:

```sh
exevra record \
  --config .exevra.yml
```

Review the new baseline before committing it. If initialization reports a policy finding or another error, see [Troubleshooting](../guides/troubleshooting/) and the [CLI guide](../guides/cli/).
