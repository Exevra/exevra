import { SaxesParser } from "saxes";
import { aggregateSuites, JunitParseError, parseJunit } from "./junit.js";
import type { CanonicalSuite, CanonicalTest, TestStatus } from "./model.js";

const eventsNamespace = "https://schemas.opentest4j.org/reporting/events/0.2.0";
const coreNamespace = "https://schemas.opentest4j.org/reporting/core/0.2.0";
const junitNamespace = "https://schemas.junit.org/open-test-reporting";
const javaNamespace = "https://schemas.opentest4j.org/reporting/java/0.2.0";

type Node = {
  id: string;
  parent?: string;
  name: string;
  type?: string;
  className?: string;
  status?: string;
  finished: boolean;
  activeChildren: number;
};

/** Parse the JUnit Platform's event-based Open Test Reporting 0.2 format. */
export const parseOpenTestReport = (xml: string, path: string): CanonicalSuite[] => {
  const parser = new SaxesParser({ xmlns: true, fileName: path });
  const nodes = new Map<string, Node>();
  let current: Node | undefined;
  let finished: Node | undefined;
  let readingType = false;
  let typeText = "";
  let rootSeen = false;
  let depth = 0;
  let failure: JunitParseError | undefined;
  const fail = (message: string) => { failure ??= new JunitParseError(path, message); };
  parser.on("doctype", () => fail("DOCTYPE declarations are not allowed"));
  parser.on("error", error => fail(error.message));
  parser.on("opentag", tag => {
    depth++;
    if (depth === 1) {
      rootSeen = tag.uri === eventsNamespace && tag.local === "events";
      if (!rootSeen) fail("unsupported Open Test Reporting root");
    }
    if (depth === 2 && tag.uri === eventsNamespace && tag.local === "started") {
      const id = tag.attributes.id?.value;
      const name = tag.attributes.name?.value;
      const parent = tag.attributes.parentId?.value;
      if (!id || name === undefined || nodes.has(id) || (parent && (!nodes.has(parent) || nodes.get(parent)?.finished))) {
        fail("invalid or duplicate started event");
        return;
      }
      current = { id, name, parent, finished: false, activeChildren: 0 };
      if (parent) nodes.get(parent)!.activeChildren++;
      nodes.set(id, current);
    } else if (depth === 2 && tag.uri === eventsNamespace && tag.local === "finished") {
      const id = tag.attributes.id?.value;
      finished = id ? nodes.get(id) : undefined;
      if (!finished || finished.finished || finished.activeChildren !== 0) fail("invalid or duplicate finished event");
      else {
        finished.finished = true;
        if (finished.parent) nodes.get(finished.parent)!.activeChildren--;
      }
    } else if (depth === 2 && tag.uri === eventsNamespace && tag.local === "reported") {
      const id = tag.attributes.id?.value;
      if (!id || !nodes.has(id) || nodes.get(id)?.finished) fail("invalid reported event");
    } else if (current && tag.uri === junitNamespace && tag.local === "type") {
      readingType = true;
      typeText = "";
    } else if (current && tag.uri === javaNamespace && (tag.local === "classSource" || tag.local === "methodSource")) {
      const className = tag.attributes.className?.value;
      if (className) current.className = className;
    } else if (finished && tag.uri === coreNamespace && tag.local === "result") {
      if (finished.status !== undefined) fail("duplicate event result");
      finished.status = tag.attributes.status?.value ?? "";
    } else if (depth === 2 && tag.uri === eventsNamespace && tag.local !== "started" && tag.local !== "finished") {
      fail(`unsupported Open Test Reporting event: ${tag.local}`);
    }
  });
  parser.on("text", text => { if (readingType) typeText += text; });
  parser.on("closetag", tag => {
    if (tag.uri === junitNamespace && tag.local === "type" && readingType) {
      if (current) current.type = typeText.trim();
      readingType = false;
    }
    if (depth === 2 && tag.uri === eventsNamespace && tag.local === "started") current = undefined;
    if (depth === 2 && tag.uri === eventsNamespace && tag.local === "finished") finished = undefined;
    depth--;
  });
  try { parser.write(xml).close(); }
  catch (error) { fail(error instanceof Error ? error.message : "unknown parser error"); }
  if (!rootSeen) fail("missing Open Test Reporting root");
  if (failure) throw failure;

  const suites = new Map<string, CanonicalTest[]>();
  for (const node of nodes.values()) {
    if (!node.finished || !node.status || !["SUCCESSFUL", "FAILED", "ERRORED", "ABORTED", "SKIPPED"].includes(node.status))
      throw new JunitParseError(path, "incomplete event or unsupported result status");
    if (node.type !== "TEST" && node.type !== "CONTAINER" && node.type !== "CONTAINER_AND_TEST")
      throw new JunitParseError(path, "missing or unsupported JUnit event type");
    if (node.type === "CONTAINER" && node.status !== "SUCCESSFUL")
      throw new JunitParseError(path, "non-successful container cannot be safely counted");
    if (node.type === "CONTAINER") continue;
    const lineage: Node[] = [];
    let ancestor: Node | undefined = node;
    while (ancestor) { lineage.unshift(ancestor); ancestor = ancestor.parent ? nodes.get(ancestor.parent) : undefined; }
    const className = node.className ?? [...lineage].reverse().find(item => item.className)?.className;
    if (!className) throw new JunitParseError(path, "test has no Java class source");
    const classIndex = lineage.findIndex(item => item.className === className);
    const names = lineage.slice(classIndex + 1).map(item => item.name);
    if (names.length === 0) names.push(node.name);
    const status: TestStatus = node.status === "SUCCESSFUL" ? "passed" : node.status === "FAILED" ? "failed" : node.status === "ERRORED" ? "error" : "skipped";
    const tests = suites.get(className) ?? [];
    tests.push({ id: `${className}\u001f${JSON.stringify(names)}`, status });
    suites.set(className, tests);
  }
  return aggregateSuites([...suites].map(([name, tests]) => ({
    name, tests, executed: tests.filter(test => test.status !== "skipped").length,
    skipped: tests.filter(test => test.status === "skipped").length,
  })));
};

/** Dispatch by the actual root namespace, not a filename or namespace prefix. */
export const parseReport = (xml: string, path: string): CanonicalSuite[] => {
  const parser = new SaxesParser({ xmlns: true });
  const stop = Symbol("root found");
  let open = false;
  parser.on("opentag", tag => { open = tag.uri === eventsNamespace && tag.local === "events"; throw stop; });
  try { parser.write(xml).close(); } catch (error) { if (error !== stop) return parseJunit(xml, path); }
  return open ? parseOpenTestReport(xml, path) : parseJunit(xml, path);
};
