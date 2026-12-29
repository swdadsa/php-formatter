const assert = require("node:assert/strict");
const { test } = require("node:test");
const { GitProcess } = require("../dist/infrastructure/git/GitProcess");
const { repository, write, git, path, fs } = require("./gitHelpers.cjs");
const { GitRepository } = require("../dist/infrastructure/git/GitRepository");

test("Git runner timeout terminates the child and reports an explicit timeout", async () => {
  await assert.rejects(new GitProcess(process.execPath, 1).run(["--version"], process.cwd()), (error) => error.code === "timeout");
});

test("Git paths containing shell metacharacters remain literal arguments", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "$(touch SHOULD_NOT_EXIST); ' quote.php", "<?php\n$x = 1;\n");
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const result = await new GitRepository().inspect({ filePath, source: "<?php\n$x=2;\n" });
  assert.equal(result.kind, "existing", JSON.stringify(result));
  assert.deepEqual(result.ranges, [{ startLine: 2, endLine: 2 }]);
  await assert.rejects(fs.stat(path.join(root, "SHOULD_NOT_EXIST")), { code: "ENOENT" });
});

test("Git source snapshots detect concurrent staged-object changes", async (t) => {
  const root = await repository(t);
  const filePath = await write(root, "file.php", "<?php\n$x = 1;\n");
  git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const real = new GitProcess(); let indexReads = 0;
  const adapter = new GitRepository({ async run(args, cwd) {
    const result = await real.run(args, cwd);
    if (args[0] === "ls-files" && args.includes("--stage") && ++indexReads === 2) {
      result.stdout = Buffer.from(result.stdout.toString().replace(/[a-f0-9]{40}/, "b".repeat(40)));
    }
    return result;
  } });
  const result = await adapter.inspect({ filePath, source: "<?php\n$x = 1;\n" });
  assert.equal(result.code, "stale-repository");
});
