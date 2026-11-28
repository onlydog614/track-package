/**
 * 電子發票證明聯 QR Code 解析（財政部規格）
 * 左邊 QR：前 77 碼固定欄位
 *   0-9   發票字軌號碼（10）
 *   10-16 開立日期（民國 yyyMMdd，7）
 *   17-20 隨機碼（4）
 *   21-28 銷售額（未稅，16 進位，8）
 *   29-36 總計額（含稅，16 進位，8）
 *   37-44 買方統編（8，無則 00000000）
 *   45-52 賣方統編（8）
 *   53-76 加密驗證資訊（24）
 * 之後以 : 分隔：營業人自行使用區(10) : 品目筆數 : 總品目筆數 : 中文編碼(0=Big5,1=UTF-8,2=Base64) : 品名:數量:單價 ...
 * 右邊 QR 以 ** 開頭，接續其餘品項（品名:數量:單價 ...）
 */
export interface EinvoiceQr {
  invoiceNo: string;
  date: string; // YYYY-MM-DD
  randomCode: string;
  salesAmount: number;
  totalAmount: number;
  buyerId: string; // '' 代表沒打統編
  sellerId: string;
  items: { name: string; qty: number; price: number; subtotal: number }[];
}

export function isLeftQr(text: string): boolean {
  return /^[A-Z]{2}\d{8}\d{7}\d{4}[0-9A-Fa-f]{16}\d{8}\d{8}/.test(text);
}

export function parseEinvoiceQr(left: string, right = ''): EinvoiceQr | null {
  if (!isLeftQr(left)) return null;
  const y = Number(left.slice(10, 13)) + 1911;
  const date = `${y}-${left.slice(13, 15)}-${left.slice(15, 17)}`;
  const buyer = left.slice(37, 45);
  const rest = left.slice(77);
  const parts = rest.startsWith(':') ? rest.slice(1).split(':') : rest.split(':');
  // parts[0]=自行使用區 parts[1]=品目筆數 parts[2]=總筆數 parts[3]=編碼，之後是品項
  const itemParts = parts.slice(4);
  const more = right.replace(/^\*\*/, '');
  if (more) itemParts.push(...more.split(':'));
  const items: EinvoiceQr['items'] = [];
  for (let i = 0; i + 2 < itemParts.length; i += 3) {
    const name = itemParts[i].trim();
    const qty = Number(itemParts[i + 1]);
    const price = Number(itemParts[i + 2]);
    if (!name || !Number.isFinite(qty) || !Number.isFinite(price)) continue;
    items.push({ name, qty, price, subtotal: Math.round(qty * price) });
  }
  return {
    invoiceNo: left.slice(0, 10),
    date,
    randomCode: left.slice(17, 21),
    salesAmount: parseInt(left.slice(21, 29), 16),
    totalAmount: parseInt(left.slice(29, 37), 16),
    buyerId: buyer === '00000000' ? '' : buyer,
    sellerId: left.slice(45, 53),
    items,
  };
}

/** 依左邊 QR 的編碼旗標把位元組轉成文字 */
export function decodeQrBytes(bytes: Uint8Array): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  const m = utf8.match(/^.{77}:[^:]*:[^:]*:[^:]*:([012]):/);
  const flag = m?.[1];
  if (flag === '0') {
    try {
      return new TextDecoder('big5').decode(bytes);
    } catch {
      return utf8;
    }
  }
  if (flag === '2') {
    const head = utf8.slice(0, m![0].length);
    const tail = utf8.slice(m![0].length);
    try {
      const bin = atob(tail.replace(/:+$/, ''));
      const arr = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return head + new TextDecoder('utf-8').decode(arr);
    } catch {
      return utf8;
    }
  }
  return utf8;
}
