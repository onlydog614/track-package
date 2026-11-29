import { useEffect } from 'react';
import { Icon } from './components/icons';
import { QuickAddButton } from './components/QuickAdd';
import { StoreProvider, useStore, type Route, type Tab } from './store';
import { VehicleHome } from './pages/VehicleHome';
import { InvoiceHome } from './pages/InvoiceHome';
import { Settings } from './pages/Settings';
import { VehicleForm } from './pages/VehicleForm';
import { FuelForm } from './pages/FuelForm';
import { ServiceForm } from './pages/ServiceForm';
import { VehicleExpenseForm } from './pages/VehicleExpenseForm';
import { ExpenseForm, ImportHelp } from './pages/ExpenseForm';
import { ItemHistory } from './pages/ItemHistory';
import { FuelImport } from './pages/FuelImport';

function RoutePage({ r }: { r: Route }) {
  switch (r.name) {
    case 'vehicleForm':
      return <VehicleForm id={r.id} />;
    case 'fuelForm':
      return <FuelForm vehicleId={r.vehicleId} id={r.id} />;
    case 'serviceForm':
      return <ServiceForm vehicleId={r.vehicleId} id={r.id} />;
    case 'vexpForm':
      return <VehicleExpenseForm vehicleId={r.vehicleId} id={r.id} />;
    case 'expenseForm':
      return <ExpenseForm id={r.id} scan={r.scan} />;
    case 'itemHistory':
      return <ItemHistory item={r.item} vehicleId={r.vehicleId} />;
    case 'importHelp':
      return <ImportHelp />;
    case 'fuelImport':
      return <FuelImport />;
  }
}

const TABS: { key: Tab; icon: () => JSX.Element; label: string }[] = [
  { key: 'vehicle', icon: () => Icon.car(24), label: '汽機車' },
  { key: 'invoice', icon: () => Icon.receipt(24), label: '發票' },
];

function Shell() {
  const { tab, setTab, stack } = useStore();
  const top = stack[stack.length - 1];
  // 主分頁頂端是黃色區塊、表單頁是一般底色：讓手機狀態列那一條跟著換色
  useEffect(() => {
    document.body.dataset.view = top ? 'page' : 'tab';
  }, [top]);
  return (
    <>
      {/* key 讓每次開啟新頁面都重新初始化 */}
      {top && <RoutePage key={stack.length + JSON.stringify(top)} r={top} />}
      {/* 分頁內容保留在背景，返回時維持原本的月份、篩選等狀態 */}
      <div hidden={!!top}>
      <main>
        {tab === 'vehicle' && <VehicleHome />}
        {tab === 'invoice' && <InvoiceHome />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="tabbar">
        {/* 汽機車｜＋｜發票；設定在頂部右上角 */}
        {[TABS[0], null, TABS[1]].map((t) =>
          t ? (
            <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
              <span className="tab-icon" aria-hidden>{t.icon()}</span>
              {t.label}
            </button>
          ) : (
            <div key="plus" className="tab-plus-slot">
              <QuickAddButton />
            </div>
          ),
        )}
      </nav>
      </div>
    </>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
