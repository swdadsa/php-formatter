const { test } = require("node:test");
const { assertPsr12 } = require("./psr12Helpers.cjs");

test("PSR12: arithmetic, comparison, shifts, assignments and word operators stay whole", () => {
  for (const operator of ["+", "-", "*", "/", "%", "**", ".", "<<", ">>", "<=>", "===", "!==", "<>", "<=", ">=", "&&", "||", "??", "&", "|", "^", "and", "or", "xor"]) {
    assertPsr12(`<?php $x = $a  ${operator}   $b;`, `<?php\n\n$x = $a ${operator} $b;\n`);
  }
  for (const op of ["=", "+=", "-=", "*=", "/=", "%=", "**=", ".=", "<<=", ">>=", "&=", "|=", "^=", "??="]) {
    assertPsr12(`<?php $x${op}$y;`, `<?php\n\n$x ${op} $y;\n`);
  }
});

test("PSR12: unary statements and binary plus/minus are distinguished by syntax", () => {
  assertPsr12("<?php function f(){- $x;+ $x;! $x;~ $x;$x ++;-- $x;$y=$x- -$z;}", "<?php\n\nfunction f()\n{\n    -$x;\n    +$x;\n    !$x;\n    ~$x;\n    $x++;\n    --$x;\n    $y = $x - -$z;\n}\n");
});

test("PSR12: commas, casts, nullable types, reference and variadic parameters", () => {
  assertPsr12("<?php FUNCTION f( ? INT & $x , & ... $args ): ? STRING{return ( integer )$x;}", "<?php\n\nfunction f(?int &$x, &...$args): ?string\n{\n    return (int) $x;\n}\n");
});

test("PSR12: union/intersection types differ from binary bitwise operators", () => {
  assertPsr12("<?php function f(A & B $x): A | B {$y=$a&$b;return $x;}", "<?php\n\nfunction f(A&B $x): A|B\n{\n    $y = $a & $b;\n    return $x;\n}\n");
});

test("PSR12: nullable, coalescing, nullsafe, ternary and shorthand ternary are distinct", () => {
  assertPsr12("<?php $a=$x?->value??NULL;$b=$x?TRUE:FALSE;$c=$x?:$y;", "<?php\n\n$a = $x?->value ?? null;\n$b = $x ? true : false;\n$c = $x ?: $y;\n");
});

test("PSR12: preserve names, member names, named arguments and attribute names", () => {
  assertPsr12("<?php #[Example(Flag: TRUE)] CLASS CamelCase{PUBLIC FUNCTION Match(INT $value): VOID {$this->Match(Flag: FALSE);$x=SomeConst;}}", "<?php\n\n#[Example(Flag: true)]\nclass CamelCase\n{\n    public function Match(int $value): void\n    {\n        $this->Match(Flag: false);\n        $x = SomeConst;\n    }\n}\n");
});

test("PSR12: closure use references and calls are spaced without modifying names", () => {
  assertPsr12("<?php $f=FUNCTION( $a )USE( & $b ){RETURN call( $a , $b );};", "<?php\n\n$f = function ($a) use (&$b) {\n    return call($a, $b);\n};\n");
});

test("PSR12: literal ranges stop before low-precedence logical operators", () => {
  assertPsr12('<?php $x="a" AND $y;', '<?php\n\n$x = "a" and $y;\n');
});
