import { Capacitor } from '@capacitor/core'

/** true inside the Android app (APK), false in the browser */
export const isNativeApp = Capacitor.isNativePlatform()

/** The public address of the web app. Links in emails (password reset) must point here, also from the Android app,
 *  which runs on a local origin: the APK build sets VITE_WEB_ORIGIN (see .env.example). */
const configuredOrigin = (import.meta.env.VITE_WEB_ORIGIN as string | undefined)?.replace(/\/$/, '')
export const WEB_ORIGIN = isNativeApp && configuredOrigin ? configuredOrigin : window.location.origin

declare const __BUILD_TIME__: string
/** when this version was built; shown in Settings */
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : ''
