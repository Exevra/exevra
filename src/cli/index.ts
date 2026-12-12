#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { appendFile } from "node:fs/promises";
import { relative } from "node:path";
import { isSea } from "node:sea";
import { fileURLToPath } from "node:url";
import {
  escapeTextControls,
  renderGitHubActions,
  renderJson,
  renderText,
} from "../core/index.js";
import { renderGitHubSummary } from "./summary.js";
import {
  aggregate,
  check,
  doctor,
  diff,
  initialize,
  initializeNode,
  record,
  proposeBaseline,
  acceptBaseline,
  type CheckResult,
  type DoctorResult,
  type DiffResult,
} from "../runtime/index.js";

type Mode = "enforce" | "advisory";
type Format = "text" | "json" | "github-actions";

interface RecordInvocation {
  command: "record";
  configPath: string;
  write: boolean;
}

interface AutoInitInvocation {
  command: "init";
  configPath: string;
  mode: "auto";
}

interface ExplicitInitInvocation {
  command: "init";
  configPath: string;
  mode: "explicit";
  testCommand: string;
  reportPaths: string[];
  maven?: boolean;
  gradle?: boolean;
}

type InitInvocation = AutoInitInvocation | ExplicitInitInvocation;

interface HelpInvocation {
  command: "help";
}

interface CheckInvocation {
  command: "check";
  configPath: string;
  baseRef?: string;
  mode: Mode;
  format: Format;
}

interface AggregateInvocation {
  command: "aggregate";
  configPath: string;
  mode: Mode;
  format: Format;
}

interface DoctorInvocation {
  command: "doctor";
  configPath: string;
  format: Format;
}

interface DiffInvocation {
  command: "diff";
  configPath: string;
  mode: Mode;
  format: Format;
}

type Invocation =
  | InitInvocation
  | RecordInvocation
  | CheckInvocation
  | DiffInvocation
  | DoctorInvocation
  | AggregateInvocation
  | HelpInvocation
  | { command: "propose"; configPath: string; excludeGenerated: string[] }
  | { command: "accept"; configPath: string; fingerprint: string };

class InvocationError extends Error {}

const usage =
  "Usage: exevra <command> [options]\n\n" +
  "Commands:\n" +
  "  init [--command <command> --report <path>]\n" +
  "  init --maven\n" +
  "  init --gradle\n" +
  "  init --pytest [--command <command>]\n" +
  "  record [--config <path>] [--write]\n" +
  "  propose [--config <path>] [--exclude-generated <directory>]...\n" +
  "  accept --fingerprint <sha256> [--config <path>]\n" +
  "  check [--config <path>] [--base-ref <ref>] [--mode enforce|advisory] [--format text|json|github-actions]\n" +
  "  doctor [--config <path>] [--format text|json|github-actions]\n" +
  "  diff [--config <path>] [--mode enforce|advisory] [--format text|json|github-actions]\n" +
  "  aggregate [--config <path>] [--mode enforce|advisory] [--format text|json|github-actions]\n\n" +
  "Options:\n" +
  "  -h, --help  Show this help\n";

const optionValue = (
  arguments_: readonly string[],
  index: number,
  option: string,
): string => {
  const value = arguments_[index + 1];
  if (value === undefined || value.startsWith("--"))
    throw new InvocationError(`${option} requires a value`);
  return value;
};

const parse = (arguments_: readonly string[]): Invocation => {
  if (arguments_.length === 1 && ["-h", "--help"].includes(arguments_[0]!))
    return { command: "help" };
  const command = arguments_[0];
  if (
    command !== "init" &&
    command !== "record" &&
    command !== "propose" &&
    command !== "accept" &&
    command !== "check" &&
    command !== "doctor" &&
    command !== "diff" &&
    command !== "aggregate"
  )
    throw new InvocationError(
      "expected init, record, propose, accept, check, doctor, diff, or aggregate",
    );
  if (
    (command === "doctor" || command === "diff") &&
    arguments_.length === 2 &&
    ["-h", "--help"].includes(arguments_[1]!)
  )
    return { command: "help" };
  const values = new Map<string, string>();
  const excludeGenerated: string[] = [];
  let write = false;
  for (let index = 1; index < arguments_.length; index += 1) {
    const argument = arguments_[index];
    if (command === "propose" && argument === "--exclude-generated") {
      excludeGenerated.push(optionValue(arguments_, index, argument));
      index += 1;
      continue;
    }
    if (argument === "--write" && command === "record") {
      if (write) throw new InvocationError("--write may be supplied once");
      write = true;
      continue;
    }
    if (command === "init" && (argument === "--maven" || argument === "--gradle" || argument === "--pytest")) {
      if (values.has(argument)) throw new InvocationError(`${argument} may be supplied once`);
      values.set(argument, "true");
      continue;
    }
    const allowed =
      command === "init"
        ? new Set(["--config", "--command", "--report", "--maven", "--gradle", "--pytest"])
        : command === "record" || command === "propose"
        ? new Set(["--config"])
        : command === "accept"
        ? new Set(["--config", "--fingerprint"])
        : command === "check"
        ? new Set(["--config", "--base-ref", "--mode", "--format"])
        : command === "doctor"
        ? new Set(["--config", "--format"])
        : new Set(["--config", "--mode", "--format"]);
    if (!allowed.has(argument))
      throw new InvocationError(`unsupported option: ${argument}`);
    if (values.has(argument))
      throw new InvocationError(`${argument} may be supplied once`);
    values.set(argument, optionValue(arguments_, index, argument));
    index += 1;
  }
  const configPath = values.get("--config") ?? ".exevra.yml";
  if (command === "init") {
    if (values.has("--pytest") && (values.has("--maven") || values.has("--gradle")))
      throw new InvocationError("--pytest cannot be combined with --maven or --gradle");
    if (values.has("--maven") && values.has("--gradle"))
      throw new InvocationError("--maven and --gradle cannot be combined");
    if (values.has("--pytest")) {
      if (values.has("--report"))
        throw new InvocationError("--pytest cannot be combined with --report");
      const testCommand = values.get("--command") ?? "python3 -m pytest";
      if (testCommand.trim() === "")
        throw new InvocationError("--command must not be empty");
      return {
        command,
        configPath,
        mode: "explicit",
        testCommand: `${testCommand} --junitxml=artifacts/junit.xml`,
        reportPaths: ["artifacts/junit.xml"],
      };
    }
    if (values.get("--maven") === "true") {
      if (values.has("--command") || values.has("--report"))
        throw new InvocationError("--maven cannot be combined with --command or --report");
      return {
        command,
        configPath,
        mode: "explicit",
        testCommand: "mvn verify",
        maven: true,
        reportPaths: [
          "target/surefire-reports/TEST-*.xml",
          "target/failsafe-reports/TEST-*.xml",
        ],
      };
    }
    if (values.get("--gradle") === "true") {
      if (values.has("--command") || values.has("--report"))
        throw new InvocationError("--gradle cannot be combined with --command or --report");
      return {
        command,
        configPath,
        mode: "explicit",
        testCommand: "gradle test",
        gradle: true,
        reportPaths: ["build/test-results/test/TEST-*.xml"],
      };
    }
    const testCommand = values.get("--command");
    if (testCommand === undefined && values.has("--report"))
      throw new InvocationError("--command is required for init");
    if (testCommand === undefined)
      return { command, configPath, mode: "auto" };
    const reportPath = values.get("--report");
    if (reportPath === undefined)
      throw new InvocationError("--report is required for init");
    return {
      command,
      configPath,
      mode: "explicit",
      testCommand,
      reportPaths: [reportPath],
    };
  }
  if (command === "record") return { command, configPath, write };
  if (command === "propose") return { command, configPath, excludeGenerated };
  if (command === "accept") {
    const fingerprint = values.get("--fingerprint");
    if (!fingerprint) throw new InvocationError("--fingerprint is required for accept");
    return { command, configPath, fingerprint };
  }
  const mode = values.get("--mode") ?? "enforce";
  const format = values.get("--format") ?? "text";
  if (mode !== "enforce" && mode !== "advisory")
    throw new InvocationError("--mode must be enforce or advisory");
  if (format !== "text" && format !== "json" && format !== "github-actions")
    throw new InvocationError("--format must be text, json, or github-actions");
  if (command === "doctor") return { command, configPath, format };
  if (command === "aggregate" || command === "diff")
    return { command, configPath, mode, format };
  return {
    command,
    configPath,
    baseRef: values.get("--base-ref"),
    mode,
    format,
  };
};

const render = (
  format: Format,
  result: CheckResult | DiffResult | DoctorResult,
): string => {
  if (format === "json") return renderJson(result);
  if (format === "github-actions") return renderGitHubActions(result);
  return renderText(result, {
    identityDiffs: result.identityDiffs,
  });
};

const writeOutput = async (
  format: Format,
  result: CheckResult | DiffResult | DoctorResult,
  advisory = false,
): Promise<void> => {
  process.stdout.write(render(format, result));
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (format === "github-actions" && summaryPath !== undefined && summaryPath !== "")
    await appendFile(summaryPath, renderGitHubSummary(result, { advisory }), "utf8");
};

export const main = async (
  arguments_: readonly string[] = process.argv.slice(2),
): Promise<number> => {
  let invocation: Invocation;
  try {
    invocation = parse(arguments_);
  } catch (error) {
    process.stderr.write(
      arguments_[0] === "doctor"
        ? "Invalid invocation: doctor arguments are invalid\n"
        : `Invalid invocation: ${escapeTextControls((error as Error).message)}\n`,
    );
    return 2;
  }
  try {
    if (invocation.command === "help") {
      process.stdout.write(usage);
      return 0;
    }
    if (invocation.command === "init") {
      if (invocation.mode === "auto") {
        const result = await initializeNode(invocation.configPath);
        process.stdout.write(
          "Exevra\n\n" +
            `✓ Detected ${result.framework}\n` +
            `✓ Test command: ${result.command}\n` +
            `✓ JUnit report: ${result.reportPath}\n` +
            `✓ Created config: ${invocation.configPath}\n` +
            `✓ Created baseline: ${relative(process.cwd(), result.baselinePath)}\n\n` +
            "Ready.\n\n" +
            `Run:\n  ${isSea() ? "" : "npx "}exevra check\n`,
        );
        return 0;
      }
      const result = await initialize({
        configPath: invocation.configPath,
        command: invocation.testCommand,
        reportPath: invocation.reportPaths,
        maven: invocation.maven,
        gradle: invocation.gradle,
      });
      process.stdout.write(
        `Created config: ${invocation.configPath}\n` +
          `Created baseline: ${relative(process.cwd(), result.baselinePath)}\n` +
          `Next: exevra check --config ${invocation.configPath}\n`,
      );
      return 0;
    }
    if (invocation.command === "record") {
      const result = await record({
        configPath: invocation.configPath,
        write: invocation.write,
      });
      process.stdout.write(
        renderText({ findings: result.findings, suites: result.suites }),
      );
      return result.findings.some((finding) => finding.severity === "error")
        ? 2
        : 0;
    }
    if (invocation.command === "propose") {
      const result = await proposeBaseline({ configPath: invocation.configPath, excludeGenerated: invocation.excludeGenerated });
      process.stdout.write(renderText({ findings: result.findings, changes: result.changes }, { identityDiffs: result.identityDiffs }));
      for (const directory of invocation.excludeGenerated) process.stdout.write(`Excluded generated directory: ${escapeTextControls(directory)}\n`);
      process.stdout.write(`Candidate fingerprint: ${result.fingerprint}\nRun exevra accept with the same --config and this --fingerprint.\n`);
      return 0;
    }
    if (invocation.command === "accept") {
      await acceptBaseline({ configPath: invocation.configPath, fingerprint: invocation.fingerprint });
      process.stdout.write("Reviewed candidate accepted. Remove the candidate file before proposing another.\n");
      return 0;
    }
    if (invocation.command === "aggregate") {
      const result = await aggregate({ configPath: invocation.configPath });
      await writeOutput(invocation.format, result, invocation.mode === "advisory");
      return (
        invocation.mode === "advisory" ||
        !result.findings.some((finding) => finding.severity === "error")
      )
        ? 0
        : 1;
    }
    if (invocation.command === "diff") {
      const result = await diff({ configPath: invocation.configPath, redirectCommandOutput: invocation.format === "json" });
      await writeOutput(invocation.format, result, invocation.mode === "advisory");
      return (
        invocation.mode === "advisory" ||
        !result.findings.some((finding) => finding.severity === "error")
      )
        ? 0
        : 1;
    }
    if (invocation.command === "doctor") {
      const result = await doctor({ configPath: invocation.configPath });
      await writeOutput(invocation.format, result);
      return result.checks.some((check) => check.status === "failed") ||
        result.findings.some((finding) => finding.severity === "error")
        ? 1
        : 0;
    }
    const result = await check({
      configPath: invocation.configPath,
      baseRef: invocation.baseRef,
      redirectCommandOutput: invocation.format === "json",
    });
    await writeOutput(invocation.format, result, invocation.mode === "advisory");
    return (
      invocation.mode === "advisory" ||
      !result.findings.some((finding) => finding.severity === "error")
    )
      ? 0
      : 1;
  } catch (error) {
    process.stderr.write(
      invocation.command === "doctor"
        ? "Operational error: doctor could not complete\n"
        : `Operational error: ${escapeTextControls((error as Error).message)}\n`,
    );
    return 2;
  }
};

const isEntrypoint = (): boolean => {
  if (isSea()) return true;
  const entry = process.argv[1];
  return (
    entry !== undefined &&
    realpathSync(entry) === fileURLToPath(import.meta.url)
  );
};

if (isEntrypoint()) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`Operational error: ${escapeTextControls((error as Error).message)}\n`);
      process.exitCode = 2;
    });
}
