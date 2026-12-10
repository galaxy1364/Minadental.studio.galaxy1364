/**
 * MinaDental Native Mobile Packaging Configuration (Capacitor 7+ -> Android APK/AAB & iOS IPA)
 *
 * Build workflow on local workstation with Android Studio / macOS Xcode:
 *   1. npm run build
 *   2. npm run mobile:check
 *   3. npx cap sync android && (cd android && ./gradlew assembleRelease)   // Produces signed Android APK
 *   4. npx cap sync ios && npx cap open ios                                // Archive & export signed iOS IPA in Xcode
 */
const config = {
  appId: 'ir.minadental.clinic',
  appName: 'مینادنتال',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      style: 'DEFAULT',
      overlaysWebView: true,
      backgroundColor: '#0d9488',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    SplashScreen: {
      launchShowDuration: 900,
      backgroundColor: '#f8fafc',
      showSpinner: false,
    },
  },
};

export default config;
