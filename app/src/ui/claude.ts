/**
 * 透過 Claude 判斷分類、辨識發票照片。
 * 只有在 claude.ai 的 Artifact 內開啟時可用；其他環境（一般瀏覽器、之後的 iOS App）回傳 null，功能自動隱藏。
 */
import { CATEGORIES } from '../domain/categorize';

type SampleFn = ((input: string, opts?: Record<string, unknown>) => Promise<{ text: string }>) & {
  json: <T>(input: string, opts?: Record<string, unknown>) => Promise<T>;
  limits?: () => Promise<{ images?: unknown }>;
};

declare global {
  interface Window {
    claude?: { use: (name: string) => Promise<unknown> };
  }
}

let samplePromise: Promise<SampleFn | null> | null = null;
let denied = false;

export function getSample(): Promise<SampleFn | null> {
  if (denied) return Promise.resolve(null);
  if (!samplePromise) {
    const c = typeof window !== 'undefined' ? window.claude : undefined;
    samplePromise = c?.use ? (c.use('sample') as Promise<SampleFn | null>).catch(() => null) : Promise.resolve(null);
  }
  return samplePromise;
}

function handle(e: unknown): null {
  const code = (e as { code?: string })?.code;
  if (code === 'not_granted') denied = true;
  return null;
}

/** 讓 Claude 從固定清單選一個分類；失敗回傳 null */
export async function aiCategory(merchant: string, items: string[], note: string): Promise<string | null> {
  const s = await getSample();
  if (!s) return null;
  try {
    const r = await s.json<{ category: string }>(
      `你是台灣個人記帳的分類助手。根據店家、品項與備註，從下列分類「只選一個」：${CATEGORIES.join('、')}。
規則：加油選「交通-加油」；中油 Pay 等儲值選「交通-加油儲值」；停車費選「交通-停車」；國道通行費、eTag、遠通電收選「交通-通行費」；汽機車保養維修選「車輛-保養」；手機/網路月租選「電信」；App、訂閱、會員服務選「數位服務」；吃喝選「餐飲」；超市日常用品選「日用」；不確定選「其他」。
只回 JSON：{"category":"分類名稱"}
店家：${merchant}
品項：${items.join('、') || '（無）'}
備註：${note || '（無）'}`,
      { modelTier: 'quick' },
    );
    return CATEGORIES.includes(r?.category as (typeof CATEGORIES)[number]) ? r.category : null;
  } catch (e) {
    return handle(e);
  }
}

export interface AiReceipt {
  kind?: string;
  merchant?: string;
  date?: string;
  amount?: number;
  invoiceNo?: string;
  buyerTaxId?: string;
  sellerTaxId?: string;
  items?: { name: string; subtotal: number }[];
  category?: string;
}

/** 讓 Claude 看發票/收據照片，讀出店家、日期、金額、品項 */
export async function aiReadReceipt(image: Blob, today: string): Promise<AiReceipt | null> {
  const s = await getSample();
  if (!s) return null;
  try {
    const lim = await s.limits?.();
    if (lim && !lim.images) return null;
    return await s.json<AiReceipt>(
      `這是一張台灣的發票或收據照片（可能是電子發票證明聯、傳統二聯/三聯式發票、或收據）。請讀出內容，只回 JSON：
{"kind":"電子發票|傳統發票|收據|其他","merchant":"店名（簡短，例如 全家、鑫源汽車）","date":"YYYY-MM-DD（民國年請換算西元；看不到就用 ${today}）","amount":總金額數字,"invoiceNo":"發票號碼，兩個英文字母加 8 碼數字，沒有就空字串","buyerTaxId":"買方統一編號 8 碼，沒有就空字串","sellerTaxId":"賣方統編，沒有就空字串","items":[{"name":"品名","subtotal":金額}],"category":"從這些選一個：${CATEGORIES.join('、')}"}
看不清楚的欄位留空，不要猜。`,
      { images: [image] },
    );
  } catch (e) {
    return handle(e);
  }
}
