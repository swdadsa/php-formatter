const assert = require("node:assert/strict");
const { test } = require("node:test");
const { FormatSource } = require("../dist/application/useCases/FormatSource");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { locateTokens } = require("../dist/infrastructure/phpParser/TokenizeSource");

/** Exercises the application verification boundary using deliberately invalid planner output. */
function rejectReplacement(source, from, replacement) {
  const planner = { profile: "psr12", plan() {
    const start = source.indexOf(from);
    return [{ start, end: start + from.length, replacement }];
  } };
  const result = new FormatSource(new PhpParserAdapter(), planner).execute({ source });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
  assert.deepEqual(result.edits, []);
  assert.match(result.diagnostics[0], /verification/i);
}

test("PSR12 verification rejects changed operands and operator precedence", () => {
  rejectReplacement("<?php $x = 1 + 2 * 3;", "2", "5");
  rejectReplacement("<?php $x = 1 + 2 * 3;", "+", "*");
});

test("PSR12 verification rejects executable-name and constant-name case changes", () => {
  rejectReplacement("<?php $x = SomeConstant;", "SomeConstant", "someconstant");
  rejectReplacement("<?php class CamelCase {}", "CamelCase", "camelcase");
  rejectReplacement("<?php function Run() {}", "Run", "run");
});

test("PSR12 verification rejects edits to comments and opaque payloads", () => {
  rejectReplacement("<?php /* keep */ $x = 1;", "keep", "changed");
  rejectReplacement('<?php $x = "one  two";', "one  two", "one two");
  rejectReplacement("<?php $x = <<<TEXT\none  two\nTEXT;", "one  two", "one two");
});

test("parser recovers only missing whitespace in attributes and preserves exact offsets", () => {
  const source = "<?php #[Demo(Flag:  TRUE)] class C {}";
  const parsed = new PhpParserAdapter().parse(source);
  assert.ok(parsed.ok);
  assert.equal(parsed.document.tokens.map((token) => token.text).join(""), source);
  for (const token of parsed.document.tokens) assert.equal(source.slice(token.start, token.end), token.text);
  assert.throws(() => locateTokens("<?php $x", [["T_OPEN_TAG", "<?php "], ["T_VARIABLE", "$y"]]), /reconstruct/);
});

test("PSR12 application rejects an unselected edit even when semantically equivalent", () => {
  const source = "<?php\n$x = 1;\n$y = 2;\n";
  const result = new FormatSource(new PhpParserAdapter(), { profile: "psr12", plan() {
    return [{ start: 6, end: 6, replacement: "    " }];
  } }).execute({ source, ranges: [{ startLine: 3, endLine: 3 }] });
  assert.equal(result.status, "skipped");
  assert.match(result.diagnostics[0], /out-of-scope/);
  assert.equal(result.text, source);
});

test("PSR12 verification rejects removing a close tag that acts as the statement terminator", () => {
  rejectReplacement("<?php echo 1 ?>", "?>", "");
});
