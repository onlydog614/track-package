import { parseFuelImport, fuelImportWarnings } from '../src/domain/fuelImport';

describe('匯入加油紀錄', () => {
  it('無表頭：日期,里程,公升,金額', () => {
    const r = parseFuelImport('2026/11/18,78563,36.208,1184\n2026/11/13,78055,29.205,955');
    expect(r.errors).toEqual([]);
    expect(r.rows[0]).toMatchObject({ date: '2026-11-18', odometer: 78563, liters: 36.208, total: 1184, pricePerLiter: 32.7, isFull: true });
  });
  it('有表頭、未加滿、單價推公升', () => {
    const r = parseFuelImport('日期,里程,金額,單價,加滿\n115/10/9,76500,988,32.7,否');
    expect(r.rows[0]).toMatchObject({ date: '2026-10-09', liters: 30.214, isFull: false });
  });
  it('錯誤列', () => {
    const r = parseFuelImport('abc,1,2,3\n2026/1/1,,2,3');
    expect(r.errors.map((e) => e.reason)).toEqual(['日期看不懂', '沒有里程']);
  });
  it('警告：里程倒退、單價差太多', () => {
    const r = parseFuelImport('2026/11/1,1000,10,300\n2026/11/2,900,10,500');
    const w = fuelImportWarnings(r.rows, () => 32.7);
    expect(w.get(2)).toMatch('里程比');
    expect(w.get(2)).toMatch('差很多');
  });
});
