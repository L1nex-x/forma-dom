import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.forma.dom',
  appName: 'Форма',
  webDir: 'dist',
  android: {
    backgroundColor: '#0f1115',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0f1115',
    },
    CapacitorUpdater: {
      autoUpdate: 'off',
      statsUrl: '',
      resetWhenUpdate: true,
      http3: false,
      responseTimeout: 30,
    },
  },
};

export default config;
