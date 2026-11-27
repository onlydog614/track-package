import type { Vehicle } from '../db/types';
import { daysUntil } from './dates';

export type ReminderLevel = 'none' | 'ok' | 'soon' | 'overdue';

export interface ReminderView {
  label: string;
  value: string;
  level: ReminderLevel;
}

function dateReminder(label: string, due?: string): ReminderView {
  if (!due) return { label, value: '未設定', level: 'none' };
  const d = daysUntil(due);
  if (d < 0) return { label, value: `逾期 ${-d} 天`, level: 'overdue' };
  if (d === 0) return { label, value: '今天到期', level: 'soon' };
  return { label, value: `剩 ${d} 天`, level: d <= 30 ? 'soon' : 'ok' };
}

export function vehicleReminders(v: Vehicle, currentOdometer: number): ReminderView[] {
  const insurance = dateReminder('保險', v.insuranceDue);
  const inspection = dateReminder('驗車', v.inspectionDue);

  let service: ReminderView = { label: '保養', value: '未設定', level: 'none' };
  const parts: { text: string; level: ReminderLevel }[] = [];
  if (v.serviceDueOdometer) {
    const left = v.serviceDueOdometer - currentOdometer;
    parts.push(
      left < 0
        ? { text: `超過 ${(-left).toLocaleString()} km`, level: 'overdue' }
        : { text: `剩 ${left.toLocaleString()} km`, level: left <= 500 ? 'soon' : 'ok' },
    );
  }
  if (v.serviceDueDate) {
    const r = dateReminder('保養', v.serviceDueDate);
    parts.push({ text: r.value, level: r.level });
  }
  if (parts.length) {
    const order: ReminderLevel[] = ['overdue', 'soon', 'ok', 'none'];
    parts.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
    service = { label: '保養', value: parts[0].text, level: parts[0].level };
  }
  return [insurance, service, inspection];
}
