import { useMemo, useState, type ReactNode } from 'react'
import { Ruler } from '../components/Ruler'
import { Chip, Section } from '../components/ui'
import { uiGet, uiSet } from '../data/dayStore'
import { MEALS } from '../food/config'
import { MON, addDays, dayDiff, fmt, fmtAdaptive, longDate, parse, shortDate, today } from '../lib/dates'
import * as E from '../engine'
import { useInsulinShown } from '../day/visibility'

type Any = Record<string, any>
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const DEF_A = { x: 'caf_s', y: 'rhr', y2: 'none', smooth: false, lag: 0, range: 0, mode: 'level', ax: {}, src: 'mine', ehbW: true }

export function Analysis() {
  const insOn = useInsulinShown()
  const real = E.useEngineState()
  const [A, setA0] = useState<Any>({ ...DEF_A, ...uiGet('ana', {}) })
  const setA = (patch: Any) => { const n = { ...A, ...patch }; setA0(n); uiSet('ana', n) }
  const demo = useMemo(() => (A.src === 'demo' && real ? (E.setEngineState(real), E.exampleData()) : null), [A.src, real])
  const [pt, setPt] = useState<string>('Tap a dot to see its day.')
  if (!real) return <><Ruler title="Analysis" /><div className="note">Loading…</div></>
  E.setEngineState(real)
  const S = demo ?? real
  const V: Any[] = E.anaVars(S)
  const byId = Object.fromEntries(V.map((v) => [v.id, v]))
  const x = A.x !== '__date' && !byId[A.x] ? V[0].id : A.x
  const y = byId[A.y] ? A.y : V[1].id
  const y2 = !A.y2 || (A.y2 !== 'none' && !byId[A.y2]) ? 'none' : A.y2
  const isTime = x === '__date'
  const sp = typeof A.range === 'string' ? (real.sprints || []).find((s: Any) => `sp:${s.id}` === A.range) : null
  const range = typeof A.range === 'string' && A.range !== 'custom' && !sp ? 0 : A.range
  const custom = range === 'custom'
  const from: string = A.from || addDays(today(), -89), to: string = A.to || today()
  const inPeriod = (d: string) => {
    const t = today()
    if (d > t) return false
    if (sp) return d >= sp.start && d <= E.sprintEnd(sp)
    if (custom) return d >= from && d <= to
    return !range || d > addDays(t, -(range as number))
  }
  const keys = [...new Set([...Object.keys(S.days), ...Object.keys(S.log), ...Object.keys(S.sessions), ...Object.keys(S.suppLog || {})])].filter(inPeriod).sort()
  const lab = (v: Any) => v.label + (v.unit ? ` (${v.unit})` : '')
  const rng = (v: number[], lo?: number | null, hi?: number | null) => {
    const mn = Math.min(...v), mx = Math.max(...v), pad = (mx - mn || Math.abs(mx) || 1) * 0.06, au = E.niceScale(mn - pad, mx + pad, 5)
    let a = lo != null ? lo : au.lo, b = hi != null ? hi : au.hi
    if (!(b > a)) { a = au.lo; b = au.hi }
    return { lo: a, hi: b, step: E.niceScale(a, b, 5).step }
  }
  const ax = A.ax || {}
  const res = isTime ? drawTime() : drawScatter()

  function drawTime(): { svg?: string; pts: Any[]; stats?: ReactNode; hint: string; empty?: string } {
    const vs = [byId[y], y2 !== 'none' ? byId[y2] : null].filter(Boolean), col = ['var(--blue)', 'var(--grey)']
    const ser = vs.map((v: Any) => keys.map((d) => ({ d, v: v.fn(d) })).filter((p) => p.v != null && isFinite(p.v))), allD = ser.flatMap((a) => a.map((p) => p.d)).sort()
    const pts: Any[] = []
    if (allD.length < 2) return { pts, hint: '', empty: `Fewer than 2 days with a value in this period.${A.src === 'mine' ? ' Switch to “Example data” to see how this screen works.' : ''}` }
    const d0 = allD[0], d1 = allD[allD.length - 1], ix = (d: string) => dayDiff(d, d0), N = Math.max(1, ix(d1)), two = vs.length > 1, W = 500, H = 390, L = 56, Rm = two ? 62 : 14, T = 12, B = 40
    const Ys = ser.map((a, k) => (a.length ? rng(a.map((p) => p.v), k ? ax.z0 : ax.y0, k ? ax.z1 : ax.y1) : null))
    const px = (i: number) => L + (W - L - Rm) * i / N, py = (v: number, k: number) => T + (H - T - B) * (Ys[k]!.hi - v) / (Ys[k]!.hi - Ys[k]!.lo), dec = (st: number) => (st >= 1 ? 0 : st >= 0.1 ? 1 : 2)
    let g = `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${W - L - Rm}" height="${H - T - B}"/></clipPath></defs>`
    Ys.forEach((Y, k) => {
      if (!Y) return
      for (let v = Math.ceil(Y.lo / Y.step - 1e-9) * Y.step; v <= Y.hi + 1e-9; v += Y.step) {
        const yy = py(v, k)
        if (k === 0) g += `<line x1="${L}" x2="${W - Rm}" y1="${yy}" y2="${yy}" stroke="var(--line)"/>`
        g += `<text x="${k ? W - Rm + 6 : L - 6}" y="${yy + 4}" text-anchor="${k ? 'start' : 'end'}" font-size="12" fill="${two ? col[k] : 'var(--muted)'}">${fmt(Math.abs(v) < 1e-9 ? 0 : v, dec(Y.step))}</text>`
      }
      g += `<text transform="translate(${k ? W - 14 : 14} ${(T + H - B) / 2}) rotate(${k ? 90 : -90})" text-anchor="middle" font-size="13" fill="${two ? col[k] : 'var(--ink)'}">${esc(lab(vs[k]))}</text>`
    })
    const stepD = Math.max(1, Math.ceil(N / 5))
    for (let i = 0; i <= N; i += stepD) { const xx = parse(addDays(d0, i)); g += `<line x1="${px(i)}" x2="${px(i)}" y1="${H - B}" y2="${H - B + 5}" stroke="var(--muted)"/><text x="${px(i)}" y="${H - B + 20}" text-anchor="middle" font-size="12" fill="var(--muted)">${xx.getDate()} ${MON[xx.getMonth()]}</text>` }
    g += '<g clip-path="url(#plot)">'
    let hidden = 0
    ser.forEach((a, k) => {
      if (!Ys[k]) return
      let path = '', prev: number | null = null
      if (A.smooth) {
        const m: Record<number, number> = {}
        a.forEach((p) => { m[ix(p.d)] = p.v })
        let open = false
        for (let i = 0; i <= N; i++) { let q = 0, c = 0; for (let j = i - 6; j <= i; j++) if (m[j] != null) { q += m[j]; c++ } if (c >= 3) { path += `${open ? 'L' : 'M'}${px(i).toFixed(1)} ${py(q / c, k).toFixed(1)}`; open = true } else open = false }
      } else a.forEach((p) => { const i = ix(p.d); path += `${prev != null && i - prev <= 7 ? 'L' : 'M'}${px(i).toFixed(1)} ${py(p.v, k).toFixed(1)}`; prev = i })
      g += `<path d="${path}" fill="none" stroke="${col[k]}" stroke-width="${A.smooth ? 2.6 : 1.8}" stroke-linejoin="round"/>`
      a.forEach((p) => {
        if (p.v < Ys[k]!.lo || p.v > Ys[k]!.hi) hidden++
        pts.push({ d: p.d, txt: `${vs[k].label} = ${fmtAdaptive(p.v)}${vs[k].unit ? ` ${vs[k].unit}` : ''}` })
        g += `<circle data-i="${pts.length - 1}" cx="${px(ix(p.d)).toFixed(1)}" cy="${py(p.v, k).toFixed(1)}" r="${A.smooth ? 3 : 4}" fill="${col[k]}" fill-opacity="${A.smooth ? 0.3 : 0.85}" data-o="${A.smooth ? 0.3 : 0.85}"/>`
      })
    })
    const legend = two ? `<div class="legend" style="padding:0 8px 6px">${vs.map((v: Any, k: number) => `<span style="color:${col[k]}"><i style="border-color:${col[k]};border-top-width:3px"></i>${esc(lab(v))}${k ? ', right axis' : ', left axis'}</span>`).join('')}</div>` : ''
    const svg = `${legend}<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Time lapse" style="min-width:320px;font-family:var(--sans)">${g}</g></svg>`
    const sg = (v: number, u?: string) => `${v < 0 ? '−' : '+'}${fmtAdaptive(Math.abs(v))}${u ? ` ${u}` : ''}`
    const describe = (v: Any, a: Any[], k: number) => {
      const n = a.length, f = a[0], l = a[n - 1], vals = a.map((p) => p.v), mean = vals.reduce((q: number, z: number) => q + z, 0) / n, span = ix(l.d) - ix(f.d), tr = n >= 3 ? E.corr(a.map((p) => ix(p.d)), vals).slope * 7 : NaN, u = v.unit
      return { tr, p: <p key={v.id}><b style={two ? { color: col[k] } : undefined}>{v.label}</b>: {fmtAdaptive(f.v)} → {fmtAdaptive(l.v)}{u ? ` ${u}` : ''} over {span} day{span === 1 ? '' : 's'} ({sg(l.v - f.v, u)}). Average {fmtAdaptive(mean)}, lowest {fmtAdaptive(Math.min(...vals))}, highest {fmtAdaptive(Math.max(...vals))}, {n} values.{isFinite(tr) ? ` The trend line ${Math.abs(tr) < 1e-9 ? 'is flat' : `${tr < 0 ? 'falls' : 'rises'} by ${fmtAdaptive(Math.abs(tr))}${u ? ` ${u}` : ''} per week`}.` : ''}</p> }
    }
    const D = ser.map((a, k) => (a.length ? describe(vs[k], a, k) : null))
    let stats: ReactNode
    if (!two) stats = <><div className="big">{isFinite(D[0]!.tr) ? sg(D[0]!.tr, vs[0].unit) : '–'}<small>per week, trend line</small></div>{D[0]!.p}</>
    else {
      const m = Object.fromEntries(ser[1].map((p) => [p.d, p.v])), pr = ser[0].filter((p) => m[p.d] != null), c = pr.length >= 3 ? E.corr(pr.map((p) => p.v), pr.map((p) => m[p.d])).r : NaN
      stats = (
        <>
          <div className="big">{isFinite(c) ? `r = ${c < 0 ? '−' : ''}${fmt(Math.abs(c), 2)}` : 'r –'}<small>between the two, same day, {pr.length} days</small></div>
          {D.map((z) => z && z.p)}
          {!D[1] && <p>{vs[1].label} has no values in this period.</p>}
          <p className="dim">Two lines that rise or fall together over weeks will correlate whether or not they are linked. For the stricter test, put one of them on the X axis and switch to “Daily changes”.</p>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setA({ x: y, y: y2, y2: 'none', ax: {}, prev: { ...A, prev: null } })}>Analyse these two against each other</button>
        </>
      )
    }
    return { svg, pts, stats, hint: hidden ? `${hidden} values lie outside the manual axis range.` : '' }
  }

  function drawScatter(): { svg?: string; pts: Any[]; stats?: ReactNode; hint: string; empty?: string } {
    const vx = byId[x], vy = byId[y]
    let P: Any[] = keys.map((d) => ({ d, x: vx.fn(d), y: vy.fn(addDays(d, A.lag)) })).filter((p) => p.x != null && p.y != null && isFinite(p.x) && isFinite(p.y))
    if (A.mode === 'diff') { const m = Object.fromEntries(P.map((p) => [p.d, p])); P = P.filter((p) => m[addDays(p.d, -1)]).map((p) => ({ d: p.d, x: p.x - m[addDays(p.d, -1)].x, y: p.y - m[addDays(p.d, -1)].y })) }
    const n = P.length, xs = P.map((p) => p.x), ys = P.map((p) => p.y)
    if (n < 3) return { pts: P, hint: '', empty: `${n} day${n === 1 ? '' : 's'} with both values. At least 3 are needed.${A.src === 'mine' ? ' Switch to “Example data” to see how this screen works.' : ''}` }
    const X = rng(xs, ax.x0, ax.x1), Y = rng(ys, ax.y0, ax.y1), W = 500, H = 390, L = 56, Rm = 14, T = 12, B = 50
    const px = (v: number) => L + (W - L - Rm) * (v - X.lo) / (X.hi - X.lo), py = (v: number) => T + (H - T - B) * (Y.hi - v) / (Y.hi - Y.lo), dec = (st: number) => (st >= 1 ? 0 : st >= 0.1 ? 1 : 2)
    let g = `<defs><clipPath id="plot"><rect x="${L}" y="${T}" width="${W - L - Rm}" height="${H - T - B}"/></clipPath></defs>`
    for (let v = Math.ceil(X.lo / X.step - 1e-9) * X.step; v <= X.hi + 1e-9; v += X.step) g += `<line x1="${px(v)}" x2="${px(v)}" y1="${T}" y2="${H - B}" stroke="var(--line)"/><text x="${px(v)}" y="${H - B + 16}" text-anchor="middle" font-size="12" fill="var(--muted)">${fmt(Math.abs(v) < 1e-9 ? 0 : v, dec(X.step))}</text>`
    for (let v = Math.ceil(Y.lo / Y.step - 1e-9) * Y.step; v <= Y.hi + 1e-9; v += Y.step) g += `<line x1="${L}" x2="${W - Rm}" y1="${py(v)}" y2="${py(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${py(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${fmt(Math.abs(v) < 1e-9 ? 0 : v, dec(Y.step))}</text>`
    const pre = A.mode === 'diff' ? 'Change in ' : ''
    g += `<text x="${(L + W - Rm) / 2}" y="${H - 8}" text-anchor="middle" font-size="13" fill="var(--ink)">${esc(pre + lab(vx))}</text><text transform="translate(14 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="var(--ink)">${esc(pre + lab(vy) + (A.lag ? `, ${A.lag} day${A.lag > 1 ? 's' : ''} later` : ''))}</text>`
    const c = E.corr(xs, ys)
    if (isFinite(c.slope)) g += `<line clip-path="url(#plot)" x1="${px(X.lo)}" y1="${py(c.icpt + c.slope * X.lo)}" x2="${px(X.hi)}" y2="${py(c.icpt + c.slope * X.hi)}" stroke="var(--red)" stroke-width="2"/>`
    let hidden = 0
    g += `<g clip-path="url(#plot)">${P.map((p, i) => { if (p.x < X.lo || p.x > X.hi || p.y < Y.lo || p.y > Y.hi) hidden++; return `<circle data-i="${i}" cx="${px(p.x).toFixed(1)}" cy="${py(p.y).toFixed(1)}" r="5" fill="var(--blue)" fill-opacity=".5" stroke="var(--blue)"/>` }).join('')}</g>`
    const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Scatter plot" style="min-width:320px;font-family:var(--sans)">${g}</svg>`
    const hint = hidden ? `${hidden} of ${n} dots lie outside the manual axis range. They still count in the calculation.` : ''
    const r = c.r, rho = E.corr(E.ranks(xs), E.ranks(ys)).r, abs = Math.abs(r), word = abs < 0.1 ? 'no' : abs < 0.3 ? 'a weak' : abs < 0.5 ? 'a moderate' : abs < 0.7 ? 'a strong' : 'a very strong'
    if (!isFinite(r)) return { svg, pts: P, hint, stats: <><div className="big">r cannot be calculated</div><p>One of the two variables never changes in these {n} days, so there is nothing to relate.</p></> }
    let ci: ReactNode = null
    if (n > 3) {
      const z = Math.atanh(Math.max(-0.999999, Math.min(0.999999, r))), se = 1 / Math.sqrt(n - 3), lo = Math.tanh(z - 1.96 * se), hi = Math.tanh(z + 1.96 * se), sg2 = (v: number) => `${v < 0 ? '−' : '+'}${fmt(Math.abs(v), 2)}`
      ci = <p>With {n} days, the plausible range for r is {sg2(lo)} to {sg2(hi)}. {lo < 0 && hi > 0 ? 'That range includes zero, so the pattern may well be chance.' : 'The range excludes zero, so chance alone is an unlikely explanation.'}</p>
    }
    const stats = (
      <>
        <div className="big">r = {r < 0 ? '−' : ''}{fmt(abs, 2)}<small>{n} days</small></div>
        <p>{abs < 0.1 ? 'There is no linear relationship between the two in this data.' : <>This is <b>{word} {r > 0 ? 'positive' : 'negative'} relationship</b>: on days with higher {(pre + vx.label).toLowerCase()}, {(pre + vy.label).toLowerCase()}{A.lag ? ` ${A.lag} day${A.lag > 1 ? 's' : ''} later` : ''} tends to be {r > 0 ? 'higher' : 'lower'}.</>}</p>
        {abs >= 0.1 && <p>Per +1 {vx.unit || 'unit'} of X, Y changes by {c.slope < 0 ? '−' : '+'}{fmtAdaptive(Math.abs(c.slope))}{vy.unit ? ` ${vy.unit}` : ''} on average. X accounts for about {fmt(r * r * 100)} % of the variation in Y, if the link is a straight line.</p>}
        {ci}
        {n < 10 && <p>Fewer than 10 days: treat this as a hint, not a finding.</p>}
        <p className="dim">Rank correlation ρ = {rho < 0 ? '−' : ''}{fmt(Math.abs(rho), 2)}. {Math.abs(rho - r) > 0.2 ? 'It differs clearly from r, which points to outliers or a curved relationship. Trust the dots more than the number.' : 'It agrees with r, so single outliers are not driving the result.'}</p>
        <p className="dim">{A.mode === 'diff' ? 'You are looking at day-to-day changes. Slow trends shared by both variables are removed, which is the stricter test.' : 'Correlation is not causation. Two variables that both drift over weeks, as in a diet, correlate without influencing each other. Switch to “Daily changes” to test whether the link survives.'}</p>
      </>
    )
    return { svg, pts: P, hint, stats }
  }

  const onChartClick = (e: React.MouseEvent) => {
    const c = (e.target as Element).closest?.('circle[data-i]')
    if (!c) return
    const p = res.pts[+c.getAttribute('data-i')!]
    ;(e.currentTarget as Element).querySelectorAll('circle').forEach((z) => z.setAttribute('fill-opacity', z === c ? '1' : (z.getAttribute('data-o') || '.5')))
    setPt(`${longDate(p.d)}:   ${p.txt || `X = ${fmtAdaptive(p.x)}   Y = ${fmtAdaptive(p.y)}`}`)
  }
  const groups = [...new Set(V.map((v) => v.g))]
  const sel = (key: 'x' | 'y' | 'y2') => (
    <select aria-label={key === 'x' ? 'Horizontal axis' : key === 'y' ? 'Vertical axis' : 'Second vertical axis'} value={key === 'x' ? x : key === 'y' ? y : y2}
      onChange={(e) => setA({ [key]: e.target.value, ax: { ...ax, ...(key === 'x' ? { x0: null, x1: null } : key === 'y' ? { y0: null, y1: null } : { z0: null, z1: null }) } })}>
      {key === 'x' && <optgroup label="Time"><option value="__date">Date (time lapse)</option></optgroup>}
      {key === 'y2' && <option value="none">none</option>}
      {groups.map((g) => <optgroup key={g} label={g}>{V.filter((v) => v.g === g).map((v) => <option key={v.id} value={v.id}>{lab(v)}</option>)}</optgroup>)}
    </select>
  )
  const chips = (key: string, opts: [unknown, string][]) => (
    <div className="chips">{opts.map(([v, l]) => <Chip key={String(v)} on={A[key] === v || (key === 'range' && range === v)} onClick={() => setA({ [key]: v })}>{l}</Chip>)}</div>
  )
  const axIn = (k: string, l: string) => (
    <label key={`${k}:${ax[k] ?? ''}`}>{l}<input type="number" inputMode="decimal" step="any" placeholder="automatic" defaultValue={ax[k] ?? ''}
      onBlur={(e) => { const v = parseFloat(e.target.value); setA({ ax: { ...ax, [k]: isNaN(v) ? null : v } }) }} /></label>
  )
  const sprints = (real.sprints || []).slice().sort((a: Any, b: Any) => (a.start < b.start ? 1 : -1))
  return (
    <>
      <Ruler title="Analysis" />
      <div className="toolbar">
        {chips('src', [['mine', 'My data'], ['demo', 'Example data']])}
        {A.prev && !isTime && <button className="btn ghost" onClick={() => setA0((n: Any) => { const r = { ...n.prev, prev: null }; uiSet('ana', r); return r })}>← Back to the time view</button>}
      </div>
      {A.src === 'demo' && <div className="banner">Invented example data, 75 days. None of it is yours and nothing is saved.</div>}
      <div className="ana-ctl">
        <div className="ana-xy">
          <div>
            <span className="lab">Horizontal axis (X)</span>{sel('x')}
            <span className="lab">{isTime ? 'Vertical axis, left (Y1)' : 'Vertical axis (Y)'}</span>{sel('y')}
            {isTime && <><span className="lab">Vertical axis, right (Y2), optional</span>{sel('y2')}</>}
          </div>
          {isTime ? <span /> : <button className="btn ghost" aria-label="Swap X and Y" style={{ marginBottom: 0 }} onClick={() => setA({ x: y, y: x, ax: {} })}>Swap</button>}
        </div>
        {isTime ? <><span className="lab">Line</span>{chips('smooth', [[false, 'Day by day'], [true, '7-day average']])}</> : (
          <>
            <span className="lab">Y is taken</span>{chips('lag', [[0, 'same day'], [1, 'next day'], [2, '2 days later']])}
            <span className="lab">Compare</span>{chips('mode', [['level', 'Values'], ['diff', 'Daily changes']])}
          </>
        )}
        <span className="lab">Period</span>
        {chips('range', [[0, 'All'], [14, '14 days'], [30, '30 days'], [90, '90 days'],
          ...(typeof range === 'number' && ![0, 14, 30, 90].includes(range) ? [[range, `${range} days`] as [number, string]] : []),
          ['custom', 'From – to'], ...sprints.map((s: Any) => [`sp:${s.id}`, s.name] as [string, string])])}
        <div className="ana-days">
          <label>Last
            <input key={`n:${typeof range === 'number' ? range : ''}`} type="number" inputMode="numeric" min="1" step="1" placeholder="days" aria-label="Number of days"
              defaultValue={typeof range === 'number' && range > 0 ? range : ''}
              onBlur={(e) => { const v = parseInt(e.target.value, 10); if (v > 0) setA({ range: v }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
            days
          </label>
        </div>
        {custom && (
          <div className="ana-days">
            <label>From<input type="date" value={from} max={to} aria-label="First day" onChange={(e) => e.target.value && setA({ from: e.target.value })} /></label>
            <label>to<input type="date" value={to} min={from} max={today()} aria-label="Last day" onChange={(e) => e.target.value && setA({ to: e.target.value })} /></label>
          </div>
        )}
        {sp && <div className="note" style={{ padding: '8px 0 0' }}>Only days from {shortDate(sp.start).split(', ')[1]} to {shortDate(E.sprintEnd(sp)).split(', ')[1]} {parse(E.sprintEnd(sp)).getFullYear()} are used.{A.src === 'demo' ? ' The example data cover the last 75 days only.' : ''}</div>}
      </div>
      {res.empty ? <div className="chart"><div className="note" style={{ padding: '40px 16px', textAlign: 'center' }}>{res.empty}</div></div>
        : <div className="chart" onClick={onChartClick} dangerouslySetInnerHTML={{ __html: res.svg! }} />}
      <div className="ana-pt">{pt}</div>
      <div style={{ height: 10 }} />
      {!res.empty && <div className="ana-stat">{res.stats}</div>}
      <Section title="Axis range" aside="empty = automatic">
        <div className="ax4">
          {isTime ? <>{axIn('y0', 'Y1 (left) from')}{axIn('y1', 'Y1 (left) to')}{y2 !== 'none' && <>{axIn('z0', 'Y2 (right) from')}{axIn('z1', 'Y2 (right) to')}</>}</>
            : <>{axIn('x0', 'X from')}{axIn('x1', 'X to')}{axIn('y0', 'Y from')}{axIn('y1', 'Y to')}</>}
        </div>
        <div className="block" style={{ borderTop: '1px solid var(--line)' }}><button className="btn ghost" onClick={() => setA({ ax: {} })}>Back to automatic</button></div>
      </Section>
      {res.hint && <div className="note">{res.hint}</div>}
      <Ehb A={A} S={S} setA={setA} />
      {insOn && <Insulin A={A} S={S} inPeriod={inPeriod} />}
    </>
  )
}

function Ehb({ A, S, setA }: { A: Any; S: E.EngineState; setA: (p: Any) => void }) {
  const demo = A.src === 'demo', weighted = A.ehbW !== false
  const src = E.bgSource(S)
  const all = E.ehbSeries(src, weighted), labs = demo ? [] : E.labA1c()
  // the estimate itself always uses up to 120 days of history; the period only limits what is shown
  const span: number = A.ehbSpan ?? 90
  const t = today(), cut = span ? addDays(t, -span) : ''
  const ser = all.filter((p: Any) => !span || p.d > cut), last = ser[ser.length - 1]
  const sw = (
    <>
      <div className="chips">{([[true, 'Weighted (half-life 30 days)'], [false, 'Unweighted 90 days']] as [boolean, string][]).map(([v, l]) => <Chip key={String(v)} on={weighted === v} onClick={() => setA({ ehbW: v })}>{l}</Chip>)}</div>
      <span className="lab">Show</span>
      <div className="chips">{([[30, '30 days'], [90, '90 days'], [365, '1 year'], [0, 'All']] as [number, string][]).map(([v, l]) => <Chip key={v} on={span === v} onClick={() => setA({ ehbSpan: v })}>{l}</Chip>)}</div>
    </>
  )
  if (all.length && !ser.length) {
    const L = all[all.length - 1]
    return (
      <Section title="GMI (glucose management indicator)" aside="calculated from your glucose averages, not a lab value">
        <div className="block">{sw}</div>
        <div className="note">No estimate in this period. The last one is {fmt(L.pct, 1)} % on {longDate(L.d)}; choose a longer period to see it.</div>
      </Section>
    )
  }
  if (!ser.length) return (
    <Section title="GMI (glucose management indicator)" aside="calculated from your glucose averages, not a lab value">
      <div className="block">{sw}</div>
      <div className="note">{src.length ? `Not enough data yet. The estimate needs at least 14 days with a blood glucose average within 30 days; so far ${src.length} day${src.length === 1 ? '' : 's'} in total.` : 'No blood glucose averages yet. They are entered in the Day tab under Vitals. Switch to “Example data” above to see this section.'}</div>
    </Section>
  )
  const W = 500, H = 250, L = 44, Rm = 12, T = 12, B = 30, d0 = ser[0].d, N = Math.max(1, dayDiff(last.d, d0)), ix = (d: string) => dayDiff(d, d0)
  const ys = [...ser.map((p: Any) => p.pct), ...labs.filter((l: Any) => l.d >= d0 && l.d <= last.d).map((l: Any) => l.pct)], Y = E.niceScale(Math.min(...ys) - 0.1, Math.max(...ys) + 0.1, 5)
  const px = (i: number) => L + (W - L - Rm) * i / N, py = (v: number) => T + (H - T - B) * (Y.hi - v) / (Y.hi - Y.lo)
  let g = ''
  for (let v = Math.ceil(Y.lo / Y.step - 1e-9) * Y.step; v <= Y.hi + 1e-9; v += Y.step) g += `<line x1="${L}" x2="${W - Rm}" y1="${py(v)}" y2="${py(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${py(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${fmt(v, Y.step < 1 ? 1 : 0)}</text>`
  const st = Math.max(1, Math.ceil(N / 5))
  for (let i = 0; i <= N; i += st) { const xx = parse(addDays(d0, i)); g += `<text x="${px(i)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)">${xx.getDate()} ${MON[xx.getMonth()]}</text>` }
  let path = '', prev: number | null = null
  for (const p of ser) { const i = ix(p.d); path += `${prev != null && i - prev <= 1 ? 'L' : 'M'}${px(i).toFixed(1)} ${py(p.pct).toFixed(1)}`; prev = i }
  g += `<path d="${path}" fill="none" stroke="var(--blue)" stroke-width="2.2"/>`
  for (const l of labs) if (l.d >= d0 && l.d <= last.d) g += `<circle cx="${px(ix(l.d))}" cy="${py(l.pct)}" r="5" fill="var(--red)"/>`
  const recent = labs.filter((l: Any) => ser.some((p: Any) => p.d === l.d))
  const rl = recent[recent.length - 1], re = rl ? ser.find((p: Any) => p.d === rl.d) : null
  return (
    <Section title="GMI (glucose management indicator)" aside="calculated from your glucose averages, not a lab value">
      <div className="block">{sw}{demo && <div className="note" style={{ padding: '8px 0 0' }}>Example data: {E.EHB_EXAMPLE.length} daily averages from {shortDate(E.EHB_EXAMPLE[0][0])} to {shortDate(E.EHB_EXAMPLE[E.EHB_EXAMPLE.length - 1][0])} 2026.</div>}</div>
      <div className="chart" dangerouslySetInnerHTML={{ __html: `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="GMI over time" style="min-width:320px;font-family:var(--sans)">${g}</svg>` }} />
      <div className="legend"><span><i style={{ borderColor: 'var(--blue)' }} />estimate (GMI)</span>{labs.length > 0 && <span><i style={{ borderColor: 'var(--red)', borderTopWidth: 6, width: 6, borderRadius: 3 }} />lab HbA1c</span>}</div>
      <div className="ana-stat" style={{ marginBottom: 12 }}>
        <div className="big">{fmt(last.pct, 1)} %<small>{fmt(E.toMmolMol(last.pct), 0)} mmol/mol   on {shortDate(last.d)}</small></div>
        <p>Mean glucose {weighted ? '(weighted) ' : ''}{fmt(last.mg / 18.016, 2)} mmol/L = {fmt(last.mg, 0)} mg/dl, from {last.n} day{last.n === 1 ? '' : 's'} with a value, {last.n30} of them in the last 30 days.</p>
        {rl && re && <p>Lab HbA1c on {shortDate(rl.d)}: {fmt(rl.pct, 1)} %, GMI on that day {fmt(re.pct, 1)} %, difference {rl.pct - re.pct >= 0 ? '+' : '−'}{fmt(Math.abs(rl.pct - re.pct), 1)} percentage points.</p>}
        <p className="dim">GMI (%) = 3.31 + 0.02392 × mean glucose (mg/dl), Bergenstal et al. 2018. {weighted ? 'Days are weighted by 2^(−age/30) over 120 days, which reproduces the published split of about 50 % from the last 30 days, 40 % from days 31–90 and 10 % from days 91–120.' : 'Plain mean over the last 90 days.'} Needs at least 14 days with a value in the last 30. GMI was derived from continuous glucose monitoring; red cell lifespan differs between people, so lab values (red dots, from the Blood tab) are the reference.</p>
      </div>
    </Section>
  )
}

function Insulin({ A, S, inPeriod }: { A: Any; S: E.EngineState; inPeriod: (d: string) => boolean }) {
  const days = Object.keys(S.days || {}).filter(inPeriod).sort()
  const rows: Any[] = E.insRows(S, days), per = days.map((d) => [d, E.dayIns(S, d)] as [string, number | null]).filter((q) => q[1] != null) as [string, number][]
  if (!rows.length) return <Section title="Insulin" aside="units per meal from the Food tab"><div className="note">No insulin entered yet in this period. Each meal in the Food tab has an Insulin field for the units given with it.{A.src === 'mine' ? ' Switch to “Example data” to see this section.' : ''}</div></Section>
  const r2 = (a: number, b: number) => (b > 0 ? a / b : null), sum = (a: Any[], k: string) => a.reduce((q, z) => q + z[k], 0), f2 = (v: number | null) => (v == null ? '–' : fmt(v, v < 0.1 ? 3 : 2)), f1 = (v: number | null) => (v == null ? '–' : fmt(v, 1))
  const U = sum(rows, 'u'), C = sum(rows, 'c'), Pr = sum(rows, 'p'), avgDay = per.reduce((q, z) => q + z[1], 0) / per.length
  let fit: Any | null = null
  if (rows.length >= 10) {
    let cc = 0, pp = 0, cp = 0, cu = 0, pu = 0
    for (const r of rows) { cc += r.c * r.c; pp += r.p * r.p; cp += r.c * r.p; cu += r.c * r.u; pu += r.p * r.u }
    const det = cc * pp - cp * cp
    if (Math.abs(det) > 1e-9) {
      const a = (cu * pp - pu * cp) / det, b = (pu * cc - cu * cp) / det
      let ss = 0, st = 0; const mu = U / rows.length
      for (const r of rows) { ss += (r.u - a * r.c - b * r.p) ** 2; st += (r.u - mu) ** 2 }
      fit = { a, b, r2: st > 0 ? 1 - ss / st : null }
    }
  }
  let chart = ''
  if (per.length >= 2) {
    const W = 500, H = 200, L = 40, Rm = 12, T = 10, B = 28, d0 = per[0][0], N = Math.max(1, dayDiff(per[per.length - 1][0], d0)), ix = (d: string) => dayDiff(d, d0), vs = per.map((q) => q[1]), Y = E.niceScale(0, Math.max(...vs) * 1.1, 4), px = (i: number) => L + (W - L - Rm) * i / N, py = (v: number) => T + (H - T - B) * (Y.hi - v) / (Y.hi - Y.lo)
    let g = ''
    for (let v = Y.lo; v <= Y.hi + 1e-9; v += Y.step) g += `<line x1="${L}" x2="${W - Rm}" y1="${py(v)}" y2="${py(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${py(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${fmt(v)}</text>`
    const st = Math.max(1, Math.ceil(N / 5))
    for (let i = 0; i <= N; i += st) { const xx = parse(addDays(d0, i)); g += `<text x="${px(i)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="var(--muted)">${xx.getDate()} ${MON[xx.getMonth()]}</text>` }
    const bw = Math.max(2, Math.min(14, (W - L - Rm) / (N + 1) * 0.7))
    g += per.map(([d, v]) => `<rect x="${(px(ix(d)) - bw / 2).toFixed(1)}" y="${py(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(py(0) - py(v)).toFixed(1)}" rx="2" fill="var(--blue)"/>`).join('')
    chart = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Insulin units per day" style="min-width:320px;font-family:var(--sans)">${g}</svg>`
  }
  return (
    <Section title="Insulin" aside="units per meal from the Food tab">
      <div className="note">This describes doses already given. It is not a dose calculator; decisions about insulin belong with your diabetes team.</div>
      {chart && <div className="chart" dangerouslySetInnerHTML={{ __html: chart }} />}
      <div className="ana-stat" style={{ marginBottom: 12 }}>
        <div className="big">{fmt(avgDay, 1)} U<small>average per day from meal doses, {per.length} day{per.length === 1 ? '' : 's'}</small></div>
        <p>Total {fmt(U, 1)} U with {fmt(C)} g carbs and {fmt(Pr)} g protein across {rows.length} meal{rows.length === 1 ? '' : 's'}. In the other direction: {U > 0 ? fmt(C / U, 1) : '–'} g carbs and {U > 0 ? fmt(Pr / U, 1) : '–'} g protein per unit.</p>
        {fit ? <p>Combined fit over all meals, units = a × carbs + b × protein: a = {f2(fit.a)} U per g carbs, b = {f2(fit.b)} U per g protein{fit.r2 != null ? `, explaining ${fmt(Math.max(0, fit.r2) * 100)} % of the variation between doses` : ''}.</p>
          : <p className="dim">A combined fit that separates carbs and protein appears from 10 meals with a dose.</p>}
        <p className="dim">Ratios are sums over the period (all units divided by all grams), not averages of single meals, so a meal with almost no carbs does not distort them. Each simple ratio attributes the whole dose to one macro; the combined fit splits it between both. Descriptive only: this is not a dosing calculation.</p>
      </div>
      <div className="ktab" role="table" style={{ margin: '0 16px 10px' }}>
        <div className="kth ins" role="row">{['Meal', 'Doses', 'U / dose', 'U per g carbs', 'U per g protein'].map((h) => <span key={h}>{h}</span>)}</div>
        {(MEALS as [string, string][]).map(([k, l]) => {
          const a = rows.filter((r) => r.meal === k)
          if (!a.length) return null
          const u = sum(a, 'u')
          return <div key={k} className="ktr ins" role="row"><span>{l}</span><span>{a.length}</span><span>{f1(u / a.length)}</span><span>{f2(r2(u, sum(a, 'c')))}</span><span>{f2(r2(u, sum(a, 'p')))}</span></div>
        })}
        <div className="ktr ins" role="row" style={{ fontWeight: 600 }}><span>All meals</span><span>{rows.length}</span><span>{f1(U / rows.length)}</span><span>{f2(r2(U, C))}</span><span>{f2(r2(U, Pr))}</span></div>
      </div>
    </Section>
  )
}
