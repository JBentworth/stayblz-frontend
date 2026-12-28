import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stayblz.app',
  appName: 'Stayblz',
  webDir: 'dist',
  ios: {
    appendUserAgent: 'StayblziOSApp',
  },
  android: {
    appendUserAgent: 'StayblzAndroidApp',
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
