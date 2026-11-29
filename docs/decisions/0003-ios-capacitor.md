# 0003 用 Capacitor 把網頁版包成 iOS App

日期：2026-11-29　狀態：專案已建立並可編譯；使用者決定**先用網頁版加入主畫面**，安裝到 iPhone 暫緩（2026-11-29）

## 背景
使用者要把 App 放進 iPhone。網頁版（PWA）已經可以「加入主畫面」，但通知、從郵件開啟檔案、自動備份、原生掃碼等功能需要原生 App。

## 決定
- 用 Capacitor 8（`app/ios/`，Swift Package Manager，不需 CocoaPods）包同一份網頁程式碼
- Bundle ID：`io.github.onlydog614.lifebook`，App 名稱「生活記帳本」，僅 iPhone、直式
- 權限說明：相機（掃 QR、拍工單）、相簿（選照片）
- App 內讀不到網站檔案，每週油價改讀 GitHub Pages 上的 `fuel-prices.json`（有開放跨網域）
- GitHub Actions（macOS）每次更新都自動編譯，確認專案沒壞，並產出未簽章的 .ipa

## 裝到 iPhone 的三種方式

| 方式 | 需要 | 優點 | 缺點 |
|---|---|---|---|
| **A. TestFlight**（推薦） | Apple Developer Program（年費 US$99）＋App Store Connect API 金鑰放進 GitHub Secrets | 不需要 Mac；GitHub 自動建置上傳，手機用 TestFlight 安裝與更新 | 要年費；第一次要在 App Store Connect 建立 App |
| B. 自己的 Mac＋Xcode | Mac、免費 Apple ID | 免年費 | 每 7 天要重新安裝一次 |
| C. Windows＋AltStore／SideStore 側載 | 電腦、免費 Apple ID、上面那個未簽章 .ipa | 免年費、不需 Mac | 每 7 天要重新簽、設定較麻煩 |

## 後果
- 網頁版、claude.ai 連結、iOS App 三邊資料各自存放，互不同步（用備份檔搬）
- App 內沒有 claude.ai 的 Claude 能力（傳統發票辨識、判斷不出時的分類），需改接 Claude API（見 product/ideas.md D8）
- 之後原生功能（通知、檔案、分享）用 Capacitor 外掛加，仍經過 repository 層存取資料
