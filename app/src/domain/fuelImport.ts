/**
 * 匯入加油紀錄（從其他 App 搬過來）
 * 支援 CSV 或直接貼上的文字，每行一筆：
 *   日期,里程,公升,金額[,單價][,加滿][,加油站]
 * 第一行若是中文表頭（含「日期」「里程」），依表頭名稱對應欄位。
 * 日期可用 2026/11/18、2026-11-18、115/11/18。加滿欄填「否／N／0／未加滿」視為未加滿，其餘或空白視為加滿。
 */
import { toDate } from './invoiceCsv';
import { splitCsvLine } from './invoiceCsv';

export interface FuelImportRow {
  line: number;
  date: string;
  odometer: number;
  liters: number;
  total: number;
  pricePerLiter: number;
  isFull: boolean;
  station?: string;
}

export interface FuelImportResult {
  rows: FuelImportRow[];
  errors: { line: number; text: string; reason: string }[];
}

const num = (s: string | undefined) => {
  if (s === undefined) return NaN;
  const t = s.replace(/[,\s元公升公里L$]/gi, '');
  return t === '' ? NaN : Number(t);
};

export function parseFuelImport(text: string): FuelImportResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const rows: FuelImportRow[] = [];
  const errors: FuelImportResult['errors'] = [];
  let col = { date: 0, odo: 1, liters: 2, total: 3, price: 4, full: 5, station: 6 };
  lines.forEach((raw, idx) => {
    const line = idx + 1;
    const t = raw.trim();
    if (!t) return;
    const f = (t.includes('\t') ? t.split('\t') : splitCsvLine(t)).map((x) => x.trim());
    if (/日期/.test(t) && /里程/.test(t)) {
      const find = (...k: string[]) => f.findIndex((h) => k.some((x) => h.includes(x)));
      col = {
        date: find('日期'),
        odo: find('里程'),
        liters: find('公升', '加油量', '油量'),
        total: find('金額', '總額', '花費'),
        price: find('單價', '油價'),
        full: find('加滿'),
        station: find('加油站', '站'),
      };
      return;
    }
    const date = toDate(f[col.date] ?? '');
    const odometer = num(f[col.odo]);
    let liters = num(f[col.liters]);
    let total = num(f[col.total]);
    let price = col.price >= 0 ? num(f[col.price]) : NaN;
    if (!date) return errors.push({ line, text: t, reason: '日期看不懂' });
    if (!Number.isFinite(odometer)) return errors.push({ line, text: t, reason: '沒有里程' });
    if (!Number.isFinite(liters) && Number.isFinite(total) && Number.isFinite(price) && price > 0) liters = Math.round((total / price) * 1000) / 1000;
    if (!Number.isFinite(liters) || liters <= 0) return errors.push({ line, text: t, reason: '沒有公升數' });
    if (!Number.isFinite(total) && Number.isFinite(price)) total = Math.round(liters * price);
    if (!Number.isFinite(total)) return errors.push({ line, text: t, reason: '沒有金額' });
    if (!Number.isFinite(price)) price = Math.round((total / liters) * 10) / 10;
    const fullText = col.full >= 0 ? (f[col.full] ?? '') : '';
    rows.push({
      line,
      date,
      odometer,
      liters,
      total: Math.round(total),
      pricePerLiter: price,
      isFull: !/^(否|n|no|0|未加滿|false)$/i.test(fullText),
      station: col.station >= 0 && f[col.station] ? f[col.station] : undefined,
    });
  });
  return { rows, errors };
}

/** 檢查可疑資料：里程隨日期倒退、單價和中油牌價差太多 */
export function fuelImportWarnings(rows: FuelImportRow[], listPrice?: (date: string) => number | null): Map<number, string> {
  const w = new Map<number, string>();
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].odometer <= sorted[i - 1].odometer) w.set(sorted[i].line, `里程比 ${sorted[i - 1].date} 那筆少`);
  }
  for (const r of rows) {
    const p = listPrice?.(r.date);
    if (p && Math.abs(r.pricePerLiter - p) > 2) w.set(r.line, (w.get(r.line) ? w.get(r.line) + '；' : '') + `單價 ${r.pricePerLiter} 和當週牌價 ${p} 差很多`);
  }
  return w;
}
