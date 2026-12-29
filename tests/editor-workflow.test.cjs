const assert = require("node:assert/strict");
const { test } = require("node:test");
const { FormatEditorSnapshot } = require("../dist/application/useCases/FormatEditorSnapshot");
const { WorkerFormatter } = require("../dist/infrastructure/workers/WorkerFormatter");
const { GitProcess } = require("../dist/infrastructure/git/GitProcess");
const { repository, write, git } = require("./gitHelpers.cjs");

/** Supplies a cancellable token without depending on VS Code. */
function cancellation() {
  const listeners = new Set();
  return { isCancellationRequested: false,
    onCancellationRequested(listener) { listeners.add(listener); return { dispose() { listeners.delete(listener); } }; },
    cancel() { this.isCancellationRequested = true; for (const listener of listeners) listener(); } };
}

/** Creates a trusted editor request with explicit full-document scope. */
function request() {
  return { reason: "provider", settings: { enabled: true, gitChangedLinesOnly: false, formatOnSave: true, customRulesEnabled: false, debug: false, showNotifications: false },
    snapshot: { filePath: "/unused.php", source: "<?php\n$x=1;\n", version: 1, languageId: "php", scheme: "file", trusted: true, workspaceRoots: [] } };
}

test("editor policy rejects unsafe/disabled snapshots before entering a worker", async () => {
  const workflow = new FormatEditorSnapshot({ format() { assert.fail("Worker must not run"); } });
  const cases = [
    (r) => { r.settings.enabled = false; },
    (r) => { r.reason = "save"; r.settings.formatOnSave = false; },
    (r) => { r.snapshot.trusted = false; },
    (r) => { r.snapshot.languageId = "html"; },
    (r) => { r.snapshot.scheme = "git"; },
    (r) => { r.snapshot.scheme = "untitled"; r.settings.gitChangedLinesOnly = true; },
    (r) => { r.snapshot.source = " ".repeat(1024 * 1024 + 1); },
  ];
  for (const change of cases) { const r = request(); change(r); assert.equal((await workflow.execute(r, cancellation())).status, "skipped"); }
  const cancelled = cancellation(); cancelled.cancel();
  assert.equal((await workflow.execute(request(), cancelled)).status, "skipped");
});

test("save budget, selection and resource settings reach the worker unchanged", async () => {
  const r = request(); r.reason = "save"; r.selectionRanges = [{ startLine: 2, endLine: 2 }];
  let called = false;
  const workflow = new FormatEditorSnapshot({ async format(input, token, budget) {
    called = true; assert.equal(budget, 800); assert.deepEqual(input.selectionRanges, r.selectionRanges);
    assert.equal(input.gitChangedLinesOnly, false);
    return { status: "unchanged", text: input.source, edits: [], diagnostics: [] };
  } });
  assert.equal((await workflow.execute(r, cancellation())).status, "unchanged"); assert.ok(called);
});

test("provider requests remain usable when extension-owned save formatting is disabled", async () => {
  const r = request(); r.snapshot.scheme = "untitled"; r.settings.formatOnSave = false;
  let called = false;
  const workflow = new FormatEditorSnapshot({ async format(input, token, budget) {
    called = true; assert.equal(budget, 5000); return { status: "unchanged", text: input.source, edits: [], diagnostics: [] };
  } });
  await workflow.execute(r, cancellation()); assert.ok(called);
});

test("worker formats without loading the vscode module and discards cancelled results", async (t) => {
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const r = request();
  const result = await new FormatEditorSnapshot(worker).execute(r, cancellation());
  assert.equal(result.status, "formatted"); assert.equal(result.text, "<?php\n\n$x = 1;\n");
  const token = cancellation();
  const pending = worker.format({ filePath: r.snapshot.filePath, source: r.snapshot.source, gitChangedLinesOnly: false }, token, 5000);
  token.cancel(); const cancelled = await pending;
  assert.equal(cancelled.status, "skipped"); assert.deepEqual(cancelled.edits, []);
});

test("worker deadline and disposal return no edits, then a fresh request succeeds", async (t) => {
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const r = { filePath: "/unused.php", source: "<?php\n$x=1;\n", gitChangedLinesOnly: false };
  const result = await worker.format(r, cancellation(), 0);
  assert.equal(result.status, "skipped"); assert.deepEqual(result.edits, []);
  assert.equal((await worker.format(r, cancellation(), 5000)).status, "formatted");
  worker.dispose(); assert.equal((await worker.format(r, cancellation(), 5000)).status, "skipped");
});

test("worker enforces byte limit even when Unicode character count is smaller", async (t) => {
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const r = request(); r.snapshot.source = "<?php\n//" + "字".repeat(400000);
  const result = await new FormatEditorSnapshot(worker).execute(r, cancellation());
  assert.equal(result.status, "skipped"); assert.deepEqual(result.edits, []);
});

test("worker uses HEAD versus editor buffer, not disk, and remains idempotent", async (t) => {
  const root = await repository(t);
  const baseline = "<?php\n$a=1;\n$b=2;\n$c=3;\n";
  const filePath = await write(root, "worker.php", baseline); git(root, "add", "."); git(root, "commit", "-m", "baseline");
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const r = { filePath, source: baseline.replace("$a=1", "$a=10"), workspaceRoots: [root] };
  const result = await worker.format(r, cancellation(), 5000);
  assert.equal(result.text, "<?php\n$a = 10;\n$b=2;\n$c=3;\n");
  assert.equal((await worker.format({ ...r, source: result.text }, cancellation(), 5000)).status, "unchanged");
});

test("Git process supports pre-cancelled and active cancellation", async () => {
  const pre = new AbortController(); pre.abort();
  await assert.rejects(new GitProcess("git", 10000, 1024, pre.signal).run(["--version"], process.cwd()), { code: "cancelled" });
  const abort = new AbortController();
  const runner = new GitProcess(process.execPath, 10000, 1024, abort.signal);
  // A real process is cancelled immediately, independent of its executable argument validation.
  const pending = runner.run([], process.cwd()); abort.abort();
  await assert.rejects(pending, { code: "cancelled" });
});

test("active worker cancellation leaves the caller responsive and permits retry", async (t) => {
  const worker = new WorkerFormatter(); t.after(() => worker.dispose());
  const token = cancellation(); let ticks = 0;
  const heartbeat = setInterval(() => ticks++, 1);
  const cancel = setTimeout(() => token.cancel(), 50);
  try {
    const result = await worker.format({ filePath: "/unused.php", source: "<?php\n" + "$x=1;\n".repeat(20000), gitChangedLinesOnly: false }, token, 5000);
    assert.equal(result.status, "skipped"); assert.deepEqual(result.edits, []); assert.ok(ticks > 0);
  } finally { clearInterval(heartbeat); clearTimeout(cancel); }
  assert.equal((await worker.format({ filePath: "/unused.php", source: "<?php\n$x=1;\n", gitChangedLinesOnly: false }, cancellation(), 5000)).status, "formatted");
});

test("candidate discovery stops between Git operations when cancelled", async () => {
  const { GitRepository } = require("../dist/infrastructure/git/GitRepository");
  const git = new GitRepository({ run() { assert.fail("Cancelled discovery must not invoke Git"); } });
  assert.deepEqual(await git.listPhpCandidates(["/unused"], () => true), { files: [], diagnostics: ["Candidate discovery cancelled."] });
});

test("extension manifest keeps commands, defaults, ordering and runtime dependencies aligned", () => {
  const manifest = require("../package.json");
  const { COMMANDS, EXTENSION_ID, EXTENSION_SECTION } = require("../dist/constants");
  assert.equal(EXTENSION_ID, `${manifest.publisher}.${manifest.name}`);
  assert.deepEqual(manifest.contributes.commands.map((command) => command.command), Object.values(COMMANDS));
  const properties = manifest.contributes.configuration.properties;
  const defaults = { enabled: true, gitChangedLinesOnly: true, formatOnSave: true, "customRules.enabled": false, debug: false, showNotifications: false };
  let order = 0;
  for (const [key, value] of Object.entries(defaults)) {
    const property = properties[`${EXTENSION_SECTION}.${key}`];
    assert.equal(property.default, value); assert.ok(property.order > order); order = property.order;
  }
  assert.equal(manifest.main, "./dist/extension.js");
  assert.deepEqual(Object.keys(manifest.dependencies), ["php-parser"]);
  assert.equal(manifest.capabilities.untrustedWorkspaces.supported, false);
});
