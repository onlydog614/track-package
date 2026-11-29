import { useRef, useState, type ReactNode } from 'react';
import { useStore } from '../store';
import { Icon } from './icons';

export function PageHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { pop } = useStore();
  return (
    <header className="page-header">
      <button className="icon-btn" onClick={pop} aria-label="返回">
        ‹
      </button>
      <h1>{title}</h1>
      <div className="page-header-right">{right}</div>
    </header>
  );
}

export function Field({ label, hint, children, group }: { label: string; hint?: ReactNode; children: ReactNode; group?: boolean }) {
  // 選項按鈕群組不能包在 <label> 裡，否則點標題會誤選第一個選項
  if (group)
    return (
      <div className="field" role="group" aria-label={label}>
        <span className="field-label">{label}</span>
        {children}
        {hint && <span className="field-hint">{hint}</span>}
      </div>
    );
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  name,
}: {
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
  name?: string;
}) {
  return (
    <div className="chips" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'chip on' : 'chip'}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** 數字輸入：手機跳出數字鍵盤，空字串代表未填 */
export function NumInput({
  value,
  onChange,
  placeholder,
  decimal = false,
  ariaLabel,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  decimal?: boolean;
  ariaLabel?: string;
  autoFocus?: boolean;
}) {
  const blocked = useRef<string | null>(null);
  return (
    <input
      className="input"
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      onChange={(e) => {
        const next = cleanNumber(e.target.value, decimal);
        // 整數欄：打了小數點後，後面再打的數字不要接到整數後面
        if (!decimal) {
          const hasDot = /[.．。]/.test(e.target.value);
          if (hasDot) blocked.current = next;
          else if (blocked.current !== null && next.length > blocked.current.length && next.startsWith(blocked.current)) return;
          else blocked.current = null;
        }
        onChange(next);
      }}
    />
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="toggle-row" onClick={() => onChange(!checked)}>
      <span>{label}</span>
      <span className={checked ? 'toggle on' : 'toggle'} />
    </button>
  );
}

export function SaveBar({ onSave, label = '儲存', disabled }: { onSave: () => void; label?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="save-bar">
      <button
        className="btn primary big"
        disabled={disabled || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onSave();
          } finally {
            setBusy(false);
          }
        }}
      >
        {label}
      </button>
    </div>
  );
}

export function Empty({ icon, text, action }: { icon: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden>
        {icon}
      </div>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function MonthPicker({ month, onChange, label }: { month: string; onChange: (m: string) => void; label: string }) {
  const [y, m] = month.split('-').map(Number);
  const shift = (d: number) => {
    const dt = new Date(y, m - 1 + d, 1);
    onChange(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  };
  return (
    <div className="month-picker">
      <button className="icon-btn" onClick={() => shift(-1)} aria-label="上個月">
        ‹
      </button>
      <span>{label}</span>
      <button className="icon-btn" onClick={() => shift(1)} aria-label="下個月">
        ›
      </button>
    </div>
  );
}

/** 全形轉半形、去掉千分位與其他字元；整數欄位遇到小數點只取整數部分 */
export function cleanNumber(raw: string, decimal: boolean): string {
  let v = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/[^\d.]/g, '');
  if (!decimal) return v.split('.')[0];
  v = v.replace(/(\..*)\./g, '$1');
  return v;
}

export const toNum = (s: string) => (s.trim() === '' ? NaN : Number(s));

/** 頂部區塊的標題列：右上角是設定 */
export function HeroTitle({ title }: { title: string }) {
  const { tab, toggleSettings } = useStore();
  return (
    <div className="hero-top">
      <h1>{title}</h1>
      <button
        className={tab === 'settings' ? 'hero-gear on' : 'hero-gear'}
        aria-label={tab === 'settings' ? '關閉設定' : '設定'}
        aria-current={tab === 'settings' ? 'page' : undefined}
        onClick={toggleSettings}
      >
        {Icon.gear(24)}
      </button>
    </div>
  );
}
