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
