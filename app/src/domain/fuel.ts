import type { FuelLog } from '../db/types';

/** 兩次「加滿」之間的一段 */
export interface FuelSegment {
  endDate: string;
  startOdometer: number;
  endOdometer: number;
  distance: number;
  liters: number;
  cost: number;
  kmPerL: number;
  costPerKm: number;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function sortLogs(logs: FuelLog[]): FuelLog[] {
  return [...logs].sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date));
}

/**
 * 滿油法：從上一次「加滿」到這一次「加滿」之間，
 * 油耗 = 里程差 ÷（期間所有加油公升，含本次、不含上次）
 * 第一次加滿之前的紀錄無法計算。
 */
export function computeSegments(logs: FuelLog[]): FuelSegment[] {
  const sorted = sortLogs(logs);
  const segments: FuelSegment[] = [];
  let lastFull: FuelLog | null = null;
  let liters = 0;
  let cost = 0;
  for (const log of sorted) {
    // 上次忘記記錄：中間缺資料，不算這一段，從這筆重新開始
    if (log.missedPrevious) {
      lastFull = log.isFull ? log : null;
      liters = 0;
      cost = 0;
      continue;
    }
    if (lastFull) {
      liters += log.liters;
      cost += log.total;
    }
    if (log.isFull) {
      if (lastFull && liters > 0) {
        const distance = log.odometer - lastFull.odometer;
        if (distance > 0) {
          segments.push({
            endDate: log.date,
            startOdometer: lastFull.odometer,
            endOdometer: log.odometer,
            distance,
            liters: round(liters, 3),
            cost: round(cost, 0),
            kmPerL: round(distance / liters),
            costPerKm: round(cost / distance),
          });
        }
      }
      lastFull = log;
      liters = 0;
      cost = 0;
    }
  }
  return segments;
}

export interface MonthEconomy {
  month: string; // YYYY-MM
  best: number;
  worst: number;
  avg: number;
}

export function monthlyEconomy(segments: FuelSegment[], year: string): MonthEconomy[] {
  const out: MonthEconomy[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, '0')}`;
    const segs = segments.filter((s) => s.endDate.startsWith(month));
    if (!segs.length) continue;
    const dist = segs.reduce((a, s) => a + s.distance, 0);
    const lit = segs.reduce((a, s) => a + s.liters, 0);
    out.push({
      month,
      best: Math.max(...segs.map((s) => s.kmPerL)),
      worst: Math.min(...segs.map((s) => s.kmPerL)),
      avg: round(dist / lit),
    });
  }
  return out;
}

export interface FuelSummary {
  overallAvg: number | null; // km/L
  last: FuelSegment | null;
  monthDistance: number;
  monthUsedLiters: number | null; // 實際消耗（用油量）
  monthFilledLiters: number; // 實際加進去（加油量）
  monthCost: number;
  monthCostPerKm: number | null;
  totalFilledLiters: number;
  totalCost: number;
  avgIntervalDays: number | null;
  avgIntervalKm: number | null;
}

export function summarize(logs: FuelLog[], month: string): FuelSummary {
  const sorted = sortLogs(logs);
  const segments = computeSegments(sorted);
  const totalDist = segments.reduce((a, s) => a + s.distance, 0);
  const totalSegLit = segments.reduce((a, s) => a + s.liters, 0);
  const overallAvg = totalSegLit > 0 ? round(totalDist / totalSegLit) : null;
  const monthSegs = segments.filter((s) => s.endDate.startsWith(month));
  const monthDistance = monthSegs.reduce((a, s) => a + s.distance, 0);
  const monthSegCost = monthSegs.reduce((a, s) => a + s.cost, 0);
  const monthLogs = sorted.filter((l) => l.date.startsWith(month));

  let avgIntervalDays: number | null = null;
  let avgIntervalKm: number | null = null;
  if (sorted.length >= 2) {
    const byDate = [...sorted].sort((a, b) => a.date.localeCompare(b.date));
    const days = (Date.parse(byDate[byDate.length - 1].date) - Date.parse(byDate[0].date)) / 86400000;
    avgIntervalDays = round(days / (sorted.length - 1), 1);
    avgIntervalKm = round((sorted[sorted.length - 1].odometer - sorted[0].odometer) / (sorted.length - 1), 0);
  }

  return {
    overallAvg,
    last: segments.length ? segments[segments.length - 1] : null,
    monthDistance,
    monthUsedLiters: overallAvg && monthDistance ? round(monthDistance / overallAvg, 2) : null,
    monthFilledLiters: round(monthLogs.reduce((a, l) => a + l.liters, 0), 3),
    monthCost: round(monthLogs.reduce((a, l) => a + l.total, 0), 0),
    monthCostPerKm: monthDistance ? round(monthSegCost / monthDistance) : null,
    totalFilledLiters: round(sorted.reduce((a, l) => a + l.liters, 0), 3),
    totalCost: round(sorted.reduce((a, l) => a + l.total, 0), 0),
    avgIntervalDays,
    avgIntervalKm,
  };
}
