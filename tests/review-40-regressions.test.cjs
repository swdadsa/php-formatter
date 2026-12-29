const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const { createFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { verifyPsr12Output } = require("../dist/domain/formatting/OutputVerification");
const { assertPsr12 } = require("./psr12Helpers.cjs");

test("40-R1: inline output after close tags is protected even if entirely whitespace", () => {
  for (const suffix of ["   ", "\t", "\n\n", "\r\n\r\n", "\n \n"]) {
    const source = "<?php echo 'x'; ?>" + suffix;
    const result = createFormatter().execute({ source });
    assert.equal(result.status, "skipped");
    assert.equal(result.text, source);
    const parser = new PhpParserAdapter();
    const before = parser.parse(source);
    const afterText = "<?php\necho 'x';\n";
    const after = parser.parse(afterText);
    assert.ok(before.ok && after.ok);
    assert.equal(verifyPsr12Output(source, before.document, afterText, after.document), false);
  }
});

test("40-R1: native PHP stdout stays byte-identical for protected trailing inline output", (t) => {
  const probe = spawnSync("php", ["--version"], { encoding: "utf8", timeout: 15000 });
  if (probe.error?.code === "ENOENT") return t.skip("PHP unavailable.");
  assert.equal(probe.status, 0);
  for (const source of ["<?php echo 'x'; ?>   ", "<?php echo 'x'; ?>\n\n"]) {
    const result = createFormatter().execute({ source });
    const outputs = [source, result.text].map((input) => {
      const execution = spawnSync("php", [], { input, encoding: "utf8", timeout: 15000 });
      assert.equal(execution.status, 0, execution.stderr);
      return execution.stdout;
    });
    assert.equal(outputs[0], outputs[1]);
  }
});

test("40-R2: range mode preserves all newline counts and mixed newline types", () => {
  for (const prefix of ["\n\n\n\n", "\r\n\r\n\r\n\r\n", "\n\r\n\n\r\n"]) {
    const source = "<?php" + prefix + "$x=1;\n";
    const expected = "<?php" + prefix + "$x = 1;\n";
    assertPsr12(source, expected, [{ startLine: 2, endLine: 5 }]);
  }
});

test("40-R3: independent while statements do not attach to previous block statements", () => {
  for (const [first, formatted] of [
    ["function f() {}", "function f()\n{\n}"],
    ["if ($x) {}", "if ($x) {\n}"],
    ["for (;;) {}", "for (;;) {\n}"],
    ["while ($y) {}", "while ($y) {\n}"],
  ]) {
    assertPsr12(`<?php\n${first}\nwhile ($x) {}\n`, `<?php\n\n${formatted}\nwhile ($x) {\n}\n`);
  }
  assertPsr12("<?php do {} while ($x);", "<?php\n\ndo {\n} while ($x);\n");
});
