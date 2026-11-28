import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getSession, initialLinkType, onAuthChange } from '../data/backend'
import { closeLocalDb, openLocalDb, type LocalDb } from '../data/localDb'
import { startSync, stopSync } from '../data/sync'

interface AuthState {
  loading: boolean
  session: Session | null
  db: LocalDb | null
  needsPassword: boolean          // arrived via an invitation or reset link
  passwordSet: () => void
}

const AuthContext = createContext<AuthState>({ loading: true, session: null, db: null, needsPassword: false, passwordSet: () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<AuthState, 'needsPassword' | 'passwordSet'>>({ loading: true, session: null, db: null })
  const [needsPassword, setNeedsPassword] = useState(initialLinkType === 'invite' || initialLinkType === 'recovery')

  useEffect(() => {
    let currentUser: string | null = null
    const apply = (session: Session | null, event?: string) => {
      if (event === 'PASSWORD_RECOVERY') setNeedsPassword(true)
      if (session) {
        const db = openLocalDb(session.user.id)
        if (currentUser !== session.user.id) {
          currentUser = session.user.id
          startSync(db, session.user.id)
        }
        setState({ loading: false, session, db })
      } else {
        currentUser = null
        stopSync()
        closeLocalDb()
        setState({ loading: false, session: null, db: null })
      }
    }
    getSession().then(apply)
    return onAuthChange(apply)
  }, [])

  return <AuthContext.Provider value={{ ...state, needsPassword, passwordSet: () => setNeedsPassword(false) }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
