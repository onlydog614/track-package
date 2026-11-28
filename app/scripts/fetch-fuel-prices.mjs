// 抓中油牌價（92/95/98/超級柴油），與上一版合併成歷史，輸出 fuel-prices.json
// 用法：node scripts/fetch-fuel-prices.mjs <輸出檔> [上一版網址]
// 中油 open data 沒有開放瀏覽器跨網域讀取，所以由 GitHub Actions 定期抓好放在網站上
import { writeFileSync } from 'node:fs';

const [, , out = 'dist/fuel-prices.json', prevUrl] = process.argv;
const SRC = 'https://vipmbr.cpc.com.tw/opendata/mainprodlistprice';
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
  history = history.filter((h) => h.effective !== effective);
  history.push({ effective, prices });
  console.log('中油牌價', effective, prices);
} catch (e) {
  console.warn('抓取中油牌價失敗，沿用上一版：', e.message);
}

history.sort((a, b) => a.effective.localeCompare(b.effective));
history = history.slice(-26); // 保留約半年
writeFileSync(out, JSON.stringify({ source: '台灣中油', updatedAt: new Date().toISOString(), history }));
