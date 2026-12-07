import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Overview } from '../lib/data'
import { fmtEur, fmtEurCompact, fmtInt, fmtMonth, seasonOfMonth } from '../lib/format'

const BLUE = '#0674B0'
const BLUE_LIGHT = '#A7D0E2'
const GRID = '#E3E8EE'
const INK_MUTED = '#4B5B6E'

/** Round axis ticks: 0, 5K, 10K, 15K… (steps of 1, 2, 2.5 or 5 × 10^n). */
function niceTicks(max: number, count = 4): number[] {
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

interface TipProps { active?: boolean; payload?: { payload: { month: string; value: number } }[]; label?: string }
function MonthTooltip({ active, payload, unit }: TipProps & { unit: string }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold">{fmtMonth(p.month)} · season {seasonOfMonth(p.month)}</p>
      <p className="tabular mt-0.5 text-ink-muted">{unit}: <span className="font-bold text-ink">{fmtEur(p.value)}</span></p>
    </div>
  )
}

/**
 * One series per chart (tickets and shop have very different scales: two charts, never a
 * dual axis). Current-season months in blue, earlier seasons in a lighter step of the ramp.
 */
export function MonthlyColumns({ data, field, unit, currentSeason }: {
  data: Overview['monthly']; field: 'tickets' | 'shop'; unit: string; currentSeason: string
}) {
  const rows = data.map((d) => ({ month: d.month, value: d[field] }))
  const ticks = rows.map((r) => r.month).filter((m) => m.endsWith('-07') || m.endsWith('-01'))
  const yTicks = niceTicks(Math.max(...rows.map((r) => r.value)))
  return (
    <div className="h-56 sm:h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="month" ticks={ticks} tickFormatter={fmtMonth} tickLine={false}
            axisLine={{ stroke: GRID }} tick={{ fontSize: 11, fill: INK_MUTED }} interval={0} />
          <YAxis ticks={yTicks} domain={[0, yTicks[yTicks.length - 1]]} tickFormatter={fmtEurCompact} tickLine={false} axisLine={false} width={48}
            tick={{ fontSize: 11, fill: INK_MUTED }} />
          <Tooltip cursor={{ fill: '#0B2D50', fillOpacity: 0.05 }} content={<MonthTooltip unit={unit} />} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.month} fill={seasonOfMonth(r.month) === currentSeason ? BLUE : BLUE_LIGHT} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function SeasonKey({ currentSeason }: { currentSeason: string }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: BLUE }} />Season {currentSeason}</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: BLUE_LIGHT }} />Earlier seasons</span>
    </div>
  )
}

/** Ranked horizontal bars in plain HTML: every value labelled, so it reads on mobile too. */
export function RankedBars({ rows }: {
  rows: { label: string; value: number; detail: string; highlight?: boolean }[]
}) {
  const max = Math.max(...rows.map((r) => r.value))
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${fmtInt(r.value)} supporters · ${r.detail}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold">{r.label}</span>
            <span className="tabular whitespace-nowrap text-ink-muted">
              <span className="font-bold text-ink">{fmtInt(r.value)}</span> · {r.detail}
            </span>
          </div>
          <div className="h-3 rounded-r-[4px] bg-canvas">
            <div className={`h-3 rounded-r-[4px] ${r.highlight ? 'bg-union-yellow' : 'bg-union-blue'}`}
              style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
