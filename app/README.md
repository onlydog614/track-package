# 生活記帳本 App（v0.1 網頁版）

## 開發

```bash
cd app
npm install
npm run dev          # 開發伺服器
npm test             # 單元測試（油耗計算、發票 CSV 解析、分類、資料存取、提醒）
npm run build        # 建置到 dist/（PWA，可加入 iPhone 主畫面）
npm run e2e          # 以 iPhone 尺寸跑端對端測試（需先 build；截圖在 e2e/out/）
```

單檔版本（給預覽/分享用）：`npx vite build --mode single && node scripts/artifact.mjs`；發佈到 claude.ai 時宣告 `capabilities: {sample: {images: true}}`，Claude 辨識才會啟用。

## 兩種開啟方式

| | claude.ai 連結（Artifact） | 網頁版（GitHub Pages） |
|---|---|---|
| 即時相機掃描 QR | ✗（claude.ai 不開放相機） | ✓ |
| 拍照讀 QR | ✓ | ✓ |
| Claude 辨識傳統發票、判斷分類 | ✓ | ✗（之後接 API） |
| 離線使用、加入主畫面 | ✗ | ✓ |

兩邊資料各自存在瀏覽器裡、不互通，可用「設定 → 匯出備份／還原」搬資料。
網頁版由 `.github/workflows/pages.yml` 在 main 分支更新時自動部署；第一次要到 GitHub 專案 Settings → Pages → Source 選「GitHub Actions」。

## 結構

| 路徑 | 內容 |
|---|---|
| `src/db/types.ts` | 資料型別 |
| `src/db/schema.ts` | IndexedDB（Dexie）資料表 |
| `src/db/repo.ts` | **Repository 層**，UI 只透過這裡讀寫；打包 iOS 換儲存時只改這裡 |
| `src/domain/` | 純邏輯：油耗（滿油法）、發票 CSV 解析、電子發票 QR 解析、自動分類、提醒、日期 |
| `src/ui/components/LiveScanner.tsx` | 即時相機掃描（BarcodeDetector 或 jsQR） |
| `src/ui/scan.ts`、`src/ui/claude.ts` | 照片讀 QR（jsQR）、Claude 辨識照片與判斷分類（只在 claude.ai 內可用） |
| `src/ui/` | 畫面：`pages/`（各頁）、`components/`（共用元件、SVG 圖表）、`store.tsx`（導覽、提示） |
| `test/` | 單元測試與假資料（`fixtures/sample-invoices.csv` 為虛構資料） |
| `e2e/run.mjs` | 端對端測試 |

## 注意

- 資料只存在瀏覽器（IndexedDB），請定期到「設定 → 匯出備份」。
- 真實發票 CSV 含個人消費資料，不要放進 repo（`.gitignore` 已排除 `*.csv`，測試用假資料除外）。
