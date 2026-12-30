# PSR-12 實作矩陣（0.2.0 初版交付）

依據 [PHP-FIG PSR-12](https://www.php-fig.org/psr/psr-12/)。這是目前覆蓋矩陣，不是完整相容認證。
下列排版描述以全文件模式為主；Git 模式只處理授權行，只有完整語法單位才能結構換行，因此不保證整份文件符合 PSR-12。

| 章節／規則 | 目前行為 | 仍待補齊／限制 |
| --- | --- | --- |
| 2.2 檔案 | 程式碼 LF、一個結尾 LF、安全時去除 ending close tag | literal／block comment 不動；有 inline 輸出（即使是空白）或依賴 close tag 隱含分號者 skip |
| 2.3 行 | 程式碼尾端空白、空白行、statement 分行 | 不改寫 opaque comment／literal payload 的空白 |
| 2.3 長度 | 超過 120 字元回傳安全行號診斷，不強制斷行 | 不自動重寫 literal／comment payload；Git 診斷採原始座標 |
| 2.4 縮排 | 4 spaces、blocks／arrays／arguments／conditions／chains／switch cases | 未分組跨行 expressions／ternaries 仍保守 skip |
| 2.5 關鍵字與型別 | syntax-aware lowercase、cast aliases 正規化；7.4–8.3 常用型別 parser fixtures | 不把名字為 boolean／integer 的 class type 改成 built-in；PHP 8 runtime 未驗證 |
| 3 檔頭 | declare／namespace／class-function-const imports 群組間空行、group imports | 不重排 imports，錯誤群組順序尚不修正 |
| 4.1 class | own-line brace、extends 同行、multiline implements／interface extends | 罕見 header／attribute 組合未完整驗證 |
| 4.2 trait use | use 空白、adaptation block、use 群組與後續 member 空行，保護 trailing comments／PHPDoc | 多 trait 同一 use 不拆分：會改 token／AST 結構，須另設計驗證；不是宣稱無法實作 |
| 4.3 properties／constants | 型別／名稱／assignment 基本空白 | 不補 visibility、不分割多 property 宣告 |
| 4.4–4.5 function／method | own-line brace、multiline parameter list 與 brace 同行、return type／nullable／reference／variadic 空白 | 不移動 default parameters、不補 visibility |
| 4.6 modifiers | 完整宣告前綴排序 abstract/final → visibility → static；AST flags 與 token canonicalization 雙重驗證 | 註解分隔、readonly 特殊前綴保留，不移動 comments；partial range 不拆半重排 |
| 4.7 calls | 名稱與括號、逗號空白、multiline lists | 罕見動態呼叫與深層註解組合仍需擴充 fixtures |
| 5 control structures | braced controls、switch／case、try/catch/finally、do/while、multiline grouped conditions | unbraced controls 仍 skip；不自動加 braces |
| 6 operators | syntax-aware binary／unary／ternary spacing，保護完整 shift／spaceship 等 tokens | 未分組跨行 expressions 不重排；不保證所有新語法的 role 覆蓋 |
| 7 closures | function／use／reference／brace 空白與換行；method-chain＋array＋closure fixtures | 極端 multiline closure headers 未完整驗證 |
| 8 anonymous class | construction line brace、成員排版 | 新 PHP 版本組合語法仍需 fixtures |
| PHP 8+ | named arguments、attributes、union／intersection type 的常用空白、match arms、基本 enum block | 不把 PER 或 D 組偏好聲稱為 PSR-12；8.4+ 未承諾 |

## 有意不改動

- 命名、class/file 組織、side effects、設計品質、型別發明。
- `arrayTrailingComma`、default break cleanup、固定 120 字三元換行、else-if 合併等舊 D 組功能未搬入。
- 不改變 strings、interpolation、backticks、heredoc／nowdoc payload。
- 不排序或重新命名可能有語意影響的 imports／constants／members。
- alternative syntax 只保持原語法排版，不轉成 braces，因此這類輸出仍有 PSR-12 結構要求未滿足。

## 已盤點而不自動改寫

- `use A, B;` 拆成多個 trait use、移動 imports 群組、移除 import name 開頭的 `\`：會改 token 序列或 AST 結構，不能只放寬驗證；保留為獨立後續功能。
- 自動加入 braces、visibility、constructor 空括號、拆開多 property 宣告、調整 default parameters 順序：超出本版 whitespace/casing/modifier contract，需要個別語意與註解歸屬設計。
- Header 群組順序錯誤會維持原順序；不做跨 namespace／side-effect statement 的搬動。
- PSR-12 允許運算子周圍為可讀性使用複數空格；本 formatter 選擇單一空格是合法的 canonical style，不代表複數空格一律違反 PSR-12。

## 初版限制

- 初版交付的是受限基礎排版器，不宣稱完整 PSR-12。上表明確列出未實作項目，不因里程碑 100% 就變成已支援。
- 直接 core 的 ranges 維持原始 line boundaries／LF／CRLF；Git workflow 以原始行為邊界，完整 syntax group 才 reflow，未改行不擴張。
- 無支援的語法回傳 skip；尚未建立任意 PHP 語法皆可排版的完整模型。
- parser 的語法接受度不等於 runtime；PHP 原生驗證僅涵蓋本機 7.4 可執行的 fixtures。7.4–8.3 modern fixtures 通過 parser／AST／token／idempotence，不能當成 PHP 8 原生 lint 證據。
