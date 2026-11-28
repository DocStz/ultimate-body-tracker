import type { CapacitorConfig } from '@capacitor/cli'

// Android app shell. The app inside is the same web app as the hosted version,
// built into dist/ and copied into the APK by "npx cap sync android".
const config: CapacitorConfig = {
  appId: 'app.ubt.tracker',
  appName: 'Ultimate Body Tracker',
  webDir: 'dist',
  android: {
    // the app runs on https://localhost inside the APK; it talks to Supabase exactly like the web app
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    // the screen runs edge to edge; the existing CSS (env(safe-area-inset-*)) keeps content clear of the system bars
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
}

export default config
