---
title: Generic CI and Jenkins
description: Run Exevra's standalone executable in Jenkins or another CI system without installing Node.js.
---

Run the standalone executable on a Linux or macOS CI agent to check a test run without installing Node.js. The agent still needs Bash and the tools required by the test command in `.exevra.yml`, such as Maven and a JDK.

## Prepare your project

On a trusted machine, install Exevra and initialize it from the project root. For a Maven project with standard Surefire or Failsafe report paths:

```sh
exevra init --maven
```

Initialization runs `mvn verify` and records what it sees. Review the command, reports, policy, and suites before committing `.exevra.yml` and `.exevra/baseline.json`. A baseline cannot identify tests that were already missing when it was created. See [Baselines](../baselines/) and [Getting started](../../getting-started/) for other frameworks and setup details.

## Prepare the CI agent

[Install a pinned standalone release](../../getting-started/#standalone-executable) on each agent that can run the job. Put the executable on the agent's `PATH`, or use its absolute path in the pipeline. For example, after downloading and reviewing the installer:

```sh
EXEVRA_VERSION=0.7.0 sh install-exevra.sh
```

The installer defaults to `~/.local/bin` for the user that runs it. A Jenkins service account may have a different home directory and PATH from an interactive user. Install it for the account that runs the job, and make sure the executable is available on every eligible agent. Keep the version pinned and update it deliberately.

Linux archives target glibc. The macOS executable is ad hoc signed and has no Apple notarization. See the [standalone setup guide](../../getting-started/#standalone-executable) for platform details and manual installation.

## Jenkins Pipeline

This declarative pipeline assumes the project has a reviewed Maven baseline, the agent has `exevra`, Maven, and a JDK on its PATH, and the Jenkins [JUnit plugin](https://www.jenkins.io/doc/pipeline/steps/junit/) is available. Replace the `linux` agent label with one configured in your Jenkins installation.

```groovy
pipeline {
  agent { label 'linux' }

  stages {
    stage('Test execution integrity') {
      steps {
        sh 'exevra check --config .exevra.yml'
      }
      post {
        always {
          junit '**/target/surefire-reports/TEST-*.xml,**/target/failsafe-reports/TEST-*.xml'
        }
      }
    }
  }
}
```

`exevra check` runs the test command in `.exevra.yml`, collects fresh reports, and compares them with the baseline. A separate `mvn verify` step would run the tests again. The `post` block lets Jenkins publish reports for diagnosis even when the check fails.

The report patterns above cover standard Maven Surefire and Failsafe locations. Change them to match the reports your command produces. Jenkins fails the `junit` step if it finds no reports by default. If the test command fails before creating them, the post step can therefore report an additional error. A reused workspace can also contain old files if the check fails before cleanup, so use a clean workspace when publishing reports.

## Other CI systems

After checking out the repository and preparing the agent, run:

```sh
exevra check --config .exevra.yml
```

The configured command must create fresh JUnit XML for the paths in `reports`. The default enforce mode exits with code `1` for blocking findings and `2` for an invalid invocation or operational error. Either fails a normal CI shell step. See [Output and exit codes](../../reference/output-and-exit-codes/) for details.

## npm alternative

For a Node.js project, install Exevra as a development dependency and commit the lockfile:

```sh
npm install --save-dev @exevra-dev/cli@latest
```

On an agent with a supported Node.js version, install the locked dependencies and run:

```sh
npm ci
npx exevra check --config .exevra.yml
```

In the Jenkins example, replace the `sh 'exevra check ...'` step with a shell block containing these two commands. The test command still comes from `.exevra.yml`.

## Watched-file comparison

To compare watched paths against a Git base ref, make sure the agent's checkout can fetch it:

```sh
git fetch origin main:refs/remotes/origin/main
exevra check --config .exevra.yml --base-ref origin/main
```

Use your project's base branch in place of `main`. Without a base ref, Exevra still checks the fresh reports against the baseline and reports that changed-file comparison was unavailable. npm users can substitute `npx exevra` for `exevra`.

## CI boundaries

Exevra v0 requires a POSIX environment because it runs the configured test command through Bash. Windows Jenkins agents are not supported yet. The command is not sandboxed, so review it and its access to CI credentials as you would any other repository command. Use `--format json` when another system needs structured output.
