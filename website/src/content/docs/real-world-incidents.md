---
title: Real-world examples
description: Learn how Apache Pinot, CIB seven, and Apache Camel contributors resolved Java test discovery problems.
---

Thanks to the contributors to Apache Pinot, CIB seven, and Apache Camel for investigating, documenting, and fixing these test discovery problems. Their reports explain how builds could pass while tests went missing.

We independently replayed the Pinot and CIB seven cases using JUnit reports reconstructed from public CI logs. For Camel, we ran the affected test class from source and replayed the resulting Surefire XML. These examples don’t imply that the projects use or endorse Exevra.

In the Pinot and CIB seven replays, Exevra 0.7.0 passed both earlier runs and blocked both affected runs. [Compare the counts for each class (CSV)](../incident-counts.csv).

[Run the historical replays and inspect their inputs](https://github.com/Exevra/exevra/tree/main/examples/real-world-reproductions). The archive also contains an earlier Cetus replay. Its README explains the local source experiments and their limits.

## Apache Pinot

**Integration set 2 ran 430 tests before the provider change and one afterward.**

When Pinot switched Maven Surefire from TestNG to the JUnit Platform provider, a leading `**/` in the include patterns stopped matching paths at the root of the test classes directory. One lane ran zero tests. The other ran one. Both reported `BUILD SUCCESS`.

Exevra flagged **46 missing classes** that had previously run tests. One of them, `OfflineClusterIntegrationTest`, accounted for 136 tests. Two more classes disappeared from the logs, but neither had run any tests in the earlier job.

Pinot’s maintainers traced the change to the include patterns and removed the leading `**/`. We followed their example using Pinot’s `ByteArrayTest` in a small Maven project. Maven passed with five tests, then zero, then five after the fix. Exevra blocked only the middle run. This reproduced the selection problem in isolation without running the full Pinot cluster.

[Earlier job](https://github.com/apache/pinot/actions/runs/35892575381/job/107288546242) · [Affected job](https://github.com/apache/pinot/actions/runs/35907389695/job/107338467553) · [Pinot fix #19651](https://github.com/apache/pinot/pull/19651)

## CIB seven

**Test executions fell from 231 to 113 across four Maven modules.**

CIB seven’s maintainers audited a migration from JUnit 3 to JUnit 5 and found subclasses that still relied on the old `test*` naming convention. Without `@Test` annotations, 118 methods stopped running. The team added the annotations and a rule to catch unannotated methods.

Exevra flagged **23 missing classes**. The Spring module lost 36 tests, Spin lost 59, Connect lost 19, and the Invoice example lost four. We also ran Maven locally on both revisions, selecting the 51 original classes. Both builds passed, and their Surefire reports matched the CI counts.

[Earlier job](https://github.com/cibseven/cibseven/actions/runs/34844331162/job/103976487244) · [Affected job](https://github.com/cibseven/cibseven/actions/runs/35138150215/job/104935626154) · [CIB seven fix #552](https://github.com/cibseven/cibseven/pull/552)

## Apache Camel

**One test class fell from 15 passing tests to 8 after the 2020 JUnit migration.**

JUnit 5 did not discover overridden test methods without their own `@Test` annotations. We ran `MllpTcpServerConsumerOptionalEndOfDataWithoutValidationTest` at the revision before the JUnit migration and immediately afterward. Maven succeeded both times, but seven tests disappeared. Exevra blocked the affected report against the earlier baseline with `SUITE_DROP_EXCEEDED` and warned of seven missing test identities.

We also ran that class on the 2026 pre-fix revision and with the upstream fix applied. The runs produced eight and 15 passing tests respectively. The fixed report passed Exevra's comparison with the 2020 baseline. These were local, selected-class runs, not a reconstruction of Camel's CI.

The upstream fix also addressed `SpringSamplingThrottlerTest`, where the reported count rose from one to seven; we have not reproduced that class. One of those annotations had previously been removed deliberately. A baseline recorded while tests were already missing would not establish that they should have run.

[2020 migration](https://github.com/apache/camel/commit/1468ba6a767a49412c117e7ef059ea75f58dbb74) · [Camel fix #27527](https://github.com/apache/camel/pull/27527) · [Reproduction details](https://github.com/Exevra/exevra/tree/main/examples/real-world-reproductions#apache-camel)

## How we replayed the runs

The totals above count tests that ran and exclude skipped tests.

1. We extracted class counts from each pair of Pinot and CIB seven CI logs.
2. The original JUnit XML was unavailable. We rebuilt it with one suite per class or file and placeholder names for individual tests. This preserves counts and suite names but cannot verify changes in individual test identities.
3. We recorded the earlier run as the [baseline](../guides/baselines/). We allowed zero executions only for two empty Pinot classes and one fully skipped CIB seven class. We allowed no drop in executed tests.
4. We checked the earlier report again, then the affected report. Each missing active suite triggered both `SUITE_BELOW_MINIMUM` and `SUITE_DROP_EXCEEDED`. We counted each suite once.

A simple check for a falling total could also have caught the Pinot and CIB seven drops. Exevra showed which classes disappeared. A baseline recorded after the loss would already be missing those suites.

[Reproduce a missing suite in the Spring Boot demo](../guides/maven-missing-tests/) · [Set up Exevra](../getting-started/)
