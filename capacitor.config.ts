import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.digigram.crm',
  appName: 'DigiGram CRM',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: ['dgpcrm.negis.workers.dev'],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
