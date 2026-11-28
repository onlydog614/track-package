/**
 * Repository 層：UI 只透過這裡存取資料（見 docs/decisions/0001）。
 * 注意：iOS Safari 的 IndexedDB 開 cursor 會出現「UnknownError: Unable to open cursor」，
 * 所以這裡只用 get / getAll（toArray、bulk 操作），排序與篩選都在 JS 做，不用 orderBy、reverse、first、filter、uniqueKeys。
 * 之後打包 iOS 要換儲存方式時，只需改這個檔案。
 */
import { AppDB } from './schema';
import type {
  CategoryRule,
  Expense,
  FuelLog,
  ServiceRecord,
  Vehicle,
  VehicleExpense,
} from './types';
import { categorize } from '../domain/categorize';
import type { ParsedInvoice } from '../domain/invoiceCsv';

export let db = new AppDB();

/** 測試用：換一個獨立資料庫 */
export function useDatabase(name: string) {
  db = new AppDB(name);
  return db;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

// ---------- 車輛 ----------
export async function listVehicles(): Promise<Vehicle[]> {
  return (await db.vehicles.toArray()).sort((a, b) => a.createdAt - b.createdAt);
}
export async function getVehicle(id: string) {
  return db.vehicles.get(id);
}
export async function saveVehicle(v: Omit<Vehicle, 'id' | 'createdAt'> & Partial<Pick<Vehicle, 'id' | 'createdAt'>>) {
  const full: Vehicle = { ...v, id: v.id ?? uid(), createdAt: v.createdAt ?? Date.now() } as Vehicle;
  await db.vehicles.put(full);
  return full;
}
export async function deleteVehicle(id: string) {
  await db.transaction('rw', [db.vehicles, db.fuelLogs, db.services, db.vehicleExpenses], async () => {
    await db.fuelLogs.bulkDelete((await listFuel(id)).map((x) => x.id));
    await db.services.bulkDelete((await listServices(id)).map((x) => x.id));
    await db.vehicleExpenses.bulkDelete((await listVehicleExpenses(id)).map((x) => x.id));
    await db.vehicles.delete(id);
  });
}

// ---------- 加油 ----------
export async function listFuel(vehicleId: string) {
  return (await db.fuelLogs.toArray()).filter((x) => x.vehicleId === vehicleId);
}
export async function saveFuel(f: Omit<FuelLog, 'id'> & { id?: string }) {
  const full = { ...f, id: f.id ?? uid() } as FuelLog;
  await db.fuelLogs.put(full);
  return full;
}
/** 匯入加油紀錄：同一天同里程視為重複，略過 */
export async function importFuel(vehicleId: string, rows: Omit<FuelLog, 'id' | 'vehicleId'>[]) {
  const existing = await listFuel(vehicleId);
  const key = (d: string, o: number) => `${d}|${o}`;
  const seen = new Set(existing.map((f) => key(f.date, f.odometer)));
  const add: FuelLog[] = [];
  for (const r of rows) {
    const k = key(r.date, r.odometer);
    if (seen.has(k)) continue;
    seen.add(k);
    add.push({ ...r, id: uid(), vehicleId });
  }
  await db.fuelLogs.bulkAdd(add);
  return { added: add.length, skipped: rows.length - add.length };
}

export async function deleteFuel(id: string) {
  await db.fuelLogs.delete(id);
}

// ---------- 保養 ----------
export async function listServices(vehicleId: string) {
  return (await db.services.toArray()).filter((x) => x.vehicleId === vehicleId);
}
export async function getService(id: string) {
  return db.services.get(id);
}
export async function saveService(s: Omit<ServiceRecord, 'id'> & { id?: string }) {
  const full = { ...s, id: s.id ?? uid() } as ServiceRecord;
  await db.services.put(full);
  return full;
}
export async function deleteService(id: string) {
  await db.services.delete(id);
}

/** 所有車輛中出現過的品項名稱（自動完成用） */
export async function knownItemNames(): Promise<string[]> {
  const all = await db.services.toArray();
  const set = new Set<string>();
  all.forEach((s) => s.items.forEach((i) => i.name && set.add(i.name)));
  return [...set];
}

/** 某品項的歷史價格（新到舊） */
export async function itemPriceHistory(name: string, vehicleId?: string) {
  const all = vehicleId ? await listServices(vehicleId) : await db.services.toArray();
  return all
    .flatMap((s) =>
      s.items
        .filter((i) => i.name === name)
        .map((i) => ({ date: s.date, shop: s.shop || s.title || '', spec: i.spec, price: i.price, odometer: s.odometer })),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ---------- 其他車輛費用 ----------
export async function listVehicleExpenses(vehicleId: string) {
  return (await db.vehicleExpenses.toArray()).filter((x) => x.vehicleId === vehicleId);
}
export async function saveVehicleExpense(e: Omit<VehicleExpense, 'id'> & { id?: string }) {
  const full = { ...e, id: e.id ?? uid() } as VehicleExpense;
  await db.vehicleExpenses.put(full);
  return full;
}
export async function deleteVehicleExpense(id: string) {
  await db.vehicleExpenses.delete(id);
}

/** 加油/保養紀錄中最大的里程（找出可能打錯的那筆） */
export async function maxRecordOdometer(vehicleId: string) {
  const [fuel, svc] = await Promise.all([listFuel(vehicleId), listServices(vehicleId)]);
  const all = [
    ...fuel.map((f) => ({ odometer: f.odometer, date: f.date, kind: '加油' })),
    ...svc.map((s) => ({ odometer: s.odometer, date: s.date, kind: '保養' })),
  ].sort((a, b) => b.odometer - a.odometer);
  return all[0] ?? null;
}

/** 目前里程：所有紀錄的最大里程與手動輸入取大者 */
export async function currentOdometer(v: Vehicle): Promise<number> {
  const [fuel, svc] = await Promise.all([listFuel(v.id), listServices(v.id)]);
  return Math.max(v.manualOdometer ?? 0, ...fuel.map((f) => f.odometer), ...svc.map((s) => s.odometer), 0);
}

// ---------- 發票 ----------
const byDateDesc = (a: Expense, b: Expense) => b.date.localeCompare(a.date);

export async function listExpenses(month?: string) {
  const all = await db.expenses.toArray();
  return (month ? all.filter((e) => e.date.startsWith(month)) : all).sort(byDateDesc);
}
export async function expenseMonths(): Promise<string[]> {
  const all = await db.expenses.toArray();
  return [...new Set(all.map((e) => e.date.slice(0, 7)))].sort().reverse();
}
export async function saveExpense(e: Omit<Expense, 'id'> & { id?: string }) {
  const full = { ...e, id: e.id ?? uid() } as Expense;
  await db.expenses.put(full);
  return full;
}
export async function findByInvoiceNo(invoiceNo: string) {
  return (await db.expenses.toArray()).find((e) => e.invoiceNo === invoiceNo);
}

/** 用賣方統編找之前發票的店名（掃 QR 時補店名） */
export async function merchantByTaxId(taxId: string): Promise<string | null> {
  if (!taxId) return null;
  const hit = (await db.expenses.toArray()).find((e) => e.sellerTaxId === taxId && !!e.merchant);
  return hit ? hit.merchant : null;
}

export async function deleteExpense(id: string) {
  await db.expenses.delete(id);
}

export interface ImportResult {
  added: number;
  updated: number;
  skipped: number;
}

/** 匯入發票：以發票號碼去重；已存在的只更新狀態、金額與明細，保留使用者改過的分類與備註 */
export async function importInvoices(invoices: ParsedInvoice[], format: 'mof' | 'items' = 'mof'): Promise<ImportResult> {
  const seen = format === 'items' ? { seenInItems: true } : {};
  const rules = await listRules();
  const res: ImportResult = { added: 0, updated: 0, skipped: 0 };
  await db.transaction('rw', db.expenses, async () => {
    const byNo = new Map((await db.expenses.toArray()).filter((e) => e.invoiceNo).map((e) => [e.invoiceNo!, e]));
    for (const inv of invoices) {
      if (!inv.invoiceNo) {
        res.skipped++;
        continue;
      }
      const existing = byNo.get(inv.invoiceNo);
      if (existing) {
        const changed =
          existing.status !== inv.status || existing.amount !== inv.amount || existing.items.length !== inv.items.length;
        // 財政部檔資料較完整（有載具、狀態），已存在時只補標記，不用發票存摺的內容覆蓋
        if (changed && format === 'mof') {
          await db.expenses.put({ ...existing, status: inv.status, amount: inv.amount, items: inv.items, ...seen });
          res.updated++;
        } else {
          if (format === 'items' && !existing.seenInItems) await db.expenses.put({ ...existing, seenInItems: true });
          res.skipped++;
        }
        continue;
      }
      const rec: Expense = {
        id: uid(),
        date: inv.date,
        amount: inv.amount,
        merchant: inv.merchant,
        invoiceNo: inv.invoiceNo,
        carrier: inv.carrier,
        sellerTaxId: inv.sellerTaxId,
        status: inv.status,
        items: inv.items,
        category: categorize(inv.merchant, inv.items, rules),
        source: 'csv',
        ...seen,
      };
      await db.expenses.add(rec);
      byNo.set(inv.invoiceNo, rec);
      res.added++;
    }
  });
  return res;
}

/**
 * 可能是報帳（打統編）的發票：該月有匯入發票存摺檔，但這張只出現在財政部檔。
 * 發票存摺匯出會排除打統編的發票，所以「只在財政部檔」的就是候選。
 */
export function reimbursementCandidates(monthExpenses: Expense[]): Expense[] {
  if (!monthExpenses.some((e) => e.seenInItems)) return [];
  return monthExpenses.filter(
    (e) => e.source === 'csv' && !e.seenInItems && !e.reimbursed && !e.reimbReviewed && !/作廢|註銷|折讓|退貨/.test(e.status),
  );
}

export async function setReimbursed(id: string, reimbursed: boolean) {
  const e = await db.expenses.get(id);
  if (e) await db.expenses.put({ ...e, reimbursed: reimbursed || undefined, reimbReviewed: true });
}

// ---------- 分類規則 ----------
export async function listRules(): Promise<CategoryRule[]> {
  return db.rules.toArray();
}

/** 同店家、原本同分類的發票（改分類時會一起改的範圍） */
export async function sameMerchantExpenses(keyword: string, fromCategory: string) {
  return (await db.expenses.toArray()).filter((e) => e.merchant.includes(keyword) && e.category === fromCategory);
}

/** 設定某店家的分類：套用到該店家「原本同分類」的發票，並記住給之後匯入用 */
export async function setMerchantCategory(keyword: string, category: string, fromCategory?: string): Promise<number> {
  const existing = (await db.rules.toArray()).find((r) => r.keyword === keyword);
  await db.rules.put({ id: existing?.id ?? uid(), keyword, category });
  const targets = (await db.expenses.toArray()).filter(
    (e) => e.merchant.includes(keyword) && (fromCategory === undefined || e.category === fromCategory),
  );
  await db.expenses.bulkPut(targets.map((e) => ({ ...e, category })));
  return targets.length;
}

// ---------- 備份 ----------
export interface Backup {
  app: 'track-package';
  version: 1;
  exportedAt: string;
  vehicles: Vehicle[];
  fuelLogs: FuelLog[];
  services: ServiceRecord[];
  vehicleExpenses: VehicleExpense[];
  expenses: Expense[];
  rules: CategoryRule[];
}

export async function exportAll(): Promise<Backup> {
  return {
    app: 'track-package',
    version: 1,
    exportedAt: new Date().toISOString(),
    vehicles: await db.vehicles.toArray(),
    fuelLogs: await db.fuelLogs.toArray(),
    services: await db.services.toArray(),
    vehicleExpenses: await db.vehicleExpenses.toArray(),
    expenses: await db.expenses.toArray(),
    rules: await db.rules.toArray(),
  };
}

/** 檢查備份格式，有問題回傳說明文字 */
export function validateBackup(b: unknown): string | null {
  const x = b as Partial<Backup> | null;
  if (!x || typeof x !== 'object' || x.app !== 'track-package') return '這不是生活記帳本的備份檔';
  const keys = ['vehicles', 'fuelLogs', 'services', 'vehicleExpenses', 'expenses', 'rules'] as const;
  if (keys.some((k) => !Array.isArray(x[k]))) return '備份檔內容不完整，無法還原';
  return null;
}

export async function importAll(b: Backup) {
  const err = validateBackup(b);
  if (err) throw new Error(err);
  const tables = [db.vehicles, db.fuelLogs, db.services, db.vehicleExpenses, db.expenses, db.rules];
  await db.transaction('rw', tables, async () => {
    for (const t of tables) await t.clear();
    await db.vehicles.bulkPut(b.vehicles ?? []);
    await db.fuelLogs.bulkPut(b.fuelLogs ?? []);
    await db.services.bulkPut(b.services ?? []);
    await db.vehicleExpenses.bulkPut(b.vehicleExpenses ?? []);
    await db.expenses.bulkPut(b.expenses ?? []);
    await db.rules.bulkPut(b.rules ?? []);
  });
}

export async function clearAll() {
  await Promise.all([db.vehicles, db.fuelLogs, db.services, db.vehicleExpenses, db.expenses, db.rules].map((t) => t.clear()));
}
