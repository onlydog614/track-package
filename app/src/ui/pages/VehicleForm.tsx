import { useEffect, useState } from 'react';
import * as repo from '../../db/repo';
import type { FuelType, Vehicle, VehicleType } from '../../db/types';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, toNum } from '../components/ui';

const FUELS: { value: FuelType; label: string }[] = [
  { value: '92', label: '92' },
  { value: '95', label: '95' },
  { value: '98', label: '98' },
  { value: 'diesel', label: '柴油' },
  { value: 'ev', label: '電動' },
];

export function VehicleForm({ id }: { id?: string }) {
  const { pop, bump, toast, confirm, setVehicleId } = useStore();
  const [v, setV] = useState<Partial<Vehicle>>({ type: 'car', fuelType: '95' });
  const [odo, setOdo] = useState('');
  const [odoTouched, setOdoTouched] = useState(false);
  const [recordMax, setRecordMax] = useState<{ odometer: number; date: string; kind: string } | null>(null);
  const [serviceOdo, setServiceOdo] = useState('');
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (!id) return;
    repo.getVehicle(id).then(async (x) => {
      if (!x) return;
      setV(x);
      setOdo(String(await repo.currentOdometer(x) || ''));
      setRecordMax(await repo.maxRecordOdometer(x.id));
      setServiceOdo(x.serviceDueOdometer ? String(x.serviceDueOdometer) : '');
      setLoaded(true);
    });
  }, [id]);

  const set = <K extends keyof Vehicle>(k: K, val: Vehicle[K]) => setV((p) => ({ ...p, [k]: val }));

  const save = async () => {
    if (!v.name?.trim()) {
      toast('請輸入車輛名稱');
      return;
    }
    const O = toNum(odo);
    if (odoTouched && Number.isFinite(O) && recordMax && O < recordMax.odometer) {
      const ok = await confirm(
        `${recordMax.date.replace(/-/g, '/')} 的${recordMax.kind}紀錄里程是 ${recordMax.odometer.toLocaleString()}，比 ${O.toLocaleString()} 大。目前里程會以較大的為準；若那筆打錯，請到「紀錄」點開修改。仍要儲存其他資料嗎？`,
        { okText: '儲存' },
      );
      if (!ok) return;
    }
    const saved = await repo.saveVehicle({
      ...(v as Vehicle),
      name: v.name.trim(),
      // 只有使用者自己改過里程才寫入，避免把算出來的值寫死
      manualOdometer: odoTouched ? (Number.isFinite(O) ? O : undefined) : v.manualOdometer,
      serviceDueOdometer: Number.isFinite(toNum(serviceOdo)) ? toNum(serviceOdo) : undefined,
    });
    if (!id) setVehicleId(saved.id);
    bump();
    toast(id ? '已更新車輛資料' : `已新增「${saved.name}」`);
    pop();
  };

  const remove = async () => {
    if (!id) return;
    const ok = await confirm(`確定刪除「${v.name}」？這台車的加油、保養、費用紀錄都會一起刪除。`, { okText: '刪除', danger: true });
    if (!ok) return;
    await repo.deleteVehicle(id);
    setVehicleId(null);
    bump();
    toast('已刪除車輛');
    pop();
  };

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? '車輛資料' : '新增車輛'} />
      <div className="form">
        <Field label="車輛名稱 *">
          <input className="input" value={v.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="例如：福斯、小白、機車" autoFocus={!id} />
        </Field>
        <Field group label="類型">
          <Chips<VehicleType>
            name="類型"
            value={v.type}
            onChange={(t) => set('type', t)}
            options={[
              { value: 'car', label: '🚗 汽車' },
              { value: 'scooter', label: '🛵 機車' },
            ]}
          />
        </Field>
        <Field group label="油品">
          <Chips<FuelType> name="油品" value={v.fuelType} onChange={(t) => set('fuelType', t)} options={FUELS} />
        </Field>
        <Field group label="常去加油" hint="記加油時自動帶入中油當週價格">
          <Chips<'full' | 'self'>
            name="常去加油"
            value={v.selfService ? 'self' : 'full'}
            onChange={(t) => set('selfService', t === 'self')}
            options={[
              { value: 'full', label: '中油' },
              { value: 'self', label: '中油自助' },
            ]}
          />
        </Field>
        <Field label="目前里程（公里）" hint="之後記加油、保養時會自動更新">
          <NumInput value={odo} onChange={(x) => { setOdo(x); setOdoTouched(true); }} placeholder="例如 78563" ariaLabel="目前里程" />
        </Field>

        <h3 className="form-section">到期提醒（選填）</h3>
        <Field label="保險到期日">
          <input className="input" type="date" value={v.insuranceDue ?? ''} onChange={(e) => set('insuranceDue', e.target.value || undefined)} />
        </Field>
        <Field label="驗車日期">
          <input className="input" type="date" value={v.inspectionDue ?? ''} onChange={(e) => set('inspectionDue', e.target.value || undefined)} />
        </Field>
        <div className="two">
          <Field label="下次保養里程">
            <NumInput value={serviceOdo} onChange={setServiceOdo} placeholder="例如 82979" ariaLabel="下次保養里程" />
          </Field>
          <Field label="或下次保養日期">
            <input className="input" type="date" value={v.serviceDueDate ?? ''} onChange={(e) => set('serviceDueDate', e.target.value || undefined)} />
          </Field>
        </div>

        <h3 className="form-section">車輛資訊（選填）</h3>
        <div className="two">
          <Field label="廠牌">
            <input className="input" value={v.brand ?? ''} onChange={(e) => set('brand', e.target.value)} placeholder="VW" />
          </Field>
          <Field label="車型">
            <input className="input" value={v.model ?? ''} onChange={(e) => set('model', e.target.value)} placeholder="Polo" />
          </Field>
        </div>
        <Field label="車牌">
          <input className="input" value={v.plate ?? ''} onChange={(e) => set('plate', e.target.value.toUpperCase())} placeholder="ABC-1234" />
        </Field>
        <Field label="車身號碼（VIN）">
          <input className="input" value={v.vin ?? ''} onChange={(e) => set('vin', e.target.value.toUpperCase())} />
        </Field>
        <Field label="備註">
          <textarea className="input" rows={2} value={v.note ?? ''} onChange={(e) => set('note', e.target.value)} />
        </Field>
        {id && (
          <button className="btn danger-outline" onClick={remove}>
            刪除這台車
          </button>
        )}
      </div>
      <SaveBar onSave={save} />
    </div>
  );
}
