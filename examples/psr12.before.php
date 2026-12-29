<?php
FUNCTION calculate( ? INT $input ): ARRAY { $value=( integer )($input??0);$double=FUNCTION($x){RETURN $x*2;};$result=[];FOR($i=0;$i<3;$i++){ $result[]=$double($value+$i); }SWITCH($value){CASE 0:$label='zero';BREAK;DEFAULT:$label='other';BREAK;}RETURN ['values'=>$result,'label'=>$label];}
echo json_encode(calculate(NULL));
