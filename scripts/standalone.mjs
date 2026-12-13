import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

if (!["linux", "darwin"].includes(process.platform) || !["arm64", "x64"].includes(process.arch))
  throw new Error("Standalone builds support Linux and macOS on x64 and arm64.");
if (!process.version.startsWith("v26."))
  throw new Error("Use the official Node.js 26 distribution to build the standalone CLI.");

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const target = `${process.platform}-${process.arch}`;
const archive = `exevra-v${version}-${target}.tar.gz`;
const output = resolve("artifacts/standalone");
mkdirSync(output, { recursive: true });
const work = mkdtempSync(resolve("build/sea-"));
const binary = join(work, "exevra");
try {
  const config = join(work, "sea.json");
  writeFileSync(config, JSON.stringify({
    main: resolve("build/standalone/index.js"),
    mainFormat: "module",
    output: binary,
    disableExperimentalSEAWarning: true,
    execArgvExtension: "none",
  }));
  execFileSync(process.execPath, ["--build-sea", config], { stdio: "inherit" });
  chmodSync(binary, 0o755);
  if (process.platform === "darwin") {
    execFileSync("codesign", ["--force", "--sign", "-", binary]);
    execFileSync("codesign", ["--verify", binary]);
  }
  const licenses = join(work, "licenses");
  mkdirSync(licenses);
  copyFileSync("LICENSE", join(licenses, "Exevra.txt"));
  const nodeLicense = process.env.EXEVRA_NODE_LICENSE ?? resolve(dirname(process.execPath), "../LICENSE");
  copyFileSync(nodeLicense, join(licenses, "Node.txt"));
  for (const dep of ["yaml", "re2js", "xmlchars"])
    copyFileSync(`node_modules/${dep}/LICENSE`, join(licenses, dep + ".txt"));
  copyFileSync("scripts/licenses/saxes-6.0.0.txt", join(licenses, "saxes.txt"));
  execFileSync("tar", ["-czf", join(output, archive), "-C", work, "exevra", "licenses"],
    { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  const digest = createHash("sha256").update(readFileSync(join(output, archive))).digest("hex");
  writeFileSync(join(output, archive + ".sha256"), `${digest}  ${archive}\n`);
  console.log(join(output, archive));
} finally {
  rmSync(work, { recursive: true, force: true });
}
