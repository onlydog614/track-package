import { mergePriceHistory, type FuelPriceWeek } from '../domain/fuelPrices';
import snapshot from '../data/fuel-prices-snapshot.json';
import { webUrl } from './platform';

const KEY = 'tp.fuelPrices';

/** 建置時存進程式的最近兩年牌價：離線、claude.ai 連結內也能用 */
export const SNAPSHOT: FuelPriceWeek[] = (snapshot as { history: FuelPriceWeek[] }).history;

function readCache(): FuelPriceWeek[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

/**
 * 牌價來源（後者優先）：程式內快照 → 手機裡上次存的 → 網站上最新的 fuel-prices.json（GitHub Actions 每週更新）
 */
export async function loadFuelPrices(): Promise<FuelPriceWeek[]> {
  const cached = readCache();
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
        return mergePriceHistory(SNAPSHOT, cached, j.history);
      }
    }
  } catch {
    /* 離線或內嵌預覽無法讀取 */
  }
  return mergePriceHistory(SNAPSHOT, cached);
}
