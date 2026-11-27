import type { Expense } from '../db/types';

export interface ParsedInvoice {
  date: string;
  carrier: string;
  sellerTaxId: string;
  merchant: string;
  invoiceNo: string;
  amount: number;
  status: string;
  items: { name: string; subtotal: number }[];
}

export interface ParseResult {
  invoices: ParsedInvoice[];
  skippedLines: number;
  /** 日期無法辨識而略過的發票數 */
  badDates: number;
}

/** 讀檔：先試 UTF-8，若出現大量亂碼改用 Big5 */
export function decodeCsv(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!/\uFFFD/.test(utf8)) return utf8;
  try {
    return new TextDecoder('big5').decode(buf);
  } catch {
    return utf8;
  }
}

/** 支援 20261109、2026/11/09、2026-11-9、民國 115/11/09、1151109；無法辨識回傳空字串 */
export function toDate(raw: string): string {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let mt: RegExpMatchArray | null;
  if ((mt = s.match(/^(\d{4})(\d{2})(\d{2})$/))) [y, m, d] = [+mt[1], +mt[2], +mt[3]];
  else if ((mt = s.match(/^(\d{3})(\d{2})(\d{2})$/))) [y, m, d] = [+mt[1] + 1911, +mt[2], +mt[3]];
  else if ((mt = s.match(/^(\d{2,4})[/.-](\d{1,2})[/.-](\d{1,2})/))) {
    y = +mt[1];
    if (y < 1000) y += 1911;
    [m, d] = [+mt[2], +mt[3]];
  } else return '';
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * 解析財政部「消費明細」格式：
 *   M|載具名稱|載具號碼|發票日期|商店統編|商店店名|發票號碼|總金額|發票狀態|
 *   D|發票號碼|小計|品項名稱|
 * 也容忍逗號分隔（若沒有 | ）
 */
export function parseInvoiceCsv(text: string): ParseResult {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const map = new Map<string, ParsedInvoice>();
  let skippedLines = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const sep = line.includes('|') ? '|' : ',';
    const f = line.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
    if (f[0] === 'M' && f.length >= 9) {
      const inv: ParsedInvoice = {
        carrier: f[1],
        date: toDate(f[3]),
        sellerTaxId: f[4],
        merchant: f[5],
        invoiceNo: f[6],
        amount: Math.round(Number(f[7]) || 0),
        status: f[8] || '開立',
        items: [],
      };
      const prev = map.get(inv.invoiceNo);
      if (prev) inv.items = prev.items;
      map.set(inv.invoiceNo, inv);
    } else if (f[0] === 'D' && f.length >= 4) {
      const no = f[1];
      let inv = map.get(no);
      if (!inv) {
        inv = { carrier: '', date: '', sellerTaxId: '', merchant: '', invoiceNo: no, amount: 0, status: '', items: [] };
        map.set(no, inv);
      }
      inv.items.push({ name: f[3], subtotal: Number(f[2]) || 0 });
    } else {
      skippedLines++;
    }
  }
  const all = [...map.values()].filter((i) => i.merchant);
  const invoices = all.filter((i) => i.date);
  return { invoices, skippedLines, badDates: all.length - invoices.length };
}

/** 作廢、折讓類狀態不計入花費 */
export function isCounted(e: Pick<Expense, 'status'>): boolean {
  return !/作廢|註銷|折讓|退貨/.test(e.status || '');
}
