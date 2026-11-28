# 0001 先做網頁 PWA，再用 Capacitor 打包 iOS

日期：2026-11-27　狀態：採用

## 背景
最終要有 iOS App，但希望先用網頁快速驗證；功能以簡便記錄為主，不需要複雜原生能力。

## 決定
React + TypeScript + Vite 建 PWA，資料存在本機 IndexedDB；v1.0 以 Capacitor 包成 iOS App。

## 理由
- 一份程式碼同時支援網頁與 iOS
- PWA 在 iPhone 可加入主畫面，初版零上架成本
- 本機優先，不需伺服器與帳號，最簡便

## 後果
- iOS 打包前需處理儲存層（IndexedDB → SQLite），所以資料存取要包一層 repository，不要在元件中直接呼叫 Dexie
- 必須提供匯出備份，避免瀏覽器清資料造成遺失

## 補充（2026-11-28）：拍照辨識

- 電子發票 QR 在手機上直接解碼（jsQR），不需網路，任何環境都可用。
- 傳統發票、收據與「判斷不出分類」時改用 Claude，透過 claude.ai Artifact 的 `sample` 能力，用的是使用者自己的 Claude 額度；只有在 claude.ai 內開啟時才有，其他環境自動隱藏。打包 iOS 時需改接 Claude API（`src/ui/claude.ts` 一個檔案）。

## 補充（2026-11-28）：iOS Safari 的 IndexedDB 限制

- iOS 18 Safari 開 IndexedDB cursor 會出現「UnknownError: Unable to open cursor」，造成發票頁讀不到資料。
- repository 層因此只用 getAll／get／bulk 操作，排序、篩選、去重都在 JS 做（個人資料量小，效能沒問題）。新增查詢時請沿用這個寫法，不要用 Dexie 的 orderBy、reverse、first、filter、uniqueKeys。
