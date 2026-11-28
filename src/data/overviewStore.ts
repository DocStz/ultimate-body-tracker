// Overview table: the last view (synced, one per account) and saved views ("templates").
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { deleteRecord, saveRecord } from './repo'
import { randomId, stableId } from './uuid'

type Op = 'lt' | 'gt' | 'between'
export interface ColFilter { op?: Op; a?: number | null; b?: number | null; text?: string; from?: string; to?: string }
export interface OverviewState {
  cols: string[]
  sort: { col: string; dir: 'asc' | 'desc' } | null
  filters: Record<string, ColFilter>
  search: string
  widths?: Record<string, number>   // column widths in pixels, set with the mouse
}
export const DEFAULT_VIEW: OverviewState = { cols: ['weight', 'bf', 'waist', 'intake', 'bal', 'sl_h', 'rhr'], sort: { col: 'date', dir: 'desc' }, filters: {}, search: '' }

export function useOverviewStore() {
  const { db, session } = useAuth()
  const data = useLiveQuery(async () => {
    if (!db || !session) return null
    const stateId = await stableId(`${session.user.id}:overview_state`)
    const st = await db.records.get(stateId)
    const views = (await db.records.where('type').equals('overview_view').toArray()).filter((r) => !r.deleted)
      .map((r) => ({ id: r.id, name: String(r.payload.name), state: r.payload.state as unknown as OverviewState }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    return { last: st && !st.deleted ? (st.payload.state as unknown as OverviewState) : null, views }
  }, [db, session])
  const need = () => { if (!db || !session) throw new Error('Not signed in'); return { db, uid: session.user.id } }
  return {
    loaded: data != null,
    last: data?.last ?? null,
    views: data?.views ?? [],
    async saveLast(state: OverviewState) { const { db, uid } = need(); await saveRecord(db, await stableId(`${uid}:overview_state`), 'overview_state', { state }) },
    async saveView(name: string, state: OverviewState, id?: string) { const { db } = need(); await saveRecord(db, id ?? randomId(), 'overview_view', { name, state }) },
    async deleteView(id: string) { await deleteRecord(need().db, id) },
  }
}
