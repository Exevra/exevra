import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import test from "node:test";
import { loadConfig } from "../../src/core/config.js";
import { evaluate } from "../../src/core/evaluate.js";
import { parseJunit, testIdHashes, testIdsHash } from "../../src/core/junit.js";
import type { Baseline, Config, CanonicalSuite } from "../../src/core/model.js";

const config: Config = {
  version: 1,
  baseline: ".exevra/baseline.json",
  command: "npm test",
  reports: ["junit.xml"],
  watched: ["runner-config.json"],
  policy: {
    default: {
      minExecuted: 1,
      maxDropPercent: 0,
      identity: "off",
      identityDetails: "counts",
    },
    protectedSuites: [],
  },
};
const suites = (name: string, executed: number): CanonicalSuite[] => [
  { name, executed, skipped: 0, tests: [] },
];

test("protected-suite matching handles hostile names in bounded time", () => {
  const moduleUrl = pathToFileURL(resolve("build/src/core/identity.js")).href;
  const source = `import { resolveSuitePolicy } from ${JSON.stringify(moduleUrl)};
    const config = { policy: { default: { minExecuted: 1 }, protectedSuites: [{ match: '^(a+)+$', minExecuted: 2 }] } };
    if (resolveSuitePolicy(config, 'a'.repeat(100) + '!').minExecuted !== 1) process.exit(1);
    if (resolveSuitePolicy(config, 'aaaa').minExecuted !== 2) process.exit(1);`;
  execFileSync(process.execPath, ["--input-type=module", "-e", source], { timeout: 3000 });
});
const baseline = (executed: number, name = "unit"): Baseline => ({
  schemaVersion: 1,
  generatedAt: "2026-08-11T00:00:00.000Z",
  command: "npm test",
  reports: ["junit.xml"],
  suites: [
    { name, executed, skipped: 0, testIdsHash: `sha256:${"a".repeat(64)}` },
  ],
});
const codes = (input: Parameters<typeof evaluate>[0]) =>
  evaluate(input).findings.map((finding) => finding.code);
const identityConfig = (
  identity?: "off" | "warn" | "enforce",
  identityDetails?: "counts" | "names",
): Config =>
  loadConfig({
    version: 1,
    baseline: ".exevra/baseline.json",
    command: "npm test",
    reports: ["junit.xml"],
    policy: {
      default: {
        min_executed: 1,
        max_drop_percent: 0,
        ...(identity === undefined ? {} : { identity }),
        ...(identityDetails === undefined
          ? {}
          : { identity_details: identityDetails }),
      },
    },
  });
const protectedIdentityConfig = (
  identity: "off" | "warn" | "enforce",
  protectedIdentity: "off" | "warn" | "enforce",
): Config =>
  loadConfig({
    version: 1,
    baseline: ".exevra/baseline.json",
    command: "npm test",
    reports: ["junit.xml"],
    policy: {
      default: {
        min_executed: 1,
        max_drop_percent: 0,
        identity,
      },
      pattern_engine: "re2",
      protected_suites: [
        {
          name: "unit",
          match: "^unit$",
          min_executed: 1,
          max_drop_percent: 0,
          identity: protectedIdentity,
        },
      ],
    },
  });
const identitySuite = (ids: string[]): CanonicalSuite[] => [
  {
    name: "unit",
    tests: ids.map((id) => ({ id, status: "passed" })),
    executed: ids.length,
    skipped: 0,
  },
];
const identityBaseline = (ids: string[]): Baseline => ({
  schemaVersion: 1,
  generatedAt: "2026-08-11T00:00:00.000Z",
  command: "npm test",
  reports: ["junit.xml"],
  suites: [
    {
      name: "unit",
      executed: ids.length,
      skipped: 0,
      testIdsHash: testIdsHash(
        ids.map((id) => ({ id, status: "passed" as const })),
      ),
    },
  ],
});
const detailedIdentityBaseline = (
  ids: string[],
  includeNames = false,
): Baseline => ({
  schemaVersion: 1,
  generatedAt: "2026-08-11T00:00:00.000Z",
  command: "npm test",
  reports: ["junit.xml"],
  suites: [
    {
      name: "unit",
      executed: ids.length,
      skipped: 0,
      testIdsHash: testIdsHash(
        ids.map((id) => ({ id, status: "passed" as const })),
      ),
      testIdHashes: testIdHashes(
        ids.map((id) => ({ id, status: "passed" as const })),
      ),
      ...(includeNames ? { testIds: [...ids].sort() } : {}),
    },
  ],
});
const codeAndSeverity = (input: Parameters<typeof evaluate>[0]) =>
  evaluate(input).findings.map((finding) => [
    finding.code,
    finding.severity,
  ]);

test("swapped skips respect default, protected and disabled identity policies", () => {
  const baseline = detailedIdentityBaseline(["a", "b"]);
  const suite = baseline.suites[0]!;
  suite.executed = suite.skipped = 1;
  suite.skippedTestIdHashes = testIdHashes([{ id: "b", status: "skipped" }]);
  const currentSuites = identitySuite(["b", "a"]);
  const current = currentSuites[0]!;
  current.executed = current.skipped = 1;
  current.tests[1]!.status = "skipped";
  const input = { baseline, currentSuites };
  const result = evaluate({ ...input, config: identityConfig() });
  assert.deepEqual(result.identityDiffs, []);
  assert.equal(result.findings[0]?.newlySkippedTestCount, 1);
  assert.deepEqual(codeAndSeverity({ ...input, config: identityConfig() }),
    [["TESTS_NEWLY_SKIPPED", "warning"]]);
  assert.deepEqual(codeAndSeverity({ ...input, config: protectedIdentityConfig("off", "enforce") }),
    [["TESTS_NEWLY_SKIPPED", "error"]]);
  assert.deepEqual(codeAndSeverity({ ...input, config: protectedIdentityConfig("enforce", "off") }), []);
  delete suite.skippedTestIdHashes;
  assert.deepEqual(codeAndSeverity({ ...input, config: identityConfig("enforce") }),
    [["SKIP_BASELINE_INCOMPLETE", "warning"]]);
});

test("skip detection accounts for duplicate IDs, additions and independently restored tests", () => {
  const baseline = detailedIdentityBaseline(["a", "a", "b"], true);
  const suite = baseline.suites[0]!;
  suite.executed = 2;
  suite.skipped = 1;
  suite.skippedTestIdHashes = testIdHashes([{ id: "a", status: "skipped" }]);
  const config = identityConfig("enforce", "names");
  const run = (executed: string[], skipped: string[]) => evaluate({
    config, baseline,
    currentSuites: [{
      name: "unit", executed: executed.length, skipped: skipped.length,
      tests: [
        ...executed.map(id => ({ id, status: "passed" as const })),
        ...skipped.map(id => ({ id, status: "skipped" as const })),
      ],
    }],
  });
  assert.deepEqual(run(["b", "a"], ["a"]).findings, []);
  assert.deepEqual(run(["a", "b", "a"], []).findings, []);
  const added = run(["b", "a"], ["a", "a", "c"]);
  assert.deepEqual(added.findings.map(f => f.code), ["TEST_IDENTITIES_CHANGED"]);
  const changed = run(["b", "d"], ["a", "a", "c"]);
  assert.deepEqual(changed.findings.map(f => f.code), ["TEST_IDENTITIES_CHANGED", "TESTS_NEWLY_SKIPPED"]);
  assert.deepEqual(changed.identityDiffs, [{
    suite: "unit", missingTestIds: [], addedTestIds: ["c", "d"], newlySkippedTestIds: ["a"],
  }]);
});

test("a baseline with no skips needs no extra fingerprints for skip detection", () => {
  const baseline = detailedIdentityBaseline(["a", "b"]);
  const currentSuites = identitySuite(["a", "b"]);
  currentSuites[0]!.executed = currentSuites[0]!.skipped = 1;
  currentSuites[0]!.tests[0]!.status = "skipped";
  const result = evaluate({ baseline, currentSuites, config: identityConfig("enforce", "names") });
  assert.deepEqual(result.findings.map(f => f.code), ["SUITE_DROP_EXCEEDED", "TESTS_NEWLY_SKIPPED"]);
  assert.deepEqual(result.identityDiffs, []);
});

test("passes a conforming suite and reports independent zero execution", () => {
  assert.deepEqual(
    codes({
      config,
      baseline: baseline(10),
      currentSuites: suites("unit", 10),
    }),
    [],
  );
  assert.deepEqual(
    codes({ config, baseline: baseline(10), currentSuites: suites("unit", 0) }),
    ["NO_TESTS_EXECUTED", "SUITE_BELOW_MINIMUM", "SUITE_DROP_EXCEEDED"],
  );
});

test("uses first matching protected policy for minimum and drop breaches", () => {
  const protectedConfig: Config = {
    ...config,
    policy: {
      ...config.policy,
      protectedSuites: [
        {
          name: "api",
          match: "^unit(?:[./:].*)?$",
          minExecuted: 10,
          maxDropPercent: 0,
          identity: "off",
          identityDetails: "counts",
        },
      ],
    },
  };
  assert.deepEqual(
    codes({
      config: protectedConfig,
      baseline: baseline(10, "unit/api"),
      currentSuites: suites("unit/api", 9),
    }),
    ["SUITE_BELOW_MINIMUM", "SUITE_DROP_EXCEEDED"],
  );
});

test("emits watched-config signal only with an execution breach", () => {
  assert.deepEqual(
    codes({
      config,
      baseline: baseline(10),
      currentSuites: suites("unit", 8),
      changedPaths: ["runner-config.json"],
    }),
    ["SUITE_DROP_EXCEEDED", "WATCHED_CONFIG_CHANGED_WITH_SIGNAL_DROP"],
  );
  assert.deepEqual(
    codes({
      config,
      baseline: baseline(10),
      currentSuites: suites("unit", 10),
      changedPaths: ["runner-config.json"],
    }),
    [],
  );
});

test("watched wildcards match changed filenames with line breaks", () => {
  const result = evaluate({
    config: { ...config, watched: ["src/*"] },
    baseline: baseline(10),
    currentSuites: suites("unit", 8),
    changedPaths: ["src/line\nbreak.txt"],
  });
  assert.ok(result.findings.some((finding) => finding.code === "WATCHED_CONFIG_CHANGED_WITH_SIGNAL_DROP"));
});

test("reports a missing or incompatible baseline before comparison", () => {
  assert.deepEqual(codes({ config, currentSuites: suites("unit", 10) }), [
    "BASELINE_MISSING",
  ]);
  assert.deepEqual(
    codes({
      config,
      baseline: { ...baseline(10), schemaVersion: 2 },
      currentSuites: suites("unit", 10),
    }),
    ["BASELINE_SCHEMA_UNSUPPORTED"],
  );
});

test("reports test identity drift at the configured severity", () => {
  const changed = identitySuite(["one", "three"]);
  const base = identityBaseline(["one", "two"]);
  assert.deepEqual(
    codeAndSeverity({
      config: identityConfig(),
      baseline: base,
      currentSuites: changed,
    }),
    [["TEST_IDENTITIES_CHANGED", "warning"]],
  );
  assert.deepEqual(
    codeAndSeverity({
      config: identityConfig("enforce"),
      baseline: base,
      currentSuites: changed,
    }),
    [["TEST_IDENTITIES_CHANGED", "error"]],
  );
  assert.deepEqual(
    codeAndSeverity({
      config: identityConfig("off"),
      baseline: base,
      currentSuites: changed,
    }),
    [],
  );
  assert.deepEqual(
    codeAndSeverity({
      config: identityConfig(),
      baseline: base,
      currentSuites: identitySuite(["one", "two"]),
    }),
    [],
  );
});

test("keeps suite drops as errors when test identities also change", () => {
  assert.deepEqual(
    codeAndSeverity({
      config: identityConfig(),
      baseline: identityBaseline(["one", "two"]),
      currentSuites: identitySuite(["one"]),
    }),
    [
      ["SUITE_DROP_EXCEEDED", "error"],
      ["TEST_IDENTITIES_CHANGED", "warning"],
    ],
  );
});

test("uses protected-suite identity overrides during evaluation", () => {
  const baseline = identityBaseline(["one", "two"]);
  const changed = identitySuite(["one", "three"]);
  assert.deepEqual(
    codeAndSeverity({
      config: protectedIdentityConfig("off", "enforce"),
      baseline,
      currentSuites: changed,
    }),
    [["TEST_IDENTITIES_CHANGED", "error"]],
  );
  assert.deepEqual(
    codeAndSeverity({
      config: protectedIdentityConfig("enforce", "off"),
      baseline,
      currentSuites: changed,
    }),
    [],
  );
});

test("does not expose test identifiers or hashes in identity findings", () => {
  const baseline = identityBaseline(["one", "two"]);
  const result = evaluate({
    config: identityConfig(),
    baseline,
    currentSuites: identitySuite(["one", "three"]),
  });
  const finding = result.findings.find(
    (item) => item.code === "TEST_IDENTITIES_CHANGED",
  );
  assert.ok(finding);
  assert.equal(finding.message.includes("one"), false);
  assert.equal(finding.message.includes("three"), false);
  assert.equal(finding.message.includes(baseline.suites[0]!.testIdsHash), false);
  assert.equal(finding.remediation.includes("one"), false);
  assert.equal(finding.remediation.includes("three"), false);
  assert.equal(
    finding.remediation.includes(baseline.suites[0]!.testIdsHash),
    false,
  );
});

test("identity count baseline reports exact missing and added counts", () => {
  const alpha = "unit.alpha\u001fone";
  const beta = "unit.beta\u001ftwo";
  const gamma = "unit.gamma\u001fthree";
  const delta = "unit.delta\u001ffour";
  const result = evaluate({
    config: identityConfig("warn", "counts"),
    baseline: detailedIdentityBaseline([alpha, beta]),
    currentSuites: identitySuite([alpha, gamma, delta]),
  });
  const finding = result.findings.find(
    (item) => item.code === "TEST_IDENTITIES_CHANGED",
  );

  assert.deepEqual(
    [finding?.missingTestCount, finding?.addedTestCount],
    [1, 2],
  );
  assert.deepEqual(Reflect.get(result, "identityDiffs"), []);
});

test("duplicate identity values use multiset arithmetic", () => {
  const alpha = "unit.alpha\u001fone";
  const beta = "unit.beta\u001ftwo";
  const result = evaluate({
    config: identityConfig("warn", "counts"),
    baseline: detailedIdentityBaseline([alpha, alpha, beta]),
    currentSuites: identitySuite([alpha, beta, beta]),
  });
  const finding = result.findings.find(
    (item) => item.code === "TEST_IDENTITIES_CHANGED",
  );

  assert.deepEqual(
    [finding?.missingTestCount, finding?.addedTestCount],
    [1, 1],
  );
});

test("legacy identity baseline asks the user to re-record without counts", () => {
  const result = evaluate({
    config: identityConfig(),
    baseline: identityBaseline(["unit.alpha\u001fone", "unit.beta\u001ftwo"]),
    currentSuites: identitySuite([
      "unit.alpha\u001fone",
      "unit.gamma\u001fthree",
    ]),
  });
  const finding = result.findings.find(
    (item) => item.code === "TEST_IDENTITIES_CHANGED",
  );

  assert.deepEqual(
    [finding?.missingTestCount, finding?.addedTestCount],
    [undefined, undefined],
  );
  assert.match(finding?.remediation ?? "", /re-record/i);
});

test("identity names baseline keeps sorted raw differences internal", () => {
  const alpha = "unit.alpha\u001fone";
  const beta = "unit.beta\u001ftwo";
  const gamma = "unit.gamma\u001fthree";
  const delta = "unit.delta\u001ffour";
  const result = evaluate({
    config: identityConfig("warn", "names"),
    baseline: detailedIdentityBaseline([gamma, alpha, beta], true),
    currentSuites: identitySuite([delta, alpha]),
  });

  assert.deepEqual(Reflect.get(result, "identityDiffs"), [
    {
      suite: "unit",
      missingTestIds: [beta, gamma],
      addedTestIds: [delta],
    },
  ]);
});

test("identity names policy keeps a count baseline count-only until re-recorded", () => {
  const result = evaluate({
    config: identityConfig("warn", "names"),
    baseline: detailedIdentityBaseline(
      ["unit.alpha\u001fone", "unit.beta\u001ftwo"],
    ),
    currentSuites: identitySuite([
      "unit.alpha\u001fone",
      "unit.gamma\u001fthree",
    ]),
  });
  const finding = result.findings.find(
    (item) => item.code === "TEST_IDENTITIES_CHANGED",
  );

  assert.deepEqual(
    [finding?.missingTestCount, finding?.addedTestCount],
    [1, 1],
  );
  assert.match(finding?.remediation ?? "", /re-record/i);
  assert.deepEqual(Reflect.get(result, "identityDiffs"), []);
});

test("protected suite detail policy overrides the default", () => {
  const alpha = "unit.alpha\u001fone";
  const beta = "unit.beta\u001ftwo";
  const gamma = "unit.gamma\u001fthree";
  const result = evaluate({
    config: loadConfig({
      version: 1,
      baseline: ".exevra/baseline.json",
      command: "npm test",
      reports: ["junit.xml"],
      policy: {
        default: {
          min_executed: 1,
          max_drop_percent: 0,
          identity_details: "counts",
        },
        pattern_engine: "re2",
        protected_suites: [
          {
            name: "unit names",
            match: "^unit$",
            min_executed: 1,
            max_drop_percent: 0,
            identity_details: "names",
          },
        ],
      },
    }),
    baseline: detailedIdentityBaseline([alpha, beta], true),
    currentSuites: identitySuite([alpha, gamma]),
  });

  assert.deepEqual(Reflect.get(result, "identityDiffs"), [
    {
      suite: "unit",
      missingTestIds: [beta],
      addedTestIds: [gamma],
    },
  ]);
});

test("identity enforcement detects ambiguous newline-delimited legacy hashes", () => {
  const xml = (first: string, second: string) => `<testsuite name="unit">${first}${second}</testsuite>`;
  const previous = parseJunit(xml('<testcase classname="a" name="b&#10;c"/>', '<testcase classname="d" name="e"/>'), "before.xml")[0]!.tests.map(({ id }) => id);
  const current = parseJunit(xml('<testcase classname="a" name="b"/>', '<testcase classname="c&#10;d" name="e"/>'), "after.xml")[0]!.tests.map(({ id }) => id);
  const before = detailedIdentityBaseline(previous);
  const after = identitySuite(current);
  assert.equal(before.suites[0]!.testIdsHash, testIdsHash(after[0]!.tests));
  const input = { config: identityConfig("enforce"), baseline: before, currentSuites: after };
  assert.ok(evaluate(input).findings.some((finding) => finding.code === "TEST_IDENTITIES_CHANGED" && finding.severity === "error"));
  assert.ok(evaluate({ ...input, baseline: identityBaseline(previous) }).findings.some((finding) => finding.code === "TEST_IDENTITIES_CHANGED" && finding.severity === "error"));
  assert.deepEqual(evaluate({ ...input, currentSuites: identitySuite(previous) }).findings, []);
});
