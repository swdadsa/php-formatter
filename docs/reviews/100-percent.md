# 第五階段 Review 交接（100% 初版）

0.2.0 私有開發預覽，五個驗收階段走完後停止等待最終外部 review。100% 只代表本次受限初版的階段交付，不代表完整 PSR-12、所有 PHP 語法或正式公開發佈品質。

## 第四輪 Findings

| Finding | 確認與修正 | 驗證 |
| --- | --- | --- |
| P2：single-file window 被 outside-workspace 擋住 | 確認存在。Editor boundary 沒有資料夾時傳 undefined，application 保留 absent／明確 [] 差異；GitRepository 的 [] deny 保護未放寬，batch 仍需 roots | 真實 worker＋Git repo regression；真正無資料夾 Host 的 provider／command／save／batch 四項 |
| P2：parser error 洩漏 source token | 確認存在。Adapter 不再回傳原始 exception.message，只保留 PHP_PARSE_ERROR、數字行號、靜態訊息。Output／通知使用相同安全結果 | 多種私密字串／識別字的 adapter／core／worker tests，Host 攔截 Output 與通知確認無原文片段 |

見 `tests/review-80-regressions.test.cjs`、`tests/extension-host/index.cjs`。沒有把明確空 workspace roots 轉成允許任意路徑，也沒有只對某幾個敏感字串做 regex 遮罩。

## 新增能力

- `domain/layout/ModifierOrder.ts`：完整宣告前綴排序 abstract/final → visibility → static；不跨 comments／readonly 特殊前綴，不對部分授權前綴重排。
- Psr12Planner 與 OutputVerification 共用該窄規格；AST semanticKey 必須仍完全相同，另有負向 visibility/name/value verification tests。不是任意忽略 modifier tokens。
- Trait group 後的 member 空行：處理 adaptation block、trailing ordinary comments、member PHPDoc／attributes；不改 comment payload，不在 direct ranges 增減換行。
- Long lines 回傳安全代碼與行號，不強制切斷字串／三元式；range 診斷使用原始座標。
- Modern fixtures／workloads、read-only samples、benchmark、隔離 VSIX 安裝測試與完整操作／擴充文件。

## 驗證

```sh
npm run compile
npm test
npm run test:extension
npm run test:vsix
npm run test:installed
npm audit
npm run benchmark
```

- `npm test`：154 passed、0 failed、0 skipped，包含本輪兩項 regressions、modifier/trait/modern fixtures、workloads 與原生 PHP 7.4。
- `npm run test:extension`：workspace 14＋single-file 4 checks，實際 VS Code API、完成 evidence 驗證。
- `npm run test:installed`：兩個獨立 profile 安裝成功；從安裝目錄啟動 Host，同樣 14＋4 checks。
- `test:vsix`：archive entrypoint、parser license、僅 runtime dependency、抽取後獨立 worker 輸出通過。
- `npm audit` 與 runtime-only audit：0 vulnerabilities；保留 runtime BSD-3-Clause notice，主專案維持 UNLICENSED。
- 產物 `git-php-formatter-v2-0.2.0.vsix`，未自動安裝到正常 profile、未發佈、未 commit／push。

完整環境、效能數字、真實樣本、證據層級見 `docs/VALIDATION.md`。

## 建議 Review 順序

1. Workspace roots 的 undefined／[]：EditorController → FormatEditorSnapshot → GitRepository；確認 batch 沒有擴大作用域。
2. PhpParserAdapter error boundary、ParseResult contract、Output／notifications；確認未使用 raw exception.message。
3. ModifierOrder／OutputVerification／Psr12Planner：AST 旗標與 canonical prefix 邊界、partial ranges、comments、Git 冪等性。
4. StructuralBreaks 的 trait separation、trailing ordinary comment 與 PHPDoc 差異。
5. Modern/workload/regression tests；scripts/test-extension 的 single-file／installed 模式，避免 launcher exit 0 的假成功。
6. README／PSR12／VALIDATION／TODO 是否明確區分支援、略過、parser、native runtime 與安裝證據。

## 已知限制與誠實範圍

- 真實取樣 5 檔中，只有小型純 PHP service 可全檔／合成 diff 格式化；3 檔因 unbraced controls 或 ungrouped expressions 略過，Blade template 保護略過。全都保持磁碟 bytes 不變，不能把略過稱為格式化成功。
- 仍不是完整 PSR-12：多 trait use 拆分、header 順序、補 braces/visibility、constructor parentheses 等不做 token／AST 結構改寫；具體原因見矩陣。
- PHP 8 fixtures 僅 parser／AST／token／idempotence，原生執行環境只有 7.4。未測其他 OS、remote、Cursor 或最低 VS Code 版本。
- Save 超時可能保留原文；1 MiB 是拒絕上限而非速度保證。大型 repo discovery 列舉仍保守，取消已啟動的單一 Git process 可能等 10 秒上限。
- 安裝測試使用隔離 profile，從已安裝目錄作為 developmentPath 執行；不是使用者日常 profile 的人工 GUI 驗收。
- 自訂 D 組尚未實作；沒有依賴或委派 Intelephense／其他 formatter。
- UNLICENSED 私有預覽；沒有代替擁有者選公開授權，未發佈 Marketplace。VSCE 未 bundle 的檔案數建議警告保留，不影響本機打包與 worker 驗證。
- 本次沒有修改舊 formatter／業務專案，沒有初始化 Git、commit 或 push。

接下來先接受外部 review；修正 findings 後再由擁有者決定要優先降低略過率、擴充規則或安排正式發佈。
