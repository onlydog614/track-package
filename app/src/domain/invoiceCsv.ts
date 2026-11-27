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
  /** mof：財政部 M/D 格式；items：一行一品項（發票存摺匯出，會排除打統編的發票） */
  format: 'mof' | 'items';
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
 * 也容忍逗號分隔（若沒有 | ）；第一行是中文表頭的逗號 CSV 改用 parseItemRowCsv
 */
export function parseInvoiceCsv(text: string): ParseResult {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim()) ?? '';
  if (/發票號碼/.test(firstLine) && !/^表頭/.test(firstLine) && !firstLine.includes('|')) return parseItemRowCsv(clean);
  const lines = clean.split(/\r?\n/);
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
  return { invoices, skippedLines, badDates: all.length - invoices.length, format: 'mof' };
}

/** 拆一行 CSV（支援雙引號包住含逗號的欄位） */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/**
 * 解析「一行一個品項」的匯出格式（例如發票存摺匯出）：
 *   消費時間,發票號碼,店家名稱,賣方統編,消費品項,單價,個數,小計,總計,備註
 * 「總計」只出現在每張發票的第一行；沒有總計時用小計加總。欄位依表頭名稱對應。
 */
function parseItemRowCsv(text: string): ParseResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const head = splitCsvLine(lines[0]);
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const c = {
    date: col('消費時間', '發票日期', '日期'),
    no: col('發票號碼'),
    merchant: col('店家名稱', '商店店名', '店名'),
    taxId: col('賣方統編', '商店統編', '統編'),
    item: col('消費品項', '品項名稱', '品名'),
    subtotal: col('小計'),
    total: col('總計', '總金額'),
    carrier: col('載具名稱', '載具'),
    status: col('發票狀態', '狀態'),
  };
  const map = new Map<string, ParsedInvoice & { hasTotal: boolean }>();
  let skippedLines = 0;
  for (const line of lines.slice(1)) {
    const f = splitCsvLine(line);
    const no = c.no >= 0 ? f[c.no] : '';
    if (!no) {
      skippedLines++;
      continue;
    }
    let inv = map.get(no);
    if (!inv) {
      inv = {
        date: toDate(f[c.date] ?? ''),
        invoiceNo: no,
        merchant: f[c.merchant] ?? '',
        sellerTaxId: c.taxId >= 0 ? f[c.taxId] : '',
        carrier: c.carrier >= 0 ? f[c.carrier] : '',
        status: (c.status >= 0 && f[c.status]) || '開立',
        amount: 0,
        items: [],
        hasTotal: false,
      };
      map.set(no, inv);
    }
    const total = c.total >= 0 ? f[c.total] : '';
    if (total !== '' && total !== undefined && !inv.hasTotal) {
      inv.amount = Math.round(Number(total) || 0);
      inv.hasTotal = true;
    }
    const name = c.item >= 0 ? f[c.item] : '';
    const sub = c.subtotal >= 0 ? Number(f[c.subtotal]) || 0 : 0;
    if (name) inv.items.push({ name, subtotal: sub });
  }
  const all = [...map.values()]
    .filter((i) => i.merchant)
    .map(({ hasTotal, ...i }) => ({ ...i, amount: hasTotal ? i.amount : Math.round(i.items.reduce((a, x) => a + x.subtotal, 0)) }));
  const invoices = all.filter((i) => i.date);
  return { invoices, skippedLines, badDates: all.length - invoices.length, format: 'items' };
}

/** 作廢、折讓類狀態，或標記為報帳的，不計入花費 */
export function isCounted(e: Pick<Expense, 'status' | 'reimbursed'>): boolean {
  if (e.reimbursed) return false;
  return !/作廢|註銷|折讓|退貨/.test(e.status || '');
}
