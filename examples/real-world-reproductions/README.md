# Did Exevra catch three historical discovery failures?

Exevra 0.7.0 blocked all three regressions when compared with the earlier healthy runs. The comparisons below cover specific jobs and modules. They say nothing about how often such failures happen.

The [Apache Camel MLLP case](#apache-camel) below is a separate source-based reproduction using a real pre-migration baseline.

| Historical CI scope | Before | After | Exevra result |
| --- | ---: | ---: | --- |
| Apache Pinot, integration set 2 | 430 executed | 1 executed | 46 previously active classes missing |
| CIB seven, four modules | 231 executed | 113 executed | 23 classes missing, 118 tests lost |
| Cetus, root Vitest run | 4,198 passed | 2,144 passed | 149 web files missing, 2,054 tests lost |

## What the evidence establishes

I downloaded the original CI job logs. Each pair of jobs succeeded. The historical directory contains selected lines from each log, counts per suite and the JSON produced by Exevra. The workflows had no original XML artifacts available to me. The replay converts class or file totals into JUnit XML with ordinal placeholders for test names. That permits testing suite disappearance and execution counts. It cannot reconstruct the identities of individual tests or prove detection of swaps at unchanged counts.

For each pair, I recorded the earlier run, checked the healthy input again and checked the affected input. All healthy controls exited 0. All regressions exited 1 with SUITE_BELOW_MINIMUM and SUITE_DROP_EXCEEDED. These are two findings per affected suite. The table counts distinct suites. Exevra invoked a copy command for these archived inputs. The separate native directory contains results from source experiments.

The first initialization attempt blocked two healthy Pinot suites and one CIB seven suite with no executed tests. I allowed zero for only those exact names with a protected suite rule, keeping the default minimum of one for everything else and a zero percent allowed drop. The initial errors and effective configurations are included. Cetus needed no exceptions.

## Apache Pinot

[Before, cfd14629af](https://github.com/apache/pinot/actions/runs/35892575381/job/107288546242) · [After, 33d88e480b](https://github.com/apache/pinot/actions/runs/35907389695/job/107338467553) · [Upstream fix](https://github.com/apache/pinot/pull/19651)

The original two lanes reported 114 and 317 tests, including one skipped test. After the change they reported zero and one. Two of the 49 original classes reported zero cases, which explains why Exevra flagged 46 losses when 48 class names disappeared. The suite names for the empty entries end in TPCHGeneratedQueryIntegrationTest and ControllerLeaderLocatorIntegrationTest$FakeControllerLeaderLocator.

I separately reproduced the selection failure in a small Maven project using the original Pinot ByteArrayTest and its helpers from pinot-spi. I followed the probe in the upstream fix. The build used Java 21 locally. The original integration jobs used Java 25. I did not run a full Pinot cluster. With Exevra's Maven preset, the same working directory and a single reviewed baseline, the results were as follows.

| Probe | Maven | Tests | Exevra |
| --- | --- | ---: | --- |
| Surefire 3.5.6 with TestNG provider | Success | 5 | Passed |
| Surefire 3.6.0 with JUnit Platform, same include | Success | 0 | Blocked with REPORT_MISSING |
| Same 3.6.0 provider, leading `**/` removed | Success | 5 | Passed |

The native probe lost the only report, whereas the full historical job retained one class. Those two situations produce different findings.

## Cetus

[Before, 1b68ba7b](https://github.com/cwchanap/cetus/actions/runs/44963269252/job/137026557492) · [After, 7fa09af8](https://github.com/cwchanap/cetus/actions/runs/46495614007/job/142119599127) · [Upstream fix](https://github.com/cwchanap/cetus/pull/119)

I installed the frozen dependencies of both source snapshots with Bun 1.3.14 and lifecycle scripts disabled. From each repository root I ran `bun run test:run --maxWorkers=3 --reporter=default --reporter=junit --outputFile.junit=results.xml` using Node 26.15.0. I used the first CI test pass for the historical comparison to avoid counting the coverage rerun twice.

The two local root commands passed with exactly the historical counts, 258 files before and 109 after. Exevra compared the actual Vitest XML and blocked all 149 missing web files. Running Vitest directly inside apps/web on the affected version produced **521 failures and 1,533 passes**. The missing suite therefore concealed real test failures. Some came from incompatible constructor mocks. These are not 521 confirmed product defects.

There were also two identity warnings in retained files. The rendered test names changed from +0 to 0 in gravity-flip/scoring.test.ts and from a full object to an abbreviated object in shared/src/validations.test.ts. A name change alone is weak evidence of a lost test.

## CIB seven

[Before, 627b9d23](https://github.com/cibseven/cibseven/actions/runs/34844331162/job/103976487244) · [After, de475146](https://github.com/cibseven/cibseven/actions/runs/35138150215/job/104935626154) · [Upstream fix](https://github.com/cibseven/cibseven/pull/552)

I compared the Spring 6, Spin plugin, Connect plugin and Invoice example modules. The historical logs show 51 classes before and 28 after. I counted only the original Invoice example to avoid double counting the separate Jakarta packaging. Both runs skipped the sole test in SpinJRubyScriptTaskTest. The missing methods break down into 36 Spring, 59 Spin, 19 Connect and four Invoice tests.

I built both original revisions locally on Java 21 with Maven 3.9.8. The original jobs used Java 17. I selected the 51 classes present in the baseline for both runs and built their prerequisite modules. I used Maven Central first for dependency resolution. The same list of class names is in `classes.txt`. With that file at an absolute path in `CLASS_FILE`, run from each snapshot:

```sh
classes=$(cat "$CLASS_FILE")
mvn -ntp -B -am \
  -pl engine-spring/core-6,engine-plugins/spin-plugin,engine-plugins/connect-plugin,examples/invoice \
  package "-Dtest=$classes" -Dsurefire.failIfNoSpecifiedTests=false \
  -Dcheckstyle.skip=true -Dlicense.skip=true -Dmaven.javadoc.skip=true
```

The filter lets prerequisite modules without selected tests complete. The historical CI jobs ran the full build without that filter. Both local Maven builds passed. I combined the four modules' Surefire XML suites, excluding prerequisite modules, and compared them with Exevra. The local class names, counts and skips matched the original CI logs on both revisions.

| Module | Before | After | Lost |
| --- | ---: | ---: | ---: |
| Spring 6 | 75 | 39 | 36 |
| Spin plugin | 134 | 75 | 59 |
| Connect plugin | 19 | 0 | 19 |
| Invoice | 4 | 0 | 4 |

The table includes one skipped Spin test in each column. Exevra also emitted identity warnings for ArchRulesTest and SpinScriptTaskSupportTest. Both retained their counts. Those warnings are excluded from the totals for missing tests.

## Reproduce the checks

From this directory, with Python 3.9+ and Exevra 0.7.0 available, use the following commands. Each script creates a fresh temporary results directory. You may append an absolute path to the Exevra executable if it is outside PATH.

```sh
python3 historical/reproduce.py
python3 native_check.py
python3 native/camel/check.py
python3 native/pinot/run.py
```

The first command works offline from the included public log excerpts. The second and third check retained local JUnit XML reports with environment properties and console output removed. They compare the reports by copying each input to a fresh output during the configured test command. The fourth downloads four Apache Pinot Java sources per revision and runs the Maven probe. It needs network access, Java 21 and Maven. The fixed phase reuses the affected sources with the include pattern corrected.

## Apache Camel

The MLLP class in [Camel fix #27527](https://github.com/apache/camel/pull/27527) had seven overridden methods without their own JUnit 5 annotations. We ran the original selected class before and immediately after the [2020 JUnit migration](https://github.com/apache/camel/commit/1468ba6a767a49412c117e7ef059ea75f58dbb74). Both Maven builds succeeded, but the class fell from 15 tests to eight. We also ran the affected 2026 revision and the same revision with the upstream fix applied.

| Source | Java | Maven tests | Exevra replay |
| --- | --- | ---: | --- |
| [2020 parent](https://github.com/apache/camel/commit/9ecda82cb4c8fc26f581d774c0254e1cd6ceb99d) | 11 | 15 passed | Baseline and control passed |
| [2020 migration](https://github.com/apache/camel/commit/1468ba6a767a49412c117e7ef059ea75f58dbb74) | 11 | 8 passed | Blocked |
| [2026 pre-fix](https://github.com/apache/camel/commit/7dd843696baf14aebbfc05cdb7f5daa93edf39d8) | 21 | 8 passed | Blocked |
| 2026 pre-fix with [upstream patch](https://github.com/apache/camel/pull/27527) applied | 21 | 15 passed | Passed |

All four inputs are Surefire XML generated locally from the selected MLLP class. They retain suite counts, test identities and statuses, while removing environment properties and console output. The builds did not run Camel's full test suite. For 2020, Maven 3.9.8 ran with Java 11. For 2026, the fast-build profile disables the normal test phase, so we invoked Surefire explicitly with `test surefire:test -Dquickly`; Maven 3.9.8 ran with Java 21. All runs selected `MllpTcpServerConsumerOptionalEndOfDataWithoutValidationTest` and allowed prerequisite modules to have no matching test.

To reproduce the source runs, check out each revision in a disposable Camel checkout. From its repository root, use the following command for the 2020 parent and migration revisions with Java 11:

```sh
mvn -B -ntp -pl components/camel-mllp -am test \
  -Dquickly \
  -Dtest=MllpTcpServerConsumerOptionalEndOfDataWithoutValidationTest \
  -Dsurefire.failIfNoSpecifiedTests=false
```

For the 2026 pre-fix revision, use Java 21 and add the explicit Surefire goal:

```sh
mvn -B -ntp -pl components/camel-mllp -am test surefire:test \
  -Dquickly \
  -Dtest=MllpTcpServerConsumerOptionalEndOfDataWithoutValidationTest \
  -Dsurefire.failIfNoSpecifiedTests=false
```

For the 2026 fixed run, apply the upstream PR patch to the same pre-fix revision and repeat that command. Prerequisite modules are built, but their tests are not selected. The selected class writes its XML under `components/camel-mllp/target/surefire-reports/`. These Maven builds may download dependencies and take several minutes.

The replay uses the 2020 pre-migration report as its baseline and copies each retained report into a fresh output file. With a zero-percent permitted drop, Exevra blocks both affected reports with `SUITE_DROP_EXCEEDED` and warns that seven identities are missing. The 2026 fixed report passes against that baseline. The source runs were performed separately; a live Exevra-managed Camel run has not been verified. A simple total-count check could also detect this drop. These local runs do not establish what Camel's historical CI did or prove the tests stayed absent continuously between the sampled revisions. We have not reproduced the separate Spring test class mentioned in the upstream fix.

### Source revisions

| Project | Healthy | Affected |
| --- | --- | --- |
| Apache Pinot | [cfd14629af](https://github.com/apache/pinot/commit/cfd14629af2315f8aa9e035f5d180f39c1e53453) | [33d88e480b](https://github.com/apache/pinot/commit/33d88e480ba7e05528e619c34e100b0dc3965db6) |
| CIB seven | [627b9d23](https://github.com/cibseven/cibseven/commit/627b9d234abeaed69f4452d795734b91d21cfcf3) | [de475146](https://github.com/cibseven/cibseven/commit/de475146db1f4537fa52e5f21626d3dee7ae8290) |
| Cetus | [1b68ba7b](https://github.com/cwchanap/cetus/commit/1b68ba7b48b234deb635c0e181ce40bd365d45c6) | [7fa09af8](https://github.com/cwchanap/cetus/commit/7fa09af88c270a1c9b14a1a842fb8ccb1db08611) |

## Limits

All three cases involve large drops. A check that compares total executions with a threshold could also have caught them. The additional information here is which suites disappeared. A first baseline recorded after the regression would not establish which suites previously ran. These cases do not verify equal-count substitutions, prevalence or adoption demand.
