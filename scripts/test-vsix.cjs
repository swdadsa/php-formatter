const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

/** Verifies the actual archive can run its worker without using repository dependencies. */
async function main() {
  const manifest = require("../package.json");
  const archive = path.resolve(__dirname, `../${manifest.name}-${manifest.version}.vsix`);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "formatter-vsix-test-"));
  try {
    execFileSync("unzip", ["-q", archive, "-d", root]);
    const extension = path.join(root, "extension");
    const packaged = JSON.parse(await fs.readFile(path.join(extension, "package.json"), "utf8"));
    assert.equal(packaged.main, "./dist/extension.js");
    await fs.access(path.join(extension, packaged.main));
    await fs.access(path.join(extension, "node_modules/php-parser/LICENSE"));
    assert.deepEqual((await fs.readdir(path.join(extension, "node_modules"))).filter((name) => !name.startsWith(".")), ["php-parser"]);
    const { WorkerFormatter } = require(path.join(extension, "dist/infrastructure/workers/WorkerFormatter"));
    const worker = new WorkerFormatter();
    try {
      const token = { isCancellationRequested: false, onCancellationRequested() { return { dispose() {} }; } };
      const result = await worker.format({ filePath: "/unused.php", source: "<?php\n$x=1;\n", gitChangedLinesOnly: false }, token, 5000);
      assert.equal(result.status, "formatted"); assert.equal(result.text, "<?php\n\n$x = 1;\n");
    } finally { worker.dispose(); }
    console.log("VSIX verified: entrypoint, parser license, runtime-only dependencies and isolated worker output.");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
