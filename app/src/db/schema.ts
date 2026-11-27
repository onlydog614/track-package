import Dexie, { type Table } from 'dexie';
import type { CategoryRule, Expense, FuelLog, ServiceRecord, Vehicle, VehicleExpense } from './types';

export class AppDB extends Dexie {
  vehicles!: Table<Vehicle, string>;
  fuelLogs!: Table<FuelLog, string>;
  services!: Table<ServiceRecord, string>;
  vehicleExpenses!: Table<VehicleExpense, string>;
  expenses!: Table<Expense, string>;
  rules!: Table<CategoryRule, string>;

  constructor(name = 'track-package') {
    super(name);
    this.version(1).stores({
      vehicles: 'id, createdAt',
      fuelLogs: 'id, vehicleId, date',
      services: 'id, vehicleId, date',
      vehicleExpenses: 'id, vehicleId, date',
      expenses: 'id, date, &invoiceNo, category',
      rules: 'id, keyword',
    });
  }
}
