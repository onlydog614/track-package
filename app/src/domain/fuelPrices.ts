import type { FuelType } from '../db/types';

export interface FuelPriceWeek {
  effective: string; // YYYY-MM-DD，牌價生效日（週一）
  prices: Partial<Record<'92' | '95' | '98' | 'diesel', number>>;
}

/**
 * 中油自助加油每公升折扣。中油 open data 只有牌價，沒有自助價；
 * 依 2026/11 愛車99 顯示的價格推算：汽油 -0.8、柴油 -1.2（若中油調整折扣，改這裡）。
 */
export const SELF_SERVICE_DISCOUNT = { gasoline: 0.8, diesel: 1.2 };

const round1 = (n: number) => Math.round(n * 10) / 10;

export interface PriceInfo {
  price: number;
  listPrice: number;
  effective: string;
  selfService: boolean;
}

/** 取某天、某油品的中油價格（生效日 <= 該天的最新一週）；selfService 時扣自助折扣；查不到回傳 null */
export function priceFor(history: FuelPriceWeek[], fuel: FuelType, date: string, selfService = false): PriceInfo | null {
  if (fuel === 'ev') return null;
  const w = [...history]
    .filter((x) => x.effective <= date && x.prices[fuel])
    .sort((a, b) => b.effective.localeCompare(a.effective))[0];
  if (!w) return null;
  const listPrice = w.prices[fuel]!;
  const d = selfService ? (fuel === 'diesel' ? SELF_SERVICE_DISCOUNT.diesel : SELF_SERVICE_DISCOUNT.gasoline) : 0;
  return { price: round1(listPrice - d), listPrice, effective: w.effective, selfService };
}

/** 下週牌價（中油週日中午公告、週一生效）：若已公告且晚於 date，回傳與本週的差額 */
export function nextWeekChange(history: FuelPriceWeek[], fuel: FuelType, date: string): { effective: string; diff: number; price: number } | null {
  if (fuel === 'ev') return null;
  const cur = priceFor(history, fuel, date);
  const next = [...history].filter((x) => x.effective > date && x.prices[fuel]).sort((a, b) => a.effective.localeCompare(b.effective))[0];
  if (!cur || !next) return null;
  return { effective: next.effective, price: next.prices[fuel]!, diff: round1(next.prices[fuel]! - cur.listPrice) };
}

/** 合併多份牌價（同一週以後面的為準），依日期排序 */
export function mergePriceHistory(...lists: (FuelPriceWeek[] | undefined | null)[]): FuelPriceWeek[] {
  const byDate = new Map<string, FuelPriceWeek['prices']>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const w of list) {
      if (!w?.effective || !w.prices) continue;
      byDate.set(w.effective, { ...(byDate.get(w.effective) ?? {}), ...w.prices });
    }
  }
  return [...byDate.entries()].map(([effective, prices]) => ({ effective, prices })).sort((a, b) => a.effective.localeCompare(b.effective));
}
