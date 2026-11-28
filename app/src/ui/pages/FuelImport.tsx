import { useEffect, useMemo, useRef, useState } from 'react';
import * as repo from '../../db/repo';
import { fuelImportWarnings, parseFuelImport } from '../../domain/fuelImport';
import { priceFor, type FuelPriceWeek } from '../../domain/fuelPrices';
import { fmtDate, money, num } from '../../domain/dates';
import { decodeCsv } from '../../domain/invoiceCsv';
import { loadFuelPrices } from '../fuelPrices';
import { useData, useStore } from '../store';
import { Chips, Field, PageHeader, SaveBar } from '../components/ui';

/** 從其他 App（例如愛車99）搬加油紀錄 */
export function FuelImport() {
  const { pop, bump, toast, vehicleId } = useStore();
  const vehicles = useData(repo.listVehicles);
  const [vid, setVid] = useState<string>();
  const [text, setText] = useState('');
  const [history, setHistory] = useState<FuelPriceWeek[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadFuelPrices().then(setHistory);
  }, []);
  const v = vehicles?.find((x) => x.id === (vid ?? vehicleId)) ?? vehicles?.[0];

  const parsed = useMemo(() => parseFuelImport(text), [text]);
  const warnings = useMemo(
    () => fuelImportWarnings(parsed.rows, (d) => (v ? priceFor(history, v.fuelType, d)?.listPrice ?? null : null)),
    [parsed, history, v],
  );

  const save = async () => {
    if (!v) return toast('請先到「設定」新增車輛');
    if (!parsed.rows.length) return toast('沒有可匯入的資料');
    const r = await repo.importFuel(
      v.id,
      parsed.rows.map(({ line: _l, ...x }) => x),
    );
    bump();
    toast(`已匯入 ${r.added} 筆到「${v.name}」${r.skipped ? `，重複略過 ${r.skipped} 筆` : ''}`);
    pop();
  };

  if (!vehicles) return null;
  return (
    <div className="page">
      <PageHeader title="匯入加油紀錄" />
      <div className="form">
        {vehicles.length > 1 && (
          <Field group label="匯入到哪台車">
            <Chips name="車輛" value={v?.id} onChange={setVid} options={vehicles.map((x) => ({ value: x.id, label: x.name }))} />
          </Field>
        )}
        <Field label="貼上資料（每行一筆：日期,里程,公升,金額）" hint="也可以加單價、加滿（是／否）欄位；第一行可放表頭">
          <textarea
            id="fuel-import-text"
            className="input mono"
            rows={7}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'2026/11/18,78563,36.208,1184\n2026/11/13,78055,29.205,955'}
          />
        </Field>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          hidden
          aria-label="選擇加油紀錄檔"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) setText(decodeCsv(await f.arrayBuffer()));
          }}
        />
        <button className="btn" onClick={() => fileRef.current?.click()}>
          選擇 CSV 檔
        </button>

        {(parsed.rows.length > 0 || parsed.errors.length > 0) && (
          <section className="card inset">
            <h2>
              預覽：{parsed.rows.length} 筆可匯入
              {warnings.size > 0 && `，${warnings.size} 筆請確認`}
              {parsed.errors.length > 0 && `，${parsed.errors.length} 行看不懂`}
            </h2>
            <ul className="list compact">
              {parsed.rows.map((r) => (
                <li key={r.line} className={warnings.has(r.line) ? 'imp warn' : 'imp'}>
                  <span className="row-main">
                    <strong>
                      {fmtDate(r.date)} · {num(r.odometer)} km
                    </strong>
                    <small>
                      {r.liters} L · {money(r.total)} · {r.pricePerLiter} 元/L{r.isFull ? '' : ' · 未加滿'}
                    </small>
                    {warnings.has(r.line) && <small className="warn-text">⚠ {warnings.get(r.line)}</small>}
                  </span>
                </li>
              ))}
              {parsed.errors.map((er) => (
                <li key={'e' + er.line} className="imp warn">
                  <span className="row-main">
                    <strong>第 {er.line} 行：{er.reason}</strong>
                    <small>{er.text}</small>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <SaveBar onSave={save} label={parsed.rows.length ? `匯入 ${parsed.rows.length} 筆${v ? `到「${v.name}」` : ''}` : '匯入'} disabled={!parsed.rows.length} />
    </div>
  );
}
