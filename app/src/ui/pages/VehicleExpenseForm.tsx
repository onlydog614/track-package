import { useEffect, useState } from 'react';
import * as repo from '../../db/repo';
import type { VehicleExpenseType } from '../../db/types';
import { today } from '../../domain/dates';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, toNum } from '../components/ui';

export const VEXP_LABEL: Record<VehicleExpenseType, string> = {
  insurance: '保險',
  tax: '稅金（牌照/燃料）',
  parking: '停車',
  toll: '通行費（eTag）',
  wash: '洗車美容',
  other: '其他',
};

export function VehicleExpenseForm({ vehicleId, id }: { vehicleId: string; id?: string }) {
  const { pop, bump, toast, confirm } = useStore();
  const [date, setDate] = useState(today());
  const [type, setType] = useState<VehicleExpenseType>('insurance');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id) return;
    repo.listVehicleExpenses(vehicleId).then((all) => {
      const e = all.find((x) => x.id === id);
      if (!e) return;
      setDate(e.date);
      setType(e.type);
      setAmount(String(e.amount));
      setNote(e.note ?? '');
      setLoaded(true);
    });
  }, [vehicleId, id]);

  const save = async () => {
    const A = toNum(amount);
    if (!Number.isFinite(A) || A <= 0) return toast('請輸入金額');
    await repo.saveVehicleExpense({ id, vehicleId, date, type, amount: A, note: note.trim() || undefined });
    bump();
    toast('已儲存');
    pop();
  };

  const remove = async () => {
    if (!id || !(await confirm('刪除這筆費用？', { okText: '刪除', danger: true }))) return;
    await repo.deleteVehicleExpense(id);
    bump();
    toast('已刪除');
    pop();
  };

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? '其他費用' : '記其他費用'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
      <div className="form">
        <Field group label="項目">
          <Chips<VehicleExpenseType>
            name="項目"
            value={type}
            onChange={setType}
            options={(Object.keys(VEXP_LABEL) as VehicleExpenseType[]).map((k) => ({ value: k, label: VEXP_LABEL[k] }))}
          />
        </Field>
        <div className="two">
          <Field label="金額">
            <NumInput value={amount} onChange={setAmount} placeholder="元" ariaLabel="金額" autoFocus={!id} />
          </Field>
          <Field label="日期">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="備註（選填）">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="例如：國泰產險 強制險＋第三人" />
        </Field>
      </div>
      <SaveBar onSave={save} />
    </div>
  );
}
