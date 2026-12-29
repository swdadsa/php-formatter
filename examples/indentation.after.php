<?php

class Demo
{
    public function build(array $items): array
    {
        if (
            count($items) > 0
            && isset($items[0])
        ) {
            return array_merge([
                'status' => 'success',
                'items' => $items,
            ], []);
        }
        return [];
    }
}
