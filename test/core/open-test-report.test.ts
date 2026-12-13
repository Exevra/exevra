import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseReport } from "../../src/core/open-test-report.js";
import { JunitParseError } from "../../src/core/junit.js";

const fixture = (name: string) => readFile(`test/fixtures/open-test-report/jackson-${name}.xml`, "utf8");

test("Jackson parameter combinations remain identifiable after indexes shift", async () => {
  const before = parseReport(await fixture("baseline"), "before.xml")[0]!;
  const after = parseReport(await fixture("missing"), "after.xml")[0]!;
  assert.deepEqual([before.executed, after.executed], [8, 7]);
  const missing = before.tests.filter(test => !after.tests.some(other => other.id === test.id));
  assert.equal(missing.length, 1);
  assert.match(missing[0]!.id, /Apache to Jackson with Apache schema/);
  assert.match(missing[0]!.id, /testFieldIgnored/);
});

test("Open Test Reporting counts statuses and ignores reported output", () => {
  const xml = `<e:events xmlns:e="https://schemas.opentest4j.org/reporting/events/0.2.0" xmlns="https://schemas.opentest4j.org/reporting/core/0.2.0" xmlns:j="https://schemas.junit.org/open-test-reporting" xmlns:a="https://schemas.opentest4j.org/reporting/java/0.2.0">
    <e:started id="1" name="Class"><metadata><j:type>CONTAINER</j:type></metadata><sources><a:classSource className="example.Class"/></sources></e:started>
    ${["SUCCESSFUL", "FAILED", "ERRORED", "ABORTED", "SKIPPED"].map((status, i) => `
      <e:started id="${i + 2}" parentId="1" name="test${i}"><metadata><j:type>TEST</j:type></metadata><sources><a:methodSource className="example.Class"/></sources></e:started>
      <e:reported id="${i + 2}"><attachments><output time="now" source="stdout">data</output></attachments></e:reported>
      <e:finished id="${i + 2}"><result status="${status}"/></e:finished>`).join("")}
    <e:finished id="1"><result status="SUCCESSFUL"/></e:finished></e:events>`;
  const suite = parseReport(xml, "statuses.xml")[0]!;
  assert.deepEqual([suite.executed, suite.skipped], [3, 2]);
  assert.deepEqual(suite.tests.map(test => test.status), ["passed", "failed", "error", "skipped", "skipped"]);
});

test("rejects incomplete, ambiguous and non-successful container events", async () => {
  const xml = await fixture("baseline");
  assert.throws(() => parseReport(xml.replace(/(<ev:finished id="1">\s*<result status=")SUCCESSFUL/, "$1FAILED"), "failed.xml"), JunitParseError);
  assert.throws(() => parseReport(xml.replace(/<ev:finished id="1">[\s\S]*?<\/ev:finished>/, ""), "truncated.xml"), JunitParseError);
  assert.throws(() => parseReport(xml.replace('parentId="1"', 'parentId="missing"'), "orphan.xml"), JunitParseError);
  assert.throws(() => parseReport(xml.replace('<ev:started id="2"', '<ev:started id="1"'), "duplicate.xml"), JunitParseError);
  assert.throws(() => parseReport(`<!DOCTYPE x>${xml.replace(/<\?xml[^>]*\?>/, "")}`, "doctype.xml"), JunitParseError);
});
