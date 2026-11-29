import { computeSegments, monthlyEconomy, summarize } from '../src/domain/fuel';
import type { FuelLog } from '../src/db/types';

const log = (date: string, odometer: number, liters: number, isFull = true, price = 30): FuelLog => ({
  id: date + odometer, vehicleId: 'v', date, odometer, liters, pricePerLiter: price, total: Math.round(liters * price), isFull,
});

describe('滿油法油耗', () => {
  it('第一次加滿無法計算', () => {
    expect(computeSegments([log('2026-01-01', 1000, 40)])).toEqual([]);
  });
  it('兩次加滿：里程差 ÷ 第二次公升', () => {
    const s = computeSegments([log('2026-01-01', 1000, 40), log('2026-01-10', 1500, 50)]);
    expect(s).toHaveLength(1);
    expect(s[0].distance).toBe(500);
    expect(s[0].kmPerL).toBe(10);
    expect(s[0].cost).toBe(1500);
    expect(s[0].costPerKm).toBe(3);
  });
  it('中間未加滿要累計到下一次加滿', () => {
    const s = computeSegments([
      log('2026-01-01', 1000, 40),
      log('2026-01-05', 1200, 10, false),
      log('2026-01-10', 1600, 30),
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].liters).toBe(40);
    expect(s[0].kmPerL).toBe(15);
  });
  it('輸入順序打亂仍依里程排序', () => {
    const s = computeSegments([log('2026-01-10', 1500, 50), log('2026-01-01', 1000, 40)]);
    expect(s[0].kmPerL).toBe(10);
  });
  it('第一次未加滿的紀錄不影響', () => {
    const s = computeSegments([log('2025-12-25', 800, 5, false), log('2026-01-01', 1000, 40), log('2026-01-10', 1500, 50)]);
    expect(s[0].kmPerL).toBe(10);
  });
  it('每月最佳/最差/平均', () => {
    const logs = [log('2026-01-01', 1000, 40), log('2026-01-10', 1500, 50), log('2026-01-20', 2100, 40), log('2026-02-05', 2400, 30)];
    const m = monthlyEconomy(computeSegments(logs), '2026');
    expect(m[0]).toEqual({ month: '2026-01', best: 15, worst: 10, avg: 12.22 });
    expect(m[1].month).toBe('2026-02');
  });
  it('月摘要：加油量與用油量分開', () => {
    const logs = [log('2026-01-01', 1000, 40), log('2026-01-10', 1500, 50), log('2026-02-01', 2000, 25)];
    const s = summarize(logs, '2026-02');
    expect(s.monthFilledLiters).toBe(25);
    expect(s.monthDistance).toBe(500);
    expect(s.last?.kmPerL).toBe(20);
    expect(s.overallAvg).toBe(13.33);
    expect(s.monthUsedLiters).toBeCloseTo(37.51, 1);
    expect(s.totalFilledLiters).toBe(115);
  });
});

describe('上次忘記記錄', () => {
  it('勾選的那筆不算油耗，從它重新開始', () => {
    const logs = [log('2026-01-01', 1000, 40), { ...log('2026-01-10', 1800, 30), missedPrevious: true }, log('2026-01-20', 2300, 50)];
    const s = computeSegments(logs);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ startOdometer: 1800, endOdometer: 2300, kmPerL: 10 });
  });
});
