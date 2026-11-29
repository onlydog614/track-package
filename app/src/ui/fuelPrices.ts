import type { FuelPriceWeek } from '../domain/fuelPrices';
import { webUrl } from './platform';

const KEY = 'tp.fuelPrices';

/** 讀網站上的 fuel-prices.json（GitHub Actions 每週更新）；失敗時用上次存在手機裡的 */
export async function loadFuelPrices(): Promise<FuelPriceWeek[]> {
  try {
    const r = await fetch(webUrl('./fuel-prices.json'), { cache: 'no-cache' });
    if (r.ok) {
      const j = await r.json();
      if (Array.isArray(j.history)) {
        try {
          localStorage.setItem(KEY, JSON.stringify(j.history));
        } catch {
          /* 忽略 */
        }
        return j.history;
      }
    }
  } catch {
    /* 離線或內嵌預覽無法讀取 */
  }
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}
