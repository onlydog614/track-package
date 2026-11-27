import * as repo from '../../db/repo';
import type { Vehicle } from '../../db/types';
import { money, shiftMonth, thisMonth } from '../../domain/dates';
import { useData, useStore } from '../store';
import { StackedBars } from '../components/charts';

export function CostStats({ v }: { v: Vehicle }) {
  const { push } = useStore();
  const data = useData(async () => {
    const [fuel, svc, other] = await Promise.all([repo.listFuel(v.id), repo.listServices(v.id), repo.listVehicleExpenses(v.id)]);
    return { fuel, svc, other };
  }, [v.id]);
  if (!data) return null;

  const now = thisMonth();
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(now, i - 11));
  const sumBy = <T,>(arr: T[], date: (t: T) => string, amt: (t: T) => number, prefix: string) =>
    arr.filter((x) => date(x).startsWith(prefix)).reduce((a, x) => a + amt(x), 0);
  const fuelM = months.map((m) => sumBy(data.fuel, (x) => x.date, (x) => x.total, m));
  const svcM = months.map((m) => sumBy(data.svc, (x) => x.date, (x) => x.total, m));
  const othM = months.map((m) => sumBy(data.other, (x) => x.date, (x) => x.amount, m));

  const year = now.slice(0, 4);
  const yFuel = sumBy(data.fuel, (x) => x.date, (x) => x.total, year);
  const ySvc = sumBy(data.svc, (x) => x.date, (x) => x.total, year);
  const yOth = sumBy(data.other, (x) => x.date, (x) => x.amount, year);
  const mTotal = fuelM[11] + svcM[11] + othM[11];

  // 品項比價：所有保養品項
  const items = new Map<string, { count: number; last: number; date: string }>();
  data.svc.forEach((s) =>
    s.items.forEach((i) => {
      const cur = items.get(i.name);
      if (!cur || s.date > cur.date) items.set(i.name, { count: (cur?.count ?? 0) + 1, last: i.price, date: s.date });
      else cur.count++;
    }),
  );

  return (
    <section>
      <div className="stat-grid">
        <div className="stat">
          <span>本月車輛費用</span>
          <strong>{money(mTotal)}</strong>
          <small>加油＋保養＋其他</small>
        </div>
        <div className="stat">
          <span>{year} 年累計</span>
          <strong>{money(yFuel + ySvc + yOth)}</strong>
          <small>
            油 {money(yFuel)}・修 {money(ySvc)}・其他 {money(yOth)}
          </small>
        </div>
      </div>
      <div className="card">
        <h2>近 12 個月</h2>
        <StackedBars
          labels={months.map((m) => String(Number(m.slice(5))))}
          series={[
            { name: '加油', color: 'var(--c-fuel)', values: fuelM },
            { name: '保養維修', color: 'var(--c-service)', values: svcM },
            { name: '其他', color: 'var(--c-other)', values: othM },
          ]}
        />
      </div>
      <div className="card">
        <h2>保養品項比價</h2>
        {!items.size && <p className="muted">記錄保養工單的品項後，這裡可以看每個品項的歷次價格。</p>}
        <ul className="list compact">
          {[...items.entries()]
            .sort((a, b) => b[1].count - a[1].count)
            .map(([name, info]) => (
              <li key={name}>
                <button className="row" onClick={() => push({ name: 'itemHistory', item: name, vehicleId: v.id })}>
                  <span className="row-main">
                    <strong>{name}</strong>
                    <small>共 {info.count} 次</small>
                  </span>
                  <span className="row-amt">上次 {money(info.last)} ›</span>
                </button>
              </li>
            ))}
        </ul>
      </div>
    </section>
  );
}
