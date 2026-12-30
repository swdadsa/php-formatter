# PHP Formatter V2

自主 PHP formatter，排版核心使用 TypeScript，語法分析使用 `php-parser`。
不呼叫 Intelephense 或其他 formatter，不需要安裝 PHP 才能執行核心。

目前完成五階段初版交付（100%，等待最終 review），版本 0.2.0。**這是有明確語法限制的開發預覽，不是完整 PSR-12 相容認證，不建議直接用於未備份的正式程式碼。**

特別注意：無大括號控制流程、未分組跨行運算式等仍可能讓整份文件略過。真實 FuelPHP／Laravel 樣本中的略過情況也有記錄，見 [驗證報告](docs/VALIDATION.md)，不是所有現有 PHP 檔案都能排版。

## VS Code 安裝與設定

需求：VS Code 1.110 以上、本機或 remote workspace 的 Node extension host；Git 模式需要 Git。開發／打包需要 Node.js 22 以上。

```sh
npm ci
npm run package:vsix
code --install-extension ./git-php-formatter-v2-0.2.0.vsix
```

也可在 Extensions 選單選 **Install from VSIX**。這是本機開發預覽，尚未上架 Marketplace；`local-tools` 只是本機 package publisher。也能以 F5 啟動隔離的 Extension Development Host。

建議 PHP 設定如下，不需要安裝 Intelephense：

```json
{
  "[php]": {
    "editor.defaultFormatter": "local-tools.git-php-formatter-v2",
    "editor.formatOnSave": false
  },
  "myGitPhpFormatterV2.enabled": true,
  "myGitPhpFormatterV2.gitChangedLinesOnly": true,
  "myGitPhpFormatterV2.formatOnSave": true
}
```

| 設定（前綴 `myGitPhpFormatterV2.`） | 預設 | 功能 |
| --- | --- | --- |
| `enabled` | true | 總開關，控制本 extension 的 providers、指令及 save 排版 |
| `gitChangedLinesOnly` | true | Git HEAD 對目前 editor buffer；關閉後目前文件／provider 改為全文件 |
| `formatOnSave` | true | 本 extension 的儲存排版入口，**不控制 VS Code 原生的獨立 `editor.formatOnSave`** |
| `customRules.enabled` | false | 預留，尚無訂製規則，現在切換不產生效果；不包含舊版 D 組規則 |
| `debug` | false | Output → PHP Formatter V2 記錄狀態／診斷，不記錄 PHP 原文 |
| `showNotifications` | false | 手動指令顯示結果通知；不在每次儲存跳通知 |

全部設定支援 resource／PHP language override。兩個指令：

- **PHP Formatter V2: Format Current File**：目前 editor buffer，依設定決定 Git 或全文件，不自動儲存。
- **PHP Formatter V2: Format Git Changed PHP Files**：workspace 內 Git 候選檔，**始終限制 Git 變更行**，不受關閉 `gitChangedLinesOnly` 影響；重用已開啟文件的未儲存內容，不自動儲存或 stage。

Format Document／Format Selection 使用自己的 provider；selection 的行範圍會再與 Git scope 相交。即使全文件模式，也不授權選取範圍外的修改。

### 儲存與安全邊界

- 自有儲存入口只有 `onWillSaveTextDocument`，回傳 edits 讓 VS Code 完成同一次儲存，不在儲存後重寫／再次 save。
- 建議關閉 PHP 原生 `editor.formatOnSave`，由自有開關控制。若原生已開啟且 `editor.defaultFormatter` 明確指定本插件，自有 save listener 讓出入口，由原生呼叫 provider，避免同一次 save 重跑；不使用可能殘留於失敗儲存的文字 cache。若原生指定其他 formatter，無法替使用者禁止它，請關閉其中一個入口。
- 原生 `editor.formatOnSaveMode=modifications` 可能先縮小 provider selection，不能擴大本 extension 的 Git 授權；要驗證自己的 Git scope，使用上述建議設定。
- parser／layout 在背景 worker 執行；save budget 800ms，取消清理寬限最多約 100ms；手動／provider budget 5 秒。超時回傳無 edits，保留原文，慢速 repository 可改用手動指令。這不是即時系統的硬期限保證，磁碟清理及事件排程仍可能延後完成。
- 套用前重新檢查 document version、原文、設定變動、cancellation、workspace trust；過期結果丟棄，手動指令使用 VS Code versioned WorkspaceEdit。
- untrusted／virtual workspace 不啟用；非 PHP／非 file 或 untitled scheme 略過。Untitled 只允許關閉 Git 限制後排版。Git 模式要求磁碟已有可定位的 regular `.php` 路徑；無資料夾視窗可依目前檔案探索 Git，不需要先開 workspace。明確提供空 workspace roots 的 API 呼叫仍拒絕路徑，批次指令仍只處理 workspace 內檔案。
- UTF-8 source 上限 1 MiB；混合 HTML／不完整或未支援語法保留原文。批次探索可取消，但已開始的一個 Git 子指令仍可能等待其 10 秒上限；大型 repository 的列舉最佳化仍屬後續工作。
- macOS 路徑別名透過 canonical path 重用 buffer；同一路徑若同時有多個 alias documents，批次指令保守略過，避免選錯來源。
- VSIX 包含開發文件及 runtime parser。尚未決定公開授權，目前 `UNLICENSED`，不代表已授權散布；第三方 parser 維持自己的授權。

## 開始使用

需求：Node.js 22 以上、npm。

```sh
cd /Users/finn/Documents/formatter_v2
npm ci
npm test
node dist/presentation/cli.js examples/psr12.before.php
```

CLI 將結果印到 stdout，不修改原檔。退出碼：0 成功（含無須修改）、1 不支援／不安全而略過、2 參數或讀檔錯誤。診斷印到 stderr。

## 目前支援

- 大括號區塊、class／method／function／closure 內容縮排。
- 多行陣列、呼叫參數、函式參數及括號內的跨行條件。
- method chain 內的陣列、`])` 及 `], $other)` 對齊。
- 使用 4 個空格，轉換行首 Tab，清除純空白行上的 indentation。
- 基礎運算子、逗號、分號、呼叫、nullable／union／intersection／reference／variadic 的語境空白。
- class／function／closure／control braces、statement 換行、switch／case、match arms、alternative syntax 原樣排版。
- 依語境小寫關鍵字、literal values 與 built-in types；保護 names、members、constants、named arguments 與 attribute names。
- 完整且無註解分隔的 declaration modifier 前綴：abstract／final → visibility → static；保護 readonly／註解特殊前綴，不改可見性或補型別。
- trait use 群組與後續成員間空行，保留 inline 註解、PHPDoc 與 attributes 歸屬；不拆分多 trait 的單一 use。
- 超過 120 字元只提供不含原文的 `[LONG_LINE]` 診斷，不強制重寫字串或換行。
- 檔頭區塊空行、multiline extends／implements 與 group imports 基本排版。
- 全文件模式正規化程式碼換行為 LF、尾端空白、唯一結尾 LF，安全時移除 final close tag。
- 字串、註解文字、heredoc／nowdoc payload 與 terminator indentation 保護；literal／block comment 內的 CRLF 不改寫。
- 從完整文件取得上下文，但可限制只修改指定的原始行。

錯誤語法、混合 HTML（包含 close tag 後的純空白輸出）、多 PHP 區塊、short tags、tagless、unbraced control bodies、尚未支援的未分組跨行運算式／ternary，以及依賴 close tag 隱含分號的文件，會回傳 `skipped` 並保留原文。未提供自動命名或 D 組訂製規則。

核心使用方式（`ranges` 以原始文件為準，起訖包含在內）：

```js
const { createFormatter } = require('./dist/container');
const result = createFormatter().execute({
  source: '<?php\nfunction run() {\nwork();\n}\n',
  enabled: true,
  ranges: [{ startLine: 3, endLine: 3 }],
});
console.log(result.text);
```

`createFormatter()` 是不讀 Git 的純核心。`ranges` 省略表示全文件，`[]` 表示不修改任何行。直接指定範圍時只調整縮排、行內空白與允許的 token 正規化，保留每個原始換行及 LF／CRLF 類型；不刪除 close tag。

## Git 模式

```sh
node dist/presentation/cli.js --git /absolute/project/file.php
```

也可加 `--stdin`，以 stdin 傳入未儲存的 editor buffer；檔名仍用來定位 repository。
原本不帶 `--git` 的 CLI 是整份核心預覽，保留原有使用方式。

```js
const { createDocumentFormatter } = require('./dist/container');
const result = await createDocumentFormatter().execute({
  filePath: '/absolute/project/file.php',
  source: editorBuffer,
  enabled: true,
  gitChangedLinesOnly: true,
});
```

- `createDocumentFormatter()` 預設啟用 formatter 與 Git 限制；`enabled=false` 不解析、不呼叫 Git。
- `gitChangedLinesOnly=false` 改為全文件，不要求 Git repository。
- 已存在檔案以固定 HEAD blob 對照傳入 buffer，涵蓋 staged＋未儲存修改，不以磁碟內容取代 buffer。
- new／untracked／unborn branch 檔案可整份排版；`selectionRanges` 若提供，始終作為額外範圍限制。
- 完整落在 Git 變更行內的語法單位才整組 structural reflow；部分選取只做安全局部空白與縮排。未選取的 opening-tag 邊界不加入檔頭空行。
- 刪除行的 hunk 不授權格式化相鄰未修改行。
- Git 失敗、非 repository、ignored、conflict、symlink、binary、非 UTF-8、content filter、過大來源均明確略過，不退回全檔。

預設 Git 限制：source／baseline 各 1 MiB、每個 Git process 輸出 8 MiB、每指令 10 秒 timeout。Diff 使用權限受限的 OS temporary snapshots，完成或失敗後清理；不寫回工作檔、不 stage、不 commit。
Baseline 使用 raw HEAD blob，未執行 Git clean/smudge 或 textconv。LF／CRLF 的真實內容差異會納入 diff，可能使多行被視為修改；不會為了縮小 diff 而改動 literal 換行。

`GitRepository.listPhpCandidates(workspaceRoots)` 提供多根目錄／nested repo／worktree 的 PHP 候選檔；包含 clean tracked files，仍需對各 editor buffer 執行 inspect 才知道真正變更範圍。

`createIndentationFormatter()` 僅保留給首階段獨立測試，不是額外的產品設定。Diff 明確固定 `--inter-hunk-context=0` 與 output indicators，且只解析實際新增行，不把合併 hunk 的 context lines 當成可修改行。

## 設計與進度

- [TODO.md](TODO.md)：完整五階段計劃與勾選進度。
- [架構](docs/ARCHITECTURE.md)：檔案責任、資料流與依賴方向。
- [PSR-12 矩陣](docs/PSR12.md)：已完成、待做與刻意不自動修改的規則。
- [100% Review](docs/reviews/100-percent.md)：本次 review 修正、初版交付與已知限制。
- [驗證報告](docs/VALIDATION.md)：版本矩陣、唯讀真實樣本、效能數據與未驗證項目。
- [擴充指南](docs/EXTENDING.md)：新增規則時的架構與驗收要求。

測試使用 Node 內建 test runner，覆蓋縮排、受保護內容、範圍、token 完整性、idempotence 和架構。
格式化後重新解析並檢查 AST 結構與 canonical token 序列；只有明確允許的 keyword／cast／tag 正規化可改 token。
若本機可執行 PHP，另外以 PHP 7.4 相容 fixture 執行原生 `php -l`、`token_get_all` 與前後執行結果比對；沒有 PHP 時該項明確 skip，不影響 formatter 的執行需求。

第三方 runtime dependency 及授權見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

開發驗證：`npm run compile`、`npm test`、`npm run test:extension`、`npm run test:vsix`（含打包及抽取後 worker 驗證，需要 unzip）。
Host 測試使用已安裝的 VS Code，建立獨立 user-data/extensions directories 及 temporary Git repository，不改使用者設定。macOS 預設 `/usr/local/bin/code`，其他環境透過 `VSCODE_EXECUTABLE` 指定；測試需要能啟動桌面視窗。

`npm run test:installed` 會將 VSIX 安裝進隔離 profile，再從該安裝目錄執行 Host tests；不安裝到平常使用的 VS Code。`npm run benchmark` 使用合成資料量測，不讀正式原碼。

## 除錯

1. 確認右下角 language mode 為 PHP；Git 模式還要有磁碟上的 `.php` 路徑。
2. 開啟 `myGitPhpFormatterV2.debug`，查看 Output → PHP Formatter V2。Parser 錯誤只顯示 `[PHP_PARSE_ERROR]` 與行號，不記錄原始 token；到該行自行檢查語法。
3. `unchanged` 可能代表相對 HEAD 沒有變更，不等於整份文件已符合 PSR-12；`skipped` 表示原文被保留，依診斷確認不支援語法、Git 問題或超時。
4. 超時可改用手動指令；不要為了通過排版而關閉 AST／token／範圍驗證。完整能力與保守略過項目見 PSR12 矩陣。
