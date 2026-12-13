import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import test from "node:test";

const execute = promisify(execFile);
const cli = resolve("build/src/cli/index.js");

test("pytest demo passes, detects a simulated skip, and recovers", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "exevra-pytest-demo-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(resolve("examples/pytest-async"), root, { recursive: true });
  const env = { ...process.env };
  delete env.PYTEST_DISABLE_PLUGIN_AUTOLOAD;
  delete env.PYTEST_ADDOPTS;
  delete env.EXEVRA_DEMO_SKIP_ASYNC;
  const run = async (command, args, extraEnv = {}) => {
    try {
      const result = await execute(command, args, { cwd: root, env: { ...env, ...extraEnv } });
      return { code: 0, ...result };
    } catch (error) {
      return { code: error.code, stdout: error.stdout ?? "", stderr: error.stderr ?? "" };
    }
  };

  const healthy = await run("python3", ["-m", "pytest", "-q"]);
  assert.equal(healthy.code, 0, healthy.stderr);
  assert.match(healthy.stdout, /2 passed/);
  const init = await run(process.execPath, [cli, "init", "--pytest"]);
  assert.equal(init.code, 0, init.stderr);
  assert.equal((await run(process.execPath, [cli, "check"])).code, 0);

  const skip = { EXEVRA_DEMO_SKIP_ASYNC: "1" };
  const pytest = await run("python3", ["-m", "pytest", "-q"], skip);
  assert.equal(pytest.code, 0, pytest.stderr);
  assert.match(pytest.stdout, /1 passed, 1 skipped/);
  const checked = await run(process.execPath, [cli, "check"], skip);
  assert.equal(checked.code, 1, checked.stderr);
  assert.match(checked.stdout, /SUITE_DROP_EXCEEDED/);
  assert.match(checked.stdout, /TESTS_NEWLY_SKIPPED/);
  assert.equal((await run(process.execPath, [cli, "check"])).code, 0);
});
