export type VehicleType = 'car' | 'scooter';
export type FuelType = '92' | '95' | '98' | 'diesel' | 'ev';

export interface Vehicle {
  id: string;
  name: string;
  type: VehicleType;
  brand?: string;
  model?: string;
  plate?: string;
  vin?: string;
  fuelType: FuelType;
  /** 常去中油自助加油站（單價自動扣自助折扣） */
  selfService?: boolean;
  manualOdometer?: number;
  insuranceDue?: string; // YYYY-MM-DD
  inspectionDue?: string;
  serviceDueDate?: string;
  serviceDueOdometer?: number;
  note?: string;
  createdAt: number;
}

export interface FuelLog {
  id: string;
  vehicleId: string;
  date: string; // YYYY-MM-DD
  odometer: number;
  liters: number;
  pricePerLiter: number;
  total: number;
  isFull: boolean;
  /** 上次加油忘記記錄：這一段不算油耗，從這筆重新開始 */
  missedPrevious?: boolean;
  station?: string;
  payment?: string;
  note?: string;
}

export type ServiceItemKind = 'part' | 'fluid' | 'labor' | 'other';

export interface ServiceItem {
  name: string;
  kind: ServiceItemKind;
  spec?: string;
  price: number;
  qty?: number;
}

export interface ServiceRecord {
  id: string;
  vehicleId: string;
  date: string;
  time?: string; // HH:mm
  odometer: number;
  title?: string;
  shop?: string;
  total: number;
  payment?: string;
  items: ServiceItem[];
  photos: string[]; // data URL（已縮圖）
  note?: string;
}

export type VehicleExpenseType = 'insurance' | 'tax' | 'parking' | 'toll' | 'wash' | 'other';

export interface VehicleExpense {
  id: string;
  vehicleId: string;
  date: string;
  type: VehicleExpenseType;
  amount: number;
  note?: string;
}

export interface InvoiceItem {
  name: string;
  subtotal: number;
}

export interface Expense {
  id: string;
  date: string;
  amount: number;
  merchant: string;
  invoiceNo?: string;
  carrier?: string;
  sellerTaxId?: string;
  status: string;
  /** 報帳等不算自己的花費（例如打統編的公司發票） */
  reimbursed?: boolean;
  /** 出現在發票存摺匯出檔中（該檔會排除打統編的發票，用來找出可能的報帳發票） */
  seenInItems?: boolean;
  /** 使用者已確認「不是報帳」 */
  reimbReviewed?: boolean;
  items: InvoiceItem[];
  category: string;
  source: 'csv' | 'manual';
  note?: string;
}

/** 使用者自訂：店家名稱包含 keyword → 分類 */
export interface CategoryRule {
  id: string;
  keyword: string;
  category: string;
}
