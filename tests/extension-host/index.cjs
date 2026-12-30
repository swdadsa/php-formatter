const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const vscode = require("vscode");
const { EditorController } = require("../../dist/presentation/EditorController");
const { readSettings } = require("../../dist/infrastructure/config/VscodeConfig");
const { openPhpDocument } = require("../../dist/infrastructure/vscode/OpenPhpDocument");
let count = 0;

/** Applies returned provider edits through VS Code's versioned workspace-edit API. */
async function apply(document, edits) {
  const edit = new vscode.WorkspaceEdit(); edit.set(document.uri, edits); assert.equal(await vscode.workspace.applyEdit(edit), true);
}

/** Changes only this disposable workspace's extension configuration. */
async function setting(key, value) {
  await vscode.workspace.getConfiguration("myGitPhpFormatterV2").update(key, value, vscode.ConfigurationTarget.Workspace);
}

/** Asserts named integration behavior and emits evidence to the test-host log. */
async function check(name, action) { await action(); console.log(`PASS HOST: ${name}`); count++; }

/** Exercises installed VS Code APIs with the actual extension and background engine. */
async function runChecks() {
  const root = process.env.FORMATTER_TEST_ROOT;
  assert.ok(root); const file = path.join(root, "file.php");
  const baseline = "<?php\n$a=1;\n$b=2;\n$c=3;\n";
  await fs.writeFile(file, baseline);
  const git = (...args) => execFileSync("git", ["-c", "user.name=Formatter Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root, stdio: "pipe", env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_"))) });
  git("add", "."); git("commit", "-m", "baseline");
  const document = await vscode.workspace.openTextDocument(file);
  await vscode.window.showTextDocument(document);
  const extension = vscode.extensions.getExtension("local-tools.git-php-formatter-v2");
  await extension.activate();
  if (process.env.FORMATTER_INSTALLED_PATH) assert.equal(extension.extensionPath, process.env.FORMATTER_INSTALLED_PATH);
  const replace = async (text) => apply(document, [vscode.TextEdit.replace(new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length)), text)]);
  const edits = async () => (await vscode.commands.executeCommand("vscode.executeFormatDocumentProvider", document.uri, { tabSize: 4, insertSpaces: true })) ?? [];

  if (process.env.FORMATTER_TEST_MODE === "single-file") {
    assert.equal(vscode.workspace.workspaceFolders, undefined);
    await vscode.workspace.getConfiguration().update("[php]", { "editor.defaultFormatter": "local-tools.git-php-formatter-v2", "editor.formatOnSave": false }, vscode.ConfigurationTarget.Global);
    await check("single-file provider discovers Git and protects unchanged rows", async () => {
      await replace(baseline.replace("$a=1", "$a=70")); await apply(document, await edits());
      assert.equal(document.getText(), "<?php\n$a = 70;\n$b=2;\n$c=3;\n");
    });
    await check("single-file command discovers Git without workspace roots", async () => {
      await replace(baseline.replace("$a=1", "$a=80"));
      await vscode.commands.executeCommand("myGitPhpFormatterV2.formatCurrentFile");
      assert.equal(document.getText(), "<?php\n$a = 80;\n$b=2;\n$c=3;\n");
    });
    await check("single-file save uses Git changes rather than full-document fallback", async () => {
      await replace(baseline.replace("$a=1", "$a=90")); await document.save();
      assert.equal(await fs.readFile(file, "utf8"), "<?php\n$a = 90;\n$b=2;\n$c=3;\n");
    });
    await check("single-file batch command does not invent a workspace", async () => {
      const text = document.getText(); await vscode.commands.executeCommand("myGitPhpFormatterV2.formatChangedFiles");
      assert.equal(document.getText(), text);
    });
    return;
  }

  await check("clean Git document returns no edits", async () => assert.deepEqual(await edits(), []));
  await check("dirty buffer changes only Git lines and remains idempotent", async () => {
    await replace(baseline.replace("$a=1", "$a=10")); await apply(document, await edits());
    assert.equal(document.getText(), "<?php\n$a = 10;\n$b=2;\n$c=3;\n"); assert.deepEqual(await edits(), []);
    assert.equal(await fs.readFile(file, "utf8"), baseline);
  });
  await check("selection intersects Git range without authorizing neighboring rows", async () => {
    await replace(baseline.replace("$a=1", "$a=10").replace("$c=3", "$c=30"));
    const selected = await vscode.commands.executeCommand("vscode.executeFormatRangeProvider", document.uri, new vscode.Range(1, 0, 2, 0), { tabSize: 4, insertSpaces: true });
    await apply(document, selected); assert.equal(document.getText(), "<?php\n$a = 10;\n$b=2;\n$c=30;\n");
  });
  await check("save participant uses Git buffer scope and saves once", async () => {
    let saves = 0; const listener = vscode.workspace.onDidSaveTextDocument((doc) => { if (doc === document) saves++; });
    try {
      await replace(baseline.replace("$a=1", "$a=20")); assert.ok(await document.save());
      assert.equal(await fs.readFile(file, "utf8"), "<?php\n$a = 20;\n$b=2;\n$c=3;\n"); assert.equal(saves, 1);
    } finally { listener.dispose(); }
  });
  await check("save switch preserves text while manual command remains enabled", async () => {
    await setting("formatOnSave", false); await replace(baseline.replace("$a=1", "$a=30")); await document.save();
    assert.equal(document.getText(), baseline.replace("$a=1", "$a=30"));
    await vscode.commands.executeCommand("myGitPhpFormatterV2.formatCurrentFile");
    assert.equal(document.getText(), "<?php\n$a = 30;\n$b=2;\n$c=3;\n");
  });
  await check("global switch blocks both provider and command", async () => {
    await setting("enabled", false); await replace(baseline.replace("$a=1", "$a=40"));
    assert.deepEqual(await edits(), []); await vscode.commands.executeCommand("myGitPhpFormatterV2.formatCurrentFile");
    assert.equal(document.getText(), baseline.replace("$a=1", "$a=40")); await setting("enabled", true);
  });
  await check("whole-document mode and untitled providers use our own core", async () => {
    await setting("gitChangedLinesOnly", false);
    const untitled = await vscode.workspace.openTextDocument({ language: "php", content: "<?php\n$x=1;\n" });
    const result = await vscode.commands.executeCommand("vscode.executeFormatDocumentProvider", untitled.uri, { tabSize: 4, insertSpaces: true });
    await apply(untitled, result); assert.equal(untitled.getText(), "<?php\n\n$x = 1;\n");
    await setting("gitChangedLinesOnly", true);
  });
  await check("batch command uses dirty buffers and never saves files", async () => {
    await replace(baseline.replace("$a=1", "$a=50")); const disk = await fs.readFile(file, "utf8");
    await vscode.commands.executeCommand("myGitPhpFormatterV2.formatChangedFiles");
    assert.equal(document.getText(), "<?php\n$a = 50;\n$b=2;\n$c=3;\n"); assert.equal(await fs.readFile(file, "utf8"), disk);
  });
  await check("new files receive full formatting and mixed HTML remains byte-identical", async () => {
    const fresh = path.join(root, "new.php"); await fs.writeFile(fresh, "<?php\n$x=1;\n");
    const newDocument = await vscode.workspace.openTextDocument(fresh);
    const result = await vscode.commands.executeCommand("vscode.executeFormatDocumentProvider", newDocument.uri, { tabSize: 4, insertSpaces: true });
    await apply(newDocument, result); assert.equal(newDocument.getText(), "<?php\n\n$x = 1;\n");
    const html = "<?php echo 'x'; ?>   ";
    const mixed = await vscode.workspace.openTextDocument({ language: "php", content: html });
    await setting("gitChangedLinesOnly", false);
    const mixedEdits = await vscode.commands.executeCommand("vscode.executeFormatDocumentProvider", mixed.uri, { tabSize: 4, insertSpaces: true });
    assert.deepEqual(mixedEdits ?? [], []); assert.equal(mixed.getText(), html);
    await setting("gitChangedLinesOnly", true);
  });
  await check("native and extension save formatting converge without recursion", async () => {
    await setting("formatOnSave", true);
    await vscode.workspace.getConfiguration("editor", { uri: document.uri, languageId: "php" }).update("formatOnSave", true, vscode.ConfigurationTarget.Workspace, true);
    await replace(baseline.replace("$a=1", "$a=60"));
    let saves = 0; const listener = vscode.workspace.onDidSaveTextDocument((doc) => { if (doc === document) saves++; });
    try { await document.save(); assert.equal(document.getText(), "<?php\n$a = 60;\n$b=2;\n$c=3;\n"); assert.equal(saves, 1); assert.deepEqual(await edits(), []); }
    finally { listener.dispose(); }
    await vscode.workspace.getConfiguration("editor", { uri: document.uri, languageId: "php" }).update("formatOnSave", false, vscode.ConfigurationTarget.Workspace, true);
  });

  await check("invalid PHP diagnostics remain source-free in Output and notifications", async () => {
    const { FormatEditorSnapshot } = require("../../dist/application/useCases/FormatEditorSnapshot");
    const { WorkerFormatter } = require("../../dist/infrastructure/workers/WorkerFormatter");
    const worker = new WorkerFormatter(); const messages = [];
    const original = vscode.window.showInformationMessage;
    const settings = { ...readSettings(document), gitChangedLinesOnly: false, debug: true, showNotifications: true };
    const controller = new EditorController(new FormatEditorSnapshot(worker), { listPhpCandidates: async () => ({ files: [], diagnostics: [] }) },
      { appendLine: (message) => messages.push(message) }, { readSettings: () => settings, openDocument: openPhpDocument });
    const token = new vscode.CancellationTokenSource();
    try {
      vscode.window.showInformationMessage = (message) => { messages.push(message); return Promise.resolve(undefined); };
      for (const source of ["<?php $x='first' 'PRIVATE_DATA';", "<?php $x=1 PRIVATE_IDENTIFIER;"]) {
        await replace(source);
        assert.deepEqual(await controller.plan(document, "command", token.token), []);
      }
      assert.equal(messages.length, 4); assert.doesNotMatch(messages.join("\n"), /PRIVATE|first|unexpected/);
      assert.match(messages.join("\n"), /PHP_PARSE_ERROR/);
    } finally { vscode.window.showInformationMessage = original; token.dispose(); controller.dispose(); worker.dispose(); }
  });

  const output = vscode.window.createOutputChannel("Formatter adapter test");
  const token = new vscode.CancellationTokenSource();
  try {
    for (const race of ["typing", "configuration", "cancellation"]) {
      await check(`late ${race} invalidates pending edits`, async () => {
        let release;
        const pending = new Promise((resolve) => { release = resolve; });
        const controller = new EditorController({ execute: () => pending }, { listPhpCandidates: async () => ({ files: [], diagnostics: [] }) }, output, { readSettings, openDocument: openPhpDocument });
        try {
          const source = document.getText();
          const planned = controller.plan(document, "provider", token.token);
          if (race === "typing") await replace(source + "\n");
          if (race === "configuration") await setting("debug", true);
          if (race === "cancellation") token.cancel();
          release({ status: "formatted", text: source, edits: [{ start: 0, end: 0, replacement: "UNSAFE" }], diagnostics: [] });
          assert.deepEqual(await planned, []);
        } finally { controller.dispose(); }
      });
    }
  } finally { token.dispose(); output.dispose(); }
  console.log(`Extension Host checks passed: ${count}`);
};

/** Persists completion evidence so a detached launcher cannot produce a false success. */
exports.run = async function run() {
  try {
    await runChecks();
    await fs.writeFile(path.join(process.env.FORMATTER_TEST_ROOT, "host-result.json"), JSON.stringify({ passed: true, count }));
  } catch (error) {
    await fs.writeFile(path.join(process.env.FORMATTER_TEST_ROOT, "host-result.json"), JSON.stringify({ passed: false, count, error: error.stack }));
    throw error;
  }
};
