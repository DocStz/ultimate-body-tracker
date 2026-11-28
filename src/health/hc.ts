// The native Health Connect bridge (HealthConnectPlugin.kt in android/app/src/main/java).
// Exists only inside the Android app; in the browser every call fails, so screens check isNativeApp first.
import { registerPlugin } from '@capacitor/core'

export type HcSource = 'steps' | 'total_kcal' | 'resting_hr' | 'hrv'

export interface HcSample { t: number; offset?: number; value: number; app: string }

interface HealthConnectPlugin {
  availability(): Promise<{ status: 'available' | 'update_required' | 'unavailable' }>
  granted(): Promise<{ types: HcSource[]; history: boolean }>
  requestAccess(): Promise<{ types: HcSource[]; history: boolean }>
  openSettings(): Promise<void>
  /** local date-times "YYYY-MM-DDTHH:MM"; one slice per day from start */
  aggregateDaily(o: { type: 'steps' | 'total_kcal'; start: string; end: string; origins?: string[] }): Promise<{ days: { start: string; value: number }[]; apps: string[] }>
  readSamples(o: { type: 'resting_hr' | 'hrv'; startMs: number; endMs: number; origins?: string[] }): Promise<{ samples: HcSample[] }>
}

export const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnect')
