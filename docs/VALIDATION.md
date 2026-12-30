# 0.2.0 驗證紀錄

本報告記錄本次本機觀察，不是跨機器效能保證，也不是完整 PHP／PSR-12 認證。

## 環境與證據層級

- 本輪自動測試 154 passed、0 failed、0 skipped；development 與 installed-directory Host 各完成 workspace 14＋single-file 4 checks。
- Node 22.22.3、darwin-arm64、VS Code 1.129.1、Git 2.39.5、PHP CLI 7.4.33。
- Core tests：exact output、AST、canonical tokens、opaque bytes、scope、idempotence。
- Git tests：真實 temp repos／worktrees、HEAD 對 buffer、index/rename/race、Git 設定、CLI。
- Host：workspace 14 checks＋無資料夾視窗 4 checks；真實 save／provider／command。通知隱私測試攔截通知文字，避免測試彈窗，不代表人工截圖驗收。
- 安裝：CLI 將 VSIX 安裝到兩個獨立 temporary profiles，從安裝目錄作為 development path 啟動同一套 Host tests，檢查實際 extensionPath；不是使用者日常 profile 的人工安裝測試。
- Parser fixtures：7.4 typed properties/arrow functions；8.0 attributes/promotion/union/mixed/static/named/nullsafe/match；8.1 readonly/intersection/never/enum；8.2 DNF/readonly class/standalone types；8.3 typed constants/dynamic constants。
- 原生 PHP：7.4 相容 fixtures 的 lint、tokens、stdout，另驗證 modifier 重排前後 lint。沒有 PHP 8 runtime，不能把 parser fixtures 稱為原生版本矩陣。

## 真實專案唯讀樣本

執行 `node scripts/validate-samples.cjs /absolute/sample.php [...]`。只讀檔，整份與 Git 預覽在記憶體處理；純 PHP 樣本另製造只改縮排的 in-memory dirty buffer。前後讀檔逐 byte 比對及 SHA-256，不執行業務程式、不保存、不 stage。以下路徑均在 `/Users/finn/Documents/core_docker/`。

| 相對路徑 | bytes | 整份預覽 | 合成 dirty buffer |
| --- | ---: | --- | --- |
| `chocolatver3/fuel/app/classes/func/csv.php` | 44219 | skipped：未分組跨行運算式 | skipped，同原因 |
| `job-chocolat/fuel/app/classes/controller/mens/common/base.php` | 54978 | skipped：無大括號控制流程 | skipped，同原因 |
| `chocolat_shuukyaku/app/Services/User/CouponCampaignRequestService.php` | 10060 | skipped：無大括號控制流程 | skipped，同原因 |
| `chocolat_championship/app/Services/Common/CouponCampaignService.php` | 638 | formatted，1 edit；第二次 unchanged | formatted，1 edit；重比 HEAD 第二次 unchanged |
| `chocolat_shuukyaku/resources/views/errors/layout.blade.php` | 1435 | skipped：非單一純 PHP 區塊 | 沒有可選的純 PHP 行 |

本次五個磁碟檔案全部保持逐 byte 不變。原始 Git buffers 均為 unchanged，不能把沒有 diff 的快速返回當作已成功格式化這些檔案。合成 workload tests 另外涵蓋 method chain＋array＋closure、多行布林、明確括號巢狀三元、mixed template。

SHA-256（供同一份內容核對，不代表將來 repository 不會改動）：

```text
csv.php                         f108a38a6921c4347691171115a221b8345c6ffad00478d8297f9f82dd44443c
mens/common/base.php            48e3e5a3f86efcffad8f546163d7f21853f6e903c2d6343e8bf9a139f52221fc
User/CouponCampaignRequest...   7b8e34832947560e2556ae4bbabe1c372f6a4eb6f53300579bd93119e00e74d5
Common/CouponCampaignService    cd9fbd5123d3f31d17dd8849704736de720b7ced5645a48700c797467c0990d8
errors/layout.blade.php         695e106a96eaa70d12b046f282ef04c129857e721e14ed793b74a5499331372e
```

## 效能樣本

`node scripts/benchmark.cjs`，每次請求各啟新 worker，測 5 秒 request budget。這是一次無其他測試同時運作的觀測，未量 p95、memory profile 或大型 repo 列舉時間。

| 陣列 assignment 列數 | source bytes | elapsed ms（含 worker） | 結果 |
| ---: | ---: | ---: | --- |
| 50 | 1878 | 202 | formatted |
| 200 | 7428 | 246 | formatted |
| 500 | 18528 | 530 | formatted |

主執行緒 event-loop 最大觀測延遲 12ms。另一次與其他測試同時運作時 500 列約 852ms，會超過自有 save 的 800ms budget；此時保留原文，手動格式化 budget 為 5 秒。1 MiB 是安全拒絕上限，不代表任意接近 1 MiB 的文件都能在期限內格式化。

## 未驗證／後續工作

- PHP 8 原生 lint／runtime、其他 OS／remote／Cursor／最低 VS Code 版本。
- 大型 repository 批次列舉最佳化、更即時中止已啟動的 discovery Git process。
- 降低整份略過率：未分組 continuations、unbraced controls 的排版與保留策略。
- 多 trait use 拆分、header 順序等 AST/token 結構改寫，須獨立設計 verifier，不放寬既有安全檢查。
- 公開授權、Marketplace publisher／repository URL 由擁有者決定；目前維持 UNLICENSED 私有預覽，未公開發佈。
