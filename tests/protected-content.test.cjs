const { test } = require("node:test");
const { assertFormatting, assertSkipped } = require("./helpers.cjs");

test("ignores delimiters inside strings, interpolation and backtick commands", () => {
  const source = '<?php\nfunction x() {\n$x = "{$obj->{foo()}} ([ ] }";\n$y = \'{ ([\';\n$z = `echo ([ }`;\n}\n';
  assertFormatting(source, source.replace(/\n\$(x|y|z)/g, "\n    $$$1"));
});

test("preserves every byte inside multiline strings and comment bodies", () => {
  const source = `<?php
function x() {
$value = "first
       } ( [
last";
/* comment
 * } ( [
 */
// } ([
return $value;
}
`;
  const expected = source.replace("\n$value", "\n    $value")
    .replace("\n/* comment", "\n    /* comment")
    .replace("\n//", "\n    //").replace("\nreturn", "\n    return");
  assertFormatting(source, expected);
});

test("preserves heredoc and nowdoc bodies and their indented terminators", () => {
  for (const marker of ["TEXT", "'TEXT'"]) {
    const source = `<?php
function x() {
$text = <<<${marker}
  } ( [ $name
  TEXT;
return $text;
}
`;
    assertFormatting(source, source.replace("\n$text", "\n    $text").replace("\nreturn", "\n    return"));
  }
});

test("keeps Unicode, emoji and literal content at exact UTF-16 offsets", () => {
  assertFormatting('<?php\nfunction x() {\n$x = "中文😀";\nreturn $x;\n}\n', '<?php\nfunction x() {\n    $x = "中文😀";\n    return $x;\n}\n');
});

test("skips invalid PHP, mixed templates, short tags and tagless text", () => {
  const samples = ["<?php function x( {", "<div><?php echo 1; ?></div>", "<?= $x ?>", "<? echo 1; ?>", "$x = 1;", "#!/usr/bin/php\n<?php echo 1;", "<?php x(); ?>\n<?php y();"];
  for (const source of samples) assertSkipped(source, /PHP|supported|parse/i);
});

test("indentation-only planner skips switch, match, alternative syntax and unbraced control bodies", () => {
  const samples = [
    "<?php switch ($x) { default: break; }",
    "<?php $x = match ($x) { 1 => 2, default => 3 };",
    "<?php if ($x): x(); endif;",
    "<?php if ($x)\nx();",
    "<?php if ($x) { x(); } else\ny();",
    "<?php __halt_compiler();data } ]",
  ];
  for (const source of samples) assertSkipped(source, /deferred|Unsupported/i);
});

test("indentation-only planner skips multiline chains and ungrouped operator continuations atomically", () => {
  for (const source of [
    "<?php\nfunction x() {\n$result = $obj\n->fetch();\n}\n",
    "<?php\nfunction x() {\n$result = 1\n+ 2;\n}\n",
    "<?php\nfunction x() {\n$result = 1 +\n2;\n}\n",
    "<?php\nfunction x() {\nreturn\nfoo();\n}\n",
  ]) assertSkipped(source, /continuation/i);
});
