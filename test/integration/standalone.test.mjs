import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("standalone CLI detects a missing suite without Node or npm on PATH", (t) => {
  const root = mkdtempSync(join(tmpdir(), "exevra-bin-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  const name = `exevra-v${version}-${process.platform}-${process.arch}.tar.gz`;
  const archive = join("artifacts/standalone", name);
  const hash = createHash("sha256").update(readFileSync(archive)).digest("hex");
  assert.equal(readFileSync(archive + ".sha256", "utf8"), `${hash}  ${name}\n`);
  const licenses = ["Exevra", "Node", "re2js", "saxes", "xmlchars", "yaml"].map(dep => `licenses/${dep}.txt`);
  const members = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(members.sort(), ["exevra", "licenses/", ...licenses].sort());
  execFileSync("tar", ["-xzf", archive, "-C", root]);
  for (const path of ["exevra", ...licenses]) {
    const stat = lstatSync(join(root, path));
    assert.ok(stat.isFile() && stat.size > 0, path);
  }
  for (const cmd of ["bash", "cp"]) symlinkSync("/bin/" + cmd, join(root, cmd));
  const cwd = join(root, "project");
  mkdirSync(cwd);
  const run = (status, ...args) => {
    const result = spawnSync("exevra", args, { cwd, env: { PATH: root, HOME: root }, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stdout + result.stderr);
    return result.stdout;
  };
  assert.match(run(0, "--help"), /init/);
  const report = (...names) => writeFileSync(join(cwd, "input.xml"),
    "<testsuites>" + names.map(name =>
      `<testsuite name="${name}" tests="1"><testcase classname="${name}" name="works"/></testsuite>`
    ).join("") + "</testsuites>");
  report("Checkout", "Refund");
  run(0, "init", "--command", "cp input.xml report.xml", "--report", "report.xml");
  JSON.parse(run(0, "check", "--format", "json"));
  report("Checkout");
  const result = run(1, "check", "--format", "json");
  JSON.parse(result);
  assert.match(result, /SUITE_DROP_EXCEEDED/);
  assert.match(result, /Refund/);
  run(2, "--unknown");
});
