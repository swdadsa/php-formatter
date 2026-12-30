const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { verifyPsr12Output } = require("../dist/domain/formatting/OutputVerification");

const fixtures = [
  ["7.4 typed properties and arrow functions", "<?php class C {private ?int $count=null;public function f(array $xs): array{return array_map(fn(int $x): int=>$x+1,$xs);}}"],
  ["8.0 attributes, promoted properties, union/mixed/static types", "<?php #[Route(path: '/x')] class C {public function __construct(private int|string $value=0){}public function f(mixed $x): static{return $this;}}"],
  ["8.0 nullsafe, named arguments and match", "<?php $x=$user?->load(option: true);$s=match($x){1=>'a',default=>'b',};"],
  ["8.1 readonly property, intersection and never type", "<?php class C {public readonly int $x;public function f(A&B $x): never {throw new \\RuntimeException();}}"],
  ["8.1 enum backing type and case names", "<?php enum Status: string {case OK='ok';case Pending='pending';}"],
  ["8.2 readonly classes and DNF types", "<?php readonly class C {public function __construct(public int $x){}}function f((A&B)|null $x): (A&B)|null{return $x;}"],
  ["8.2 standalone true/false/null types", "<?php function f(true $x): false|null{return null;}"],
  ["8.3 typed constants and dynamic constant access", "<?php class C {public const string LABEL='x';} $x=C::{$name};"],
];

for (const [name, source] of fixtures) {
  test(`parser matrix: PHP ${name}`, () => {
    const formatter = createFormatter(); const parser = new PhpParserAdapter();
    const result = formatter.execute({ source });
    assert.notEqual(result.status, "skipped", result.diagnostics.join("\n"));
    const before = parser.parse(source); const after = parser.parse(result.text);
    assert.ok(before.ok && after.ok); assert.ok(verifyPsr12Output(source, before.document, result.text, after.document));
    assert.equal(formatter.execute({ source: result.text }).status, "unchanged");
    const ranged = formatter.execute({ source, ranges: [{ startLine: 1, endLine: 1 }] });
    assert.notEqual(ranged.status, "skipped"); assert.equal(ranged.text.match(/\n/g)?.length ?? 0, 0);
  });
}

test("length is a source-free diagnostic, not a forced literal/ternary rewrite", () => {
  const source = "<?php\n\n$x = '" + "PRIVATE_PAYLOAD".repeat(12) + "';\n";
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "unchanged"); assert.equal(result.text, source);
  assert.match(result.diagnostics.join(""), /LONG_LINE.*Line 3/); assert.doesNotMatch(result.diagnostics.join(""), /PRIVATE/);
  assert.deepEqual(createFormatter().execute({ source, ranges: [{ startLine: 2, endLine: 2 }] }).diagnostics, []);
});

test("unsupported 8.4 property hooks and unbraced controls remain untouched", () => {
  for (const source of ["<?php class C {public string $x {get => 'x';}}", "<?php if($x) foo();", "<?php while($x) $x--;"]) {
    const result = createFormatter().execute({ source });
    assert.equal(result.status, "skipped"); assert.equal(result.text, source); assert.deepEqual(result.edits, []);
  }
});
