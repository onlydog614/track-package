# 中油牌價資料來源

查詢日期：2026-11-28

- 來源：台灣中油 Open Data `https://vipmbr.cpc.com.tw/opendata/mainprodlistprice`（免金鑰，JSON）
  - Swagger：https://vipmbr.cpc.com.tw/opendata/swagger/index.html
  - 欄位：`產品名稱`（92無鉛汽油、95無鉛汽油、98無鉛汽油、超級柴油…）、`參考牌價_金額`、`牌價生效日期`（民國 yyyMMdd）
- 中油每週日中午公告次週牌價，週一 0 點生效
- **沒有 CORS 標頭**，手機瀏覽器不能直接讀 → 由 GitHub Actions 抓好，存成網站上的 `fuel-prices.json`（同網域）
  - 腳本：`app/scripts/fetch-fuel-prices.mjs`，會合併上一版，保留約半年的每週牌價
  - 排程：週日 13:30、週一 00:15（台灣時間）各跑一次，加上每次部署
- App：記加油時依車輛油品與加油日期帶入當週牌價；使用者改過單價就不覆蓋，可按「套用牌價」改回
- **以中油為主**（使用者決定，2026-11-28）：不抓台塑、好市多
  - 車輛資料「常去加油」可選「中油」或「中油自助」
  - 中油自助價 = 牌價 − 折扣（汽油 0.8、柴油 1.2）。open data 沒有自助價，折扣是依愛車99 顯示的價格推算，寫在 `app/src/domain/fuelPrices.ts` 的 `SELF_SERVICE_DISCOUNT`
  - 週日中午中油公告次週牌價後，記加油畫面會顯示「下週漲／降 N 元」或「不調整」
- 限制
  - 只有中油牌價；台塑或其他加油站、會員折扣價可能不同
  - claude.ai 連結無法讀取網站檔案，仍用上次單價
  - GitHub 排程在專案 60 天沒有活動時會自動停用，需到 Actions 重新啟用
