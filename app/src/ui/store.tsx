import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

export type Route =
  | { name: 'fuelForm'; vehicleId: string; id?: string }
  | { name: 'serviceForm'; vehicleId: string; id?: string }
  | { name: 'vexpForm'; vehicleId: string; id?: string }
  | { name: 'vehicleForm'; id?: string }
  | { name: 'expenseForm'; id?: string; scan?: boolean }
  | { name: 'itemHistory'; item: string; vehicleId?: string }
  | { name: 'importHelp' }
  | { name: 'fuelImport' };

export type Tab = 'vehicle' | 'invoice' | 'settings';

interface ConfirmReq {
  message: string;
  okText: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

interface Store {
  rev: number;
  bump: () => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  /** 設定頁的齒輪：再點一次回到進設定前的分頁 */
  toggleSettings: () => void;
  stack: Route[];
  push: (r: Route) => void;
  pop: () => void;
  vehicleId: string | null;
  setVehicleId: (id: string | null) => void;
  toast: (msg: string) => void;
  confirm: (message: string, opts?: { okText?: string; danger?: boolean }) => Promise<boolean>;
}

const Ctx = createContext<Store>(null as never);
export const useStore = () => useContext(Ctx);

const LS_VEHICLE = 'tp.vehicleId';
const LS_TAB = 'tp.tab';
const lsGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* 隱私模式等情況忽略 */
  }
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [rev, setRev] = useState(0);
  const [tab, setTabState] = useState<Tab>(() => (lsGet(LS_TAB) as Tab) || 'vehicle');
  const [stack, setStack] = useState<Route[]>([]);
  const [vehicleId, setVehicleIdState] = useState<string | null>(() => lsGet(LS_VEHICLE));
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmReq, setConfirmReq] = useState<ConfirmReq | null>(null);
  const confirmRef = useRef<ConfirmReq | null>(null);
  confirmRef.current = confirmReq;
  const depth = useRef(0);
  const pendingBack = useRef(0);
  const confirmOpenedAt = useRef(0);
  const toastTimer = useRef<number>();
  // 內嵌在其他頁面（iframe）時不動瀏覽器歷史紀錄，避免影響外層頁面
  const historyOk = useRef((() => {
    try {
      return window.self === window.top;
    } catch {
      return false;
    }
  })());
  const scrolls = useRef<number[]>([]);
  const restoreScroll = () => {
    const y = scrolls.current.pop() ?? 0;
    requestAnimationFrame(() => window.scrollTo(0, y));
  };

  const bump = useCallback(() => setRev((r) => r + 1), []);
  const lastMainTab = useRef<Tab>('vehicle');
  const setTab = useCallback((t: Tab) => {
    setTabState((cur) => {
      if (cur !== 'settings') lastMainTab.current = cur;
      return t;
    });
    lsSet(LS_TAB, t);
  }, []);
  const toggleSettings = useCallback(() => {
    setTabState((cur) => {
      const next: Tab = cur === 'settings' ? lastMainTab.current : 'settings';
      if (cur !== 'settings') lastMainTab.current = cur;
      lsSet(LS_TAB, next);
      return next;
    });
  }, []);
  const setVehicleId = useCallback((id: string | null) => {
    setVehicleIdState(id);
    lsSet(LS_VEHICLE, id);
  }, []);

  // 支援 iPhone 左滑返回 / 瀏覽器返回鍵
  useEffect(() => {
    const onPop = () => {
      // 返回時若有確認視窗，視為取消
      if (confirmRef.current) {
        confirmRef.current.resolve(false);
        setConfirmReq(null);
      }
      // 自己呼叫的 history.back() 已經先扣過 depth；使用者左滑/返回鍵才在這裡扣
      if (pendingBack.current > 0) pendingBack.current--;
      else depth.current = Math.max(0, depth.current - 1);
      setStack((s) => s.slice(0, -1));
      restoreScroll();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const push = useCallback((r: Route) => {
    scrolls.current.push(window.scrollY);
    depth.current++;
    setStack((s) => [...s, r]);
    if (historyOk.current) {
      try {
        history.pushState({ tp: true }, '');
      } catch {
        historyOk.current = false;
      }
    }
    window.scrollTo(0, 0);
  }, []);
  const pop = useCallback(() => {
    // 已在主畫面就不再返回（避免離開 App）
    if (depth.current <= 0) return;
    depth.current--; // 同步扣，連點兩下也不會多退一次
    if (historyOk.current) {
      try {
        pendingBack.current++;
        history.back();
        return;
      } catch {
        pendingBack.current--;
        historyOk.current = false;
      }
    }
    setStack((s) => s.slice(0, -1));
    restoreScroll();
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const confirm = useCallback(
    (message: string, opts?: { okText?: string; danger?: boolean }) =>
      new Promise<boolean>((resolve) => {
        confirmOpenedAt.current = Date.now();
        setConfirmReq({ message, okText: opts?.okText ?? '確定', danger: opts?.danger ?? false, resolve });
      }),
    [],
  );

  const closeConfirm = (ok: boolean) => {
    confirmReq?.resolve(ok);
    setConfirmReq(null);
  };

  return (
    <Ctx.Provider value={{ rev, bump, tab, setTab, toggleSettings, stack, push, pop, vehicleId, setVehicleId, toast, confirm }}>
      {children}
      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
      {confirmReq && (
        <div className="modal-bg" onClick={() => Date.now() - confirmOpenedAt.current > 400 && closeConfirm(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <p>{confirmReq.message}</p>
            <div className="modal-actions">
              <button className="btn" onClick={() => closeConfirm(false)}>
                取消
              </button>
              <button className={confirmReq.danger ? 'btn danger' : 'btn primary'} onClick={() => closeConfirm(true)}>
                {confirmReq.okText}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** 讀取資料，任何寫入（bump）後自動重新讀取 */
/** 把讀取資料的錯誤顯示在畫面上（避免整頁空白、看不出原因） */
export function reportError(e: unknown) {
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  window.dispatchEvent(new CustomEvent('tp:error', { detail: msg }));
}

export function useData<T>(load: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const { rev } = useStore();
  const [data, setData] = useState<T>();
  useEffect(() => {
    let alive = true;
    load().then(
      (d) => alive && setData(d),
      (e) => reportError(e),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, ...deps]);
  return data;
}
