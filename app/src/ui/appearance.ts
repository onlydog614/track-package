/** 外觀：風格（配色）與深淺色模式，存在這支手機 */
export type StyleName = 'sunny' | 'classic' | 'mint' | 'mono';
export type ModeName = 'system' | 'light' | 'dark';

export const STYLES: { value: StyleName; label: string; swatch: string }[] = [
  { value: 'sunny', label: '活力黃', swatch: '#ffc629' },
  { value: 'classic', label: '經典藍', swatch: '#2f5d8a' },
  { value: 'mint', label: '清新綠', swatch: '#14775f' },
  { value: 'mono', label: '簡約灰', swatch: '#2b2d31' },
];

const KEY_STYLE = 'tp.style';
const KEY_MODE = 'tp.mode';
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 忽略 */
  }
};

export function currentStyle(): StyleName {
  return (get(KEY_STYLE) as StyleName) || 'sunny';
}
export function currentMode(): ModeName {
  return (get(KEY_MODE) as ModeName) || 'system';
}

export function applyAppearance(style = currentStyle(), mode = currentMode()) {
  const root = document.documentElement;
  if (style === 'sunny') root.removeAttribute('data-style');
  else root.setAttribute('data-style', style);
  // 「跟隨系統」不動 data-theme（內嵌在 claude.ai 時由外層設定）
  if (mode !== 'system') root.setAttribute('data-theme', mode);
  else if (root.dataset.tpMode) root.removeAttribute('data-theme');
  root.dataset.tpMode = mode;
  requestAnimationFrame(() => {
    const hero = getComputedStyle(root).getPropertyValue('--hero').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hero || '#ffc629');
  });
}

export function saveAppearance(style: StyleName, mode: ModeName) {
  set(KEY_STYLE, style);
  set(KEY_MODE, mode);
  applyAppearance(style, mode);
}
