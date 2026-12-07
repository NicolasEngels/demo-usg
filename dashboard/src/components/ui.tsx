import type { ReactNode } from 'react'
import type { Segment, Source } from '../lib/data'

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 sm:mb-8">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-union-blue">{eyebrow}</p>
      <h1 className="mt-2 font-display text-3xl leading-tight sm:text-4xl">{title}</h1>
      {children && <div className="mt-3 max-w-3xl text-[15px] leading-relaxed text-ink-muted">{children}</div>}
    </header>
  )
}

export function Card({ title, subtitle, action, children, className = '' }: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-4 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-bold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** Stat tile: label, value, optional context line. A yellow bar marks the key figures. */
export function Stat({ label, value, context, accent = false }: {
  label: string; value: ReactNode; context?: ReactNode; accent?: boolean
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <span className={`absolute inset-x-0 top-0 h-1 ${accent ? 'bg-union-yellow' : 'bg-union-blue-1'}`} />
      <p className="text-sm font-medium text-ink-muted">{label}</p>
      <p className="tabular mt-1 text-2xl font-extrabold tracking-tight sm:text-[28px]">{value}</p>
      {context && <p className="mt-1 text-xs leading-snug text-ink-muted">{context}</p>}
    </div>
  )
}

export function Delta({ value, suffix = 'vs last season', goodWhenUp = true }: {
  value: number; suffix?: string; goodWhenUp?: boolean
}) {
  const up = value >= 0
  const good = up === goodWhenUp
  return (
    <span className={`font-semibold ${good ? 'text-emerald-700' : 'text-red-700'}`}>
      {up ? '▲' : '▼'} {Math.abs(value * 100).toFixed(1)}%
      <span className="font-normal text-ink-muted"> {suffix}</span>
    </span>
  )
}

export const SEGMENT_STYLE: Record<Segment, { dot: string; short: string; target?: boolean }> = {
  'Loyal season-ticket holder': { dot: 'bg-union-blue', short: 'Loyal STH' },
  'Lapsed season-ticket holder': { dot: 'bg-union-yellow', short: 'Lapsed STH', target: true },
  'Shop buyer, no season ticket': { dot: 'bg-union-yellow', short: 'Shop buyer', target: true },
  'Newsletter only': { dot: 'bg-union-blue-2', short: 'Newsletter only' },
  Occasional: { dot: 'bg-slate-300', short: 'Occasional' },
}

export function SegmentBadge({ segment, short = false }: { segment: Segment; short?: boolean }) {
  const s = SEGMENT_STYLE[segment]
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-semibold">
      <span className={`h-2 w-2 rounded-full ${s.dot}`} />
      {short ? s.short : segment}
    </span>
  )
}

const SOURCE_LABEL: Record<Source, string> = {
  ticketing: 'Ticketing', webshop: 'Webshop', newsletter: 'Newsletter',
}
export function SourceBadge({ source }: { source: Source }) {
  const icon = { ticketing: '🎟', webshop: '🛍', newsletter: '✉' }[source]
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-union-blue-1 px-2 py-0.5 text-xs font-semibold text-union-navy">
      <span aria-hidden>{icon}</span>{SOURCE_LABEL[source]}
    </span>
  )
}

export function Loading({ error }: { error?: string | null }) {
  return (
    <div className="py-24 text-center text-sm text-ink-muted">
      {error ? `Could not load data (${error}). Run "make demo" first.` : 'Loading…'}
    </div>
  )
}

export function Button({ children, onClick, variant = 'primary' }: {
  children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost'
}) {
  const cls = variant === 'primary'
    ? 'bg-union-navy text-white hover:bg-union-blue'
    : 'border border-line bg-surface text-union-navy hover:border-union-blue'
  return (
    <button type="button" onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-union-blue ${cls}`}>
      {children}
    </button>
  )
}
