const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname, "../src");

/** Traverses source directories deterministically for dependency validation. */
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : file.endsWith(".ts") ? [file] : [];
  });
}

test("core layers and editor controller imports follow Clean Architecture", () => {
  for (const file of files(root)) {
    const relative = path.relative(root, file);
    const layer = relative.split(path.sep)[0];
    const editorBoundary = relative === path.join("presentation", "EditorController.ts");
    if (!["domain", "application"].includes(layer) && !editorBoundary) continue;
    const ast = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    function visit(node) {
      let specifier;
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        specifier = node.moduleSpecifier.text;
      } else if (ts.isCallExpression(node) && node.arguments[0] &&
                 (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(ast) === "require")) {
        assert.ok(ts.isStringLiteral(node.arguments[0]), `${relative}: dynamic module path`);
        specifier = node.arguments[0].text;
      }
      if (specifier !== undefined) {
        if (editorBoundary) {
          assert.ok(specifier === "vscode" || specifier === "../constants" || /^\.\.\/(application|domain)\//.test(specifier), `${relative}: concrete adapter dependency ${specifier}`);
          ts.forEachChild(node, visit);
          return;
        }
        assert.ok(specifier.startsWith("."), `${relative}: external dependency ${specifier}`);
        const target = path.relative(root, path.resolve(path.dirname(file), specifier)).split(path.sep)[0];
        assert.ok((layer === "domain" ? ["domain"] : ["application", "domain"]).includes(target), `${relative}: dependency on ${target}`);
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
});
