const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseChangedLines, parseIndex, parseNameStatus, nulFields } = require("../dist/domain/git/GitOutputParser");

test("Git parser preserves NUL-delimited Unicode, whitespace and rename paths", () => {
  assert.deepEqual(parseNameStatus("R100\0old file.php\0new\n中文.php\0M\0-x.php\0"), [
    { status: "R", path: "new\n中文.php", previousPath: "old file.php" }, { status: "M", path: "-x.php" },
  ]);
  assert.deepEqual(parseIndex("100644 " + "a".repeat(40) + " 2\tfile\tname.php\0"), [
    { mode: "100644", objectId: "a".repeat(40), stage: 2, path: "file\tname.php" },
  ]);
  assert.throws(() => nulFields("truncated"), /Truncated/);
  assert.throws(() => parseNameStatus("R100\0missing.php\0"), /destination/);
});

test("Git hunks use current-side inclusive ranges without authorizing deletion neighbors", () => {
  assert.deepEqual(parseChangedLines("@@ -1,0 +2,2 @@\n+a\n+b\n@@ -8 +10,0 @@\n-x\n", "1\na\nb\n4\n5\n6\n7\n8\n9\n"), [{ startLine: 2, endLine: 3 }]);
  assert.deepEqual(parseChangedLines("@@ -2 +1,0 @@\n-x\n", "one\n"), []);
  assert.throws(() => parseChangedLines("@@ -1 +20 @@\n+x", "x\n"), /exceeds/);
});
