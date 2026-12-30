# 新增排版能力

## 先分類

- PSR-12 空白／結構規則放 `domain/layout/`，由 Psr12Planner 統一計算，不先修改 source 再算下一條規則。
- 純診斷放 domain，輸出代碼／行號／靜態描述，不附原始 token、字串、識別字。
- D 組偏好不是基礎 PSR-12；目前沒有 D 組 registry 或已實作的 custom rules，設定只作明確預留。未來要做時，另建 application registry／選擇政策與純 domain planners，不把啟用判斷放進 domain。

## 開發步驟

1. 對照 PSR-12 矩陣，先寫輸入／預期輸出／必須保留的反例，包括 comment、string、heredoc、PHP 版本差異。
2. 能用 SyntaxFact 表達就不要把第三方 AST 傳到 domain。必要時由 parser adapter 補 facts，不用字串正則猜整份 PHP 語法。
3. 編輯座標是原始 UTF-16 offsets，規則回傳 TextEdit，不讀設定、不碰 editor/filesystem，不直接保存文件。
4. Direct ranges 必須逐個換行與類型不變；Git structural edits 只允許完整 syntax group，不能為方便自行擴張授權範圍。
5. 會改 token 的規則要先設計窄的等價規格。不要為了讓測試通過而略過 AST comparison、刪除 tokens 或忽略所有同類節點；modifier ordering 是只允許同一宣告前綴重排的例子。
6. 新外部服務使用 application port，由 infrastructure 實作，在 container/editorContainer 組裝。Core／CLI／worker 不得載入 vscode。

## 驗收

- 每條規則獨立 `tests/<feature>.test.cjs`，可重用 assertPsr12。
- Full 與 range 的 exact output、opaque bytes、AST／canonical tokens、範圍外 bytes、第二次 unchanged／零 edits。
- Git workflow 每次重新比較真實 HEAD，不只對同一固定 range 重跑。
- 錯誤輸入回傳 skipped＋原文，包含 timeout/cancel／worker error 的復原。
- 設定或 editor 入口改動加上真正 Host tests，不能只靠模擬物件；打包改動加上 test:vsix／test:installed。
- 更新矩陣、README、CHANGELOG、必要的 AGENTS guidance，再跑 compile／test。

開發時只使用 temporary fixture repositories。真實 FuelPHP／Laravel 檔案只透過 validate-samples 唯讀預覽，不執行或寫回業務 PHP。
