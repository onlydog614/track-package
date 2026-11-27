import { useState } from 'react';
import * as repo from '../../db/repo';
import type { Vehicle } from '../../db/types';
import { computeSegments, monthlyEconomy, summarize } from '../../domain/fuel';
import { thisMonth, num } from '../../domain/dates';
import { useData } from '../store';
import { Empty } from '../components/ui';
import { LineChart } from '../components/charts';

export function FuelAnalysis({ v }: { v: Vehicle }) {
  const logs = useData(() => repo.listFuel(v.id), [v.id]);
  const [year, setYear] = useState(thisMonth().slice(0, 4));
  if (!logs) return null;
  const segs = computeSegments(logs);
  if (!segs.length)
    return (
      <Empty
        icon="⛽"
        text={
          logs.length
            ? '再記一次「加滿」的加油，就能算出油耗（滿油法需要兩次加滿）。'
            : '還沒有加油紀錄。每次加油都「加滿」並記下里程，油耗最準。'
        }
      />
    );

  const years = [...new Set(logs.map((l) => l.date.slice(0, 4)))].sort().reverse();
  if (!years.includes(year)) years.unshift(year);
  const months = monthlyEconomy(segs, year);
  const byMonth = (m: number) => months.find((x) => x.month === `${year}-${String(m).padStart(2, '0')}`);
  const labels = Array.from({ length: 12 }, (_, i) => String(i + 1));
  const s = summarize(logs, thisMonth());

  const stats: [string, string, string][] = [
    ['平均油耗', s.overallAvg ? num(s.overallAvg, 2) : '--', '公里/公升'],
    ['上次油耗', s.last ? num(s.last.kmPerL, 2) : '--', '公里/公升'],
    ['本月用油量', s.monthUsedLiters !== null ? num(s.monthUsedLiters, 2) : '--', '公升（實際消耗）'],
    ['上次用油量', s.last ? num(s.last.liters, 2) : '--', '公升'],
    ['本月平均成本', s.monthCostPerKm !== null ? num(s.monthCostPerKm, 2) : '--', '元/公里'],
    ['上次平均成本', s.last ? num(s.last.costPerKm, 2) : '--', '元/公里'],
    ['本月加油量', num(s.monthFilledLiters, 2), '公升（實際加入）'],
    ['總加油量', num(s.totalFilledLiters, 2), '公升'],
    ['平均加油間隔', s.avgIntervalDays !== null ? num(s.avgIntervalDays, 1) : '--', '天'],
    ['平均加油里程', s.avgIntervalKm !== null ? num(s.avgIntervalKm) : '--', '公里/次'],
  ];

  return (
    <section>
      <div className="card">
        <div className="card-title">
          <h2>年度油耗</h2>
          <select className="select" value={year} onChange={(e) => setYear(e.target.value)} aria-label="年份">
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        {months.length ? (
          <LineChart
            labels={labels}
            unit="km/L"
            series={[
              { name: '最佳', color: 'var(--c-best)', values: labels.map((_, i) => byMonth(i + 1)?.best ?? null) },
              { name: '平均', color: 'var(--c-avg)', values: labels.map((_, i) => byMonth(i + 1)?.avg ?? null) },
              { name: '最差', color: 'var(--c-worst)', values: labels.map((_, i) => byMonth(i + 1)?.worst ?? null) },
            ]}
          />
        ) : (
          <p className="muted center">{year} 年沒有可計算的油耗</p>
        )}
      </div>
      <div className="stat-grid">
        {stats.map(([l, val, u]) => (
          <div className="stat" key={l}>
            <span>{l}</span>
            <strong>{val}</strong>
            <small>{u}</small>
          </div>
        ))}
      </div>
    </section>
  );
}
