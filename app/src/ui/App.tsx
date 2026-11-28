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
  }
}

const TABS: { key: Tab; icon: string; label: string }[] = [
  { key: 'vehicle', icon: '🚗', label: '汽機車' },
  { key: 'invoice', icon: '🧾', label: '發票' },
  { key: 'settings', icon: '⚙️', label: '設定' },
];

function Shell() {
  const { tab, setTab, stack } = useStore();
  const top = stack[stack.length - 1];
  return (
    <>
      {/* key 讓每次開啟新頁面都重新初始化 */}
      {top && <RoutePage key={stack.length + JSON.stringify(top)} r={top} />}
      {/* 分頁內容保留在背景，返回時維持原本的月份、篩選等狀態 */}
      <div hidden={!!top}>
      <header className="app-header">
        <h1>{TABS.find((t) => t.key === tab)!.label}</h1>
      </header>
      <main>
        {tab === 'vehicle' && <VehicleHome />}
        {tab === 'invoice' && <InvoiceHome />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
            <span aria-hidden>{t.icon}</span>
            {t.label}
          </button>
        ))}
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
