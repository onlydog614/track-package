const pad = (n: number) => String(n).padStart(2, '0');

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function nowTime(): string {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function thisMonth(): string {
  return today().slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** 距離今天幾天（負數代表已過期） */
export function daysUntil(date: string, from = today()): number {
  return Math.round((Date.parse(date) - Date.parse(from)) / 86400000);
}

export function fmtDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${y}/${Number(m)}/${Number(d)}`;
}

export function fmtMonth(month: string): string {
  const [y, m] = month.split('-');
  return `${y} 年 ${Number(m)} 月`;
}

export const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
export const num = (n: number, d = 0) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
