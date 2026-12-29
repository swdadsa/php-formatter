const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createFormatter } = require("../dist/container");
const root = path.resolve(__dirname, "..");

test("CLI matches the checked-in example and leaves the source file unchanged", () => {
  const file = path.join(root, "examples/indentation.before.php");
  const before = fs.readFileSync(file, "utf8");
  const expected = fs.readFileSync(path.join(root, "examples/indentation.after.php"), "utf8");
  const result = spawnSync(process.execPath, [path.join(root, "dist/presentation/cli.js"), file], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, expected);
  assert.equal(result.stderr, "");
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("CLI reports missing arguments and unreadable files without success", () => {
  for (const args of [[], [path.join(root, "examples/does-not-exist.php")]]) {
    const result = spawnSync(process.execPath, [path.join(root, "dist/presentation/cli.js"), ...args], { encoding: "utf8", timeout: 5000 });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.ok(result.stderr.length > 0);
  }
});

test("native PHP independently validates syntax and preserves non-whitespace tokens", (t) => {
  const probe = spawnSync("php", ["--version"], { encoding: "utf8", timeout: 5000 });
  if (probe.error?.code === "ENOENT") return t.skip("PHP unavailable; native verification was not performed.");
  assert.equal(probe.status, 0, probe.error?.message || probe.stderr);
  const source = fs.readFileSync(path.join(root, "examples/indentation.before.php"), "utf8");
  const output = createFormatter().execute({ source });
  assert.equal(output.status, "formatted");
  const lint = spawnSync("php", ["-l"], { input: output.text, encoding: "utf8", timeout: 5000 });
  assert.equal(lint.status, 0, lint.stderr);
  const script = '$tokens = token_get_all(stream_get_contents(STDIN)); echo json_encode(array_values(array_filter($tokens, function ($t) { return !is_array($t) || $t[0] !== T_WHITESPACE; })));';
  const nativeTokens = (input) => {
    const result = spawnSync("php", ["-r", script], { input, encoding: "utf8", timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    // Native token tuples contain original line numbers, which formatting will eventually change.
    return JSON.parse(result.stdout).map((token) => Array.isArray(token) ? token.slice(0, 2) : token);
  };
  assert.deepEqual(nativeTokens(output.text), nativeTokens(source));
});

test("native PHP produces the same result for the PSR12 golden fixture before and after formatting", (t) => {
  const probe = spawnSync("php", ["--version"], { encoding: "utf8", timeout: 5000 });
  if (probe.error?.code === "ENOENT") return t.skip("PHP unavailable; native execution was not performed.");
  assert.equal(probe.status, 0, probe.stderr);
  const source = fs.readFileSync(path.join(root, "examples/psr12.before.php"), "utf8");
  const expected = fs.readFileSync(path.join(root, "examples/psr12.after.php"), "utf8");
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "formatted", result.diagnostics.join("\n"));
  assert.equal(result.text, expected);
  const outputs = [source, result.text].map((input) => {
    const lint = spawnSync("php", ["-l"], { input, encoding: "utf8", timeout: 5000 });
    assert.equal(lint.status, 0, lint.stderr);
    const execution = spawnSync("php", [], { input, encoding: "utf8", timeout: 5000 });
    assert.equal(execution.status, 0, execution.stderr);
    assert.equal(execution.stderr, "");
    return execution.stdout;
  });
  assert.equal(outputs[0], outputs[1]);
  assert.deepEqual(JSON.parse(outputs[1]), { values: [0, 2, 4], label: "zero" });
});
