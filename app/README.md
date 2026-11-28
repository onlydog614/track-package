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

## 結構

| 路徑 | 內容 |
|---|---|
| `src/db/types.ts` | 資料型別 |
| `src/db/schema.ts` | IndexedDB（Dexie）資料表 |
| `src/db/repo.ts` | **Repository 層**，UI 只透過這裡讀寫；打包 iOS 換儲存時只改這裡 |
| `src/domain/` | 純邏輯：油耗（滿油法）、發票 CSV 解析、電子發票 QR 解析、自動分類、提醒、日期 |
| `src/ui/scan.ts`、`src/ui/claude.ts` | 照片讀 QR（jsQR）、Claude 辨識照片與判斷分類（只在 claude.ai 內可用） |
| `src/ui/` | 畫面：`pages/`（各頁）、`components/`（共用元件、SVG 圖表）、`store.tsx`（導覽、提示） |
| `test/` | 單元測試與假資料（`fixtures/sample-invoices.csv` 為虛構資料） |
| `e2e/run.mjs` | 端對端測試 |

## 注意

- 資料只存在瀏覽器（IndexedDB），請定期到「設定 → 匯出備份」。
- 真實發票 CSV 含個人消費資料，不要放進 repo（`.gitignore` 已排除 `*.csv`，測試用假資料除外）。
