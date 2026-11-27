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
