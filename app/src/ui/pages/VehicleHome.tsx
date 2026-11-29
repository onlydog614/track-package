import { useState } from 'react';
import * as repo from '../../db/repo';
import type { FuelLog, ServiceRecord, Vehicle, VehicleExpense } from '../../db/types';
import { computeSegments } from '../../domain/fuel';
import { vehicleReminders } from '../../domain/reminders';
import { fmtDate, money, num } from '../../domain/dates';
import { useData, useStore } from '../store';
import { Empty, HeroTitle } from '../components/ui';
import { Icon } from '../components/icons';
import { BackupReminder } from '../components/BackupReminder';
import { FuelAnalysis } from './FuelAnalysis';
import { CostStats } from './CostStats';
import { VEXP_LABEL } from './VehicleExpenseForm';

type Sub = 'records' | 'fuel' | 'cost';
type Filter = 'all' | 'service' | 'fuel' | 'other';

export function VehicleHome() {
  const { vehicleId, setVehicleId, push } = useStore();
  const vehicles = useData(repo.listVehicles);
  const [sub, setSub] = useState<Sub>('records');

  if (!vehicles) return null;
  if (!vehicles.length)
    return (
      <div className="screen">
        <section className="hero">
          <HeroTitle title="汽機車" />
          <p className="hero-sub">加油、保養、費用一次記好</p>
        </section>
        <Empty
          icon="🚗"
          text="先新增一台車，就可以開始記加油和保養。"
          action={
            <button className="btn primary big" onClick={() => push({ name: 'vehicleForm' })}>
              ＋ 新增車輛
            </button>
          }
        />
      </div>
    );

  const v = vehicles.find((x) => x.id === vehicleId) ?? vehicles[0];

  return (
    <div className="screen">
      <section className="hero">
        <HeroTitle title="汽機車" />
        <p className="hero-sub">{v.name}，今天要記什麼？</p>
      <div className="vehicle-switch" role="tablist" aria-label="選擇車輛">
        {vehicles.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={x.id === v.id}
            className={x.id === v.id ? 'chip on' : 'chip'}
            onClick={() => setVehicleId(x.id)}
          >
            {x.type === 'car' ? '🚗' : '🛵'} {x.name}
          </button>
        ))}
        <button className="chip add" onClick={() => push({ name: 'vehicleForm' })} aria-label="新增車輛">
          ＋ 車輛
        </button>
      </div>
      </section>

      <BackupReminder />
      <Dashboard v={v} />

      <div className="round-actions">
        <button onClick={() => push({ name: 'fuelForm', vehicleId: v.id })}>
          <span className="round">{Icon.fuel()}</span>加油
        </button>
        <button onClick={() => push({ name: 'serviceForm', vehicleId: v.id })}>
          <span className="round">{Icon.wrench()}</span>保養維修
        </button>
        <button onClick={() => push({ name: 'vexpForm', vehicleId: v.id })}>
          <span className="round">{Icon.coins()}</span>其他費用
        </button>
      </div>

      <div className="segmented" role="tablist">
        {(
          [
            ['records', '紀錄'],
            ['fuel', '油耗分析'],
            ['cost', '費用統計'],
          ] as [Sub, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>
            {l}
          </button>
        ))}
      </div>

      {sub === 'records' && <Records v={v} />}
      {sub === 'fuel' && <FuelAnalysis v={v} />}
      {sub === 'cost' && <CostStats v={v} />}
    </div>
  );
}

function Dashboard({ v }: { v: Vehicle }) {
  const { push } = useStore();
  const data = useData(async () => {
    const [odo, fuel] = await Promise.all([repo.currentOdometer(v), repo.listFuel(v.id)]);
    const segs = computeSegments(fuel);
    return { odo, last: segs.length ? segs[segs.length - 1].kmPerL : null };
  }, [v.id, v.manualOdometer]);
  if (!data) return <div className="card dash" />;
  const reminders = vehicleReminders(v, data.odo);
  return (
    <section className="card dash lift">
      <div className="dash-top">
        <div className={data.last ? 'gauge' : 'gauge empty'} aria-label="上次油耗">
          <strong>{data.last ?? '--'}</strong>
          <small>公里/公升</small>
          <span className="muted">上次油耗</span>
        </div>
        <button className="odo" onClick={() => push({ name: 'vehicleForm', id: v.id })} aria-label="目前里程，點擊修改">
          <span className="muted">目前里程 ✎</span>
          <strong>{num(data.odo)}</strong>
          <small>公里</small>
        </button>
      </div>
      <div className="reminders">
        {reminders.map((r) => (
          <button key={r.label} className={`reminder ${r.level}`} onClick={() => push({ name: 'vehicleForm', id: v.id })}>
            <span>{r.label}</span>
            <strong>{r.value}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

type Row =
  | { kind: 'fuel'; date: string; data: FuelLog; kmPerL?: number }
  | { kind: 'service'; date: string; data: ServiceRecord }
  | { kind: 'other'; date: string; data: VehicleExpense };

function Records({ v }: { v: Vehicle }) {
  const { push } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const data = useData(async () => {
    const [fuel, svc, other] = await Promise.all([repo.listFuel(v.id), repo.listServices(v.id), repo.listVehicleExpenses(v.id)]);
    return { fuel, svc, other };
  }, [v.id]);
  if (!data) return null;

  const econ = new Map<string, number>();
  const segs = computeSegments(data.fuel);
  // 把油耗標在每段結束的那筆加油紀錄上
  const sorted = [...data.fuel].sort((a, b) => a.odometer - b.odometer);
  segs.forEach((s) => {
    const log = sorted.find((l) => l.odometer === s.endOdometer && l.isFull);
    if (log) econ.set(log.id, s.kmPerL);
  });

  const rows: Row[] = [
    ...data.fuel.map((d) => ({ kind: 'fuel' as const, date: d.date, data: d, kmPerL: econ.get(d.id) })),
    ...data.svc.map((d) => ({ kind: 'service' as const, date: d.date, data: d })),
    ...data.other.map((d) => ({ kind: 'other' as const, date: d.date, data: d })),
  ]
    .filter((r) => filter === 'all' || r.kind === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || ('odometer' in b.data && 'odometer' in a.data ? b.data.odometer - a.data.odometer : 0));

  const counts = { all: data.fuel.length + data.svc.length + data.other.length, service: data.svc.length, fuel: data.fuel.length, other: data.other.length };

  return (
    <section>
      <div className="filter-row">
        {(
          [
            ['all', '全部'],
            ['service', '🔧 保養'],
            ['fuel', '⛽ 加油'],
            ['other', '🧾 其他'],
          ] as [Filter, string][]
        ).map(([k, l]) => (
          <button key={k} className={filter === k ? 'chip on' : 'chip'} onClick={() => setFilter(k)}>
            {l} {counts[k]}
          </button>
        ))}
      </div>
      {!rows.length && <Empty icon="📝" text="還沒有紀錄，點上方按鈕新增。" />}
      <ul className="list">
        {rows.map((r) => {
          if (r.kind === 'fuel') {
            const f = r.data;
            return (
              <li key={f.id}>
                <button className="row" onClick={() => push({ name: 'fuelForm', vehicleId: v.id, id: f.id })}>
                  <span className="row-icon fuel" aria-hidden>⛽</span>
                  <span className="row-main">
                    <strong>加油 {num(f.liters, 2)} L{!f.isFull && <em className="tag">未加滿</em>}</strong>
                    <small>
                      {fmtDate(f.date)} · {num(f.odometer)} km{r.kmPerL ? ` · ${r.kmPerL} km/L` : ''}
                    </small>
                  </span>
                  <span className="row-amt">{money(f.total)}</span>
                </button>
              </li>
            );
          }
          if (r.kind === 'service') {
            const s = r.data;
            return (
              <li key={s.id}>
                <button className="row" onClick={() => push({ name: 'serviceForm', vehicleId: v.id, id: s.id })}>
                  <span className="row-icon service" aria-hidden>🔧</span>
                  <span className="row-main">
                    <strong>
                      {s.title || s.shop || '保養維修'}
                      {s.photos.length > 0 && <em className="tag">📎{s.photos.length}</em>}
                    </strong>
                    <small>
                      {fmtDate(s.date)} · {num(s.odometer)} km
                      {s.title && s.shop ? ` · ${s.shop}` : ''}
                      {s.items.length ? ` · ${s.items.map((i) => i.name).join('、')}` : ''}
                    </small>
                  </span>
                  <span className="row-amt">{money(s.total)}</span>
                </button>
              </li>
            );
          }
          const e = r.data;
          return (
            <li key={e.id}>
              <button className="row" onClick={() => push({ name: 'vexpForm', vehicleId: v.id, id: e.id })}>
                <span className="row-icon other" aria-hidden>🧾</span>
                <span className="row-main">
                  <strong>{VEXP_LABEL[e.type]}</strong>
                  <small>
                    {fmtDate(e.date)}
                    {e.note ? ` · ${e.note}` : ''}
                  </small>
                </span>
                <span className="row-amt">{money(e.amount)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
