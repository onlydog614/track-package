import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles.css';
import { applyAppearance } from './ui/appearance';
import { isNative } from './ui/platform';
import { requestPersistentStorage } from './ui/backupInfo';

applyAppearance();
if (isNative) document.documentElement.classList.add('native');
requestPersistentStorage();

// 任何未處理的錯誤都顯示在畫面上方，方便回報
function showError(msg: string) {
  let el = document.getElementById('tp-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tp-error';
    el.setAttribute('role', 'alert');
    el.style.cssText =
      'position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top,0px));z-index:99;background:#c0392b;color:#fff;padding:10px 12px;border-radius:10px;font:14px/1.4 -apple-system,sans-serif;white-space:pre-wrap;word-break:break-all';
    el.onclick = () => el?.remove();
    document.body.appendChild(el);
  }
  el.textContent = '發生錯誤（點此關閉，請截圖回報）\n' + msg + '\n' + navigator.userAgent;
}
window.addEventListener('tp:error', (e) => showError((e as CustomEvent<string>).detail));
window.addEventListener('error', (e) => showError(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  showError(r instanceof Error ? `${r.name}: ${r.message}` : String(r));
});

createRoot(document.getElementById('root')!).render(<App />);

// 離線使用（PWA）；在不支援的環境（例如內嵌預覽）安靜略過
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
