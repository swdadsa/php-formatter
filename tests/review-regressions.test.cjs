const { test } = require("node:test");
const { assertFormatting, assertSkipped } = require("./helpers.cjs");

test("R1: preserves unsupported cross-line binary expressions regardless of operator spelling", () => {
  for (const operator of ["%", "<<", ">>", "**", "&", "|", "^", "===", "<=>", "and", "xor", "instanceof"]) {
    const operand = operator === "instanceof" ? "SomeType" : "2";
    for (const expression of [`1 ${operator}\n        ${operand}`, `1\n        ${operator} ${operand}`]) {
      const source = `<?php\nfunction f() {\n    $x = ${expression};\n}\n`;
      assertSkipped(source, /continuation/i);
    }
  }
});

test("R2: standalone unary plus and minus are independent statements", () => {
  assertFormatting("<?php\nfunction f() {\n-$x;\n+$x;\n!$x;\n~$x;\n}\n", "<?php\nfunction f() {\n    -$x;\n    +$x;\n    !$x;\n    ~$x;\n}\n");
});

test("R1: grouped expressions remain supported with modulus and shifts", () => {
  assertFormatting("<?php\n$x = (1 %\n2 <<\n1);\n", "<?php\n$x = (1 %\n    2 <<\n    1);\n");
});
