import { strict as assert } from "node:assert";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const root = resolve(import.meta.dirname, "../..");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const archive = "exevra-v" + version + "-" + process.platform + "-" + process.arch + ".tar.gz";
const source = join(root, "artifacts/standalone", archive);

function setup(t) {
  const work = mkdtempSync(join(tmpdir(), "exevra-installer-test-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const fixtures = join(work, "fixtures");
  const bin = join(work, "bin");
  const home = join(work, "home");
  mkdirSync(fixtures);
  mkdirSync(bin);
  mkdirSync(home);
  copyFileSync(source, join(fixtures, archive));
  const digest = createHash("sha256").update(readFileSync(source)).digest("hex");
  writeFileSync(join(fixtures, archive + ".sha256"), digest + "  " + archive + "\n");
  const shim = join(bin, "curl");
  writeFileSync(shim, [
    "#!/bin/sh",
    'url=""',
    'out=""',
    'while [ "$#" -gt 0 ]; do',
    '  case "$1" in',
    '    -o) out=$2; shift 2 ;;',
    '    -w) shift 2 ;;',
    '    https://*) url=$1; shift ;;',
    '    *) shift ;;',
    '  esac',
    'done',
    'case "$url" in',
    '  */latest) printf "%s/tag/v%s" "https://github.com/Exevra/exevra/releases" "$TEST_VERSION" ;;',
    '  */download/*) cp "$TEST_FIXTURES/\${url##*/}" "$out" ;;',
    '  *) exit 1 ;;',
    'esac',
    "",
  ].join("\n"));
  chmodSync(shim, 0o755);
  return {
    fixtures,
    home,
    env: { ...process.env, HOME: home, PATH: bin + ":" + process.env.PATH, TEST_VERSION: version, TEST_FIXTURES: fixtures },
  };
}

function run(env) {
  return spawnSync("sh", [join(root, "website/public/install.sh")], { env, encoding: "utf8" });
}

test("installs a verified release and its licenses", (t) => {
  const { home, env } = setup(t);
  delete env.EXEVRA_VERSION;
  delete env.EXEVRA_INSTALL_DIR;
  const result = run(env);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Checksum verified/);
  assert.match(result.stdout, /Add the install directory to PATH/);
  const exe = join(home, ".local/bin/exevra");
  assert.match(execFileSync(exe, ["--help"], { encoding: "utf8" }), /Usage: exevra/);
  assert.ok(readFileSync(join(home, ".local/share/exevra/licenses/v" + version + "/Node.txt")).length);
});

test("rejects a bad checksum without replacing an existing executable", (t) => {
  const { fixtures, home, env } = setup(t);
  env.EXEVRA_VERSION = "v" + version;
  env.EXEVRA_INSTALL_DIR = join(home, "custom-bin");
  mkdirSync(env.EXEVRA_INSTALL_DIR);
  const existing = join(env.EXEVRA_INSTALL_DIR, "exevra");
  writeFileSync(existing, "existing binary");
  writeFileSync(join(fixtures, archive + ".sha256"), "0".repeat(64) + "  " + archive + "\n");
  const result = run(env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Checksum verification failed/);
  assert.equal(readFileSync(existing, "utf8"), "existing binary");
});

test("installs a specified version to a custom directory", (t) => {
  const { home, env } = setup(t);
  env.EXEVRA_VERSION = "v" + version;
  env.EXEVRA_INSTALL_DIR = join(home, "custom-bin");
  const result = run(env);
  assert.equal(result.status, 0, result.stderr);
  assert.match(execFileSync(join(env.EXEVRA_INSTALL_DIR, "exevra"), ["--help"], { encoding: "utf8" }), /Usage: exevra/);
});

test("rejects an invalid version before downloading", (t) => {
  const { env } = setup(t);
  env.EXEVRA_VERSION = "../other";
  const result = run(env);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid release version/);
});
