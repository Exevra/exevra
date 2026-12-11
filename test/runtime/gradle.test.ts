import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { loadConfig } from "../../src/core/config.js";
import {
  discoverGradleModules,
  type GradleModule,
} from "../../src/runtime/gradle.js";
import { loadConfiguredReports } from "../../src/runtime/reports.js";
import { check } from "../../src/runtime/check.js";
import { record } from "../../src/runtime/record.js";

const temporaryProject = async (): Promise<string> =>
  mkdtemp(join(tmpdir(), "exevra-gradle-"));

const writeSettings = async (root: string, source: string): Promise<void> => {
  await writeFile(join(root, "settings.gradle"), source);
};

const writeDirectory = async (root: string, path: string): Promise<void> => {
  await mkdir(join(root, path), { recursive: true });
};

const writeReport = async (
  root: string,
  path: string,
  suite: string,
): Promise<void> => {
  const report = join(root, path);
  await mkdir(dirname(report), { recursive: true });
  await writeFile(
    report,
    `<testsuite name="${suite}"><testcase classname="${suite}" name="test"/></testsuite>`,
  );
};

const gradleConfig = () =>
  loadConfig({
    version: 1,
    baseline: ".exevra/baseline.json",
    command: "gradle test",
    reports: ["build/test-results/test/TEST-*.xml"],
    gradle: { modules: "auto" },
    policy: { default: { min_executed: 1, max_drop_percent: 0 } },
  });

test("uses Groovy settings when both Gradle settings files exist", async (t) => {
  const root = await temporaryProject();
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeSettings(root, "include ':groovy'\n");
  await writeFile(join(root, "settings.gradle.kts"), 'include(":kotlin")\n');
  await writeDirectory(root, "groovy");
  await writeDirectory(root, "kotlin");
  assert.deepEqual((await discoverGradleModules(root)).map(({ projectPath }) => projectPath), [":", ":groovy"]);
});

test("discovers included Gradle projects and custom project directories", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(
      root,
      "rootProject.name = 'sample'\n" +
        "include ':app', ':services:api'\n" +
        "project(':services:api').projectDir = file('components/api')\n",
    );
    await writeDirectory(root, "app");
    await writeDirectory(root, "components/api");

    assert.deepEqual(
      (await discoverGradleModules(root)).map(
        ({ path, projectPath, aggregator }): Pick<GradleModule, "path" | "projectPath" | "aggregator"> => ({
          path,
          projectPath,
          aggregator,
        }),
      ),
      [
        { path: ".", projectPath: ":", aggregator: false },
        { path: "app", projectPath: ":app", aggregator: false },
        {
          path: "components/api",
          projectPath: ":services:api",
          aggregator: false,
        },
      ],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("discovers Kotlin DSL includes and falls back to the root project", async () => {
  const root = await temporaryProject();
  try {
    await writeFile(
      join(root, "settings.gradle.kts"),
      'rootProject.name = "sample"\ninclude("app", "services:api")\n',
    );
    await writeDirectory(root, "app");
    await writeDirectory(root, "services/api");

    assert.deepEqual(
      (await discoverGradleModules(root)).map(({ path, projectPath }) => ({
        path,
        projectPath,
      })),
      [
        { path: ".", projectPath: ":" },
        { path: "app", projectPath: ":app" },
        { path: "services", projectPath: ":services" },
        { path: "services/api", projectPath: ":services:api" },
      ],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const fallback = await temporaryProject();
  try {
    assert.deepEqual(await discoverGradleModules(fallback), [
      { path: ".", projectPath: ":", aggregator: false },
    ]);
  } finally {
    await rm(fallback, { recursive: true, force: true });
  }
});

test("falls back to the root project when settings contain no includes", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "rootProject.name = 'sample'\n");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");

    assert.deepEqual(await discoverGradleModules(root), [
      { path: ".", projectPath: ":", aggregator: false },
    ]);
    const result = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(result.missingReports, []);
    assert.deepEqual(result.suites.map(({ name }) => name), ["root"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("reports a missing included Gradle project directory", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':missing')\n");

    await assert.rejects(
      discoverGradleModules(root),
      /Gradle module directory is missing: missing/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("collects standard Gradle reports for every included project", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':app', ':services:api')\n");
    await writeDirectory(root, "app");
    await writeDirectory(root, "services/api");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await writeReport(root, "app/build/test-results/test/TEST-app.xml", "app");
    await writeReport(
      root,
      "services/api/build/test-results/test/TEST-api.xml",
      "api",
    );

    const result = await loadConfiguredReports(root, gradleConfig());

    assert.deepEqual(result.missingReports, []);
    assert.deepEqual(result.unreadableReports, []);
    assert.deepEqual(result.suites.map(({ name }) => name), ["api", "app", "root"]);
    assert.deepEqual(
      result.reportPaths.map((path) => relative(root, path)),
      [
        "app/build/test-results/test/TEST-app.xml",
        "build/test-results/test/TEST-root.xml",
        "services/api/build/test-results/test/TEST-api.xml",
      ],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("collects implicit Gradle parent reports and requires them when the parent has tests", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':services:api')\n");
    await writeDirectory(root, "services/src/test/java");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await writeReport(root, "services/build/test-results/test/TEST-services.xml", "services");
    await writeReport(root, "services/api/build/test-results/test/TEST-api.xml", "api");
    const complete = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(complete.suites.map(({ name }) => name), ["api", "root", "services"]);
    assert.deepEqual(complete.missingReports, []);
    await rm(join(root, "services/build/test-results/test/TEST-services.xml"));
    const missing = await loadConfiguredReports(root, gradleConfig());
    assert.ok(missing.missingReports.includes("services/build/test-results/test/TEST-*.xml"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("implicit Gradle parents without tests do not require reports", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':services:api')\n");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await writeReport(root, "services/api/build/test-results/test/TEST-api.xml", "api");
    const result = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(result.missingReports, []);
    assert.deepEqual(result.suites.map(({ name }) => name), ["api", "root"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("cleans and checks implicit parent reports against the recorded baseline", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':services:api')\n");
    await writeDirectory(root, "services/src/test/java");
    await writeDirectory(root, "services/api");
    const configPath = join(root, ".exevra.yml");
    await writeFile(configPath, JSON.stringify({ version: 1, baseline: "baseline.json", command: "node runner.mjs", reports: ["build/test-results/test/TEST-*.xml"], gradle: { modules: "auto" }, policy: { default: { min_executed: 1, max_drop_percent: 0 } } }));
    await writeFile(join(root, "runner.mjs"), `import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
for (const [dir, name] of [['build/test-results/test', 'root'], ['services/build/test-results/test', 'services'], ['services/api/build/test-results/test', 'api']]) {
  if (name === 'services' && existsSync('skip-parent')) continue;
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + '/TEST-' + name + '.xml', '<testsuite name="' + name + '"><testcase name="test"/></testsuite>');
}`);
    await record({ configPath });
    await writeFile(join(root, "skip-parent"), "");
    const result = await check({ configPath });
    assert.ok(result.findings.some(({ code }) => code === "REPORT_MISSING"));
    await assert.rejects(readFile(join(root, "services/build/test-results/test/TEST-services.xml")));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("finds custom directories assigned to implicit Gradle parents", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':services:api')\nproject(':services').projectDir = file('components')\n");
    await writeDirectory(root, "services/api");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await writeReport(root, "components/build/test-results/test/TEST-parent.xml", "parent");
    await writeReport(root, "services/api/build/test-results/test/TEST-api.xml", "api");
    const result = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(result.suites.map(({ name }) => name), ["api", "parent", "root"]);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("makes a missing Gradle project report visible", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':app', ':services:api')\n");
    await writeDirectory(root, "app");
    await writeDirectory(root, "services/api");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await writeReport(root, "app/build/test-results/test/TEST-app.xml", "app");

    const result = await loadConfiguredReports(root, gradleConfig());

    assert.deepEqual(result.suites.map(({ name }) => name), ["app", "root"]);
    assert.deepEqual(result.missingReports, [
      "services/api/build/test-results/test/TEST-*.xml",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("makes an unreadable Gradle report directory visible", async () => {
  const root = await temporaryProject();
  const reports = join(root, "app/build/test-results/test");
  try {
    await writeSettings(root, "include(':app')\n");
    await writeDirectory(root, "app");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await mkdir(reports, { recursive: true });
    await chmod(reports, 0o000);

    const result = await loadConfiguredReports(root, gradleConfig());

    assert.deepEqual(result.missingReports, []);
    assert.deepEqual(result.unreadableReports, [
      "app/build/test-results/test/TEST-*.xml",
    ]);
  } finally {
    await chmod(reports, 0o700).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

test("includes root Gradle reports and requires them when root has tests", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':app')\n");
    await writeDirectory(root, "app");
    await writeDirectory(root, "src/test/java");
    await writeReport(root, "app/build/test-results/test/TEST-app.xml", "app");
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    const complete = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(complete.suites.map(({ name }) => name), ["app", "root"]);
    await rm(join(root, "build/test-results/test/TEST-root.xml"));
    const missing = await loadConfiguredReports(root, gradleConfig());
    assert.ok(missing.missingReports.some((path) => path.startsWith("build/test-results/test/")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("requires root reports even when root tests use custom source directories", async () => {
  const root = await temporaryProject();
  try {
    await writeSettings(root, "include(':app')\n");
    await writeDirectory(root, "app");
    await writeFile(join(root, "build.gradle"), "sourceSets.test.java.srcDirs = ['custom-tests']\n");
    await writeReport(root, "app/build/test-results/test/TEST-app.xml", "app");
    const result = await loadConfiguredReports(root, gradleConfig());
    assert.ok(result.missingReports.includes("build/test-results/test/TEST-*.xml"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("retains unreadable Gradle report paths in diagnostics", async () => {
  const root = await temporaryProject();
  const report = join(root, "build/test-results/test/TEST-root.xml");
  try {
    await writeReport(root, "build/test-results/test/TEST-root.xml", "root");
    await chmod(report, 0o000);
    const result = await loadConfiguredReports(root, gradleConfig());
    assert.deepEqual(result.unreadableReports, ["build/test-results/test/TEST-root.xml"]);
    assert.deepEqual(result.reportPaths, [report]);
  } finally {
    await chmod(report, 0o600).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});
