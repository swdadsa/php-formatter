const { test } = require("node:test");
const { assertFormatting } = require("./helpers.cjs");

test("indents nested class, method and control blocks with four spaces", () => {
  assertFormatting(`<?php
class Demo
{
public function run($items)
{
if ($items) {
foreach ($items as $item) {
echo $item;
}
} else {
return;
}
}
}
`, `<?php
class Demo
{
    public function run($items)
    {
        if ($items) {
            foreach ($items as $item) {
                echo $item;
            }
        } else {
            return;
        }
    }
}
`);
});

test("retains array nesting and aligns the combined closing brackets", () => {
  assertFormatting(`<?php
function demo() {
whereBetween('created_at', [
$start,
$end,
]);
}
`, `<?php
function demo() {
    whereBetween('created_at', [
        $start,
        $end,
    ]);
}
`);
});

test("computes indentation from unchanged context for selected inner lines", () => {
  const source = `<?php
class Demo {
    function run() {
        whereBetween('created_at', [
$start,
$end,
        ]);
    }
}
`;
  assertFormatting(source, source.replace("\n$start,\n$end,", "\n            $start,\n            $end,"), [
    { startLine: 5, endLine: 6 },
  ]);
});

test("aligns an array closing bracket before another call argument", () => {
  assertFormatting(`<?php
function x() {
return merge([
1,
], []);
}
`, `<?php
function x() {
    return merge([
        1,
    ], []);
}
`);
});

test("indents multiline calls, parameters and boolean conditions", () => {
  assertFormatting(`<?php
function demo(
int $value,
string $other
) {
if (
$value === 1
|| $value === 2
) {
send(
$value,
$other
);
}
}
`, `<?php
function demo(
    int $value,
    string $other
) {
    if (
        $value === 1
        || $value === 2
    ) {
        send(
            $value,
            $other
        );
    }
}
`);
});

test("indents nested arrays and closure bodies", () => {
  assertFormatting(`<?php
$rows = [
[
'a' => 1,
],
];
$f = function ($value) {
return [$value];
};
`, `<?php
$rows = [
    [
        'a' => 1,
    ],
];
$f = function ($value) {
    return [$value];
};
`);
});

test("normalizes tabs and indentation-only blank lines without altering CRLF", () => {
  assertFormatting("<?php\r\nfunction x() {\r\n\tx();\r\n \t\r\n}\r\n", "<?php\r\nfunction x() {\r\n    x();\r\n\r\n}\r\n");
});

test("supports namespace blocks, try/catch/finally and do/while", () => {
  assertFormatting(`<?php
namespace Demo {
try {
do {
work();
} while ($ready);
} catch (Exception $e) {
throw $e;
} finally {
finish();
}
}
`, `<?php
namespace Demo {
    try {
        do {
            work();
        } while ($ready);
    } catch (Exception $e) {
        throw $e;
    } finally {
        finish();
    }
}
`);
});

test("preserves already formatted empty and simple documents", () => {
  for (const source of ["<?php\n", "<?php\n$x = 1;\n", "<?php\nfunction x() {}\n"]) {
    assertFormatting(source, source);
  }
});
