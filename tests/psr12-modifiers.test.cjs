const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assertPsr12 } = require("./psr12Helpers.cjs");
const { createFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { verifyPsr12Output } = require("../dist/domain/formatting/OutputVerification");
const { repository, write, git } = require("./gitHelpers.cjs");

test("PSR12: abstract/final precede visibility and static follows visibility", () => {
  assertPsr12("<?php abstract class C {protected abstract function f();static public final function g(){}static private $x=1;}",
    "<?php\n\nabstract class C\n{\n    abstract protected function f();\n    final public static function g()\n    {\n    }\n    private static $x = 1;\n}\n");
});

test("modifier normalization is atomic across original selected lines", () => {
  const source = "<?php\nclass C {\nstatic\npublic function f() {}\n}\n";
  const partial = createFormatter().execute({ source, ranges: [{ startLine: 3, endLine: 3 }] });
  assert.notEqual(partial.status, "skipped"); assert.match(partial.text, /static\npublic/);
  const complete = createFormatter().execute({ source, ranges: [{ startLine: 3, endLine: 4 }] });
  assert.notEqual(complete.status, "skipped"); assert.match(complete.text, /public\n        static function/);
  assert.equal(createFormatter().execute({ source: complete.text, ranges: [{ startLine: 3, endLine: 4 }] }).status, "unchanged");
});

test("comments and readonly prefixes are not moved by modifier ordering", () => {
  for (const source of ["<?php class C { static /*keep*/ public function f(){} }", "<?php class C { public readonly int $x; }"]) {
    const result = createFormatter().execute({ source });
    assert.notEqual(result.status, "skipped");
    assert.ok(result.text.includes(source.includes("keep") ? "static /*keep*/ public function" : "public readonly int"));
  }
});

test("verifier permits only declaration modifier ordering, not visibility/name/value changes", () => {
  const parser = new PhpParserAdapter();
  const before = "<?php class C {static public function f(){return 1;}}";
  const parsed = parser.parse(before); assert.ok(parsed.ok);
  for (const after of [before.replace("static public", "public static"), before.replace("public", "private"), before.replace("function f", "function g"), before.replace("return 1", "return 2")]) {
    const output = parser.parse(after); assert.ok(output.ok);
    assert.equal(verifyPsr12Output(before, parsed.document, after, output.document), after.includes("public static"));
  }
});

test("Git modifier normalization remains scoped and idempotent against HEAD", async (t) => {
  const { createDocumentFormatter } = require("../dist/container");
  const root = await repository(t);
  const source = "<?php\nclass C {\n    static public function f() {}\n    public $keep=1;\n}\n";
  const filePath = await write(root, "file.php", source); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const workflow = createDocumentFormatter(); const first = await workflow.execute({ filePath, source: source.replace("static public", "static  public") });
  assert.equal(first.status, "formatted"); assert.match(first.text, /public static function f/); assert.ok(first.text.includes("\n    public $keep=1;\n"));
  const second = await workflow.execute({ filePath, source: first.text });
  assert.equal(second.status, "unchanged"); assert.deepEqual(second.edits, []);
});

test("native PHP independently lints both modifier orders when available", (t) => {
  const { spawnSync } = require("node:child_process");
  const probe = spawnSync("php", ["-v"]);
  if (probe.error?.code === "ENOENT") return t.skip("PHP runtime unavailable");
  const source = "<?php abstract class C {protected abstract function f();static public final function g(){}static private $x=1;}";
  const result = createFormatter().execute({ source }); assert.equal(result.status, "formatted");
  for (const input of [source, result.text]) assert.equal(spawnSync("php", ["-l"], { input, encoding: "utf8" }).status, 0);
});
