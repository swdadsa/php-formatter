# 第三階段 Review 交接（60%）

狀態：完成第三階段，停下等待外部 code review。未進入 VS Code extension／UI 階段。

## 本輪 Findings

| 問題 | 確認／修復 | Regression |
| --- | --- | --- |
| P1：close tag 後空白輸出被刪除 | 已重現 stdout `x   ` → `x`；adapter 不再豁免 whitespace inline、semantic key 不再丟棄 inline 節點、layout 保留所有 inline token | 原生 PHP stdout 前後逐 byte 相同，且直接 verifier 拒絕刪除 inline |
| P2：range 壓縮 blank lines | 已重現第 5 行變第 3 行；只有 structural full mode 可壓縮，direct ranges 保留每個 LF／CRLF 與順序；application 另有 line-boundary 防線 | 連續空白行、混合 LF／CRLF、範圍外水平空白保護 |
| P2：獨立 while 接到前方 brace | 已重現；只採用 AST do/body 之後真正的 while offset | function／if／for／while 後的獨立 while，及真正 do/while 對照 |

位置：`tests/review-40-regressions.test.cjs`。原本正向 file-boundary fixture 多出一個實際輸出 newline，已更正 fixture；沒有用放寬 verifier 的方式保留錯誤行為。

## 新增功能

- `FormatDocument` 預設 enabled=true、gitChangedLinesOnly=true，非 Git／錯誤不退回全檔。
- 比較固定 raw HEAD blob 與傳入 editor buffer，涵蓋 staged＋未儲存修改，磁碟不是 buffer 的替代品。
- 新檔／untracked／unborn、staged renames、deletion-only hunks、conflicts、ignored、nested repo、linked worktree、workspace roots、Unicode／空白／特殊字元路徑。
- existing 檔以 current-side changed lines 排版；有 selection 時取交集。new files 可全檔，但 selection 仍有效。
- 完整 syntax group 才結構 reflow；partial group 保留局部空白／縮排，開啟 PHP tag 不在 scope 時不加入檔頭空行。
- HEAD、index object ID 與 rename origin 在回傳前複核，競爭時明確 skip。
- Git runner 無 shell、timeout／輸出限制、fatal UTF-8，diff private temp snapshots，finally 清理。
- CLI 新增 --git／--stdin，仍只預覽，不保存或 stage。

## 驗證

```sh
cd /Users/finn/Documents/formatter_v2
npm run compile
npm test
node dist/presentation/cli.js --git /absolute/project/file.php
```

- 驗證結果：114 項測試全部通過、0 skipped，包含原有 core tests、本輪三項回歸、真實 Git repos／worktrees、CLI 與負向 paths。
- 原生 PHP 測試限本機 PHP 7.4 fixtures；確認 stdout 及受控範例執行結果，未進行完整 PHP 8 runtime 矩陣。
- Tests 使用最多兩個 test-file workers，避免大量 Git／PHP process 同時啟動造成不穩定時間限制。
- Git 狀態設定只用於各自建立的 OS temp repositories；沒有 stage、commit、刪除或改動使用者 repository。

## 建議 Review 順序

1. `domain/scope/AtomicRangeEdits.ts`：完整 syntax region、檔頭責任邊界、partial fallback、原始 edit 邊界與 coalesce 時機。
2. `domain/layout/Psr12Planner.ts`／`application/useCases/FormatSource.ts`：direct ranges 行邊界保證與 Git opt-in 的差別，application 最終 scope／AST／token verification。
3. `infrastructure/git/GitRepository.ts`：rename baseline、unborn、HEAD/index race、filter／path policies。
4. `infrastructure/git/GitProcess.ts`／`GitBufferDiff.ts`：參數、exit codes、fatal decoding、limits、timeout 與 temp cleanup。
5. `domain/git/GitOutputParser.ts`：NUL paths、stage identity、current-side hunk bounds 與 deletion-only 行為。
6. `application/useCases/FormatDocument.ts`／`domain/scope/LineScope.ts`：settings 預設、selection 交集、新檔與錯誤時的 scope。
7. 對照 `tests/git-*.test.cjs`、本輪 regression tests 與 README／架構說明。

## 已知限制

- Git source／baseline 預設各 1 MiB、每指令輸出 8 MiB、timeout 10 秒。尚未有 VS Code document version／cancellation，於下一階段加入。
- UTF-8 regular .php files 優先；symlink、binary、content-filtered files 明確 skip。Baseline 使用 raw HEAD，不執行 clean/smudge/textconv；CRLF 和 LF 若真實不同，會納入 raw diff。
- Staged rename 使用原始 HEAD 路徑；未 stage 的 move 若呈現 untracked destination，依 new-file 政策處理。
- Candidate enumeration 包含 clean tracked files；需要 buffer inspection 才分類，尚未針對大型 repository 最佳化／benchmark。
- Atomic region 策略保守；無法容納完整 syntax group 就只做局部排版，不能宣稱 partial diff 也能滿足整份 PSR-12。
- 仍無 VS Code UI／VSIX、D 組規則及完整 PSR-12 coverage；見 TODO／PSR12 matrix。
- 尚未初始化本專案 Git repository，未 commit／push；舊 formatter 未改動。

## 下一階段

先修復本輪 findings，再執行 60–80%：VS Code providers／save 整合／settings／version-cancellation／adapter 驗證。不可在本輪自行跨入。
