// Mapping between the engine's short keys and the stored metric keys (day/config.ts holds the forward maps).
import { EVENT_KEY_MAP, GIRTHS, VALUE_KEY_MAP, VITALS } from '../day/config'

const inv = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [v, k]))
/** stored metric key -> engine value key (waist_cm -> waist) */
export const VALUE_BACK: Record<string, string> = inv(VALUE_KEY_MAP)
/** stored event key -> engine event id (bowel_movement -> bowel) */
export const EVENT_BACK: Record<string, string> = inv(EVENT_KEY_MAP)

/** girths and vitals with the engine's short keys */
export const GIRTHS_E: [string, string][] = GIRTHS.map(([k, l]) => [VALUE_BACK[k] ?? k, l])
export const VITALS_E: [string, string, string][] = VITALS.map(([k, l, u]) => [VALUE_BACK[k] ?? k, l, u])
