const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const { repository, write, git, path, fs } = require("./gitHelpers.cjs");
const cli = path.resolve(__dirname, "../dist/presentation/cli.js");

test("Git CLI accepts an unsaved stdin buffer and never writes the disk file", async (t) => {
  const root = await repository(t);
  const original = "<?php\n$x = 1;\n$y=2;\n";
  const filePath = await write(root, "file.php", original); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const input = original.replace("$x = 1", "$x=3");
  const result = spawnSync(process.execPath, [cli, "--git", "--stdin", filePath], { input, encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, input.replace("$x=3", "$x = 3"));
  assert.equal(await fs.readFile(filePath, "utf8"), original);
});

test("Git CLI reports no-repository skips and preserves the supplied original text", async (t) => {
  const root = await repository(t); await fs.rm(path.join(root, ".git"), { recursive: true });
  const source = "<?php $x=1;";
  const filePath = await write(root, "file.php", source);
  const result = spawnSync(process.execPath, [cli, "--git", filePath], { encoding: "utf8", timeout: 15000 });
  assert.equal(result.status, 1); assert.equal(result.stdout, source); assert.match(result.stderr, /not-repository/);
});
