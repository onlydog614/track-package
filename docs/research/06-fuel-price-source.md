# 中油牌價資料來源

查詢日期：2026-11-28

- 來源：台灣中油 Open Data `https://vipmbr.cpc.com.tw/opendata/mainprodlistprice`（免金鑰，JSON）
  - Swagger：https://vipmbr.cpc.com.tw/opendata/swagger/index.html
  - 欄位：`產品名稱`（92無鉛汽油、95無鉛汽油、98無鉛汽油、超級柴油…）、`參考牌價_金額`、`牌價生效日期`（民國 yyyMMdd）
- **歷史牌價**（使用者提供，2026-11-28）：`https://vipmbr.cpc.com.tw/cpcstn/listpricewebservice.asmx/getCPCMainProdListPrice_Historical?prodid=N`
  - prodid：1=92、2=95、3=98、4=超級柴油、5=低硫燃料油、6=甲種低硫燃料油
  - 回傳 XML DataSet，每次調價一筆：`牌價生效時間`、`產品名`、`參考牌價`；資料從 1999 年起
  - App 取 2015 年起（約 590 週、47 KB），補記以前的加油也能帶入當時牌價
- 中油每週日中午公告次週牌價，週一 0 點生效
- **沒有 CORS 標頭**，手機瀏覽器不能直接讀 → 由 GitHub Actions 抓好，存成網站上的 `fuel-prices.json`（同網域）
  - 腳本：`app/scripts/fetch-fuel-prices.mjs`：歷史牌價＋當週／下週牌價，再與上一版合併
  - 排程：每天 13:47、週一 00:17（台灣時間）各跑一次，加上每次部署（2026-11-29 發現第一個週日排程沒有觸發，改成每天檢查當保險）
- App：記加油時依車輛油品與加油日期帶入當週牌價；使用者改過單價就不覆蓋，可按「套用牌價」改回
- 建置時把最近兩年（104 週）牌價存進程式（`app/src/data/fuel-prices-snapshot.json`，`npm run build` 前自動更新），網站讀不到時（離線、claude.ai 連結）也能換算公升
- **以中油為主**（使用者決定，2026-11-28）：不抓台塑、好市多
  - 車輛資料「常去加油」可選「中油」或「中油自助」
  - 中油自助價 = 牌價 − 折扣（汽油 0.8、柴油 1.2）。open data 沒有自助價，折扣是依愛車99 顯示的價格推算，寫在 `app/src/domain/fuelPrices.ts` 的 `SELF_SERVICE_DISCOUNT`
  - 週日中午中油公告次週牌價後，記加油畫面會顯示「下週漲／降 N 元」或「不調整」
- 限制
  - 只有中油牌價；台塑或其他加油站、會員折扣價可能不同
  - claude.ai 連結無法讀取網站檔案，仍用上次單價
  - GitHub 排程在專案 60 天沒有活動時會自動停用，需到 Actions 重新啟用
