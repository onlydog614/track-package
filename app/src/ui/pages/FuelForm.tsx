import { useEffect, useRef, useState } from 'react';
import * as repo from '../../db/repo';
import type { FuelLog, FuelType } from '../../db/types';
import { nextWeekChange, priceFor, type FuelPriceWeek, type PriceInfo } from '../../domain/fuelPrices';
import { SNAPSHOT, loadFuelPrices } from '../fuelPrices';
import { computeSegments, sortLogs } from '../../domain/fuel';
import { fmtDate, today, num } from '../../domain/dates';
import { useStore } from '../store';
import { Field, NumInput, PageHeader, SaveBar, toNum } from '../components/ui';

const FUEL_LABEL: Record<FuelType, string> = { '92': '92', '95': '95', '98': '98', diesel: '超級柴油', ev: '電' };
const PAYMENTS = ['中油Pay', '現金', '信用卡', '其他'];

export function FuelForm({ vehicleId, id }: { vehicleId: string; id?: string }) {
  const { pop, bump, toast, confirm } = useStore();
  const [date, setDate] = useState(today());
  const [odo, setOdo] = useState('');
  const [liters, setLiters] = useState('');
  const [price, setPrice] = useState('');
  const [total, setTotal] = useState('');
  const [isFull, setIsFull] = useState(true);
  const [missed, setMissed] = useState(false);
  const [more, setMore] = useState(false);
  const [lastLog, setLastLog] = useState<FuelLog>();
  const [station, setStation] = useState('');
  const [payment, setPayment] = useState<string>();
  const [note, setNote] = useState('');
  const [lastOdo, setLastOdo] = useState<number>();
  const [stations, setStations] = useState<string[]>([]);
  const lastEdited = useRef<'liters' | 'total'>('liters');
  // 等車輛資料讀好再顯示，第一個畫面就帶好油價（不會閃一下）
  const [loaded, setLoaded] = useState(false);
  const [fuelType, setFuelType] = useState<FuelType>('95');
  const [priceHistory, setPriceHistory] = useState<FuelPriceWeek[]>(SNAPSHOT);
  const historyRef = useRef(priceHistory);
  historyRef.current = priceHistory;
  const priceTouched = useRef(!!id);
  const officialRef = useRef<PriceInfo | null>(null);
  const [selfService, setSelfService] = useState(false);
  // 預設只要填金額：公升用單價自動換算。要手動改公升／單價時才展開（會記住）
  const [manual, setManual] = useState<boolean>(() => {
    if (id) return true;
    try {
      return localStorage.getItem('tp.fuelManual') === '1';
    } catch {
      return false;
    }
  });
  const setManualPref = (v: boolean) => {
    setManual(v);
    try {
      localStorage.setItem('tp.fuelManual', v ? '1' : '0');
    } catch {
      /* 忽略 */
    }
  };
  const [lastPrice, setLastPrice] = useState<number>();

  useEffect(() => {
    repo.listFuel(vehicleId).then(async (logs) => {
      const v = await repo.getVehicle(vehicleId);
      const sorted = sortLogs(logs);
      if (v) {
        setFuelType(v.fuelType);
        setSelfService(!!v.selfService);
      }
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
        setMissed(!!f.missedPrevious);
        setMore(!!(f.station || f.note));
        setStation(f.station ?? '');
        setPayment(f.payment);
        setNote(f.note ?? '');
        setLoaded(true);
        return;
      }
      const last = sorted[sorted.length - 1];
      if (v) setLastOdo(await repo.currentOdometer(v));
      // 單價：有中油牌價就用牌價；沒有（例如電動車、查不到）才用上次單價
      const off = v ? priceFor(historyRef.current, v.fuelType, today(), !!v.selfService) : null;
      if (off) setPrice(String(off.price));
      else if (last) setPrice(String(last.pricePerLiter));
      if (last) {
        setLastLog(last);
        setLastPrice(last.pricePerLiter);
        setStation(last.station ?? '');
        setPayment(last.payment);
      }
      setLoaded(true);
    });
  }, [vehicleId, id]);

  useEffect(() => {
    loadFuelPrices().then(setPriceHistory);
  }, []);

  // 中油當週牌價：新增時自動帶入（使用者自己改過單價就不再覆蓋）
  const official = priceFor(priceHistory, fuelType, date, selfService);
  const nextWeek = nextWeekChange(priceHistory, fuelType, date);
  officialRef.current = official;
  useEffect(() => {
    if (!official || priceTouched.current) return;
    const p = String(official.price);
    setPrice(p);
    recalc(liters, p, total, 'price');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [official?.price]);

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
    if (!Number.isFinite(T) && !Number.isFinite(L)) return toast('請輸入金額');
    if (!Number.isFinite(L) || L <= 0) {
      setManualPref(true);
      return toast('查不到油價，請再填單價或公升');
    }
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
      missedPrevious: missed || undefined,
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

  const P = toNum(price);
  const hasPrice = Number.isFinite(P) && P > 0;
  const showFields = manual || !hasPrice;
  const priceSource =
    official && P === official.price
      ? `${official.selfService ? '中油自助' : '中油'} ${FUEL_LABEL[fuelType]} 牌價（${fmtDate(official.effective).slice(5)} 起）`
      : lastPrice !== undefined && P === lastPrice
        ? '上次的單價'
        : '自己填的單價';
  const applyOfficial = () => {
    if (!official) return;
    const p = String(official.price);
    setPrice(p);
    recalc(liters, p, total, 'price');
  };
  const L = toNum(liters);

  if (!loaded) return null;
  return (
    <div className="page">
      <PageHeader title={id ? '加油紀錄' : '記加油'} right={id && <button className="icon-btn" onClick={remove} aria-label="刪除">🗑</button>} />
      <div className="form">
        <div className="two">
          <div className="amount-field">
            <Field label="金額（元）">
              <NumInput value={total} onChange={(t) => { setTotal(t); recalc(liters, price, t, 'total'); }} placeholder="元" ariaLabel="金額" autoFocus={!id} />
            </Field>
          </div>
          <Field label="里程（公里）" hint={odoHint}>
            <NumInput value={odo} onChange={setOdo} placeholder={lastOdo ? String(lastOdo) : '目前里程'} ariaLabel="里程" />
          </Field>
        </div>

        {!showFields ? (
          <section className="calc-card" aria-live="polite">
            <div className="calc-row">
              <strong>{Number.isFinite(L) && L > 0 ? `≈ ${num(L, 3)} 公升` : '≈ — 公升'}</strong>
              <button className="link" onClick={() => setManualPref(true)}>
                改公升／單價
              </button>
            </div>
            <div className="calc-sub">
              {P} 元/L · {priceSource}
              {nextWeek && `・下週${nextWeek.diff === 0 ? '不調整' : `${nextWeek.diff > 0 ? '漲' : '降'} ${Math.abs(nextWeek.diff)}`}`}
            </div>
          </section>
        ) : (
          <>
            <div className="two">
              <Field label="單價（元/L）">
                <NumInput decimal value={price} onChange={(p) => { priceTouched.current = true; setPrice(p); recalc(liters, p, total, 'price'); }} placeholder="元/L" ariaLabel="單價" />
              </Field>
              <Field label="公升">
                <NumInput decimal value={liters} onChange={(l) => { setLiters(l); recalc(l, price, total, 'liters'); }} placeholder="L" ariaLabel="公升" />
              </Field>
            </div>
            <p className="field-hint">
              金額、單價、公升填任兩個，第三個自動算
              {official && (
                <>
                  <br />
                  {official.selfService ? '中油自助' : '中油'} {FUEL_LABEL[fuelType]} {official.price} 元（{fmtDate(official.effective).slice(5)} 起{official.selfService ? `，牌價 ${official.listPrice}` : ''}）
                  {P !== official.price && (
                    <button className="link" onClick={applyOfficial}>
                      套用牌價
                    </button>
                  )}
                </>
              )}
              {hasPrice && !id && (
                <>
                  <br />
                  <button className="link" onClick={() => setManualPref(false)}>
                    只填金額就好
                  </button>
                </>
              )}
            </p>
          </>
        )}
        {nextWeek && showFields && (
          <p className="field-hint">
            下週（{fmtDate(nextWeek.effective).slice(5)} 起）{nextWeek.diff === 0 ? '不調整' : `${nextWeek.diff > 0 ? '漲' : '降'} ${Math.abs(nextWeek.diff)} 元`}
          </p>
        )}
        <div className="two">
          <Field label="日期">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="付款方式">
            <select className="input" value={payment ?? ''} onChange={(e) => setPayment(e.target.value || undefined)} aria-label="付款方式">
              <option value="">未選</option>
              {PAYMENTS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="checks">
          <label className="check">
            <input type="checkbox" checked={isFull} onChange={(e) => setIsFull(e.target.checked)} />
            油箱加滿
          </label>
          <label className="check">
            <input type="checkbox" checked={missed} onChange={(e) => setMissed(e.target.checked)} />
            上次忘記記錄
          </label>
        </div>
        {!id && lastLog && (
          <section className="mini-stats" aria-label="即時油耗資訊">
            <div><span>上次加油里程</span><strong>{num(lastLog.odometer)}</strong></div>
            <div><span>行駛距離</span><strong>{distance ? `${num(distance)} km` : '—'}</strong></div>
            <div><span>預估油耗</span><strong>{distance && isFull && !missed && Number.isFinite(L) && L > 0 ? `${num(distance / L, 2)} km/L` : '—'}</strong></div>
            <div><span>每公里成本</span><strong>{distance && Number.isFinite(toNum(total)) && !missed ? `${num(toNum(total) / distance, 2)} 元` : '—'}</strong></div>
          </section>
        )}
        <button className="link more-toggle" onClick={() => setMore((m) => !m)} aria-expanded={more}>
          進階設定（加油站、備註）{more ? '▴' : '▾'}
        </button>
        {more && <div className="two">
          <Field label="加油站（選填）">
            <input className="input" list="stations" value={station} onChange={(e) => setStation(e.target.value)} placeholder="中油慶平路" />
            <datalist id="stations">
              {stations.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="備註（選填）">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>}
      </div>
      <SaveBar onSave={save} label={Number.isFinite(toNum(total)) && Number.isFinite(L) && L > 0 ? `儲存・${num(L, 3)} 公升` : '儲存'} />
    </div>
  );
}
