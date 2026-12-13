import { RE2JS } from "re2js";
import { testIdHash } from "./junit.js";
import type { CanonicalTest, Config, EvaluationResult, SuitePolicy } from "./model.js";

export interface IdentityDiff {
  suite: string;
  missingTestIds: string[];
  addedTestIds: string[];
  newlySkippedTestIds?: string[];
}

// Match duplicate IDs conservatively. Existing skips and brand-new occurrences
// can explain a skip without any previously executed occurrence being lost.
export const newlySkippedIds = (
  tests: readonly CanonicalTest[],
  previousSkips: readonly string[],
  additions: readonly string[],
): string[] => {
  const allowances = new Map<string, number>();
  for (const hash of [...previousSkips, ...additions])
    allowances.set(hash, (allowances.get(hash) ?? 0) + 1);
  const newlySkipped: string[] = [];
  for (const test of tests) {
    if (test.status !== "skipped") continue;
    const hash = testIdHash(test.id);
    const remaining = allowances.get(hash) ?? 0;
    if (remaining > 0) allowances.set(hash, remaining - 1);
    else newlySkipped.push(test.id);
  }
  return newlySkipped.sort();
};

declare module "./model.js" {
  interface EvaluationResult {
    identityDiffs: IdentityDiff[];
  }
}

export const compileSuitePattern = (pattern: string): RE2JS =>
  RE2JS.compile(RE2JS.translateRegExp(pattern));

export const resolveSuitePolicy = (
  config: Config,
  suiteName: string,
): SuitePolicy =>
  config.policy.protectedSuites.find((item) =>
    compileSuitePattern(item.match).test(suiteName),
  ) ?? config.policy.default;

export interface MultisetDifference {
  missing: string[];
  added: string[];
}

export const multisetDifference = (
  baseline: readonly string[],
  current: readonly string[],
): MultisetDifference => {
  const before = [...baseline].sort();
  const after = [...current].sort();
  const missing: string[] = [];
  const added: string[] = [];
  let beforeIndex = 0;
  let afterIndex = 0;
  while (beforeIndex < before.length && afterIndex < after.length) {
    const previous = before[beforeIndex]!;
    const next = after[afterIndex]!;
    if (previous === next) {
      beforeIndex += 1;
      afterIndex += 1;
    } else if (previous < next) {
      missing.push(previous);
      beforeIndex += 1;
    } else {
      added.push(next);
      afterIndex += 1;
    }
  }
  missing.push(...before.slice(beforeIndex));
  added.push(...after.slice(afterIndex));
  return { missing, added };
};

export type { EvaluationResult };
