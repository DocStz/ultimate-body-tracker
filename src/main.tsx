import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow/400.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import './index.css'
import App from './App'
import { registerSW } from 'virtual:pwa-register'
import { App as NativeApp } from '@capacitor/app'
import { isNativeApp } from './lib/platform'

if (isNativeApp) {
  // Android back button: go back inside the app; on the first screen, send the app to the background
  NativeApp.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else NativeApp.minimizeApp() })
} else {
  // browser: offline cache and automatic updates (the Android app ships its files inside the APK)
  registerSW({ immediate: true })
}

// A program file of an older version can be gone after a deployment. Reload once to get the current version.
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  if (!sessionStorage.getItem('ubt.reloaded')) { sessionStorage.setItem('ubt.reloaded', '1'); window.location.reload() }
})
window.setTimeout(() => sessionStorage.removeItem('ubt.reloaded'), 10000)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
