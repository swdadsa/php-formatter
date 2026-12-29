const { test } = require("node:test");
const { assertPsr12 } = require("./psr12Helpers.cjs");

test("PSR12: declarations, control braces and one statement per line", () => {
  assertPsr12("<?php class C{public function f(){if($x){foo();bar();}else{baz();}}}", `<?php

class C
{
    public function f()
    {
        if ($x) {
            foo();
            bar();
        } else {
            baz();
        }
    }
}
`);
});

test("PSR12: multiline declarations put the closing parenthesis and brace together", () => {
  assertPsr12("<?php\nfunction f(\nint $a,string $b\n): string\n{\nreturn $b;\n}\n", "<?php\n\nfunction f(\n    int $a,\n    string $b\n): string {\n    return $b;\n}\n");
});

test("PSR12: switch cases, nested bodies and final-default breaks are preserved", () => {
  assertPsr12("<?php switch($x){case 1: if($x){foo();} break;case 2:default:bar();break;}", "<?php\n\nswitch ($x) {\n    case 1:\n        if ($x) {\n            foo();\n        }\n        break;\n    case 2:\n    default:\n        bar();\n        break;\n}\n");
});

test("PSR12: match arms do not confuse comma-separated conditions with separate arms", () => {
  assertPsr12("<?php $x=match($n){1,2=>foo(),default=>bar()};", "<?php\n\n$x = match ($n) {\n    1, 2 => foo(),\n    default => bar()\n};\n");
});

test("PSR12: alternative branches and nested alternative loops retain their syntax", () => {
  assertPsr12("<?php if($x): foreach($xs as $v): foo($v); endforeach; elseif($y): y(); else: bar(); endif;", "<?php\n\nif ($x):\n    foreach ($xs as $v):\n        foo($v);\n    endforeach;\nelseif ($y):\n    y();\nelse:\n    bar();\nendif;\n");
});

test("PSR12: try/catch/finally and do/while place related keywords together", () => {
  assertPsr12("<?php try{do{foo();}while($x);}catch(A|B $e){throw $e;}finally{done();}", "<?php\n\ntry {\n    do {\n        foo();\n    } while ($x);\n} catch (A | B $e) {\n    throw $e;\n} finally {\n    done();\n}\n");
});

test("PSR12: method-chain arrays and partial closing brackets retain their nesting", () => {
  assertPsr12(`<?php
function f() {
return $this->query()
->whereBetween('created_at', [
$start,
$end,
])
->whereIn('id', [
1,
], $other)
->get();
}
`, `<?php

function f()
{
    return $this->query()
        ->whereBetween('created_at', [
            $start,
            $end,
        ])
        ->whereIn('id', [
            1,
        ], $other)
        ->get();
}
`);
});

test("PSR12: declarations/import header groups keep order and have blank-line boundaries", () => {
  assertPsr12("<?php declare(strict_types = 1);namespace Demo;use A\\B;use C\\D;use function X\\f;use const X\\VALUE;class C{}", "<?php\n\ndeclare(strict_types=1);\n\nnamespace Demo;\n\nuse A\\B;\nuse C\\D;\n\nuse function X\\f;\n\nuse const X\\VALUE;\n\nclass C\n{\n}\n");
});

test("PSR12: reflowing a grouped return expression remains stable on the second pass", () => {
  assertPsr12("<?php function f(){return (1 %\n2);}", "<?php\n\nfunction f()\n{\n    return (\n        1 %\n        2\n    );\n}\n");
});
