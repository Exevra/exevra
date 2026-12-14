# Jackson Avro: find a missing parameter combination

This experiment runs a real Jackson Avro test through Exevra 0.7.0. It records eight passing combinations, deliberately removes one, and checks that Maven still succeeds while Exevra identifies the missing combination. It then restores the test and checks that Exevra passes again.

The experiment uses Jackson's [`AvroIgnoreTest`](https://github.com/FasterXML/jackson-dataformats-binary/blob/153a4334c5092d692ac6f9af2ab7b3e043833ef4/avro/src/test/java/com/fasterxml/jackson/dataformat/avro/interop/annotations/AvroIgnoreTest.java) at revision [`153a4334`](https://github.com/FasterXML/jackson-dataformats-binary/commit/153a4334c5092d692ac6f9af2ab7b3e043833ef4), which contains the [JUnit 5 interop fix](https://github.com/FasterXML/jackson-dataformats-binary/pull/811). The removed combination is a deliberate modification for this proof; it is **not** a reproduction of that historical discovery failure.

## Run it

You need Git, Bash, Python 3, Java 21, Maven and [Exevra 0.7.0](https://github.com/Exevra/exevra/releases/tag/v0.7.0) or later on your `PATH`. The source experiments were tested with Maven 3.9.8 and Java 21. Maven and Git need network access to download Jackson and its dependencies. A first run may take several minutes.

This proof is currently on the `feat/jackson-avro-proof` branch. Clone that branch and run the script from its repository root:

```sh
git clone --branch feat/jackson-avro-proof https://github.com/Exevra/exevra.git exevra-jackson-proof
cd exevra-jackson-proof
bash examples/jackson-avro-proof/reproduce.sh
```

If the Exevra executable is not on `PATH`, provide its path:

```sh
EXEVRA_BIN=/absolute/path/to/exevra bash examples/jackson-avro-proof/reproduce.sh
```

The script makes a new temporary Jackson clone, applies the two patches only there, and prints the checkout and log directory. It never changes an existing Jackson checkout. It runs Maven through Exevra in each phase and exits nonzero if the expected result is absent.

Expected result, shortened to show the relevant information:

```text
Healthy: 8 executed, 0 skipped; Exevra passed.
Changed: Maven ran 7 combinations and passed; Exevra blocked:
[TEST_IDENTITIES_CHANGED] ... missing: ... Apache to Jackson with Apache schema ... testFieldIgnored() ...
Restored: Exevra passed.
```

Exevra 0.7.0 prints the class name and a JSON-escaped identity. In the changed run, `SUITE_DROP_EXCEEDED` is also reported. Check `healthy.log`, `missing.log`, and `restored.log` in the printed temporary directory for the full Maven and Exevra output.

### Try the readable output on this branch

The branch also contains a presentation improvement that is not included in the published 0.7.0 release. To try it, install Node.js 22 or later, then build the local CLI and pass its wrapper to the proof script:

```sh
npm ci
npm run build
EXEVRA_BIN="$(pwd)/examples/jackson-avro-proof/development-exevra.sh" \
  bash examples/jackson-avro-proof/reproduce.sh
```

The changed run groups the missing identity under the suite without exposing the internal separator or double-escaping the hierarchy:

```text
[TEST_IDENTITIES_CHANGED] com.fasterxml.jackson.dataformat.avro.interop.annotations.AvroIgnoreTest
  Missing (1):
    - ["Apache to Jackson with Apache schema", "testFieldIgnored()"]
```

The formatting improvement does not change baseline identities, comparison rules, or the default privacy policy. Node.js is only needed to run this branch's development build; the released standalone executable does not require it.

### Run the full Avro module

The smaller proof is useful for seeing one missing combination. To check how the same change affects the full Avro test module, run:

```sh
EXEVRA_JACKSON_SCOPE=avro bash examples/jackson-avro-proof/reproduce.sh
```

This uses [`exevra-full.yml`](./exevra-full.yml), which removes the one-class test selector. In a local run, Maven reported 1,501 tests, including 50 skipped, both when recording the baseline and on an unchanged control run; Exevra passed both. After removing the combination, Maven still succeeded with 1,335 tests, including 43 skipped. Exevra blocked with 22 suite-drop findings and 23 identity-change findings; the missing combination's name appeared in each affected identity detail. Restoring the combination made the check pass again. These are the results of this controlled local experiment, not evidence of long-term false-positive rates.

## What changes in Jackson?

[`enable-reporting.patch`](./enable-reporting.patch) adds `junit-platform-reporting` 1.14.3 as a test dependency and enables event-based Open Test Reporting in Surefire. It writes `avro/target/open-test-report/open-test-report.xml`. This format retains the parameterized class's descriptive combination names in the event hierarchy. It is separate from Surefire's normal XML.

[`exevra.yml`](./exevra.yml) selects only `AvroIgnoreTest`, uses that event report, allows no execution drop, and sets `identity: enforce` and `identity_details: names`. The latter stores readable test identities in the baseline; teams should consider whether test names contain sensitive data before committing them. The exact test selector is appropriate for this small experiment, not a recommendation to narrow Jackson's CI suite. The Maven preset is intentionally not used because it discovers standard Surefire XML rather than this report path.

[`remove-combination.patch`](./remove-combination.patch) deletes the first row from `InteropTestBase.getParameters()`, the `Apache to Jackson with Apache schema` combination. The script applies it after recording and checking the healthy baseline, then reverses it before the final check. Maven continues to run the seven remaining combinations and exits successfully.

## Try the steps manually

From the Exevra repository root, use a disposable directory:

```sh
proof_dir="$(pwd)/examples/jackson-avro-proof"
git clone https://github.com/FasterXML/jackson-dataformats-binary.git jackson-avro-proof
cd jackson-avro-proof
git checkout --detach 153a4334c5092d692ac6f9af2ab7b3e043833ef4
git apply "$proof_dir/enable-reporting.patch"
cp "$proof_dir/exevra.yml" .exevra.yml

exevra record
exevra check

git apply "$proof_dir/remove-combination.patch"
exevra check  # Expected: exit 1, despite Maven BUILD SUCCESS.

git apply -R "$proof_dir/remove-combination.patch"
exevra check  # Expected: exit 0.
```

Review the generated `exevra-baseline.json`: it should contain one suite with eight executed tests and eight readable identities. In a real project, confirm that the baseline represents the tests expected to run before relying on it. Exevra cannot discover combinations already absent when the baseline was recorded.

## Scope and limitations

- The default demonstrates a deliberately removed combination in one test class. The optional mode runs the full Avro module. Neither reproduces Jackson's historical CI or implies that Jackson uses or endorses Exevra.
- A simple count check also detects this 8-to-7 drop. The additional result here is the missing combination's name.
- Test identity depends on distinct, stable report display names. Renaming a combination can produce an identity finding even if it still runs; duplicate or indexed names can be ambiguous. The baseline and policies must be reviewed when tests legitimately change.
- Exevra 0.7.0 supports the event-based Open Test Reporting 0.2 format for JUnit events with Java class sources. It does not read the hierarchical format. Don't configure both Surefire and event reports for the same tests, since that would count them twice. Parallel forks need separate report paths.
- The pinned Jackson commit and Maven dependencies can change availability over time. This proof is not a ready-made PR or a claim that maintaining the integration in Jackson would be worthwhile.
