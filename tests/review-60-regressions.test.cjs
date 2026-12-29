const assert = require("node:assert/strict");
const { test } = require("node:test");
const { repository, write, git } = require("./gitHelpers.cjs");
const { GitProcess } = require("../dist/infrastructure/git/GitProcess");
const { GitRepository } = require("../dist/infrastructure/git/GitRepository");
const { FormatDocument } = require("../dist/application/useCases/FormatDocument");
const { createFormatter, createDocumentFormatter } = require("../dist/container");
const { parseChangedLines } = require("../dist/domain/git/GitOutputParser");

test("60-R1: context rows in a merged hunk never authorize formatting", () => {
  const source = "<?php\n$a=10;\n$b=2;\n$c=30;\n";
  assert.deepEqual(parseChangedLines("@@ -2,3 +2,3 @@\n-$a=1;\n+$a=10;\n $b=2;\n-$c=3;\n+$c=30;\n", source), [{ startLine: 2, endLine: 2 }, { startLine: 4, endLine: 4 }]);
});

test("60-R1: non-default inter-hunk configuration cannot widen real Git workflow edits", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", "<?php\n$a=1;\n$b=2;\n$c=3;\n");
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const real = new GitProcess();
  const configured = { run(args, cwd) { return real.run(args[0] === "diff" && args.includes("--no-index") ? ["-c", "diff.interHunkContext=3", ...args] : args, cwd); } };
  const formatter = new FormatDocument(createFormatter(), new GitRepository(configured));
  const source = "<?php\n$a=10;\n$b=2;\n$c=30;\n";
  const result = await formatter.execute({ filePath, source });
  assert.equal(result.text, "<?php\n$a = 10;\n$b=2;\n$c = 30;\n");
});

test("60-R2: nested inline blocks are stable when every pass re-inspects HEAD", async (t) => {
  for (const [header, footer, expectedDepth] of [["class A{function outer(){", "}}", 8], ["function outer(){if($a){", "}}", 8], ["class A{function outer(){if($a){", "}}}", 12]]) {
    const root = await repository(t);
    const source = `<?php\n${header}\nif($x){foo();}\n${footer}\n`;
    const filePath = await write(root, "file.php", source); git(root, "add", "."); git(root, "commit", "-m", "baseline");
    const formatter = createDocumentFormatter();
    const first = await formatter.execute({ filePath, source: source.replace("$x", "$y") });
    assert.equal(first.status, "formatted", first.diagnostics.join("\n"));
    assert.ok(first.text.includes("\n" + " ".repeat(expectedDepth) + "if ($y) {"));
    const second = await formatter.execute({ filePath, source: first.text });
    assert.equal(second.status, "unchanged", JSON.stringify(second)); assert.deepEqual(second.edits, []);
  }
});
