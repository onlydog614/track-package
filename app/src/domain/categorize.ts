import type { CategoryRule, InvoiceItem } from '../db/types';

export const CATEGORIES = [
  '餐飲',
  '日用',
  '購物',
  '交通-加油',
  '交通-加油儲值',
  '交通-停車',
  '交通-通行費',
  '交通-大眾運輸',
  '車輛-保養',
  '數位服務',
  '電信',
  '娛樂',
  '醫療',
  '居家',
  '其他',
] as const;

/** 依品項判斷（優先，因為加油站也賣咖啡） */
const ITEM_RULES: [RegExp, string][] = [
  [/油品等\(加值\)|油品.*加值|儲值/, '交通-加油儲值'],
  [/無鉛汽油|柴油|汽油$/, '交通-加油'],
  [/停車/, '交通-停車'],
  [/通行費|ETC|eTag/i, '交通-通行費'],
];

/** 依店家判斷 */
const MERCHANT_RULES: [RegExp, string][] = [
  [/遠通電收|遠通/, '交通-通行費'],
  [/停車/, '交通-停車'],
  [/捷運|高鐵|台鐵|鐵路|客運|悠遊卡|一卡通/, '交通-大眾運輸'],
  [/保養|汽車|機車|輪胎|車業|車行/, '車輛-保養'],
  [/中華電信|台灣大哥大|遠傳|台灣之星|亞太電信/, '電信'],
  [/Apple|Google|Anthropic|OpenAI|Netflix|Spotify|雅虎|宏碁智通|Microsoft|Adobe/i, '數位服務'],
  [/藥局|醫院|診所|藥妝|大樹|杏一/, '醫療'],
  [/壽司|餐|麵|咖啡|星巴克|麥當勞|肯德基|摩斯|飲料|茶|食品|美食|小吃|早餐|便當|鍋|燒肉|拉麵|飯/, '餐飲'],
  [/全聯|家樂福|愛買|大潤發|好市多|美廉社|康達盛通|便利商店|統一超商|萊爾富|OK超商|全家/, '日用'],
  [/優衣庫|UNIQLO|服裝|服飾/i, '購物'],
  [/IKEA|宜家|特力屋|寶家|居家|家具|麗兒采家/, '居家'],
  [/蝦皮|momo|富邦媒|PChome|網路家庭|酷澎|Coupang|博客來|誠品|百貨|三井|新光三越|遠百|SOGO|南紡|outlet|購物/i, '購物'],
  [/影城|電影|威秀|KTV|遊戲|樂園/, '娛樂'],
];

export function categorize(merchant: string, items: InvoiceItem[], userRules: CategoryRule[] = []): string {
  // 品項規則最優先（加油、儲值、停車不會因店家規則被改掉）
  for (const [re, cat] of ITEM_RULES) {
    if (items.some((i) => re.test(i.name))) return cat;
  }
  for (const r of userRules) {
    if (r.keyword && merchant.includes(r.keyword)) return r.category;
  }
  for (const [re, cat] of MERCHANT_RULES) {
    if (re.test(merchant)) return cat;
  }
  if (items.some((i) => /咖啡|美式|拿鐵|歐蕾|茶|冷飲|飲料|奶|便當|飯糰|三明治|麵包|菠蘿|鬆餅|烏龍麵|麵|熟食|餐/.test(i.name))) return '餐飲';
  if (items.some((i) => /藥妝|藥房/.test(i.name))) return '醫療';
  return '其他';
}

/** 店名簡化顯示：「全家便利商店股份有限公司台南市第二一七分公司」→「全家便利商店」 */
export function shortMerchant(name: string): string {
  const n = name.trim();
  const m = n.match(/^(.*?)(股份有限公司|有限公司|公司)/);
  let s = m ? m[1] : n;
  s = s.replace(/^(新加坡商|香港商|英屬維京群島商|美商|日商|台灣|臺灣|荷蘭商|馬來西亞商|開曼群島商)/, '');
  return s || n;
}
