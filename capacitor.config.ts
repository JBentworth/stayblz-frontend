import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stayblz.app',
  appName: 'Stayblz',
  webDir: 'dist',
  appendUserAgent: 'StayblziOSApp',
  ios: {
    appendUserAgent: 'StayblziOSApp',
  },
  server: {
    url: 'https://stayblz-app.com',
    cleartext: false,
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
