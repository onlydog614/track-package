import * as repo from '../../db/repo';
import { fmtDate, money, num } from '../../domain/dates';
import { useData } from '../store';
import { PageHeader } from '../components/ui';

export function ItemHistory({ item, vehicleId }: { item: string; vehicleId?: string }) {
  const rows = useData(() => repo.itemPriceHistory(item, vehicleId), [item, vehicleId]);
  if (!rows) return null;
  const prices = rows.map((r) => r.price);
  return (
    <div className="page">
      <PageHeader title={`${item} 歷次價格`} />
      <div className="stat-grid">
        <div className="stat">
          <span>最低</span>
          <strong>{money(Math.min(...prices))}</strong>
        </div>
        <div className="stat">
          <span>最高</span>
          <strong>{money(Math.max(...prices))}</strong>
        </div>
      </div>
      <ul className="list">
        {rows.map((r, i) => (
          <li key={i} className="row static">
            <span className="row-main">
              <strong>{r.shop || '—'}</strong>
              <small>
                {fmtDate(r.date)} · {num(r.odometer)} km{r.spec ? ` · ${r.spec}` : ''}
              </small>
            </span>
            <span className="row-amt">{money(r.price)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
