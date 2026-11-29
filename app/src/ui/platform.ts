/** 執行環境判斷：iOS App（Capacitor）／一般網頁 */
import { Capacitor } from '@capacitor/core';

export const isNative = (() => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
})();

/** 網頁版放在 GitHub Pages；iOS App 內沒有網站檔案，要讀網站上的資料（例如每週油價） */
export const WEB_BASE = 'https://onlydog614.github.io/track-package/';

export function webUrl(path: string): string {
  return isNative ? WEB_BASE + path.replace(/^\.\//, '') : path;
}
