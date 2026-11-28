import { parseEinvoiceQr, decodeQrBytes } from '../src/domain/einvoiceQr';

// 依規格組出的虛構 QR 內容：AB12345678、民國 115/10/23、隨機碼 1234、未稅 828、含稅 869
const left =
  'AB12345678' + '1151023' + '1234' + (828).toString(16).padStart(8, '0') + (869).toString(16).padStart(8, '0') +
  '00000000' + '12345678' + 'A'.repeat(24) + ':**********:2:2:1:九五無鉛汽油:26.58:32.7:COUPON券折抵:1:0';

describe('電子發票 QR', () => {
  it('解析固定欄位與品項', () => {
    const q = parseEinvoiceQr(left)!;
    expect(q).toMatchObject({ invoiceNo: 'AB12345678', date: '2026-10-23', totalAmount: 869, salesAmount: 828, buyerId: '', sellerId: '12345678' });
    expect(q.items[0]).toMatchObject({ name: '九五無鉛汽油', qty: 26.58, price: 32.7, subtotal: 869 });
    expect(q.items).toHaveLength(2);
  });
  it('有買方統編', () => {
    const withBuyer = left.slice(0, 37) + '87654321' + left.slice(45);
    expect(parseEinvoiceQr(withBuyer)!.buyerId).toBe('87654321');
  });
  it('右邊 QR 接續品項', () => {
    const q = parseEinvoiceQr(left, '**鮮奶:1:35')!;
    expect(q.items.map((i) => i.name)).toContain('鮮奶');
  });
  it('不是發票 QR', () => {
    expect(parseEinvoiceQr('https://example.com')).toBeNull();
  });
  it('UTF-8 位元組', () => {
    expect(decodeQrBytes(new TextEncoder().encode(left))).toBe(left);
  });
});
