import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import * as repo from '../../db/repo';
import { useData, useStore } from '../store';
import { Icon } from './icons';

/** 底部選單中間的「＋」：任何畫面都能直接新增 */
export function QuickAddButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="tab-plus" aria-label="快速新增" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      {/* 放到 body 底下，避免被底部選單的樣式與定位影響 */}
      {open && createPortal(<QuickAddSheet onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function QuickAddSheet({ onClose }: { onClose: () => void }) {
  const { push, vehicleId, setVehicleId } = useStore();
  const vehicles = useData(repo.listVehicles);
  const v = vehicles?.find((x) => x.id === vehicleId) ?? vehicles?.[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const go = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="快速新增" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden />
        <section className="sheet-sec">
          <div className="sheet-head">
            <h2>汽機車</h2>
            {vehicles && vehicles.length > 1 && (
              <div className="sheet-cars" role="radiogroup" aria-label="記到哪台車">
                {vehicles.map((x) => (
                  <button key={x.id} role="radio" aria-checked={x.id === v?.id} className={x.id === v?.id ? 'chip on' : 'chip'} onClick={() => setVehicleId(x.id)}>
                    {x.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {v ? (
            <div className="round-actions">
              <button onClick={() => go(() => push({ name: 'fuelForm', vehicleId: v.id }))}>
                <span className="round">{Icon.fuel()}</span>加油
              </button>
              <button onClick={() => go(() => push({ name: 'serviceForm', vehicleId: v.id }))}>
                <span className="round">{Icon.wrench()}</span>保養維修
              </button>
              <button onClick={() => go(() => push({ name: 'vexpForm', vehicleId: v.id }))}>
                <span className="round">{Icon.coins()}</span>其他費用
              </button>
            </div>
          ) : (
            <button className="btn primary big" onClick={() => go(() => push({ name: 'vehicleForm' }))}>
              ＋ 先新增一台車
            </button>
          )}
        </section>
        <section className="sheet-sec">
          <div className="sheet-head">
            <h2>發票</h2>
          </div>
          <div className="round-actions">
            <button onClick={() => go(() => push({ name: 'expenseForm', scan: true }))}>
              <span className="round">{Icon.scan()}</span>掃發票
            </button>
            <button onClick={() => go(() => push({ name: 'expenseForm' }))}>
              <span className="round">{Icon.camera()}</span>記一筆
            </button>
            <span aria-hidden />
          </div>
        </section>
        <button className="btn big" onClick={onClose}>
          取消
        </button>
      </div>
    </div>
  );
}
