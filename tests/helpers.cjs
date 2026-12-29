const assert = require("node:assert/strict");
const { createIndentationFormatter: createFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { haveEquivalentTokens } = require("../dist/domain/formatting/EditPolicy");

/** Verifies the isolated indentation-only planner; default PSR-12 tests use psr12Helpers. */
function assertFormatting(source, expected, ranges) {
  const formatter = createFormatter();
  const result = formatter.execute({ source, ranges });
  assert.notEqual(result.status, "skipped", result.diagnostics.join("\n"));
  assert.equal(result.text, expected);
  const parser = new PhpParserAdapter();
  const before = parser.parse(source);
  const after = parser.parse(result.text);
  assert.equal(before.ok, true);
  assert.equal(after.ok, true);
  assert.equal(haveEquivalentTokens(before.document.tokens, after.document.tokens), true);
  assert.deepEqual(formatter.execute({ source: result.text, ranges }).edits, []);
  return result;
}

/** Requires an explicit skip without edits or source changes. */
function assertSkipped(source, pattern) {
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
  assert.deepEqual(result.edits, []);
  assert.match(result.diagnostics.join("\n"), pattern);
}

module.exports = { assertFormatting, assertSkipped };
