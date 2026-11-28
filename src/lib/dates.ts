// Date helpers (ISO day strings, local time).
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (s: string, n: number) => {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}
export const today = () => iso(new Date())
/** age in completed years on a day (today by default) */
export function ageAt(birth: string, d?: string): number {
  const x = parse(birth), y = parse(d || today())
  let a = y.getFullYear() - x.getFullYear()
  if (y.getMonth() < x.getMonth() || (y.getMonth() === x.getMonth() && y.getDate() < x.getDate())) a--
  return a
}
export const nowHM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const hm = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const dayDiff = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5)
export const shortDate = (d: string) => {
  const x = parse(d)
  return `${WD[x.getDay()]}, ${x.getDate()} ${MON[x.getMonth()]}`
}
export const longDate = (d: string) => {
  const x = parse(d)
  return `${WD[x.getDay()]}, ${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}`
}

/** Number formatting (en-GB grouping, fixed decimals, en dash for empty). */
export const fmt = (v: number | null | undefined, n = 0) =>
  v == null || isNaN(v) ? '–' : v.toLocaleString('en-GB', { minimumFractionDigits: n, maximumFractionDigits: n })
export const fmtAuto = (v: number) => fmt(v, v % 1 ? 1 : 0)
/** adaptive decimals for chart and table values: 2 below 10, 1 below 100, none above */
export const fmtAdaptive = (v: number) => { const a = Math.abs(v); return v.toLocaleString('en-GB', { maximumFractionDigits: a >= 100 ? 0 : a >= 10 ? 1 : 2 }) }
/** a number or null (for payload fields of unknown type) */
export const num = (v: unknown) => (typeof v === 'number' ? v : null)
