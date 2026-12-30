const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createFormatter, createDocumentFormatter } = require("../dist/container");
const { repository, write, git } = require("./gitHelpers.cjs");

const cases = [
  ["method chains containing arrays and closures", `<?php
class Report {
public function load($month): array {
return $this->query->whereBetween('created_at', [
$month->copy()->startOfMonth(),
$month->copy()->endOfMonth(),
])->pluck('count', 'member_id')->map(function ($count) {
return ( int ) $count;
})->toArray();
}
}
`],
  ["multiline grouped boolean conditions", `<?php
function f($a, $b) {
if (
$a === 1
|| $b === 2
) {
return true;
}
return false;
}
`],
  ["explicitly grouped nested ternaries", "<?php\nfunction f($a, $b) {return $a ? ($b ? 'yes' : 'no') : 'other';}\n"],
];

for (const [name, source] of cases) {
  test(`workload: ${name} stays stable in core and real Git workflows`, async (t) => {
    const formatter = createFormatter(); const core = formatter.execute({ source });
    assert.notEqual(core.status, "skipped", core.diagnostics.join("\n"));
    assert.equal(formatter.execute({ source: core.text }).status, "unchanged");
    const root = await repository(t); const filePath = await write(root, "file.php", source);
    git(root, "add", "."); git(root, "commit", "-m", "baseline");
    // Introduce only indentation changes in the in-memory buffer, never the real fixture baseline.
    const buffer = source.replace(/\nreturn /, "\n   return ");
    const workflow = createDocumentFormatter(); const first = await workflow.execute({ source: buffer, filePath });
    assert.notEqual(first.status, "skipped", first.diagnostics.join("\n"));
    assert.equal((await workflow.execute({ source: first.text, filePath })).status, "unchanged");
  });
}

test("workload: mixed template text is preserved rather than treated as missing PHP", () => {
  const source = "<section><?php echo $value; ?></section>\n";
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "skipped"); assert.equal(result.text, source); assert.deepEqual(result.edits, []);
});
