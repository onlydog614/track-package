import { readFileSync } from 'node:fs';
import * as repo from '../src/db/repo';
import { parseInvoiceCsv } from '../src/domain/invoiceCsv';

let n = 0;
beforeEach(() => { repo.useDatabase('test-' + n++); });

describe('repository', () => {
  it('新增多台車輛並計算目前里程', async () => {
    const car = await repo.saveVehicle({ name: '小白', type: 'car', fuelType: '95', manualOdometer: 78000 });
    await repo.saveVehicle({ name: '機車', type: 'scooter', fuelType: '92' });
    expect(await repo.listVehicles()).toHaveLength(2);
    await repo.saveFuel({ vehicleId: car.id, date: '2026-11-01', odometer: 78563, liters: 40, pricePerLiter: 30, total: 1200, isFull: true });
    expect(await repo.currentOdometer(car)).toBe(78563);
  });
  it('刪除車輛會一併刪除紀錄', async () => {
    const car = await repo.saveVehicle({ name: 'A', type: 'car', fuelType: '95' });
    await repo.saveFuel({ vehicleId: car.id, date: '2026-11-01', odometer: 1, liters: 1, pricePerLiter: 1, total: 1, isFull: true });
    await repo.saveService({ vehicleId: car.id, date: '2026-11-01', odometer: 1, total: 1, items: [], photos: [] });
    await repo.deleteVehicle(car.id);
    expect(await repo.listFuel(car.id)).toHaveLength(0);
    expect(await repo.listServices(car.id)).toHaveLength(0);
  });
  it('品項歷史價格', async () => {
    const car = await repo.saveVehicle({ name: 'A', type: 'car', fuelType: '95' });
    await repo.saveService({ vehicleId: car.id, date: '2026-02-13', odometer: 65704, shop: 'A廠', total: 2000, items: [{ name: '機油', kind: 'fluid', price: 2000 }], photos: [] });
    await repo.saveService({ vehicleId: car.id, date: '2026-08-11', odometer: 72979, shop: '鑫源', total: 2100, items: [{ name: '機油', kind: 'fluid', spec: '5W-30', price: 2100 }], photos: [] });
    const h = await repo.itemPriceHistory('機油');
    expect(h.map((x) => x.price)).toEqual([2100, 2000]);
    expect(await repo.knownItemNames()).toEqual(['機油']);
  });
  it('匯入發票去重、保留使用者分類', async () => {
    const text = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url), 'utf8');
    const { invoices } = parseInvoiceCsv(text);
    expect(await repo.importInvoices(invoices)).toEqual({ added: 6, updated: 0, skipped: 0 });
    const changed = await repo.setMerchantCategory('全家', '餐飲');
    expect(changed).toBe(1);
    expect(await repo.importInvoices(invoices)).toEqual({ added: 0, updated: 0, skipped: 6 });
    const sep = await repo.listExpenses('2026-09');
    expect(sep).toHaveLength(3);
    expect(sep.find((e) => e.merchant.includes('全家'))!.category).toBe('餐飲');
    expect(await repo.expenseMonths()).toEqual(['2026-10', '2026-09']);
  });
  it('新匯入的發票套用店家規則', async () => {
    await repo.setMerchantCategory('全家', '餐飲');
    const text = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url), 'utf8');
    await repo.importInvoices(parseInvoiceCsv(text).invoices);
    const all = await repo.listExpenses();
    expect(all.find((e) => e.merchant.includes('全家'))!.category).toBe('餐飲');
  });
  it('備份匯出再匯入', async () => {
    await repo.saveVehicle({ name: 'A', type: 'car', fuelType: '95' });
    await repo.saveExpense({ date: '2026-11-01', amount: 100, merchant: '早餐店', status: '開立', items: [], category: '餐飲', source: 'manual' });
    const b = await repo.exportAll();
    await repo.clearAll();
    expect(await repo.listVehicles()).toHaveLength(0);
    await repo.importAll(JSON.parse(JSON.stringify(b)));
    expect(await repo.listVehicles()).toHaveLength(1);
    expect(await repo.listExpenses()).toHaveLength(1);
    await expect(repo.importAll({} as never)).rejects.toThrow();
  });
});

describe('修正後行為', () => {
  it('改分類只套用同店家原本同分類的發票', async () => {
    const text = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url), 'utf8');
    await repo.importInvoices(parseInvoiceCsv(text).invoices);
    const n = await repo.setMerchantCategory('台灣中油', '日用', '餐飲');
    expect(n).toBe(1);
    const all = await repo.listExpenses();
    expect(all.find((e) => e.invoiceNo === 'AA00000002')!.category).toBe('交通-加油儲值');
    expect(all.find((e) => e.invoiceNo === 'AA00000003')!.category).toBe('日用');
  });
  it('備份驗證', () => {
    expect(repo.validateBackup({ foo: 1 })).toMatch('不是');
    expect(repo.validateBackup({ app: 'track-package' })).toMatch('不完整');
  });
  it('找出最大里程紀錄', async () => {
    const car = await repo.saveVehicle({ name: 'A', type: 'car', fuelType: '95' });
    await repo.saveFuel({ vehicleId: car.id, date: '2026-11-01', odometer: 785630, liters: 1, pricePerLiter: 1, total: 1, isFull: true });
    expect(await repo.maxRecordOdometer(car.id)).toMatchObject({ odometer: 785630, kind: '加油' });
  });
});

describe('報帳', () => {
  it('標記報帳後不計入，重新匯入仍保留', async () => {
    const { isCounted } = await import('../src/domain/invoiceCsv');
    const text = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url), 'utf8');
    const inv = parseInvoiceCsv(text).invoices;
    await repo.importInvoices(inv);
    const e = (await repo.listExpenses()).find((x) => x.invoiceNo === 'AA00000004')!;
    await repo.saveExpense({ ...e, reimbursed: true });
    await repo.importInvoices(inv);
    const again = (await repo.listExpenses()).find((x) => x.invoiceNo === 'AA00000004')!;
    expect(again.reimbursed).toBe(true);
    expect(isCounted(again)).toBe(false);
  });
});

describe('可能是報帳的發票', () => {
  it('只在財政部檔、不在發票存摺檔的發票列為候選；可確認或排除', async () => {
    const text = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url), 'utf8');
    const mof = parseInvoiceCsv(text).invoices;
    await repo.importInvoices(mof, 'mof');
    // 沒有發票存摺檔時不提示
    expect(repo.reimbursementCandidates(await repo.listExpenses('2026-10'))).toHaveLength(0);
    // 發票存摺檔只有 10/10 停車那張
    await repo.importInvoices(mof.filter((i) => i.invoiceNo === 'AA00000005'), 'items');
    const c = repo.reimbursementCandidates(await repo.listExpenses('2026-10'));
    expect(c.map((e) => e.invoiceNo)).toEqual(['AA00000004']); // 作廢的 AA00000006 不列
    await repo.setReimbursed(c[0].id, true);
    expect(repo.reimbursementCandidates(await repo.listExpenses('2026-10'))).toHaveLength(0);
    expect((await repo.listExpenses('2026-10')).find((e) => e.invoiceNo === 'AA00000004')!.reimbursed).toBe(true);
  });
});

describe('匯入加油', () => {
  it('同日同里程不重複', async () => {
    const car = await repo.saveVehicle({ name: 'A', type: 'car', fuelType: '95' });
    const row = { date: '2026-11-18', odometer: 78563, liters: 36.208, total: 1184, pricePerLiter: 32.7, isFull: true };
    expect(await repo.importFuel(car.id, [row, { ...row, odometer: 78055, date: '2026-11-13' }])).toEqual({ added: 2, skipped: 0 });
    expect(await repo.importFuel(car.id, [row])).toEqual({ added: 0, skipped: 1 });
  });
});
