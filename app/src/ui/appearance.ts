/** 外觀：風格（配色）與深淺色模式，存在這支手機 */
export type StyleName = 'clean' | 'classic' | 'warm' | 'mono' | 'berry' | 'violet' | 'ocean' | 'mustard';
export type ModeName = 'system' | 'light' | 'dark';

export const STYLES: { value: StyleName; label: string; swatch: string }[] = [
  { value: 'clean', label: '墨綠', swatch: '#0f766e' },
  { value: 'classic', label: '經典藍', swatch: '#2f5d8a' },
  { value: 'warm', label: '暖橘', swatch: '#c2410c' },
  { value: 'mono', label: '石墨', swatch: '#2b2d31' },
  { value: 'berry', label: '莓果', swatch: '#be185d' },
  { value: 'violet', label: '薰衣草', swatch: '#6d28d9' },
  { value: 'ocean', label: '海洋', swatch: '#0e7490' },
  { value: 'mustard', label: '芥末', swatch: '#a16207' },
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
  // 舊版的「活力黃」「清新綠」已停用，改用預設
  const v = get(KEY_STYLE);
  return STYLES.some((x) => x.value === v) ? (v as StyleName) : 'clean';
}
export function currentMode(): ModeName {
  return (get(KEY_MODE) as ModeName) || 'system';
}

export function applyAppearance(style = currentStyle(), mode = currentMode()) {
  const root = document.documentElement;
  if (style === 'clean') root.removeAttribute('data-style');
  else root.setAttribute('data-style', style);
  // 「跟隨系統」不動 data-theme（內嵌在 claude.ai 時由外層設定）
  if (mode !== 'system') root.setAttribute('data-theme', mode);
  else if (root.dataset.tpMode) root.removeAttribute('data-theme');
  root.dataset.tpMode = mode;
  requestAnimationFrame(() => {
    const hero = getComputedStyle(root).getPropertyValue('--hero').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hero || '#f6f5f1');
  });
}

export function saveAppearance(style: StyleName, mode: ModeName) {
  set(KEY_STYLE, style);
  set(KEY_MODE, mode);
  applyAppearance(style, mode);
}
