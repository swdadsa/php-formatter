# 第二階段 Review 交接（40%）

狀態：完成第二階段並停下，等待外部 review。尚未進入 Git adapter 階段。

歷史記錄：本輪後續三項 findings 均已確認修復，並經使用者授權完成 Git 階段；最新交接請看 `60-percent.md`。先前允許移除 close tag 後純空白的做法已撤回，這些 bytes 是執行輸出，現在一律保護。

## 上一輪 Findings

| Finding | 調查結果 | 修正與 regression |
| --- | --- | --- |
| R1：`%`／`<<` 等跨行 expression 縮排被拉平 | 存在，原本 incomplete operator 清單無法完整涵蓋 | 使用 AST operands 導出的 continuation facts；未分組跨行 expression 明確 skip；涵蓋 `%`／shift／power／bitwise／word logical／instanceof 及操作子前後換行 |
| R2：獨立 unary `+`／`-` 被誤判 continuation | 存在，僅看 token 文字無法分辨 | 不再以符號猜 continuation；保留 unary statement 身份，測試獨立 `+`／`-`／`!`／`~` 與 binary/unary 混用 |

測試位置：`tests/review-regressions.test.cjs`（isolated indentation planner），以及 `psr12-spacing.test.cjs`／`psr12-file.test.cjs`（預設完整 planner）。

## 這次交付

- 預設核心改為 `Psr12Planner`，串接 syntax annotation → delimiter pairs → structural breaks → spacing／indentation → 原始 offsets edits。
- 空白、換行與縮排在同一份 source 上共同規劃；不逐規則寫檔，不引入 stale ranges。
- 新增基本 class／function／closure／control braces、statement 分行、switch、match、alternative syntax、method chains、group imports、多行 declarations、attributes 的 fixtures。
- 關鍵字／built-in types casing 與 cast alias normalization；保護程式名稱、member names、constants 與 opaque payloads。
- 全文件 file-boundary normalization；指定範圍模式保留 line boundaries／close tag／範圍外 bytes。
- 同時檢查 AST semantic key 與 canonical tokens，只有明確許可的 normalization 可改 token。
- 保留首階段 planner 給獨立 regression coverage，不是給使用者的額外 profile 設定。

## 額外查出的 Parser 邊界

1. `and`／`xor` 的部分 child end locations 超過 operator；使用真實 operator token 對齊，不直接相信異常 end。
2. attribute named arguments 的 colon 後部分 whitespace 被 lexer 漏回傳；只補回與原始 source 可核對的 whitespace，任何非空白不符仍拒絕。
3. line comment token 包含其終止 newline；將終止 newline 分離為 gap，避免重複插入空白行，comment 文字保持原文。
4. parser 接受部分 missing EOF semicolon；另加 `StatementEndingPolicy`，禁止移除代替分號的 close tag，並保留原文。
5. string literal 的 child end 也可能被低優先序運算式延伸；改用 lexer 定位 quote／heredoc terminator，保護真正 payload，忽略 payload 中的假括號。

## 驗證

```sh
cd /Users/finn/Documents/formatter_v2
npm run compile
npm test
node dist/presentation/cli.js examples/psr12.before.php
```

- 測試：77 項通過，含 architecture、foundation、default PSR-12、負向 verification、scope 及 CLI。
- 本機 PHP 7.4.33 對兩組 checked-in fixtures 執行 lint；PSR-12 fixture 前後原生執行結果皆為 `{"values":[0,2,4],"label":"zero"}`。
- 各 PSR-12 正向 golden case 皆驗證第二次 format 無 edits。
- PHP 8+ 語法目前由 parser 與 fixtures 驗證，未在 PHP 8 runtime lint，不能把本機 PHP 7.4 結果推廣成完整版本相容性。

## 建議 Review 順序

1. `infrastructure/phpParser/PhpParserAdapter.ts`／`TokenizeSource.ts`／`LiteralBoundary.ts`／`SyntaxFacts.ts`：位置對齊、AST facts、protected ranges、semantic key。
2. `domain/layout/AnnotateSyntax.ts`／`SpacingPolicy.ts`：binary/unary、nullable／ternary、reference／intersection、names 的語境。
3. `domain/layout/StructuralBreaks.ts`／`LayoutRenderer.ts`：planned-line indentation、switch／alternative frames、partial closing brackets、comments。
4. `domain/layout/Psr12Planner.ts`／`StatementEndingPolicy.ts`：scope 界線、atomic failure、尾端語法。
5. `domain/formatting/OutputVerification.ts`：允許 normalization 的邊界是否夠窄。
6. `docs/PSR12.md` 與 `tests/psr12-*.test.cjs`：覆蓋聲明是否符合實際 fixtures。

## 已知限制

- 尚非完整 PSR-12：modifier 重排、多 trait use 拆分／空行、header imports 順序修正、新版本型別矩陣留待階段 5。
- unbraced controls、未分組跨行 expressions／ternaries、混合 HTML、多 PHP blocks、halt／label／goto、未支援語法明確 skip。
- alternative syntax 保持原語法，未轉換 braces，因此不會宣稱該結果完全符合 PSR-12。
- 指定 ranges 目前只做局部縮排／行內空白／casing，不做 structural reflow；第三階段才加入 Git 與原子結構 edit groups。
- 未測大檔效能；metadata 查詢有線性掃描，需在階段 5 基準測試後決定索引最佳化。
- literal／block comment 內的換行與空白保持 payload；因此不以犧牲字串語意換取整份 bytes 皆 LF。
- 尚無 VS Code extension、設定 UI 或 VSIX；尚未搬入 D 組規則。
- 未 stage／commit／push，未修改舊 formatter。

## 下一階段

先處理本輪 findings 並補 regression，再按照 TODO 的 40–60% 項目加入 Git baseline／buffer diff、範圍政策及真實 repository 測試。
