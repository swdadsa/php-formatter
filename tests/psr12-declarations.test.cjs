const { test } = require("node:test");
const { assertPsr12 } = require("./psr12Helpers.cjs");

test("PSR12: extends remains on the header and multiline implements has one name per line", () => {
  assertPsr12("<?php class C extends\nBase\nimplements\nFirst,Second\n{}", "<?php\n\nclass C extends Base implements\n    First,\n    Second\n{\n}\n");
});

test("PSR12: group imports keep the namespace separator attached to the brace", () => {
  assertPsr12("<?php use Foo\\{\nA,\nB as C\n};", "<?php\n\nuse Foo\\{\n    A,\n    B as C\n};\n");
  assertPsr12("<?php use Foo\\{A,B};", "<?php\n\nuse Foo\\{A, B};\n");
});

test("PSR12: anonymous classes keep their brace on the construction line", () => {
  assertPsr12("<?php $c=new class($x) extends Base{public function f(){return 1;}};", "<?php\n\n$c = new class($x) extends Base {\n    public function f()\n    {\n        return 1;\n    }\n};\n");
});

test("PSR12: namespace bodies and trait adaptations keep block nesting", () => {
  assertPsr12("<?php namespace Demo{class C{use A{A::f as aliasName;}}}", "<?php\n\nnamespace Demo {\n    class C\n    {\n        use A {\n            A::f as aliasName;\n        }\n    }\n}\n");
});

test("PSR12: nested inline arrays stay inline inside a multiline array", () => {
  assertPsr12("<?php $x=[\n[1,2],\n[3,4],\n];", "<?php\n\n$x = [\n    [1, 2],\n    [3, 4],\n];\n");
});

test("PSR12: assignment references differ from binary ampersands", () => {
  assertPsr12("<?php $a=& $b;$c=$a&$b;foreach($xs as $k=>& $v){$v++;}", "<?php\n\n$a = &$b;\n$c = $a & $b;\nforeach ($xs as $k => &$v) {\n    $v++;\n}\n");
});

test("PSR12: multiline default arrays do not by themselves split the parameter list", () => {
  assertPsr12("<?php function f($a=[\n1,\n2,\n]){return $a;}", "<?php\n\nfunction f($a = [\n    1,\n    2,\n])\n{\n    return $a;\n}\n");
});
