# PSR-12 實作矩陣（60%）

依據 [PHP-FIG PSR-12](https://www.php-fig.org/psr/psr-12/)。這是目前覆蓋矩陣，不是完整相容認證。
下列排版描述以全文件模式為主；Git 模式只處理授權行，只有完整語法單位才能結構換行，因此不保證整份文件符合 PSR-12。

| 章節／規則 | 目前行為 | 仍待補齊／限制 |
| --- | --- | --- |
| 2.2 檔案 | 程式碼 LF、一個結尾 LF、安全時去除 ending close tag | literal／block comment 不動；有 inline 輸出（即使是空白）或依賴 close tag 隱含分號者 skip |
| 2.3 行 | 程式碼尾端空白、空白行、statement 分行 | 不改寫 opaque comment／literal payload 的空白 |
| 2.3 長度 | 保護字串，不強制 120 字元斷行 | 長行診斷在階段 5 評估 |
| 2.4 縮排 | 4 spaces、blocks／arrays／arguments／conditions／chains／switch cases | 未分組跨行 expressions／ternaries 仍保守 skip |
| 2.5 關鍵字與型別 | syntax-aware lowercase、cast aliases 正規化 | 不把名字為 boolean／integer 的 class type 改成 built-in；完整新版本型別矩陣待階段 5 |
| 3 檔頭 | declare／namespace／class-function-const imports 群組間空行、group imports | 不重排 imports，錯誤群組順序尚不修正 |
| 4.1 class | own-line brace、extends 同行、multiline implements／interface extends | 罕見 header／attribute 組合待階段 5 |
| 4.2 trait use | use 空白、adaptation block 與 statement 縮排 | 多 trait 同一 use 的拆分、trait use 後強制空行尚未做 |
| 4.3 properties／constants | 型別／名稱／assignment 基本空白 | 不補 visibility、不分割多 property 宣告 |
| 4.4–4.5 function／method | own-line brace、multiline parameter list 與 brace 同行、return type／nullable／reference／variadic 空白 | 不移動 default parameters、不補 visibility |
| 4.6 modifiers | 保留原順序並修正空白／casing | abstract／final／visibility／static 的重排待階段 5 |
| 4.7 calls | 名稱與括號、逗號空白、multiline lists | 罕見動態呼叫與深層註解組合仍需擴充 fixtures |
| 5 control structures | braced controls、switch／case、try/catch/finally、do/while、multiline grouped conditions | unbraced controls 仍 skip；不自動加 braces |
| 6 operators | syntax-aware binary／unary／ternary spacing，保護完整 shift／spaceship 等 tokens | 未分組跨行 expressions 不重排；不保證所有新語法的 role 覆蓋 |
| 7 closures | function／use／reference／brace 空白與換行 | 極端 multiline closure headers 待版本矩陣 |
| 8 anonymous class | construction line brace、成員排版 | 新 PHP 版本組合語法仍需 fixtures |
| PHP 8+ | named arguments、attributes、union／intersection type 的常用空白、match arms、基本 enum block | 不把 PER 或 D 組偏好聲稱為 PSR-12；8.4+ 未承諾 |

## 有意不改動

- 命名、class/file 組織、side effects、設計品質、型別發明。
- `arrayTrailingComma`、default break cleanup、固定 120 字三元換行、else-if 合併等舊 D 組功能未搬入。
- 不改變 strings、interpolation、backticks、heredoc／nowdoc payload。
- 不排序或重新命名可能有語意影響的 imports／constants／members。
- alternative syntax 只保持原語法排版，不轉成 braces，因此這類輸出仍有 PSR-12 結構要求未滿足。

## 60% 限制

- 這一階段交付基礎排版器，不宣稱完整 PSR-12。上表剩餘可安全自動修復項目在階段 5 盤點補齊。
- 直接 core 的 ranges 維持原始 line boundaries／LF／CRLF；Git workflow 以原始行為邊界，完整 syntax group 才 reflow，未改行不擴張。
- 無支援的語法回傳 skip；尚未建立任意 PHP 語法皆可排版的完整模型。
- parser 的語法接受度不等於 runtime；PHP 原生驗證僅涵蓋本機 7.4 可執行的 fixtures。
