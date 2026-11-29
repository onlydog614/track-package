import type { CapacitorConfig } from '@capacitor/cli';

// iOS App 設定：把 dist/（網頁版建置結果）包進原生 App
const config: CapacitorConfig = {
  appId: 'io.github.onlydog614.lifebook',
  appName: '生活記帳本',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#0f766e',
  },
};

export default config;
