const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { createHash } = require("node:crypto");
const { createFormatter, createDocumentFormatter } = require("../dist/container");
const { PhpParserAdapter } = require("../dist/infrastructure/phpParser/PhpParserAdapter");

/** Checks real project sources entirely in memory; never executes or saves business PHP. */
async function main() {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error("Usage: node scripts/validate-samples.cjs /absolute/sample.php [...]");
  const results = [];
  for (const filePath of files) {
    const before = await fs.readFile(filePath);
    const source = before.toString("utf8");
    const core = createFormatter().execute({ source });
    if (core.status !== "skipped") assert.equal(createFormatter().execute({ source: core.text }).status, "unchanged", "Full formatting must be idempotent");
    const scoped = await createDocumentFormatter().execute({ source, filePath });
    if (scoped.status !== "skipped") assert.equal((await createDocumentFormatter().execute({ source: scoped.text, filePath })).status, "unchanged", "Git workflow must be idempotent");
    const parsed = new PhpParserAdapter().parse(source);
    const candidate = parsed.ok && parsed.document.tokens.find((token) => /^T_(PUBLIC|PROTECTED|PRIVATE|RETURN|IF|FUNCTION|VARIABLE)$/.test(token.kind) &&
      /^[\t ]*$/.test(source.slice(source.lastIndexOf("\n", token.start - 1) + 1, token.start)));
    let dirty;
    if (candidate) {
      const buffer = source.slice(0, candidate.start) + "   " + source.slice(candidate.start);
      dirty = await createDocumentFormatter().execute({ source: buffer, filePath });
      if (dirty.status !== "skipped") assert.equal((await createDocumentFormatter().execute({ source: dirty.text, filePath })).status, "unchanged", "Dirty sample workflow must be stable");
    }
    const after = await fs.readFile(filePath); assert.ok(before.equals(after), "Real sample must remain byte-identical on disk");
    results.push({ filePath, bytes: before.length, sha256: createHash("sha256").update(before).digest("hex"),
      core: { status: core.status, edits: core.edits.length, diagnostics: core.diagnostics.length, firstDiagnostic: core.diagnostics[0] },
      git: { status: scoped.status, edits: scoped.edits.length, firstDiagnostic: scoped.diagnostics[0] },
      dirtyBuffer: dirty ? { status: dirty.status, edits: dirty.edits.length, firstDiagnostic: dirty.diagnostics[0] } : "No pure-PHP line candidate" });
  }
  console.log(JSON.stringify(results, null, 2));
}

main().catch(() => { console.error("Read-only sample validation failed; source contents have not been logged."); process.exitCode = 1; });
