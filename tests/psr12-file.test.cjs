const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createFormatter } = require("../dist/container");
const { assertPsr12 } = require("./psr12Helpers.cjs");

test("PSR12: normalizes code CRLF, trailing whitespace, final newline and final close tag", () => {
  assertPsr12("<?php\r\n$x=1;   \r\n\r\n?>\r\n", "<?php\n\n$x = 1;\n");
});

test("PSR12: preserves CRLF bytes inside literals and comment payloads", () => {
  assertPsr12('<?php\r\n$x="first\r\n  second";\r\n/* c\r\n * keep */\r\n', '<?php\n\n$x = "first\r\n  second";\n/* c\r\n * keep */\n');
});

test("PSR12: preserves heredoc/nowdoc payload and terminator indentation", () => {
  for (const label of ["TEXT", "'TEXT'"]) {
    const source = `<?php\nfunction f(){\n$x=<<<${label}\n  } ([ $a\n  TEXT;\nreturn $x;\n}\n`;
    const expected = `<?php\n\nfunction f()\n{\n    $x = <<<${label}\n  } ([ $a\n  TEXT;\n    return $x;\n}\n`;
    assertPsr12(source, expected);
  }
});

test("PSR12: line and block comments stay intact across structural line breaks", () => {
  assertPsr12("<?php function f(){/* ([ } */ $x=1; // keep\n$x++;}", "<?php\n\nfunction f()\n{\n    /* ([ } */\n    $x = 1; // keep\n    $x++;\n}\n");
});

test("PSR12: range mode preserves line boundaries and out-of-scope CRLF bytes", () => {
  const source = "<?php\r\nfunction f(){\r\n$x=1;\r\n$y=2;\r\n}\r\n";
  assertPsr12(source, "<?php\r\nfunction f(){\r\n    $x = 1;\r\n$y=2;\r\n}\r\n", [{ startLine: 3, endLine: 3 }]);
  assertPsr12(source, source, []);
});

test("PSR12: skips ungrouped cross-line binary expressions without damaging existing indentation", () => {
  const source = "<?php\nfunction f() {\n    $x = 1 %\n        2;\n}\n";
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
});

test("PSR12: empty PHP retains a single final newline", () => {
  assertPsr12("<?php\n\n\n", "<?php\n");
});

test("PSR12: tag-like strings/comments/backticks never become file-boundary edits", () => {
  assertPsr12('<?php $x="?>";$y=`echo "<?php"`;/* ?> */', '<?php\n\n$x = "?>";\n$y = `echo "<?php"`; /* ?> */\n');
});

test("PSR12: preserves implicit close-tag termination when removal cannot be verified", () => {
  const source = "<?php echo 1 ?>";
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
});

test("PSR12: ungrouped multiline ternary is explicitly deferred instead of flattened", () => {
  const source = "<?php\n$x = $test\n    ? foo()\n    : bar();\n";
  const result = createFormatter().execute({ source });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
});

test("PSR12: requires an explicit terminator for EOF expressions and anonymous constructions", () => {
  for (const source of ["<?php echo 1", "<?php $x = function () {} ?>", "<?php $x = new class {} ?>"]) {
    const result = createFormatter().execute({ source });
    assert.equal(result.status, "skipped");
    assert.equal(result.text, source);
    assert.match(result.diagnostics[0], /terminator/);
  }
});

test("PSR12: a declared function may safely end before an explicit close tag", () => {
  assertPsr12("<?php function f(){} ?>", "<?php\n\nfunction f()\n{\n}\n");
});

test("PSR12: consecutive CRLF line comments do not gain extra blank lines", () => {
  assertPsr12("<?php\r\n// first\r\n// second\r\n$x=1;\r\n", "<?php\n\n// first\n// second\n$x = 1;\n");
});

test("PSR12: disabling the public formatter returns the original source", () => {
  const source = "<?php class C{function f(){-$x;}}";
  const result = createFormatter().execute({ source, enabled: false });
  assert.equal(result.status, "skipped");
  assert.equal(result.text, source);
  assert.deepEqual(result.edits, []);
});

test("PSR12: raw braces in interpolated strings do not participate in lexical boundary matching", () => {
  assertPsr12('<?php $x="$v}";$y="$v{";$z="{$obj->{foo()}}";', '<?php\n\n$x = "$v}";\n$y = "$v{";\n$z = "{$obj->{foo()}}";\n');
});
