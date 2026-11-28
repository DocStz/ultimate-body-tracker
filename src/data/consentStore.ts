import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { saveRecord } from './repo'
import { stableId } from './uuid'
import { NOTE_VERSION } from '../legal/testerNote'

export interface Consent { document: string; version: string; lang: string; accepted_at: string }

/** undefined while loading, null if not given for the current version */
export function useConsent(): Consent | null | undefined {
  const { db } = useAuth()
  return useLiveQuery(async () => {
    if (!db) return null
    const all = await db.records.where('type').equals('consent').toArray()
    const hit = all.find((r) => !r.deleted && r.payload.document === 'tester-note' && r.payload.version === NOTE_VERSION)
    return hit ? (hit.payload as unknown as Consent) : null
  }, [db])
}

export function useConsentWriter() {
  const { db, session } = useAuth()
  return async (lang: string) => {
    if (!db || !session) return
    const id = await stableId(`${session.user.id}:consent:tester-note:${NOTE_VERSION}`)
    await saveRecord(db, id, 'consent', { document: 'tester-note', version: NOTE_VERSION, lang, accepted_at: new Date().toISOString() })
  }
}
