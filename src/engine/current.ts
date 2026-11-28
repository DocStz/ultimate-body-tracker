// The state the engine functions compute on. Screens set it from useEngineState() before calling them.
import { emptyState, type EngineState } from './types'

let state: EngineState = emptyState()
export const current = () => state
export function setEngineState(S: EngineState) { state = S }
