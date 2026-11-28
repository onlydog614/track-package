import type { FuelType } from '../db/types';

export interface FuelPriceWeek {
  effective: string; // YYYY-MM-DD，牌價生效日（週一）
  prices: Partial<Record<'92' | '95' | '98' | 'diesel', number>>;
}

/** 取某天、某油品的中油牌價（生效日 <= 該天的最新一週）；查不到回傳 null */
export function priceFor(history: FuelPriceWeek[], fuel: FuelType, date: string): { price: number; effective: string } | null {
  if (fuel === 'ev') return null;
  const weeks = [...history].filter((w) => w.effective <= date && w.prices[fuel]).sort((a, b) => b.effective.localeCompare(a.effective));
  const w = weeks[0];
  return w ? { price: w.prices[fuel]!, effective: w.effective } : null;
}
