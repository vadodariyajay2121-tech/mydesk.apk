import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.mydesk.tdscompliance',
  appName: 'MyDesk',
  webDir: '../frontend',
  server: { androidScheme: 'https' },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_mydesk' }
  }
};

export default config;
