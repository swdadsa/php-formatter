# 第四階段 Review 交接（80%）

完成 60–80% 的 extension 開發預覽；停止等待外部 review。未進入第五階段，不宣稱完整 PSR-12 或正式發佈品質。

## 本輪 Findings

| 問題 | 修正 | 回歸 |
| --- | --- | --- |
| P1：diff.interHunkContext 擴大授權 | 固定 `--inter-hunk-context=0`、output indicators；解析 hunk body 真正的新增行，驗證 body count 與 buffer 行內容 | merged-context parser、真實 Git runner 注入 interHunkContext=3，未改 `$b=2;` 逐 byte 不變 |
| P2：第二次 Git 排版縮排漂移 | LayoutRenderer 分開真正 block nesting 與同一行 array/call grouping；同一行 class/method 仍逐層建立 block depth | 三種 nested inline blocks，每次重比 HEAD，第二次 unchanged／零 edits |

見 `tests/review-60-regressions.test.cjs`。不是以第二次再格式化補救，也未放寬 scope verifier。

## 交付與責任

- `extension.ts`／`editorContainer.ts`：自己的 providers、activation、composition；不載入其他 formatter。
- `presentation/EditorController.ts`：document／range provider、onWillSave、兩個 commands、stale-result checks；原生 save 明確選本插件時自有 listener 讓出入口，不保留結果 cache。
- `application/useCases/FormatEditorSnapshot.ts`：設定／trust／scheme／size／request budgets；domain/application 無 Node／VS Code imports。
- `infrastructure/workers/`：每個請求獨立 worker，Git subprocess cancellation、timeout、private job temp cleanup。
- `infrastructure/config/`、`infrastructure/vscode/`：resource settings、canonical-path dirty-buffer reuse。
- Manifest：開關、scope、排序、commands、untrusted/virtual workspace policy；`.vscode/` 提供 F5 launch。
- `tests/editor-workflow.test.cjs`、`tests/extension-host/`、`scripts/test-extension.cjs`：自動化與真正 VS Code API 驗證。
- VSIX 是本機預覽，publisher local-tools 非 Marketplace 發佈；授權暫時 UNLICENSED，公開前須由擁有者決定。

## 驗證方式

```sh
cd /Users/finn/Documents/formatter_v2
npm run compile
npm test
npm run test:extension
npm run package:vsix
npm run test:vsix
npm audit
```

本機環境：Node 22.22.3、VS Code 1.129.1 arm64、Git 2.39.5、PHP 7.4.33。
Host runner 啟動隔離 user profile/extensions directory 與 temporary Git repository，寫 completion evidence 並驗證，不把 launcher exit 0 當作測試成功。沒有在使用者正常 profile 安裝／修改設定。

Host 驗證範圍：clean/dirty buffer、Git scope、selection 交集、save 開關、一次 save、不自動保存的手動／batch commands、global off、untitled full mode、新檔 full mode、mixed HTML、原生與自有 save 同時啟用、typing/config/cancellation race。
實際 Host 測試另抓到 macOS canonical-parent aliases 導致 batch 另開磁碟版本，已修正重用 dirty buffer；歧義多個 aliases 保守略過。

- `npm test`：128 tests passed、0 failed、0 skipped；包含原生 PHP fixtures、真實 Git integration、review regressions 與 worker/policy/manifest tests。
- `npm run test:extension`：13 項實際 Host 檢查完成，runner 驗證 completion evidence。
- `npm run test:vsix`：成功打包，抽取 VSIX 到全新 temp root 後執行 worker；確認 entrypoint、parser license、runtime node_modules 僅 php-parser、實際輸出正確。
- `npm audit`／`npm audit --omit=dev`：0 vulnerabilities。VSCE 的 minimatch dev dependency 透過針對性 override 鎖定 11.0.30；packager 4.1.1 與完整打包實測通過。
- 產物：`git-php-formatter-v2-0.1.0.vsix`。是可安裝的開發預覽，不等於已驗證一般 profile 安裝、remote、Cursor 或正式公開發佈。

## 建議 Review 順序

1. `GitOutputParser`／`GitBufferDiff`／`LayoutRenderer` 與本輪兩項 regression tests。
2. `FormatEditorSnapshot`：純政策、save/manual budgets、selection 傳遞。
3. `WorkerFormatter`／`formatterWorker`／`GitProcess`：timeout、kill、temp cleanup、error 結果。
4. `EditorController`：version/config/trust/token 檢查、save participant、native save 共存、batch buffers。
5. `OpenPhpDocument`：macOS path aliases、多 documents 歧義。
6. Manifest defaults／order／commands、README 實際設定語意、測試與打包內容。

## 已知限制／第五階段

- Save budget 800ms＋取消寬限與清理；慢機器或大型 repo 可能略過，手動 5 秒。未提供硬即時 deadline 保證。
- 原生 editor.formatOnSave 是獨立入口；建議 PHP 原生 off、自有 on。不保證其他 extension 或未測 VS Code 版本的 save 順序。
- 批次列舉仍包含 clean files、逐檔 inspect。取消於操作之間生效，單一列舉 Git process 最長 10 秒；效能與更即時取消留第五階段。
- 未在使用者正常 VS Code profile 安裝；未做其他 OS、Cursor、remote SSH／containers、最低支援版的完整矩陣。
- Workspace trust／virtual／large-file／timeout 主要有政策與 worker 測試；Host 以 trusted local macOS 為主。
- 自訂 D 組只有明確標為「尚無規則」的預留設定，不移植舊規則。
- PSR-12 覆蓋矩陣、PHP 8 runtime、真實業務樣本、效能、公開授權與正式交付仍屬第五階段。
- VSCE 對未 bundle 的檔案數有建議警告；目前保留獨立 worker 路徑，可運作，不為 bundle 修改語意。包內只應有 runtime php-parser，不應有 dev dependencies。
- 沒有初始化 Git repository、commit、push，也未修改原 formatter／業務專案。

下一步：收到外部 review 後，先修第四輪 findings，再開始 80–100%。
