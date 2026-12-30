# 架構與開發邊界

沿用輕量 Clean Architecture，核心獨立於 VS Code、Git、檔案系統與第三方 parser。

```text
presentation/cli.ts
        ↓
application/useCases/FormatSource.ts ──→ application/ports/PhpParser.ts
        ↓                                          ↑ implements
domain/layout/                            infrastructure/phpParser/
domain/formatting/

container.ts：組裝 parser、純 planner 與 use case
```

## 檔案責任

| 位置 | 責任 |
| --- | --- |
| `domain/formatting/Model.ts` | 原始 UTF-16 offsets、行範圍、tokens、syntax fact graph、planner contract |
| `domain/formatting/EditPolicy.ts` | range 驗證、edit 邊界／重疊、一次套用、原始範圍保護 |
| `domain/formatting/SupportedSyntaxPolicy.ts` | 產品的語法能力政策；foundation 與 PSR-12 planner 分別驗證 |
| `domain/formatting/OutputVerification.ts` | AST semantic key 與 canonical tokens 比對、EOF 結尾檢查 |
| `domain/layout/LayoutUnits.ts` | 將 literals／comments 折疊成不可改寫 payload 的單位 |
| `domain/layout/SyntaxIndex.ts` | 查詢自有 syntax facts 的 parent／child／edge 關係 |
| `domain/layout/AnnotateSyntax.ts` | syntax facts → token roles、body braces、header／statement 邊界 |
| `domain/layout/SpacingPolicy.ts` | 依語境決定行內空白及允許的 token 正規化 |
| `domain/layout/ModifierOrder.ts` | 只對完整 AST 宣告前綴排序；註解／readonly／partial range 保護 |
| `domain/formatting/LineDiagnostics.ts` | 只回傳行號及靜態描述的 soft length 診斷 |
| `domain/layout/DelimiterPairs.ts` | 一次匹配括號，辨識容器自身的跨行性而非子容器換行 |
| `domain/layout/StructuralBreaks.ts` | 規劃宣告、控制區塊、statements、headers、lists 的換行 |
| `domain/layout/LayoutRenderer.ts` | 依規劃後的行配置建立 indentation，不寫入文件 |
| `domain/layout/StatementEndingPolicy.ts` | 防止 parser 寬鬆接受缺少 EOF 分號，以及危險 close-tag 移除 |
| `domain/layout/Psr12Planner.ts` | 整合 layout，產生單一原始 source snapshot 上的 edits |
| `domain/indentation/IndentationPlanner.ts` | 首階段獨立縮排 planner，保留給 foundation regression tests |
| `application/useCases/FormatSource.ts` | enabled → parse → capability → plan → scope → apply → verify |
| `application/useCases/FormatDocument.ts` | enabled／Git 開關、buffer snapshot、selection 交集與失敗時略過 |
| `application/ports/GitChangeProvider.ts` | Git inspect 與 PHP candidates 的 editor-independent contracts |
| `application/types/git.ts` | existing／new／skipped 的 Git scope 結果 |
| `domain/git/GitOutputParser.ts` | NUL records、index stages／object IDs、rename 及 current-side hunks |
| `domain/scope/LineScope.ts` | 合併及相交範圍，不跨越未改行 |
| `domain/scope/AtomicRangeEdits.ts` | 全文件與局部 plans 的原子 syntax group 選取、檔頭邊界保護 |
| `infrastructure/git/GitProcess.ts` | 無 shell、timeout／輸出限制、UTF-8 邊界與錯誤碼 |
| `infrastructure/git/GitRepository.ts` | raw HEAD／index snapshot、path／filter／conflict policies、candidate discovery |
| `infrastructure/git/GitBufferDiff.ts` | Git no-index 比較 private baseline／buffer snapshots，finally 清理 |
| `infrastructure/git/GitPaths.ts` | canonical regular PHP path 與 workspace containment |
| `infrastructure/phpParser/PhpParserAdapter.ts` | 將外部語法與原文轉為 application port 需要的純資料 |
| `infrastructure/phpParser/SyntaxFacts.ts` | 扁平化 node relationships 與不含位置／raw trivia 的 semantic key |
| `infrastructure/phpParser/TokenizeSource.ts` | 定位 tokens，僅補回 parser 確定漏掉的原始空白 |
| `infrastructure/phpParser/LiteralBoundary.ts` | 不依賴異常 AST child end，透過 lexical quote／heredoc tokens 定位 literal 邊界 |
| `presentation/cli.ts` | 唯讀預覽與退出碼 |
| `extension.ts`／`editorContainer.ts` | activation／VS Code composition root，與純核心 container 分開 |
| `presentation/EditorController.ts` | providers／save／commands 的 editor 邊界，捕捉 snapshot、最終 version check 與 apply |
| `application/useCases/FormatEditorSnapshot.ts` | trust／scheme／enabled／save／size 政策及請求 budget |
| `application/ports/BackgroundFormatter.ts` | editor-independent cancellation 與非同步排版契約 |
| `application/types/editor.ts` | 純 snapshot／settings／request 資料 |
| `infrastructure/config/VscodeConfig.ts` | resource／language-aware 設定，不修改原生 editor 設定 |
| `infrastructure/vscode/OpenPhpDocument.ts` | canonical path 重用 dirty editor buffer，歧義 alias 拒絕 |
| `infrastructure/workers/WorkerFormatter.ts` | worker deadline／取消、Git child PID 追蹤與 temp cleanup |
| `infrastructure/workers/formatterWorker.ts` | worker 內組裝既有 FormatDocument → FormatSource，不依賴 VS Code |

## 排版流程

1. 保留原始 source，所有座標以此 snapshot 為準。
2. parser 解析整份文件，提供 tokens、opaque ranges、自有語法 facts、expression continuation 邊界與 semantic key。
3. capability policy 拒絕不支援的檔案邊界與結構。
4. 依 AST 的左右運算元位置建立 continuation；獨立 unary statement 沒有 binary 關係，不會誤判。對 parser 在低優先序 `and`／`xor` 的異常 child end，使用實際 operator tokens 對齊。
5. 將 opaque payload 折疊成 layout units，標記 binary／unary／nullable／type／reference／colon 等角色。
6. 匹配括號、規劃 structural gaps，依「規劃後的行」計算 indentation。`call([` 的兩個開啟括號共享同一行的基準，closing brackets 使用各自的開啟基準。
7. 每個 unit gap 與允許改寫的 token 產生最小原始 edit，合併相鄰 edits；不在多條規則之間修改 source 或反覆重新算行號。
8. application 再驗證整批範圍後一次套用。
9. 重解析結果，要求 AST semantic key 與 canonical tokens 相同；canonicalization 只允許受辨識的 keyword／type casing、casts、PHP tags，以及 AST 宣告位置完整 modifier prefixes 的排序。Modifier 不能跨註解或移到其他宣告，AST flags 仍必須完全相同。
10. 若任何檢查失敗，整批回傳原文與診斷。

## 兩種範圍模式

- `ranges === undefined`：全文件，結構排版、程式碼 LF、file ending normalization。
- 指定 `ranges`：只縮排／行內空白／允許的 token 正規化，保留原有換行及 close tag。不做跨行 reflow。最小化 edit 後仍獨立檢查其 touched original lines。
- `createDocumentFormatter()` 先取得 Git scope，再選擇全文件或 Git 原子範圍模式。Git 模式可 reflow 完整落在選取行內的 syntax unit；部分結構只套用安全局部 edits。
- 原始 edits 在選取 syntax groups 前不合併，避免檔頭 whitespace edit 與首個 keyword casing 合併後跨越責任邊界。最後才 coalesce，application 再獨立 validateEditScope。
- 直接 core 的 `ranges` 仍保留每個原始換行及其類型；只有 Git use case 明確傳入 allowStructuralRanges。

## 安全檢查的範圍

- `php-parser@3.7.0` 使用 PHP 8.3 語法設定，不代表所有 PHP 7.4–8.3 語法已驗收。
- parser-specific AST 不離開 infrastructure。Domain 只收到 project-owned flat facts 與 offsets。
- php-parser 的 attribute named arguments 會漏回傳部分 whitespace；adapter 僅跳過可驗證的原始空白，其餘任何 token 不吻合都失敗。
- parser 會接受部分缺少 EOF 分號的程式，因此額外檢查 statement ending；不把 parse 成功視為完整 runtime lint。
- close tag 後的 T_INLINE_HTML 即使只是純空白也是執行輸出：整份 skip，semantic key 與 canonical tokens 都保留它。只有 lexer 已包含於 T_CLOSE_TAG、且不構成輸出的終止換行才可隨安全 tag normalization 移除。
- line comment 的終止換行作為 gap，可在全文件模式正規化 LF；comment 文字、block comment／literal 內部換行與 heredoc 結尾縮排保持原文。
- 驗證是工程防護，不是語意等價的形式化證明。後續新增可改 token 的規則不能任意放寬 canonicalization。

## 後續邊界

Git 流程可透過 API／唯讀 CLI／VS Code 使用；D 組規則尚未實作。domain/application、核心 container 與 worker 不 import VS Code；editor imports 限於 presentation／infrastructure adapters／extension composition root。沒有外部 formatter 呼叫。
架構測試使用 TypeScript AST 檢查 domain／application 的 import、export、require 與 dynamic import 依賴方向。

## Git Snapshot 流程

1. canonical regular filepath／workspace roots 檢查，讀取 immutable HEAD revision 與 target index stages／object IDs。
2. 用 check-ignore／check-attr 略過 ignored／content-filtered 檔案，避免執行 clean/smudge。
3. cached name-status 的 rename origin 對應 baseline 路徑；unborn／缺少 HEAD blob 視為新檔。
4. 用 ls-tree／cat-file 讀固定 HEAD blob，不讀磁碟 current PHP 取代 editor buffer。
5. 比較 immutable baseline 與 buffer 私有暫存副本，用 Git no-index／unified=0／inter-hunk-context=0 及固定 indicators 取得 diff；parser 僅授權實際 `+` 行，不採用 context rows，deleted-only hunks 不選鄰行。
6. 再檢查 HEAD、target index identity 與 rename origin；有競爭就 skip，不交出失效範圍。
7. application 將 Git 行與 selection 相交，交給同一份 source 的 formatting use case。

`workspaceRoots === undefined` 表示沒有額外 workspace 限制，仍依檔案探索正常 Git repository；`[]` 表示明確沒有任何路徑被允許，不可一律合併成相同語意。無資料夾視窗保留 undefined；batch 的 roots 仍來自 workspace。

Git runner 關閉 pager／optional locks／fsmonitor，清除 inherited GIT_* repository overrides，使用 literal pathspec 的命令限定於支援的 plumbing。Git 2.39 的 check-ignore／check-attr 本身接受 literal paths，不能套用 --literal-pathspecs。
候選探索列出 tracked／untracked PHP 路徑（包括 clean files）；每個 buffer 最終是否有變更由 inspect 決定，並不呼叫可能執行 filters 的 working-tree diff。

參考：[git diff](https://git-scm.com/docs/git-diff)、[git ls-files](https://git-scm.com/docs/git-ls-files)、[git ls-tree](https://git-scm.com/docs/git-ls-tree)。

## VS Code 請求流程

1. Provider／save／command 擷取 version、原文、language／scheme、resource settings、workspace roots。
2. FormatEditorSnapshot 執行政策，透過 BackgroundFormatter port 呼叫 worker；不在 application import Node／VS Code。
3. WorkerFormatter 建立私有 job temp root，啟動 worker。Worker 內的 FormatDocument 取得 Git scope，再執行同一核心。
4. 取消時通知 worker 中止 Git；100ms 寬限後可強制 terminate。追蹤 Git child PIDs 並清理 job temp root；錯誤不回傳部分 edits。
5. EditorController 檢查結果仍對應原本的 document/version/settings/trust；provider/save 回傳 edits，command 立即建立 versioned WorkspaceEdit。
6. 自有 save 只有 onWillSave 路徑。若原生 formatOnSave 開啟且 defaultFormatter 明確指定本插件，就讓原生 provider 成為唯一入口；不用跨 save 的結果 cache，也不做 onDidSave 寫檔／遞迴儲存。
7. 批次探索候選檔，保留 dirty buffer；每份文件仍經相同 application use case 與 Git scope，不因全文件設定而把 clean files 全部排版。

真正 block nesting 與 array/call 的同一行 grouping 不同：class／method 即使原本共用一行仍逐層增加 depth，避免 full/local plans 在第二次 Git workflow 時縮排漂移。

VS Code 原生的 formatting participant 是獨立功能，無法由自有 `formatOnSave` 攔截它的所有 requests；README 明確要求使用者選擇單一儲存入口。本 extension 不偷偷改動使用者設定。
API 參考：[VS Code API](https://code.visualstudio.com/api/references/vscode-api)。

## 診斷與隱私

Parser adapter 不向外傳遞原始 exception.message。語法錯誤只含 `PHP_PARSE_ERROR`、可驗證的數字行號與靜態訊息；port 契約要求其他 parser 實作遵守同樣限制。Output／notifications 共用該安全 diagnostics，不各自重做不可靠的 regex 遮罩。Core result.text 與 CLI stdout 本來就是格式化原文，不是診斷記錄。
