---
title: Detect Missing Tests in CI
description: Catch missing JUnit reports and unexpected test execution changes before a green CI build hides them.
head:
  - tag: script
    attrs:
      type: application/ld+json
    content: '{"@context":"https://schema.org","@type":"SoftwareSourceCode","name":"Exevra","description":"An open-source tool that checks test execution against a reviewed JUnit baseline.","codeRepository":"https://github.com/Exevra/exevra","programmingLanguage":"TypeScript","license":"https://github.com/Exevra/exevra/blob/main/LICENSE"}'
template: splash
hero:
  title: Catch missing tests in CI
  tagline: Exevra checks that the tests your repository expects actually ran, even when CI is green.
  actions:
    - text: Get started
      link: ./getting-started/
    - text: View on GitHub
      link: https://github.com/Exevra/exevra
      variant: minimal
---

## <span id="real-world-incidents">Real-world examples</span>

These projects’ contributors documented and fixed cases where tests went missing. We independently checked the historical results with Exevra.

<ul class="incident-comparisons">
  <li>
    <a href="./real-world-incidents/#apache-pinot">Apache Pinot</a>
    <strong>430 → 1</strong>
    <span>Tests run before and after the change</span>
  </li>
  <li>
    <a href="./real-world-incidents/#cib-seven">CIB seven</a>
    <strong>231 → 113</strong>
    <span>Tests run before and after the change</span>
  </li>
  <li>
    <a href="./real-world-incidents/#apache-camel">Apache Camel</a>
    <strong>15 → 8</strong>
    <span>Tests in one class across the 2020 migration</span>
  </li>
</ul>

These examples don’t imply that the projects use or endorse Exevra.

[See the maintainers’ fixes and our replay results](./real-world-incidents/)

## How Exevra checks your tests

1. **Run your tests.** Exevra runs a configured command and reads fresh JUnit XML reports.
2. **Review the baseline.** Initialization records the suites it sees. Check that the expected tests ran before committing the baseline.
3. **Check future runs.** Exevra compares new reports with that baseline and flags missing reports, zero tests, unexpected count drops, and changed test identities.

The first baseline records what ran on that first run. It cannot reveal a suite that was already missing, so review it before relying on future comparisons.

## Works with your test suite

Get started with **Node, Maven, Gradle, or pytest**, or configure another test command that produces JUnit XML. Exevra can run locally and in CI.

[Set up Exevra for your project](./getting-started/) · [See the Maven missing-suite example](./guides/maven-missing-tests/)

## What Exevra protects

By default, identity diagnosis stores fingerprints rather than raw test names in the baseline and ordinary output. It reports counts of missing and added identities. Teams can opt in to readable names for a protected suite.

Exevra checks execution evidence. It does not assess test quality, assertions, code correctness, or whether a change is safe. It has no hosted service, accounts, GitHub API calls, pull-request comments, or remote artifact lookup.
