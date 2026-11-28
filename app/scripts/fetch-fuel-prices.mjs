// 抓中油牌價（92/95/98/超級柴油）：歷史牌價（2015 起）＋當週／下週牌價，與上一版合併，輸出 fuel-prices.json
// 用法：node scripts/fetch-fuel-prices.mjs <輸出檔> [上一版網址]
// 中油 open data 沒有開放瀏覽器跨網域讀取，所以由 GitHub Actions 定期抓好放在網站上
import { writeFileSync } from 'node:fs';

const [, , out = 'dist/fuel-prices.json', prevUrl] = process.argv;
const SRC = 'https://vipmbr.cpc.com.tw/opendata/mainprodlistprice';
// 歷史牌價（每次調價一筆）：prodid 1=92、2=95、3=98、4=超級柴油
const HIST = 'https://vipmbr.cpc.com.tw/cpcstn/listpricewebservice.asmx/getCPCMainProdListPrice_Historical?prodid=';
const HIST_IDS = { 1: '92', 2: '95', 3: '98', 4: 'diesel' };
const SINCE = '2015-01-01';
const MAP = { '92無鉛汽油': '92', '95無鉛汽油': '95', '98無鉛汽油': '98', 超級柴油: 'diesel' };

const roc = (s) => `${Number(s.slice(0, 3)) + 1911}-${s.slice(3, 5)}-${s.slice(5, 7)}`;

let history = [];
if (prevUrl) {
  try {
    const r = await fetch(prevUrl);
    if (r.ok) history = (await r.json()).history ?? [];
  } catch {
    /* 第一次部署沒有上一版 */
  }
}

const byDate = new Map(history.map((h) => [h.effective, { ...h.prices }]));
for (const [id, key] of Object.entries(HIST_IDS)) {
  try {
    const r = await fetch(HIST + id, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text();
    let n = 0;
    for (const m of xml.matchAll(/<牌價生效時間>(\d{4}-\d{2}-\d{2})[^<]*<\/牌價生效時間>[\s\S]*?<參考牌價>([\d.]+)<\/參考牌價>/g)) {
      if (m[1] < SINCE) continue;
      const row = byDate.get(m[1]) ?? {};
      row[key] = Number(m[2]);
      byDate.set(m[1], row);
      n++;
    }
    console.log(`歷史牌價 ${key}：${n} 筆`);
  } catch (e) {
    console.warn(`抓取歷史牌價 ${key} 失敗：`, e.message);
  }
}
history = [...byDate.entries()].map(([effective, prices]) => ({ effective, prices }));

try {
  const r = await fetch(SRC, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const rows = await r.json();
  const prices = {};
  let effective = '';
  for (const row of rows) {
    const k = MAP[String(row['產品名稱']).trim()];
    if (!k || String(row['型別名稱']).trim() !== '汽柴油零售') continue;
    prices[k] = Number(row['參考牌價_金額']);
    effective = roc(String(row['牌價生效日期']).trim());
  }
  if (!effective || !prices['95']) throw new Error('找不到汽油牌價');
  const old = history.find((h) => h.effective === effective);
  if (old) Object.assign(old.prices, prices);
  else history.push({ effective, prices });
  console.log('中油牌價', effective, prices);
} catch (e) {
  console.warn('抓取中油牌價失敗，沿用上一版：', e.message);
}

history.sort((a, b) => a.effective.localeCompare(b.effective));
writeFileSync(out, JSON.stringify({ source: '台灣中油', updatedAt: new Date().toISOString(), history }));
