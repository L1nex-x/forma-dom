import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.forma.dom',
  appName: 'Форма',
  webDir: 'dist',
  android: {
    backgroundColor: '#121417',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#121417',
    },
  },
};

export default config;
