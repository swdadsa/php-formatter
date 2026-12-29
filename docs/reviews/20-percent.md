# 第一階段 Review 交接（20%）

狀態：第一階段實作完成，等待外部 code review。禁止直接跨到第二階段。

歷史記錄：使用者其後授權處理 review 並進入第二階段。R1（漏掉跨行運算子）與 R2（unary 誤判）皆已重現並修復；目前進度與驗證請看 `40-percent.md`。下方 28 項測試是第一階段當時的數量。

## 本次交付

- 獨立 TypeScript 核心（ES2020、strict、noUncheckedIndexedAccess、noEmitOnError）。
- 輕量 Clean Architecture，具獨立 parser port、domain layout／scope／capability policies。
- `php-parser@3.7.0` 只提供語法，不委派外部 formatter。
- 基礎 4-space indentation：braced blocks、multiline arrays／arguments／conditions。
- 完整 source context，只有指定的原始行會產生 edits。
- protected literal／comment ranges、原始 UTF-16 offset edits、parse-before-and-after、非空白 token 等價。
- 原子失敗：失敗或不支援時無 edits，回傳原文與原因。
- 唯讀 CLI、前後範例、第一階段測試與完整 TODO／PSR-12 覆蓋矩陣。

## 驗證指令

```sh
cd /Users/finn/Documents/formatter_v2
npm ci
npm run compile
npm test
node dist/presentation/cli.js examples/indentation.before.php
```

測試預期：28 項全部通過；本機 Node v22.22.3、TypeScript 5.9.3、PHP 7.4.33。
PHP 原生驗證僅涵蓋 checked-in 的 PHP 7.4 相容範例，不代表所有 PHP 版本或語法均已驗證。
沒有 PHP 時 native check 會明確 skip，formatter runtime 不依賴 PHP。

## 建議 Review 順序

1. `src/domain/indentation/IndentationPlanner.ts`：delimiter contexts、同一行 grouping、連續／部分 closing delimiters、comment／literal 邊界。
2. `src/infrastructure/phpParser/PhpParserAdapter.ts`：AST opaque ranges 是否完整、tokenGetAll 是否 byte-exact 重建、語法 feature 轉換是否正確。
3. `src/domain/formatting/EditPolicy.ts` 與 `src/application/useCases/FormatSource.ts`：scope 防線、原始座標、一次套用、錯誤與 token verification。
4. `tests/`：真實 regression cases 是否足夠；補充未涵蓋 syntax 的 fixture。
5. `docs/PSR12.md`：目前承諾是否符合實作，沒有過度宣稱。

## 特別處理的邊界

- `call([` 同一行開啟 call／array，不會讓內容多縮兩層。
- `])` 及 `], $other)` 結尾向對應的開啟行對齊。
- 只選取陣列兩個元素行時，仍計入未修改的 class／method／call 外層。
- 跨行 `||` 在括號內維持 continuation indentation。
- 不掃描字串、interpolation、反引號、註解或 heredoc 內的假括號。
- heredoc／nowdoc body 與 closing marker 保持原樣，避免改變 payload。
- Unicode／emoji 位置以 UTF-16 offset 計算，對齊未來 VS Code 座標模型。

## 已知限制與未完成項目

- 目前只調整既有行的行首 indentation，無完整 PSR-12 空白／brace／statement 重排。
- Git adapter、VS Code extension、UI settings、D 組 custom registry 尚未實作；核心的 `enabled` 與 caller-supplied `ranges` 已生效。
- 已辨識的 switch／match／alternative／unbraced controls／multiline chains 明確 skip；跨行 header 及其他罕見語法仍需 review／新增 fixtures，不能把 parser 能 parse 當作排版全支援。
- 保留 CRLF，尚未實作 PSR-12 全文件 LF 正規化。
- 同一行 grouping 是基礎縮排策略；第二階段需要語法導向 layout 補齊，不應無限制擴展 token heuristics。
- 非空白 token 等價是目前只修改 indentation 的安全檢查；未來 keyword casing／close tag removal 需設計限制明確的等價政策。
- 未進行大檔效能／完整版本矩陣／VS Code 手動測試。
- 未初始化新 Git repository，未 stage／commit／push；review 可直接讀取本資料夾。
- 舊 formatter 的既有未提交修改未動。

## Findings 紀錄

外部 reviewer 請將問題依 severity、檔案／行號、重現輸入、預期輸出紀錄於此，或另附 review 文件。
下一階段先修正 review findings 並補上 regression tests，再進入 20–40% 目標。
