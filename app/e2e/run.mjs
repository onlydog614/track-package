// 端對端測試：以 iPhone 尺寸操作實際建置版本，涵蓋主要流程
// 用法：npm run build && npm run e2e   （可用 BASE_URL 指定網址）
import { createRequire } from 'node:module';
const require_ = createRequire(import.meta.url);
const { chromium, devices } = require_('playwright');
const QRCode = require_('qrcode');
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'out');
mkdirSync(out, { recursive: true });
const fixture = path.join(here, '..', 'test', 'fixtures', 'sample-invoices.csv');
const fixtureItems = path.join(here, '..', 'test', 'fixtures', 'sample-invoices-items.csv');
// 程式內的油價快照：算「今天」的 95 牌價，用來驗證只填金額時的換算
const snap = JSON.parse(readFileSync(path.join(here, '..', 'src', 'data', 'fuel-prices-snapshot.json'), 'utf8')).history;
const todayIso = new Date().toISOString().slice(0, 10);
const p95 = [...snap].filter((w) => w.effective <= todayIso && w.prices['95']).pop().prices['95'];
const fmt3 = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

let server;
let BASE = process.env.BASE_URL;
if (!BASE) {
  server = spawn('npx', ['vite', 'preview', '--port', '4319', '--strictPort'], { cwd: path.join(here, '..'), stdio: 'pipe' });
  await new Promise((res, rej) => {
    server.stdout.on('data', (d) => String(d).includes('4319') && res());
    server.on('exit', () => rej(new Error('preview server exited')));
    setTimeout(() => rej(new Error('preview timeout')), 20000);
  });
  BASE = 'http://localhost:4319/';
}

// 依財政部規格組出虛構的電子發票 QR 內容
const hex = (n) => n.toString(16).padStart(8, '0');
const qrLeft = (no, total, buyer, seller, items) =>
  no + '1151030' + '1234' + hex(Math.round(total / 1.05)) + hex(total) + buyer + seller + 'A'.repeat(24) + ':**********:1:1:1:' + items;
async function makeImage(ctxB, file, html) {
  const p = await ctxB.newPage();
  await p.setContent(`<body style="margin:0;background:#fff">${html}</body>`);
  await p.locator('#shot').screenshot({ path: file });
  await p.close();
}

const results = [];
const errors = [];
let step = 0;
async function check(name, fn) {
  step++;
  try {
    await fn();
    results.push(`✅ ${step}. ${name}`);
    console.log(results[results.length - 1]);
  } catch (e) {
    results.push(`❌ ${step}. ${name}\n     ${String(e.message).split('\n')[0]}`);
    console.log(results[results.length - 1]);
    await page.screenshot({ path: path.join(out, `FAIL-${step}.png`) }).catch(() => {});
    // 回到主畫面，避免連鎖失敗
    for (let i = 0; i < 4; i++) {
      if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button').first().click().catch(() => {});
      if (!(await page.locator('.page-header').count())) break;
      await page.getByRole('button', { name: '返回' }).click().catch(() => {});
    }
  }
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW' });
const page = await ctx.newPage();
page.setDefaultTimeout(5000);
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));

const shot = (n) => page.screenshot({ path: path.join(out, `${String(step).padStart(2, '0')}-${n}.png`), fullPage: true });
const noOverflow = async () => {
  const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (sw > iw + 1) throw new Error(`頁面橫向溢出 ${sw} > ${iw}`);
};
const expectText = async (t) => page.getByText(t, { exact: false }).first().waitFor({ timeout: 4000 });
const toast = async (t) => page.locator('.toast', { hasText: t }).waitFor({ timeout: 4000 });
const save = () => page.locator('.save-bar button').click();
const today = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (n) => iso(new Date(today.getTime() + n * 86400000));
const ym = iso(today).slice(0, 7);

await page.goto(BASE);

await check('首次開啟顯示「新增車輛」引導', async () => {
  await expectText('先新增一台車');
  await noOverflow();
  await shot('empty');
});

await check('新增汽車（含到期提醒）', async () => {
  await page.getByRole('button', { name: '＋ 新增車輛' }).click();
  await page.getByPlaceholder('例如：福斯、小白、機車').fill('福斯');
  await page.getByRole('radio', { name: '🚗 汽車' }).click();
  await page.getByLabel('目前里程', { exact: true }).fill('72000');
  await page.locator('input[type=date]').nth(0).fill(addDays(-5));
  await page.locator('input[type=date]').nth(1).fill(addDays(242));
  await page.getByLabel('下次保養里程', { exact: true }).fill('76000');
  await page.getByPlaceholder('VW').fill('VW');
  await noOverflow();
  await shot('vehicle-form');
  await save();
  await toast('已新增「福斯」');
  await expectText('72,000');
  await expectText('逾期 5 天');
  await expectText('剩 242 天');
  await expectText('剩 4,000 km');
});

await check('追加第二台車（機車）並可切換', async () => {
  await page.getByRole('button', { name: '新增車輛' }).click();
  await page.getByPlaceholder('例如：福斯、小白、機車').fill('勁戰');
  await page.getByRole('radio', { name: '🛵 機車' }).click();
  await page.getByRole('radio', { name: '92' }).click();
  await save();
  await toast('已新增「勁戰」');
  await page.getByRole('tab', { name: /勁戰/, selected: true }).waitFor();
  await expectText('還沒有紀錄');
  // 沒填金額要擋下，不能存成 NaN
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('1000');
  await save();
  await toast('請輸入金額');
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('tab', { name: /福斯/ }).click();
  await expectText('72,000');
});

await check('記加油：只填金額，用中油牌價自動換算公升', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  if (await page.getByLabel('公升', { exact: true }).count()) throw new Error('預設不該顯示公升欄位');
  await page.getByLabel('金額', { exact: true }).fill('1200');
  await page.getByLabel('里程', { exact: true }).fill('72500');
  const want = fmt3(Math.round((1200 / p95) * 1000) / 1000) + ' 公升';
  await page.locator('.calc-row strong', { hasText: want }).waitFor();
  await expectText(`${p95} 元/L · 中油 95 牌價`);
  await page.locator('.save-bar button', { hasText: want }).waitFor();
  await shot('fuel-amount-only');
  // 需要時可以展開手動改單價／公升（會記住）
  await page.getByRole('button', { name: '改公升／單價' }).click();
  await page.getByLabel('單價', { exact: true }).fill('30');
  const liters = await page.getByLabel('公升', { exact: true }).inputValue();
  if (liters !== '40') throw new Error('公升應為 40，實際 ' + liters);
  await page.getByLabel('付款方式', { exact: true }).selectOption('中油Pay');
  await shot('fuel-form');
  await save();
  await toast('下次加滿後就能算油耗');
});

await check('第二次加滿算出油耗', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.waitForFunction((p) => document.querySelector('input[aria-label="單價"]')?.value === String(p), p95, { timeout: 4000 }).catch(() => {
    throw new Error('單價應帶入中油牌價 ' + p95);
  });
  await expectText('上次 72,500');
  await page.getByLabel('里程', { exact: true }).fill('73000');
  await page.getByLabel('公升', { exact: true }).fill('35');
  const total = await page.getByLabel('金額', { exact: true }).inputValue();
  if (total !== String(Math.round(35 * p95))) throw new Error(`金額應為 ${Math.round(35 * p95)}，實際 ` + total);
  await save();
  await toast('本次油耗 14.29 km/L');
});

await check('未加滿 + 再加滿，累計計算', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('73200');
  await page.getByLabel('公升', { exact: true }).fill('10');
  await page.getByRole('checkbox', { name: '油箱加滿' }).uncheck();
  await save();
  await toast('未加滿');
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('73500');
  await page.getByLabel('公升', { exact: true }).fill('30');
  await save();
  await toast('本次油耗 12.5 km/L');
});

await check('記加油：即時油耗資訊、進階設定收合', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('金額', { exact: true }).fill('1000');
  await page.getByLabel('里程', { exact: true }).fill('73900');
  await page.locator('.mini-stats', { hasText: '400 km' }).waitFor();
  if (await page.getByPlaceholder('中油慶平路').count()) throw new Error('進階設定應收合');
  await page.getByRole('button', { name: /進階設定/ }).click();
  await page.getByPlaceholder('中油慶平路').waitFor();
  const [h1, h2, h3] = await page.evaluate(() => ['input[aria-label="金額"]', 'input[type=date]', 'select[aria-label="付款方式"]'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().height)));
  if (h1 !== h2 || h2 !== h3) throw new Error(`欄位高度不一致 ${h1}/${h2}/${h3}`);
  await shot('fuel-compact');
  await page.getByRole('button', { name: '返回' }).click();
});

await check('里程比上次少時跳出確認', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('100');
  await page.getByLabel('公升', { exact: true }).fill('5');
  await save();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '返回' }).click();
  await expectText('加油 30 L');
});

await check('記保養工單（品項、自動加總、品牌）', async () => {
  await page.getByRole('button', { name: '保養維修', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('73600');
  await page.getByPlaceholder('例如：鑫源').fill('鑫源');
  await page.getByLabel('品項 1 名稱', { exact: true }).fill('機油芯');
  await page.getByLabel('品項 1 規格', { exact: true }).fill('正廠');
  await page.getByLabel('品項 1 金額', { exact: true }).fill('500');
  await page.getByRole('button', { name: '＋ 新增項目' }).click();
  await page.getByLabel('品項 2 名稱', { exact: true }).fill('機油');
  await page.getByLabel('品項 2 規格', { exact: true }).fill('5W-30');
  await page.getByLabel('品項 2 金額', { exact: true }).fill('2100');
  const totalVal = await page.getByLabel('總額', { exact: true }).inputValue();
  if (totalVal !== '2600') throw new Error('總額應自動加總 2600，實際 ' + totalVal);
  await page.locator('.save-bar button', { hasText: '$2,600' }).waitFor();
  await noOverflow();
  await shot('service-form');
  await save();
  await toast('已儲存工單');
  await expectText('鑫源');
});

await check('複製上一張工單 + 顯示品項上次價格', async () => {
  await page.getByRole('button', { name: '保養維修', exact: true }).click();
  await page.getByRole('button', { name: /複製上一張/ }).click();
  const n = await page.getByLabel('品項 1 名稱', { exact: true }).inputValue();
  if (n !== '機油芯') throw new Error('沒有複製品項');
  await page.getByLabel('品項 1 名稱', { exact: true }).focus();
  await page.getByLabel('品項 1 名稱', { exact: true }).blur();
  await expectText('上次 $500');
  await page.getByLabel('里程', { exact: true }).fill('78500');
  await page.getByLabel('品項 1 金額', { exact: true }).fill('550');
  await save();
  await toast('已儲存工單');
});

await check('記其他費用（保險）', async () => {
  await page.getByRole('button', { name: '其他費用', exact: true }).click();
  await page.getByLabel('金額', { exact: true }).fill('3000');
  await save();
  await toast('已儲存');
  await page.getByRole('button', { name: /🧾 其他/ }).click();
  await expectText('保險');
  await page.getByRole('button', { name: /^全部/ }).click();
});

await check('目前里程與保養提醒隨紀錄更新', async () => {
  await expectText('78,500');
  await expectText('超過 2,500 km');
  await shot('dashboard');
  await noOverflow();
});

await check('編輯加油紀錄', async () => {
  await page.locator('.row', { hasText: '加油 35 L' }).click();
  await page.getByLabel('公升', { exact: true }).fill('36');
  await save();
  await expectText('加油 36 L');
});

await check('油耗分析頁', async () => {
  await page.getByRole('tab', { name: '油耗分析' }).click();
  await expectText('年度油耗');
  await expectText('平均油耗');
  await page.locator('.chart svg').first().waitFor();
  await noOverflow();
  await shot('fuel-analysis');
});

await check('費用統計與品項比價', async () => {
  await page.getByRole('tab', { name: '費用統計' }).click();
  await expectText('本月車輛費用');
  await page.locator('.row', { hasText: '機油芯' }).click();
  await expectText('機油芯 歷次價格');
  await expectText('$550');
  await shot('item-history');
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('tab', { name: '紀錄' }).click();
});

await check('發票：匯入 CSV 並自動分類', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await expectText('匯入財政部寄來的消費明細');
  await page.locator('input[type=file]').first().setInputFiles(fixture);
  await toast('新增 6 張');
  await expectText('2026 年 10 月');
  await expectText('交通-加油');
  await expectText('交通-停車');
  await noOverflow();
  await shot('invoice-oct');
});

await check('發票：重複匯入不重複', async () => {
  await page.locator('input[type=file]').first().setInputFiles(fixture);
  await toast('重複略過 6 張');
});

await check('發票：切月份、作廢不計入', async () => {
  await page.getByRole('button', { name: '上個月' }).click();
  await expectText('2026 年 9 月');
  await expectText('$3,188');
  await page.getByRole('button', { name: '下個月' }).click();
  // 10 月：1256 + 30（作廢 385 不計）
  await expectText('$1,286');
});

await check('發票：改分類並套用同店家', async () => {
  await page.getByRole('button', { name: '上個月' }).click();
  await page.locator('.row', { hasText: '全家便利商店' }).click();
  await expectText('AA00000001');
  await page.getByRole('radio', { name: '餐飲' }).click();
  await page.getByRole('switch', { name: /都改/ }).click();
  await save();
  await toast('之後匯入也會套用');
  await page.locator('.row', { hasText: '全家便利商店' }).locator('.tag.cat', { hasText: '餐飲' }).waitFor();
});

await check('發票：標記報帳不計入花費', async () => {
  await page.getByRole('button', { name: '下個月' }).click();
  await page.locator('.row', { hasText: '統一精工' }).click();
  await page.getByRole('switch', { name: /報帳/ }).click();
  await save();
  await toast('標記為報帳');
  await expectText('$30');
  await expectText('另有報帳 1 張 $1,256 不計入');
  await page.locator('.row', { hasText: '統一精工' }).locator('.tag', { hasText: '報帳' }).waitFor();
  await page.getByRole('button', { name: '上個月' }).click();
});

await check('發票：點分類篩選', async () => {
  await page.locator('.bar', { hasText: '交通-加油儲值' }).click();
  const rows = await page.locator('.list .row').count();
  if (rows !== 1) throw new Error('篩選後應只剩 1 筆，實際 ' + rows);
  await page.locator('.bar', { hasText: '交通-加油儲值' }).click();
});

await check('發票：匯入發票存摺檔後，提示可能是報帳的發票', async () => {
  await page.locator('input[type=file]').first().setInputFiles(fixtureItems);
  await toast('新增 4 張');
  await expectText('可能是報帳的發票（1 張）');
  await page.locator('.cand', { hasText: '全國專業開發管理' }).getByRole('button', { name: '不是' }).click();
  await toast('已確認不是報帳');
  if (await page.getByText('可能是報帳的發票').count()) throw new Error('提示沒有消失');
  await shot('reimb-candidates');
});

await check('發票：手動記一筆（本月）', async () => {
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('金額', { exact: true }).fill('120');
  await page.getByPlaceholder('例如：早餐店、紅包').fill('早餐店');
  await save();
  await toast('已儲存');
});

await check('分頁切換回來保留狀態、紀錄持久化（重新整理）', async () => {
  await page.reload();
  await expectText('發票');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
  await expectText('78,500');
});

await check('設定：車輛列表可編輯，改里程', async () => {
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.locator('.row', { hasText: '福斯' }).click();
  await page.getByLabel('目前里程', { exact: true }).fill('79000');
  await save();
  await toast('已更新車輛資料');
});

await check('設定：匯出備份、清除、貼上還原', async () => {
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
  await expectText('還沒備份過資料');
  await page.getByRole('button', { name: /去備份/ }).click();
  await expectText('還沒備份過');
  await page.getByRole('button', { name: /備份到雲端／檔案/ }).click();
  await page.locator('.tag', { hasText: '上次' }).waitFor();
  const text = await page.locator('#backup-text').inputValue();
  const parsed = JSON.parse(text);
  if (parsed.vehicles.length !== 2) throw new Error('備份車輛數不對');
  await page.getByRole('button', { name: '清除所有資料' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '全部清除' }).click();
  await toast('已清除');
  await page.locator('summary').click();
  await page.locator('#restore-text').fill(text);
  await page.getByRole('button', { name: '還原貼上的備份' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '還原' }).click();
  await toast('已還原備份');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
  await expectText('79,000');
});

await check('確認視窗開著時按返回：視窗關閉、不離開 App', async () => {
  await page.locator('.row', { hasText: '加油 30 L' }).click();
  await page.getByRole('button', { name: '刪除' }).click();
  await page.getByRole('dialog').waitFor();
  await page.goBack();
  await page.waitForTimeout(300);
  if (await page.getByRole('dialog').count()) throw new Error('確認視窗沒有關閉');
  await expectText('目前里程');
  await page.locator('.row', { hasText: '加油 30 L' }).waitFor();
  if (!page.url().startsWith(BASE)) throw new Error('離開了 App：' + page.url());
});

await check('快速點兩下返回不會離開 App', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByRole('button', { name: '返回' }).dblclick();
  await page.waitForTimeout(400);
  if (!page.url().startsWith(BASE)) throw new Error('離開了 App：' + page.url());
  await expectText('目前里程');
});

await check('整數欄逐字輸入小數不會放大', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).pressSequentially('78563.5');
  const v = await page.getByLabel('里程', { exact: true }).inputValue();
  if (v !== '78563') throw new Error('應為 78563，實際 ' + v);
  await page.getByRole('button', { name: '返回' }).click();
});

await check('在其他月份手動記一筆，存完跳到該月', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '上個月' }).click();
  await page.getByRole('button', { name: '上個月' }).click();
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('金額', { exact: true }).fill('55');
  await page.getByPlaceholder('例如：早餐店、紅包').fill('豆漿店');
  await save();
  await expectText('豆漿店');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('拍電子發票：讀 QR 自動填入、用統編找店名、自動分類', async () => {
  const l = await QRCode.toDataURL(qrLeft('CC12345678', 1256, '00000000', '55555555', '九五無鉛汽油:38.42:32.7'), { margin: 2, width: 260 });
  const r = await QRCode.toDataURL('**', { margin: 2, width: 260 });
  const img = path.join(out, 'qr-einvoice.png');
  await makeImage(ctx, img, `<div id="shot" style="display:flex;gap:30px;padding:30px;background:#fff"><img src="${l}"><img src="${r}"></div>`);
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('選擇發票照片').setInputFiles(img);
  await toast('已讀取電子發票');
  const amt = await page.getByLabel('金額', { exact: true }).inputValue();
  if (amt !== '1256') throw new Error('金額應為 1256，實際 ' + amt);
  await expectText('CC12345678');
  const m = await page.getByPlaceholder('例如：早餐店、紅包').inputValue();
  if (!m.includes('蝦皮')) throw new Error('店名應由統編找到，實際 ' + m);
  if (await page.getByRole('radio', { name: '交通-加油' }).count()) throw new Error('新增時不應顯示分類');
  await shot('scan-einvoice');
  await save();
  await toast('分類：交通-加油');
  await expectText('2026 年 10 月');
});

await check('同一張發票再拍一次會提示已記過', async () => {
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('選擇發票照片').setInputFiles(path.join(out, 'qr-einvoice.png'));
  await toast('已經記過了');
  await page.getByRole('button', { name: '返回' }).click();
});

await check('拍有買方統編的發票：自動設為報帳', async () => {
  const l = await QRCode.toDataURL(qrLeft('CC12345679', 385, '87654321', '99999999', '發泡板:1:385'), { margin: 2, width: 260 });
  const img = path.join(out, 'qr-buyer.png');
  await makeImage(ctx, img, `<div id="shot" style="padding:30px;background:#fff"><img src="${l}"></div>`);
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('選擇發票照片').setInputFiles(img);
  await expectText('87654321（已設為報帳）');
  await page.getByRole('switch', { name: /報帳/, checked: true }).waitFor();
  await page.getByPlaceholder('例如：早餐店、紅包').fill('蝦皮');
  await save();
  await toast('標記為報帳');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('手動輸入店家自動判斷分類', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByLabel('金額', { exact: true }).fill('60');
  await page.getByPlaceholder('例如：早餐店、紅包').fill('85度C咖啡');
  await save();
  await toast('分類：餐飲');
  // 已存的紀錄可以修正分類
  await page.locator('.row', { hasText: '85度C咖啡' }).click();
  await page.getByRole('radio', { name: '娛樂' }).click();
  await save();
  await page.locator('.row', { hasText: '85度C咖啡' }).locator('.tag.cat', { hasText: '娛樂' }).waitFor();
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('匯入其他 App 的加油紀錄（貼上文字、預覽、重複略過）', async () => {
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('button', { name: '⛽ 匯入加油紀錄' }).click();
  await page.locator('#fuel-import-text').fill('日期,里程,公升,金額\n2025/11/18,60563,36.208,1184\n2025/11/13,60055,29.205,955\n亂打一行');
  await expectText('預覽：2 筆可匯入');
  await expectText('1 行看不懂');
  await page.locator('.save-bar button').click();
  await toast('已匯入 2 筆');
  await page.getByRole('button', { name: '⛽ 匯入加油紀錄' }).click();
  await page.locator('#fuel-import-text').fill('2025/11/18,60563,36.208,1184');
  await page.locator('.save-bar button').click();
  await toast('重複略過 1 筆');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('外觀：切換風格與深淺色，重新整理後保留', async () => {
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await page.getByRole('radio', { name: '經典藍' }).click();
  await page.getByRole('radio', { name: '深色' }).click();
  const attrs = () => page.evaluate(() => [document.documentElement.dataset.style ?? '', document.documentElement.dataset.theme ?? '']);
  let [st, th] = await attrs();
  if (st !== 'classic' || th !== 'dark') throw new Error(`應為 classic/dark，實際 ${st}/${th}`);
  await page.reload();
  await page.getByRole('radio', { name: '經典藍', checked: true }).waitFor();
  [st, th] = await attrs();
  if (st !== 'classic' || th !== 'dark') throw new Error('重新整理後沒有保留');
  await shot('style-classic-dark');
  await page.getByRole('radio', { name: '暖橘' }).click();
  await page.getByRole('radio', { name: '淺色' }).click();
  await shot('style-mint');
  await page.getByRole('radio', { name: '墨綠' }).click();
  await page.getByRole('radio', { name: '跟隨系統' }).click();
  [st, th] = await attrs();
  if (st !== '' || th !== '') throw new Error(`應回到預設，實際 ${st}/${th}`);
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('全域＋快速新增：任何分頁都能記加油、記一筆', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '快速新增' }).click();
  const sheet = page.getByRole('dialog', { name: '快速新增' });
  await sheet.waitFor();
  await shot('quick-add');
  await sheet.getByRole('radio', { name: '福斯' }).click();
  await sheet.getByRole('button', { name: '加油', exact: true }).click();
  await expectText('記加油');
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '快速新增' }).click();
  await page.getByRole('dialog', { name: '快速新增' }).getByRole('button', { name: '記一筆', exact: true }).click();
  await page.getByPlaceholder('例如：早餐店、紅包').waitFor();
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '快速新增' }).click();
  await page.getByRole('dialog', { name: '快速新增' }).getByRole('button', { name: '取消' }).click();
  if (await page.getByRole('dialog', { name: '快速新增' }).count()) throw new Error('沒有關閉');
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await expectText('外觀');
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('設定頁右上角齒輪再點一次回到原本分頁', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '設定', exact: true }).click();
  await expectText('外觀');
  await page.getByRole('button', { name: '關閉設定' }).click();
  await page.getByRole('button', { name: '記一筆', exact: true }).waitFor();
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('刪除車輛需確認', async () => {
  await page.getByRole('tab', { name: /勁戰/ }).click();
  await page.locator('.odo').click();
  await page.getByRole('button', { name: '刪除這台車' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '刪除' }).click();
  await toast('已刪除車輛');
  const n = await page.getByRole('tab', { name: /勁戰/ }).count();
  if (n) throw new Error('車輛未刪除');
});

await check('Claude 辨識傳統發票照片、判斷分類（模擬 claude.ai 環境）', async () => {
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW' });
  await ctx2.addInitScript(() => {
    const fn = async () => ({ text: '' });
    fn.limits = async () => ({ images: { maxCount: 4 } });
    fn.json = async (_input, opts) =>
      opts && opts.images
        ? { kind: '傳統發票', merchant: '鑫源汽車', date: '2026-11-20', amount: 3800, invoiceNo: 'XY00001234', buyerTaxId: '', items: [{ name: '機油', subtotal: 2100 }, { name: '機油芯', subtotal: 500 }], category: '車輛-保養' }
        : { category: '餐飲' };
    window.claude = { use: async (n) => (n === 'sample' ? fn : null) };
  });
  const p2 = await ctx2.newPage();
  p2.setDefaultTimeout(5000);
  p2.on('pageerror', (e) => errors.push('pageerror(ai): ' + e.message));
  await p2.goto(BASE);
  await p2.getByRole('button', { name: '發票', exact: true }).click();
  await p2.getByRole('button', { name: '記一筆', exact: true }).click();
  await p2.getByText('傳統發票、收據由 Claude 辨識').waitFor();
  const img = path.join(out, 'receipt-plain.png');
  await makeImage(ctx2, img, '<div id="shot" style="padding:40px;font:24px sans-serif;width:300px">統一發票（三聯式）<br>鑫源汽車<br>機油 2100<br>機油芯 500<br>合計 3800</div>');
  await p2.getByLabel('選擇發票照片').setInputFiles(img);
  await p2.locator('.toast', { hasText: '已辨識' }).waitFor();
  const amt = await p2.getByLabel('金額', { exact: true }).inputValue();
  if (amt !== '3800') throw new Error('金額應為 3800，實際 ' + amt);
  await p2.getByText('XY00001234').waitFor();
  await p2.screenshot({ path: path.join(out, 'scan-ai.png'), fullPage: true });
  await p2.locator('.save-bar button').click();
  await p2.locator('.toast', { hasText: '分類：車輛-保養' }).waitFor();
  // 規則判斷不出來的店家交給 Claude
  await p2.getByRole('button', { name: '記一筆', exact: true }).click();
  await p2.getByLabel('金額', { exact: true }).fill('80');
  await p2.getByPlaceholder('例如：早餐店、紅包').fill('王小姐');
  await p2.locator('.save-bar button').click();
  await p2.locator('.toast', { hasText: '分類：餐飲' }).waitFor();
  await ctx2.close();
});

await check('即時掃描：相機對準電子發票 QR 就自動讀取（模擬相機）', async () => {
  const l = await QRCode.toDataURL(qrLeft('DD12345678', 49, '00000000', '11111111', '一配焙煎小麥鹽可頌:1:35:義美無加糖高鈣豆奶:1:30'), { margin: 2, width: 300 });
  const r = await QRCode.toDataURL('**鮮食促:1:-16', { margin: 2, width: 300 });
  const ctx3 = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW' });
  await ctx3.addInitScript(([lsrc, rsrc]) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 720;
      const g = c.getContext('2d');
      const a = new Image();
      const b = new Image();
      a.src = lsrc;
      b.src = rsrc;
      const paint = () => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 1280, 720);
        if (a.complete) g.drawImage(a, 260, 200, 300, 300);
        if (b.complete) g.drawImage(b, 720, 200, 300, 300);
        requestAnimationFrame(paint);
      };
      paint();
      return c.captureStream(15);
    };
  }, [l, r]);
  const p3 = await ctx3.newPage();
  p3.setDefaultTimeout(6000);
  p3.on('pageerror', (e) => errors.push('pageerror(cam): ' + e.message));
  await p3.goto(BASE);
  await p3.getByRole('button', { name: '發票', exact: true }).click();
  await p3.getByRole('button', { name: '掃發票', exact: true }).click();
  await p3.getByRole('dialog', { name: '掃描發票 QR Code' }).waitFor();
  await p3.locator('.toast', { hasText: '已讀取電子發票' }).waitFor({ timeout: 8000 });
  const amt = await p3.getByLabel('金額', { exact: true }).inputValue();
  if (amt !== '49') throw new Error('金額應為 49，實際 ' + amt);
  await p3.getByText('鮮食促').waitFor();
  await p3.getByText('DD12345678').waitFor();
  if (await p3.getByRole('dialog', { name: '掃描發票 QR Code' }).count()) throw new Error('掃描畫面沒有關閉');
  await p3.getByPlaceholder('例如：早餐店、紅包').fill('全家');
  await p3.screenshot({ path: path.join(out, 'scan-live.png'), fullPage: true });
  await p3.locator('.save-bar button').click();
  await p3.locator('.toast', { hasText: '分類：日用' }).waitFor();
  await ctx3.close();
});

await check('沒有相機時提示改用拍照', async () => {
  await page.getByRole('button', { name: '發票', exact: true }).click();
  await page.getByRole('button', { name: '掃發票', exact: true }).click();
  await page.locator('.toast', { hasText: '拍照' }).waitFor({ timeout: 8000 });
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '汽機車', exact: true }).click();
});

await check('記加油自動帶入中油當週牌價', async () => {
  const ctx4 = await browser.newContext({ ...devices['iPhone 13'], locale: 'zh-TW' });
  const t = new Date();
  const monday = new Date(t.getTime() - ((t.getDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  await ctx4.route('**/fuel-prices.json', (r) =>
    r.fulfill({ json: { source: '台灣中油', history: [{ effective: monday, prices: { '92': 31.2, '95': 32.7, '98': 34.7, diesel: 29.9 } }, { effective: new Date(Date.parse(monday) + 7 * 86400000).toISOString().slice(0, 10), prices: { '92': 31.4, '95': 32.9, '98': 34.9, diesel: 29.9 } }] } }),
  );
  const p4 = await ctx4.newPage();
  p4.setDefaultTimeout(5000);
  await p4.goto(BASE);
  await p4.getByRole('button', { name: '＋ 新增車輛' }).click();
  await p4.getByPlaceholder('例如：福斯、小白、機車').fill('福斯');
  await p4.getByRole('radio', { name: '98' }).click();
  await p4.getByRole('radio', { name: '中油自助' }).click();
  await p4.locator('.save-bar button').click();
  await p4.getByRole('button', { name: '加油', exact: true }).click();
  await p4.getByText(/33\.9 元\/L · 中油自助 98 牌價.*下週漲 0\.2/).waitFor();
  await p4.getByLabel('金額', { exact: true }).fill('1000');
  await p4.locator('.calc-row strong', { hasText: '29.499 公升' }).waitFor();
  await p4.getByRole('button', { name: '改公升／單價' }).click();
  await p4.getByText('中油自助 98 33.9 元').waitFor();
  await p4.getByText('牌價 34.7').waitFor();
  const l = await p4.getByLabel('公升', { exact: true }).inputValue();
  if (l !== '29.499') throw new Error('公升應為 29.499，實際 ' + l);
  await p4.getByLabel('單價', { exact: true }).fill('33');
  await p4.getByRole('button', { name: '套用牌價' }).click();
  await p4.waitForFunction(() => document.querySelector('input[aria-label="單價"]')?.value === '33.9');
  // 改回「只填金額」
  await p4.getByRole('button', { name: '只填金額就好' }).click();
  if (await p4.getByLabel('公升', { exact: true }).count()) throw new Error('應收起公升欄位');
  await ctx4.close();
});

await check('深色模式畫面', async () => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await shot('dark');
  await page.emulateMedia({ colorScheme: 'light' });
});

await check('沒有 JavaScript 錯誤', async () => {
  if (errors.length) throw new Error(errors.join(' | '));
});

await browser.close();
server?.kill();
console.log(results.join('\n'));
const failed = results.filter((r) => r.startsWith('❌')).length;
console.log(`\n${results.length - failed}/${results.length} 通過`);
process.exit(failed ? 1 : 0);
