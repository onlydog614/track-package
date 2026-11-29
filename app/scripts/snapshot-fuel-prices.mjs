// 建置前把最近兩年的中油牌價存進程式（src/data/fuel-prices-snapshot.json）
// 讓 App 在離線、claude.ai 連結內（讀不到網站檔案）也有油價可用；抓不到網路時保留原本的檔案
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OUT = new URL('../src/data/fuel-prices-snapshot.json', import.meta.url);
const PAGES = 'https://onlydog614.github.io/track-package/fuel-prices.json';
const CPC = 'https://vipmbr.cpc.com.tw/opendata/mainprodlistprice';
const MAP = { '92無鉛汽油': '92', '95無鉛汽油': '95', '98無鉛汽油': '98', 超級柴油: 'diesel' };
const KEEP_WEEKS = 104;

const byDate = new Map();
const add = (list) => list?.forEach((w) => byDate.set(w.effective, { ...(byDate.get(w.effective) ?? {}), ...w.prices }));

if (existsSync(OUT)) {
  try {
    add(JSON.parse(readFileSync(OUT, 'utf8')).history);
  } catch {
    /* 檔案壞掉就重建 */
  }
}
try {
  const r = await fetch(PAGES, { signal: AbortSignal.timeout(15000) });
  if (r.ok) add((await r.json()).history);
} catch (e) {
  console.warn('讀不到網站上的油價：', e.message);
}
try {
  const r = await fetch(CPC, { signal: AbortSignal.timeout(15000) });
  if (r.ok) {
    const prices = {};
    let eff = '';
    for (const row of await r.json()) {
      const k = MAP[String(row['產品名稱']).trim()];
      if (!k || String(row['型別名稱']).trim() !== '汽柴油零售') continue;
      prices[k] = Number(row['參考牌價_金額']);
      const s = String(row['牌價生效日期']).trim();
      eff = `${Number(s.slice(0, 3)) + 1911}-${s.slice(3, 5)}-${s.slice(5, 7)}`;
    }
    if (eff && prices['95']) add([{ effective: eff, prices }]);
  }
} catch (e) {
  console.warn('讀不到中油牌價：', e.message);
}

const history = [...byDate.entries()]
  .map(([effective, prices]) => ({ effective, prices }))
  .sort((a, b) => a.effective.localeCompare(b.effective))
  .slice(-KEEP_WEEKS);
if (!history.length) {
  console.warn('沒有任何油價資料，保留原檔');
  process.exit(0);
}
// 一週一行，內容沒變就不會產生差異
const text = '{"source":"台灣中油","history":[\n' + history.map((h) => JSON.stringify(h)).join(',\n') + '\n]}\n';
writeFileSync(OUT, text);
console.log(`油價快照：${history.length} 週，最新 ${history[history.length - 1].effective}`);
