import { useEffect, useRef, useState } from 'react';
import * as repo from '../../db/repo';
import type { FuelLog } from '../../db/types';
import { computeSegments, sortLogs } from '../../domain/fuel';
import { today, num } from '../../domain/dates';
import { useStore } from '../store';
import { Chips, Field, NumInput, PageHeader, SaveBar, Toggle, toNum } from '../components/ui';

const PAYMENTS = ['中油Pay', '現金', '信用卡', '其他'];

export function FuelForm({ vehicleId, id }: { vehicleId: string; id?: string }) {
  const { pop, bump, toast, confirm } = useStore();
  const [date, setDate] = useState(today());
  const [odo, setOdo] = useState('');
  const [liters, setLiters] = useState('');
  const [price, setPrice] = useState('');
  const [total, setTotal] = useState('');
  const [isFull, setIsFull] = useState(true);
  const [station, setStation] = useState('');
  const [payment, setPayment] = useState<string>();
  const [note, setNote] = useState('');
  const [lastOdo, setLastOdo] = useState<number>();
  const [stations, setStations] = useState<string[]>([]);
  const lastEdited = useRef<'liters' | 'total'>('liters');
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    repo.listFuel(vehicleId).then(async (logs) => {
      const v = await repo.getVehicle(vehicleId);
      const sorted = sortLogs(logs);
      setStations([...new Set(logs.map((l) => l.station).filter(Boolean) as string[])]);
      if (id) {
        const f = logs.find((l) => l.id === id);
        if (!f) return;
        setDate(f.date);
        setOdo(String(f.odometer));
        setLiters(String(f.liters));
        setPrice(String(f.pricePerLiter));
        setTotal(String(f.total));
        setIsFull(f.isFull);
        setStation(f.station ?? '');
        setPayment(f.payment);
        setNote(f.note ?? '');
        setLoaded(true);
        return;
      }
      const last = sorted[sorted.length - 1];
      if (v) setLastOdo(await repo.currentOdometer(v));
      if (last) {
        setPrice(String(last.pricePerLiter));
        setStation(last.station ?? '');
        setPayment(last.payment);
      }
    });
  }, [vehicleId, id]);

  // 公升、單價、總額：填兩個自動算第三個
  const recalc = (l: string, p: string, t: string, edited: 'liters' | 'total' | 'price') => {
    if (edited !== 'price') lastEdited.current = edited;
    const L = toNum(l), P = toNum(p), T = toNum(t);
    if (lastEdited.current === 'liters' && Number.isFinite(L) && Number.isFinite(P)) setTotal(String(Math.round(L * P)));
    if (lastEdited.current === 'total' && Number.isFinite(T) && Number.isFinite(P) && P > 0)
      setLiters(String(Math.round((T / P) * 1000) / 1000));
  };

  const save = async () => {
    const O = toNum(odo), L = toNum(liters), P = toNum(price), T = toNum(total);
    if (!Number.isFinite(O)) return toast('請輸入里程');
    if (!Number.isFinite(L) || L <= 0) return toast(Number.isFinite(T) ? '請再填單價或公升（填兩個才能算出第三個）' : '請輸入金額、單價、公升其中兩個');
    if (!Number.isFinite(T) && !Number.isFinite(P)) return toast('請再填金額或單價');
    if (lastOdo && !id && O < lastOdo) {
      const ok = await confirm(`里程 ${num(O)} 比上次 ${num(lastOdo)} 少，確定要儲存嗎？`);
      if (!ok) return;
    }
    const log: Omit<FuelLog, 'id'> & { id?: string } = {
      id,
      vehicleId,
      date,
      odometer: O,
      liters: L,
      pricePerLiter: Number.isFinite(P) ? P : Math.round((T / L) * 10) / 10,
      total: Number.isFinite(T) ? T : Math.round(L * P),
      isFull,
      station: station.trim() || undefined,
      payment,
      note: note.trim() || undefined,
    };
    const saved = await repo.saveFuel(log);
    const segs = computeSegments(await repo.listFuel(vehicleId));
    const seg = segs.find((s) => s.endOdometer === saved.odometer);
    bump();
    toast(seg ? `已儲存・本次油耗 ${seg.kmPerL} km/L` : isFull ? '已儲存・下次加滿後就能算油耗' : '已儲存（未加滿，下次加滿時一起計算）');
    pop();
  };

  const remove = async () => {
    if (!id || !(await confirm('刪除這筆加油紀錄？', { okText: '刪除', danger: true }))) return;
    await repo.deleteFuel(id);
    bump();
    toast('已刪除');
    pop();
  };

  const distance = lastOdo && toNum(odo) > lastOdo ? toNum(odo) - lastOdo : null;
  const odoHint = distance
    ? `比上次多 ${num(distance)} km${distance > 1500 ? '，請確認沒有多打一位數' : ''}`
    : lastOdo
      ? `上次 ${num(lastOdo)}`
      : undefined;

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? '加油紀錄' : '記加油'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
      <div className="form">
        <div className="two">
          <Field label="日期">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="里程（公里）" hint={odoHint}>
            <NumInput value={odo} onChange={setOdo} placeholder={lastOdo ? String(lastOdo) : '目前里程'} ariaLabel="里程" autoFocus={!id} />
          </Field>
        </div>
        <div className="three">
          <Field label="金額">
            <NumInput value={total} onChange={(t) => { setTotal(t); recalc(liters, price, t, 'total'); }} placeholder="元" ariaLabel="金額" />
          </Field>
          <Field label="單價">
            <NumInput decimal value={price} onChange={(p) => { setPrice(p); recalc(liters, p, total, 'price'); }} placeholder="元/L" ariaLabel="單價" />
          </Field>
          <Field label="公升">
            <NumInput decimal value={liters} onChange={(l) => { setLiters(l); recalc(l, price, total, 'liters'); }} placeholder="L" ariaLabel="公升" />
          </Field>
        </div>
        <p className="field-hint">填任兩個，第三個自動算</p>
        <Toggle checked={isFull} onChange={setIsFull} label="有加滿（油耗才準）" />
        <Field group label="付款方式">
          <Chips name="付款方式" value={payment} onChange={setPayment} options={PAYMENTS.map((p) => ({ value: p, label: p }))} />
        </Field>
        <Field label="加油站（選填）">
          <input className="input" list="stations" value={station} onChange={(e) => setStation(e.target.value)} placeholder="例如：中油慶平路" />
          <datalist id="stations">
            {stations.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <Field label="備註（選填）">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <SaveBar onSave={save} />
    </div>
  );
}
