# 技術路線：網頁 → iOS

## 建議組合

| 層 | 選擇 | 理由 |
|---|---|---|
| 前端 | React + TypeScript + Vite | 生態最大，之後套 Capacitor 最順 |
| UI | Tailwind CSS（行動優先） | 快、手機畫面好調 |
| 本機資料 | IndexedDB（Dexie.js） | 離線可用、無需伺服器、資料在自己手上 |
| 初版發佈 | PWA（可「加入主畫面」） | iPhone 上已接近 App 體驗，零上架成本 |
| iOS 打包 | Capacitor | 同一份網頁程式碼包成原生 App；可用相機、檔案、通知 |
| 雲端同步（選配） | Supabase | 想多裝置同步或多人共用車輛時再加 |
| 圖表 | Recharts | 每月花費、油耗趨勢 |

## 為什麼不是其他方案

- **原生 Swift**：要先學 iOS、網頁版要另寫一次，不符合「先網頁」。
- **React Native / Flutter**：網頁版體驗較弱，初版不划算。

## iOS 打包時要注意

- 需要 Mac + Xcode、Apple Developer 帳號（年費）。
- IndexedDB 在 iOS WebView 可能被系統清除 → 打包前改用 Capacitor 的 SQLite 或檔案儲存，並提供**匯出備份**。
- 相機掃 QR、拍工單：Capacitor Camera 外掛。

見決策：`../decisions/0001-web-first-pwa.md`
