const assert = require("node:assert/strict");
const { createFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { verifyPsr12Output } = require("../dist/domain/formatting/OutputVerification");

/** Requires exact output, equivalent syntax/tokens and a stable second pass. */
function assertPsr12(source, expected, ranges) {
  const formatter = createFormatter();
  const result = formatter.execute({ source, ranges });
  assert.notEqual(result.status, "skipped", result.diagnostics.join("\n"));
  assert.equal(result.text, expected);
  const parser = new PhpParserAdapter();
  const before = parser.parse(source);
  const after = parser.parse(result.text);
  assert.ok(before.ok && after.ok);
  assert.ok(verifyPsr12Output(source, before.document, result.text, after.document));
  const repeated = formatter.execute({ source: result.text, ranges });
  assert.equal(repeated.status, "unchanged", JSON.stringify(repeated));
  assert.deepEqual(repeated.edits, []);
  return result;
}

module.exports = { assertPsr12 };
