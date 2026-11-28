import { priceFor } from '../src/domain/fuelPrices';
const h = [
  { effective: '2026-11-16', prices: { '95': 32.5, '92': 31.0 } },
  { effective: '2026-11-23', prices: { '95': 32.7, '92': 31.2, diesel: 29.9 } },
  { effective: '2026-11-30', prices: { '95': 33.0 } },
];
describe('中油牌價', () => {
  it('依日期取當週牌價', () => {
    expect(priceFor(h, '95', '2026-11-28')).toEqual({ price: 32.7, effective: '2026-11-23' });
    expect(priceFor(h, '95', '2026-11-30')).toEqual({ price: 33.0, effective: '2026-11-30' });
    expect(priceFor(h, '95', '2026-11-20')).toEqual({ price: 32.5, effective: '2026-11-16' });
  });
  it('查不到或電動車', () => {
    expect(priceFor(h, '95', '2026-01-01')).toBeNull();
    expect(priceFor(h, 'ev', '2026-11-28')).toBeNull();
    expect(priceFor(h, '98', '2026-11-28')).toBeNull();
  });
});
