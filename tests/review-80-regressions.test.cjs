const assert = require("node:assert/strict");
const { test } = require("node:test");
const { repository, write, git } = require("./gitHelpers.cjs");
const { FormatEditorSnapshot } = require("../dist/application/useCases/FormatEditorSnapshot");
const { WorkerFormatter } = require("../dist/infrastructure/workers/WorkerFormatter");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");
const { createFormatter } = require("../dist/container");

const token = { isCancellationRequested: false, onCancellationRequested() { return { dispose() {} }; } };

test("80-R1: absent workspace roots discover Git, explicit empty roots still deny access", async (t) => {
  const root = await repository(t);
  const baseline = "<?php\n$a=1;\n$b=2;\n";
  const filePath = await write(root, "file.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const workflow = new FormatEditorSnapshot(worker);
  const request = { reason: "command", settings: { enabled: true, formatOnSave: true, gitChangedLinesOnly: true, customRulesEnabled: false, debug: false, showNotifications: false },
    snapshot: { filePath, source: baseline.replace("$a=1", "$a=10"), version: 1, languageId: "php", scheme: "file", trusted: true } };
  assert.equal((await workflow.execute(request, token)).text, "<?php\n$a = 10;\n$b=2;\n");
  const denied = await workflow.execute({ ...request, snapshot: { ...request.snapshot, workspaceRoots: [] } }, token);
  assert.equal(denied.status, "skipped"); assert.match(denied.diagnostics.join(""), /outside-workspace/);
});

test("80-R2: parser failures expose only a safe code and numeric location", async (t) => {
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  for (const source of ["<?php\n$x='first' 'PRIVATE_DATA';", "<?php\n$x=1 PRIVATE_IDENTIFIER;", "<?php\nfunction PRIVATE_METHOD( {", "<?php\n$x = \"PRIVATE_STRING\" \"PRIVATE_OTHER\";"]) {
    const failure = new PhpParserAdapter().parse(source);
    assert.equal(failure.ok, false); assert.equal(failure.code, "PHP_PARSE_ERROR"); assert.equal(failure.line, 2);
    assert.doesNotMatch(JSON.stringify(failure), /PRIVATE|first|unexpected|CONSTANT_ENCAPSED/);
    for (const result of [createFormatter().execute({ source }), await worker.format({ source, filePath: "/unused.php", gitChangedLinesOnly: false }, token, 5000)]) {
      assert.equal(result.status, "skipped"); assert.equal(result.text, source); assert.deepEqual(result.edits, []);
      assert.doesNotMatch(result.diagnostics.join("\n"), /PRIVATE|first|unexpected|CONSTANT_ENCAPSED/);
      assert.match(result.diagnostics.join("\n"), /PHP_PARSE_ERROR.*line 2/);
    }
  }
});
