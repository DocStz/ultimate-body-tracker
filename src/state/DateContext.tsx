import { createContext, useContext, useState, type ReactNode } from 'react'
import { today } from '../lib/dates'

// The selected day is shared by all tabs.
const Ctx = createContext<{ date: string; setDate: (d: string) => void }>({ date: today(), setDate: () => {} })

export function DateProvider({ children }: { children: ReactNode }) {
  const [date, setDate] = useState(today())
  return <Ctx.Provider value={{ date, setDate }}>{children}</Ctx.Provider>
}
export const useDate = () => useContext(Ctx)
