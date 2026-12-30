# Formatter V2 開發進度

## 目前狀態

- 進度：100% 初版階段交付，兩項第四輪 findings 已修復，停止等待最終外部 review；交接見 `docs/reviews/100-percent.md`。不是完整 PSR-12 相容認證，未支援與未驗證項目仍明列於下方 backlog。
- 工作目錄：`/Users/finn/Documents/formatter_v2`。
- 每階段完成後停止，等待外部 AI code review；收到繼續指示才進入下一階段。
- 20% 是五個驗收階段的里程碑，並非已覆蓋的 PHP 語法或 PSR-12 條款比例。
- 來源討論：Codex 對話 `01a2bf6e-c93a-7f73-bcc8-959342d95eb1`，已閱讀兩個回合。

## 產品目標與決策

1. 使用自己的 PHP 排版核心，不呼叫 Intelephense、PHP CS Fixer、PHPCBF、Prettier 或 VS Code 其他 formatter。
2. 允許使用 PHP parser library；採用 BSD-3-Clause 的 `php-parser`，只負責語法、token 與位置，排版決策由本專案實作。
3. TypeScript、ES2020，維持 presentation → application → domain，infrastructure 實作 application ports，container 負責組裝。
4. 最終交付 VS Code extension，提供 formatter provider、儲存格式化、目前文件指令及 Git 變更檔案指令。
5. 預設開啟 formatter、Git changed-lines 模式；可關閉整體 formatter 或關閉 Git 限制改為整份格式化。
6. D 組訂製規則保留獨立設定與擴充邊界，本版本不實作、不搬入舊規則；UI 必須明確表達尚無規則，不得提供無效果卻宣稱有效的開關。
7. Git 模式解析整份文件，計算原始座標 edits，再限制可寫範圍；絕不單獨抽出 diff 片段來推算縮排。
8. 缺少 Git、非 repository、conflict、不支援語法時明確略過並回報；Git 模式不得默默退回整份格式化。
9. 新增／untracked 檔案可整份格式化。既有文件保護未修改行，結構修改若無法完整容納於選取範圍，跳過該組修改。
10. 基礎 PSR-12 與 D 組偏好分開；不自動命名、加入型別、改可見性、重排有語意的 imports 或修復不完整語法。

## PSR-12 覆蓋與邊界

參考：<https://www.php-fig.org/psr/psr-12/>。
Parser：<https://github.com/glayzzle/php-parser>（版本鎖定於 package-lock.json）。

- 目標涵蓋可安全自動修復的空白、4-space 縮排、檔案邊界、關鍵字／內建型別大小寫、宣告／函式／控制流程／closure／anonymous class 的大括號與換行、運算子與型別間距、多行結構與區塊間隔。
- 完整規則列表與驗收矩陣維護於 `docs/PSR12.md`；未完成不得宣稱完整 PSR-12 相容。
- PSR-12 全文件模式使用 LF 及一個結尾 LF。Git 模式保護未修改行優先，保留範圍外 CRLF，於文件中揭露這個取捨。
- 不設定強制 120 字元斷行；PSR-12 是 soft limit，長行先診斷，安全可選斷行另評估。
- 不把 array trailing comma、移除 default break、固定三元運算式 120 字換行等 D 組偏好混入基礎規則。
- 不輸出有語法錯誤、token 損壞或有非排版語意變化的結果；parser 拒絕或未知語法回報略過。
- 第一版純 PHP 優先；混合 HTML、short echo、short tag、halt compiler 資料與 shebang 先保護，後續需要獨立設計與測試。
- PHP 7.4–8.3 常用語法為驗證目標，不宣稱 parser 設定即代表所有版本皆支援；8.4+ 語法須另列 fixtures 驗證。

## 階段 1：架構與可執行縮排核心（0–20%）

- [x] 建立 TODO、README、AGENTS、架構說明、PSR-12 規則矩陣。
- [x] 建立 TypeScript strict 編譯、測試與架構依賴檢查。
- [x] 實作 parser port 與具位置資訊的 php-parser adapter，保留完整原文與 opaque ranges。
- [x] 實作原始 offset 編輯模型與範圍政策、無重疊且不切斷 token 的編輯驗證。
- [x] 實作完整文件上下文的基礎縮排（blocks／multiline arrays／arguments／conditions）。
- [x] 安全保護字串、插值、註解、heredoc／nowdoc、混合 HTML、錯誤及已辨識未支援語法。
- [x] 格式化前後語法解析與 token 等價檢查、idempotence、Git 行範圍模擬測試。
- [x] 提供不寫檔的 CLI 供 review 與試跑，disabled 設定可測。
- [x] 編譯／測試通過，產生 `docs/reviews/20-percent.md`，停下等待 review。

## 階段 2：基礎 PSR-12 排版（20–40%）

- [x] 先處理第一輪 code review，更新規則矩陣：R1/R2 均重現，改用 AST continuation facts，移除 operator-spelling 判斷。
- [x] 以 token gaps 處理逗號、分號、括號、控制關鍵字、型別、reference／variadic 與運算子空白。
- [x] 處理純 PHP 檔案邊界、程式碼 LF、尾端空白、唯一結尾 LF，保護 literals 與註解 payload。
- [x] 實作 class／function／control／closure 等大括號配置與每行 statement 基本排版。
- [x] 小寫規則以語境辨識，保護 names／constants／members／named arguments。
- [x] 增加 switch／case、alternative syntax、match、namespace／group imports、attributes、method chains、multiline declarations 基本支援（邊界見 PSR12.md）。
- [x] 每組規則獨立 tests／fixtures，加入 AST 與 canonical token verification、idempotence、原生 PHP fixture 執行結果比對；40% 停止。

20–40% 當時未實作 Git。直接指定行範圍的核心 API 仍保留原始行邊界；第三階段另提供 opt-in 的 Git 原子結構排版。

## 階段 3：Git 範圍與工作流程（40–60%）

- [x] 先處理第二輪 code review：inline 空白輸出、range 換行、獨立 while 三項均重現修復，加入原生 stdout 與 verifier tests。
- [x] Git port／adapter：HEAD 對目前 editor buffer 的差異，涵蓋 staged＋unstaged，而非只看磁碟內容。
- [x] new／untracked／no HEAD、staged rename、delete-only hunks、Unicode／空白路徑、nested repo、worktree、multi-root、ignored files、merge conflicts 測試。
- [x] CLI 可透過 stdin 傳 buffer；Git 參數陣列不經 shell，大 diff／binary／timeout／Git error 有明確結果。
- [x] 全文件計算原始 edits，完整 syntax group 才 reflow，partial groups 回退局部排版；禁止 range 膨脹。
- [x] `gitChangedLinesOnly=false` 全文件，true 且非 Git 明確略過；新檔全文件。
- [x] 固定 source／HEAD／index snapshot，檢查變更競爭；原始 edit group 決策完才合併。
- [x] 真實 temporary repo／worktree 整合測試及 no-changes／dirty buffer／CLI 測試；60% 停止。

## 階段 4：VS Code extension（60–80%）

- [x] 先處理第三輪 code review：固定 diff inter-hunk／indicators 並只授權新增行；修正 inline block nesting，加入重新比較 HEAD 的 workflow 冪等性測試。
- [x] 註冊自己提供的 PHP document／range formatting provider，不委派其他 formatter。
- [x] 設定：enabled=true、gitChangedLinesOnly=true、formatOnSave=true、customRules.enabled=false（清楚標示尚無規則、目前無效果）、debug=false、showNotifications=false。
- [x] 儲存／Format Document／Format Selection／目前文件／Git 變更檔案共用 application use cases；selection 取 Git 範圍交集；Git 變更檔指令始終維持 Git scope。
- [x] 自有 save 唯一入口 onWillSave；原生 save 明確指定本插件時讓出入口，避免重跑；不做 onDidSave 重寫／遞迴，不擅改原生設定，其他 provider 共存限制寫入 README。
- [x] 背景 worker、cancellation、文件版本／設定檢查、同步打字 race、timeout、workspace trust、large files、virtual docs、untitled 明確政策。
- [x] Manifest 排序、README 設定指南與實際有效範圍，F5 launch／VSIX 打包與隔離 worker 包驗證。
- [x] 128 項自動測試、13 項真實 Extension Development Host 檢查通過；80% 停止等待 review，不進入第五階段。

## 階段 5：覆蓋補齊與交付（80–100%）

- [x] 先處理第四輪 code review：single-file window 保留 absent roots；parser failures 改安全代碼／行號，Host 驗證 Output／通知。
- [x] 補齊安全的 modifier order、trait use 後空行、soft line-length 診斷；未實作項目明列於 PSR12 矩陣，不宣稱不能實作或已完整相容。
- [x] 盤點 trait use 拆分、header 群組順序、modern types、unbraced controls：需要 AST/token 結構改寫者列後續，未放寬既有 AST／scope 檢查；modifier canonicalization 只容許同一完整宣告前綴。
- [x] PHP 7.4–8.3 parser fixtures、AST／token 等價、idempotence、範圍外位元組；原生 lint 僅本機 PHP 7.4，PHP 8 原生矩陣明確未驗證。
- [x] 合成 method chain＋array＋closure／多行布林／巢狀 ternary／template workloads，5 個真實 FuelPHP／Laravel／Blade 檔案唯讀取樣，記錄略過與磁碟 bytes/hash 不變。
- [x] 合成 worker 效能基準、大檔／取消／錯誤復原測試，runtime license notice／npm audit／VSIX 包驗證；隔離 profile 安裝與兩種 Host 視窗實測，不冒充日常 profile 或跨平台驗證。
- [x] 0.2.0 私有預覽 VSIX、CHANGELOG、安裝／除錯／擴充指南；公開授權維持由擁有者決定，未自行上架。
- [x] 最終 review handoff：154 項自動測試、workspace 14＋single-file 4 項 Host 檢查、隔離安裝與抽取 worker 驗證；100% 代表受限初版階段交付，並非任意 PHP 語法零缺陷或完整 PSR-12 承諾。

## 初版後能力 Backlog（不計入已交付能力）

- [ ] 降低整份略過率：未分組跨行 expressions／ternaries、unbraced controls 的安全排版策略。
- [ ] 多 trait use 拆分、header/import 結構重寫、visibility／constructor parentheses／多 properties 的獨立語意與 scope 設計。
- [ ] PHP 8 原生 runtime、其他 OS／Cursor／remote／最低 VS Code 版本矩陣。
- [ ] 大型 repo discovery benchmark／最佳化、已啟動 discovery Git process 的即時取消。
- [ ] D 組 registry 與個別可切換規則；目前只有明確標示未有功能的預留設定。
- [ ] 公開 license／publisher／repository／Marketplace 發佈決策。

## 每次 Review 的交接要求

- 提供階段交付、檔案責任、執行指令與結果、已知限制、下一階段開始條件。
- Review findings 要紀錄並完成 regression tests；未處理的風險不可勾選完成。
- 不自動 commit／push，不修改舊 formatter 或業務專案。
