import { readFileSync } from 'node:fs';
import { decodeCsv, parseInvoiceCsv, isCounted } from '../src/domain/invoiceCsv';
import { categorize, shortMerchant } from '../src/domain/categorize';

const buf = readFileSync(new URL('./fixtures/sample-invoices.csv', import.meta.url));
const text = decodeCsv(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

describe('財政部消費明細 CSV', () => {
  const { invoices, skippedLines } = parseInvoiceCsv(text);
  it('解析表頭與明細', () => {
    expect(invoices).toHaveLength(6);
    expect(skippedLines).toBe(2);
    const a = invoices[0];
    expect(a).toMatchObject({ date: '2026-09-01', invoiceNo: 'AA00000001', amount: 77, carrier: '手機條碼', status: '開立' });
    expect(a.items).toHaveLength(4);
    expect(a.items[3].subtotal).toBe(-21);
  });
  it('自動分類：依品項優先', () => {
    const cat = (no: string) => {
      const i = invoices.find((x) => x.invoiceNo === no)!;
      return categorize(i.merchant, i.items);
    };
    expect(cat('AA00000001')).toBe('日用');
    expect(cat('AA00000002')).toBe('交通-加油儲值');
    expect(cat('AA00000003')).toBe('餐飲');
    expect(cat('AA00000004')).toBe('交通-加油');
    expect(cat('AA00000005')).toBe('交通-停車');
    expect(cat('AA00000006')).toBe('購物');
  });
  it('使用者規則優先', () => {
    expect(categorize('全家便利商店', [], [{ id: '1', keyword: '全家', category: '餐飲' }])).toBe('餐飲');
  });
  it('作廢不計', () => {
    expect(isCounted({ status: '作廢' })).toBe(false);
    expect(isCounted({ status: '開立' })).toBe(true);
  });
  it('Big5 編碼也能讀', () => {
    // 「全家」的 Big5 編碼
    const big5 = new Uint8Array([0xa5, 0xfe, 0xae, 0x61]);
    expect(decodeCsv(big5.buffer)).toBe('全家');
  });
  it('店名簡化', () => {
    expect(shortMerchant('全家便利商店股份有限公司台南市第二一七分公司')).toBe('全家便利商店');
    expect(shortMerchant('新加坡商蝦皮娛樂電商有限公司台灣分公司')).toBe('蝦皮娛樂電商');
    expect(shortMerchant('Anthropic PBC')).toBe('Anthropic PBC');
  });
});

describe('日期格式與數字輸入', () => {
  it('多種日期格式', async () => {
    const { toDate } = await import('../src/domain/invoiceCsv');
    expect(toDate('20261109')).toBe('2026-11-09');
    expect(toDate('2026/11/9')).toBe('2026-11-09');
    expect(toDate('115/11/09')).toBe('2026-11-09');
    expect(toDate('1151109')).toBe('2026-11-09');
    expect(toDate('abc')).toBe('');
    expect(toDate('2026/13/01')).toBe('');
  });
  it('無法辨識日期的發票略過並計數', () => {
    const r = parseInvoiceCsv('M|手機條碼|/A|xx|1|店|ZZ1|10|開立|\nM|手機條碼|/A|2026/11/09|1|店|ZZ2|10|開立|');
    expect(r.invoices.map((i) => i.invoiceNo)).toEqual(['ZZ2']);
    expect(r.badDates).toBe(1);
  });
  it('品項規則優先於店家規則（儲值不會被改成日用）', () => {
    expect(categorize('台灣中油', [{ name: '油品等(加值)', subtotal: 2857 }], [{ id: '1', keyword: '中油', category: '日用' }])).toBe('交通-加油儲值');
  });
});

describe('一行一品項格式（發票存摺匯出）', () => {
  const t = readFileSync(new URL('./fixtures/sample-invoices-items.csv', import.meta.url), 'utf8');
  const { invoices, badDates } = parseInvoiceCsv(t);
  it('依發票號碼合併品項，總計取第一行', () => {
    expect(badDates).toBe(0);
    expect(invoices).toHaveLength(4);
    const a = invoices.find((i) => i.invoiceNo === 'BB00000001')!;
    expect(a).toMatchObject({ date: '2026-10-01', amount: 35, status: '開立' });
    expect(a.items).toHaveLength(3);
    expect(invoices.find((i) => i.invoiceNo === 'BB00000004')!.amount).toBe(3000);
  });
  it('引號內含逗號的品項', () => {
    expect(invoices.find((i) => i.invoiceNo === 'BB00000003')!.items[0].name).toBe('Q.TEA-微冰,無糖');
  });
  it('分類', () => {
    const cat = (no: string) => { const i = invoices.find((x) => x.invoiceNo === no)!; return categorize(i.merchant, i.items); };
    expect(cat('BB00000002')).toBe('交通-加油');
    expect(cat('BB00000004')).toBe('交通-加油儲值');
  });
});

describe('eTag 通行費', () => {
  it('遠通電收發票分到交通-通行費', () => {
    expect(categorize('遠通電收股份有限公司', [{ name: '通行費', subtotal: 120 }])).toBe('交通-通行費');
    expect(categorize('遠通電收股份有限公司', [])).toBe('交通-通行費');
  });
});
