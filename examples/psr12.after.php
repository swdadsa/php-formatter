<?php

function calculate(?int $input): array
{
    $value = (int) ($input ?? 0);
    $double = function ($x) {
        return $x * 2;
    };
    $result = [];
    for ($i = 0; $i < 3; $i++) {
        $result[] = $double($value + $i);
    }
    switch ($value) {
        case 0:
            $label = 'zero';
            break;
        default:
            $label = 'other';
            break;
    }
    return ['values' => $result, 'label' => $label];
}
echo json_encode(calculate(null));
