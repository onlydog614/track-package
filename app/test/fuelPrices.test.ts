import { priceFor } from '../src/domain/fuelPrices';
const h = [
  { effective: '2026-11-16', prices: { '95': 32.5, '92': 31.0 } },
  { effective: '2026-11-23', prices: { '95': 32.7, '92': 31.2, diesel: 29.9 } },
  { effective: '2026-11-30', prices: { '95': 33.0 } },
];
describe('中油牌價', () => {
  it('依日期取當週牌價', () => {
    expect(priceFor(h, '95', '2026-11-28')).toMatchObject({ price: 32.7, effective: '2026-11-23' });
    expect(priceFor(h, '95', '2026-11-30')).toMatchObject({ price: 33.0, effective: '2026-11-30' });
    expect(priceFor(h, '95', '2026-11-20')).toMatchObject({ price: 32.5, effective: '2026-11-16' });
  });
  it('查不到或電動車', () => {
    expect(priceFor(h, '95', '2026-01-01')).toBeNull();
    expect(priceFor(h, 'ev', '2026-11-28')).toBeNull();
    expect(priceFor(h, '98', '2026-11-28')).toBeNull();
  });
});

import { nextWeekChange } from '../src/domain/fuelPrices';
describe('中油自助與下週牌價', () => {
  it('自助價扣折扣', () => {
    expect(priceFor(h, '95', '2026-11-28', true)).toMatchObject({ price: 31.9, listPrice: 32.7, selfService: true });
    expect(priceFor(h, 'diesel', '2026-11-28', true)!.price).toBe(28.7);
  });
  it('下週調整', () => {
    expect(nextWeekChange(h, '95', '2026-11-28')).toEqual({ effective: '2026-11-30', price: 33.0, diff: 0.3 });
    expect(nextWeekChange(h, '95', '2026-11-30')).toBeNull();
  });
});

import { mergePriceHistory } from '../src/domain/fuelPrices';
import snapshot from '../src/data/fuel-prices-snapshot.json';
describe('牌價合併與快照', () => {
  it('同週以後者為準、依日期排序', () => {
    const m = mergePriceHistory([{ effective: '2026-11-23', prices: { '95': 32.5 } }], [{ effective: '2026-11-16', prices: { '95': 32.1 } }, { effective: '2026-11-23', prices: { '95': 32.7, '92': 31.2 } }]);
    expect(m).toEqual([
      { effective: '2026-11-16', prices: { '95': 32.1 } },
      { effective: '2026-11-23', prices: { '95': 32.7, '92': 31.2 } },
    ]);
  });
  it('程式內快照有最近的 95 牌價', () => {
    const h = (snapshot as { history: { effective: string; prices: Record<string, number> }[] }).history;
    expect(h.length).toBeGreaterThan(50);
    expect(h[h.length - 1].prices['95']).toBeGreaterThan(20);
  });
});
