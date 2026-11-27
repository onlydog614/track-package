import { vehicleReminders } from '../src/domain/reminders';
import { today } from '../src/domain/dates';
import type { Vehicle } from '../src/db/types';

const addDays = (n: number) => new Date(Date.parse(today()) + n * 86400000).toISOString().slice(0, 10);
const v = (p: Partial<Vehicle>): Vehicle => ({ id: '1', name: 'A', type: 'car', fuelType: '95', createdAt: 0, ...p });

describe('提醒', () => {
  it('未設定', () => {
    expect(vehicleReminders(v({}), 0).map((r) => r.value)).toEqual(['未設定', '未設定', '未設定']);
  });
  it('逾期與剩餘天數', () => {
    const [ins, , insp] = vehicleReminders(v({ insuranceDue: addDays(-3), inspectionDue: addDays(242) }), 0);
    expect(ins).toMatchObject({ value: '逾期 3 天', level: 'overdue' });
    expect(insp).toMatchObject({ value: '剩 242 天', level: 'ok' });
  });
  it('保養依里程', () => {
    const [, s] = vehicleReminders(v({ serviceDueOdometer: 79000 }), 78563);
    expect(s).toMatchObject({ value: '剩 437 km', level: 'soon' });
  });
});
