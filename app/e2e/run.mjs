// 端對端測試：以 iPhone 尺寸操作實際建置版本，涵蓋主要流程
// 用法：npm run build && npm run e2e   （可用 BASE_URL 指定網址）
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'out');
mkdirSync(out, { recursive: true });
const fixture = path.join(here, '..', 'test', 'fixtures', 'sample-invoices.csv');
const fixtureItems = path.join(here, '..', 'test', 'fixtures', 'sample-invoices-items.csv');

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
  // 只填公升（無單價、無金額）要擋下，不能存成 NaN
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('1000');
  await page.getByLabel('公升', { exact: true }).fill('5');
  await save();
  await toast('請再填金額或單價');
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('tab', { name: /福斯/ }).click();
  await expectText('72,000');
});

await check('記加油：金額＋單價自動算公升', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('72500');
  await page.getByLabel('單價', { exact: true }).fill('30');
  await page.getByLabel('金額', { exact: true }).fill('1200');
  const liters = await page.getByLabel('公升', { exact: true }).inputValue();
  if (liters !== '40') throw new Error('公升應為 40，實際 ' + liters);
  await page.getByRole('radio', { name: '中油Pay' }).click();
  await shot('fuel-form');
  await save();
  await toast('下次加滿後就能算油耗');
});

await check('第二次加滿算出油耗', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="單價"]')?.value === '30', null, { timeout: 4000 }).catch(() => {
    throw new Error('單價應帶入上次 30');
  });
  await expectText('上次 72,500');
  await page.getByLabel('里程', { exact: true }).fill('73000');
  await page.getByLabel('公升', { exact: true }).fill('35');
  const total = await page.getByLabel('金額', { exact: true }).inputValue();
  if (total !== '1050') throw new Error('金額應為 1050，實際 ' + total);
  await save();
  await toast('本次油耗 14.29 km/L');
});

await check('未加滿 + 再加滿，累計計算', async () => {
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('73200');
  await page.getByLabel('公升', { exact: true }).fill('10');
  await page.getByRole('switch').click();
  await save();
  await toast('未加滿');
  await page.getByRole('button', { name: '加油', exact: true }).click();
  await page.getByLabel('里程', { exact: true }).fill('73500');
  await page.getByLabel('公升', { exact: true }).fill('30');
  await save();
  await toast('本次油耗 12.5 km/L');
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
  await page.getByRole('button', { name: '＋ 手動記一筆' }).click();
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
  await page.getByRole('button', { name: '⬆ 匯出備份' }).click();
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
  await page.getByRole('button', { name: '＋ 手動記一筆' }).click();
  await page.getByLabel('金額', { exact: true }).fill('55');
  await page.getByPlaceholder('例如：早餐店、紅包').fill('豆漿店');
  await save();
  await expectText('豆漿店');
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
