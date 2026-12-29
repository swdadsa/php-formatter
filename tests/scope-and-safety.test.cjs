const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createIndentationFormatter: createFormatter } = require("../dist/container");
const { FormatSource } = require("../dist/application/useCases/FormatSource");
const { IndentationPlanner } = require("../dist/domain/indentation/IndentationPlanner");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { applyEdits } = require("../dist/domain/formatting/EditPolicy");
const { assertFormatting } = require("./helpers.cjs");

test("disabled mode never calls the parser", () => {
  const formatter = new FormatSource({ parse() { throw new Error("Parser must not run"); } }, new IndentationPlanner());
  const source = "<?php\nfunction x() {\nx();\n}\n";
  const result = formatter.execute({ source, enabled: false });
  assert.equal(result.status, "skipped");
  assert.match(result.diagnostics[0], /disabled/);
  assert.equal(result.text, source);
});

test("empty and disjoint selection never affects unselected original lines", () => {
  const source = "<?php\nfunction x() {\none();\ntwo();\nthree();\n}\n";
  assertFormatting(source, source, []);
  const result = assertFormatting(source, source.replace("\none();", "\n    one();").replace("\nthree();", "\n    three();"), [{ startLine: 3, endLine: 3 }, { startLine: 5, endLine: 5 }]);
  assert.equal(result.edits.length, 2);
  assert.equal(result.text.split("\n")[3], "two();");
});

test("rejects invalid line ranges without edits", () => {
  for (const range of [{ startLine: 0, endLine: 2 }, { startLine: 4, endLine: 2 }, { startLine: NaN, endLine: 2 }, { startLine: 1, endLine: 1.5 }]) {
    const result = createFormatter().execute({ source: "<?php\n", ranges: [range] });
    assert.equal(result.status, "skipped");
    assert.match(result.diagnostics[0], /range/);
  }
});

test("rejects overlapping, unordered and invalid offsets", () => {
  for (const edits of [
    [{ start: 0, end: 2, replacement: "" }, { start: 1, end: 2, replacement: "" }],
    [{ start: -1, end: 1, replacement: "" }],
    [{ start: 0, end: 4, replacement: "" }],
    [{ start: 1.5, end: 2, replacement: "" }],
  ]) assert.throws(() => applyEdits("abc", edits), /Invalid/);
});

test("rejects edits that alter executable tokens or comments", () => {
  const parser = new PhpParserAdapter();
  for (const replacement of ["$y", "$x /* added comment */"]) {
    const formatter = new FormatSource(parser, { plan(source) {
      const start = source.indexOf("$x");
      return [{ start, end: start + 2, replacement }];
    } });
    const result = formatter.execute({ source: "<?php $x = 1;\n" });
    assert.equal(result.status, "skipped");
    assert.match(result.diagnostics[0], /verification/);
    assert.equal(result.text, "<?php $x = 1;\n");
  }
});

test("rejects edits that make output invalid PHP", () => {
  const formatter = new FormatSource(new PhpParserAdapter(), { plan() {
    return [{ start: 6, end: 6, replacement: "function {" }];
  } });
  const result = formatter.execute({ source: "<?php $x = 1;\n" });
  assert.equal(result.status, "skipped");
  assert.match(result.diagnostics[0], /verification/);
});

test("application rejects a planner edit on an unselected line", () => {
  const formatter = new FormatSource(new PhpParserAdapter(), { plan() {
    return [{ start: 6, end: 6, replacement: "    " }];
  } });
  const source = "<?php\n$x = 1;\n$y = 2;\n";
  const result = formatter.execute({ source, ranges: [{ startLine: 3, endLine: 3 }] });
  assert.equal(result.text, source);
  assert.equal(result.status, "skipped");
  assert.match(result.diagnostics[0], /out-of-scope/);
});

test("parser tokens reconstruct the complete source including comments and CRLF", () => {
  const source = '<?php\r\n/** 中文 */\r\n$x = "😀"; // keep\r\n';
  const parsed = new PhpParserAdapter().parse(source);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.document.tokens.map((token) => token.text).join(""), source);
  for (const token of parsed.document.tokens) assert.equal(source.slice(token.start, token.end), token.text);
});
