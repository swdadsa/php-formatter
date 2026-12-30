const assert = require("node:assert/strict");
const { test } = require("node:test");
const { assertPsr12 } = require("./psr12Helpers.cjs");
const { createFormatter } = require("../dist/container");

test("PSR12: trait use group has one blank line before following members", () => {
  assertPsr12("<?php class C {use A;use B;public $x=1;}", "<?php\n\nclass C\n{\n    use A;\n    use B;\n\n    public $x = 1;\n}\n");
  assertPsr12("<?php class C {use A;}", "<?php\n\nclass C\n{\n    use A;\n}\n");
});

test("trait adaptation separation stays before attached docblocks and attributes", () => {
  const source = "<?php class C {use A{A::f as aliasName;} /** member */ #[Mark] public function f(){}}";
  const result = createFormatter().execute({ source });
  assert.notEqual(result.status, "skipped"); assert.match(result.text, /aliasName;\n    }\n\n    \/\*\* member \*\//);
  assert.equal(createFormatter().execute({ source: result.text }).status, "unchanged");
});

test("direct ranges preserve existing trait group line boundaries", () => {
  const source = "<?php\nclass C {\nuse A;\npublic $x=1;\n}\n";
  const result = createFormatter().execute({ source, ranges: [{ startLine: 4, endLine: 4 }] });
  assert.equal(result.text, "<?php\nclass C {\nuse A;\n    public $x = 1;\n}\n");
});

test("trait separation preserves trailing ordinary comments on their original statement", () => {
  assertPsr12("<?php class C {use A; // keep with use\npublic $x=1;}", "<?php\n\nclass C\n{\n    use A; // keep with use\n\n    public $x = 1;\n}\n");
  assertPsr12("<?php class C {use A; /* keep */ public $x=1;}", "<?php\n\nclass C\n{\n    use A; /* keep */\n\n    public $x = 1;\n}\n");
});
