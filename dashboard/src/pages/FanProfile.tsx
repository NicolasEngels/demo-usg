import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Card, Loading, PageHeader, SegmentBadge, SourceBadge, Stat } from '../components/ui'
import { fanIdFromCode, loadFan, useJson, type FanIndex, type FanIndexRow, type FanProfile } from '../lib/data'
import { fmtDate, fmtEur, fmtEurCents, fmtInt, fmtPct, fullName } from '../lib/format'

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()

function Search({ index }: { index: FanIndex }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const searchable = useMemo(
    () => index.fans.map((f) => ({ row: f, text: fold(`${f[1]} ${f[2]} ${f[3] ?? ''}`) })), [index])
  const results = useMemo(() => {
    const terms = fold(q.trim()).split(/\s+/).filter(Boolean)
    if (!terms.length) return []
    return searchable.filter((s) => terms.every((t) => s.text.includes(t))).slice(0, 8).map((s) => s.row)
  }, [q, searchable])

  const open = (f: FanIndexRow) => { setQ(''); navigate(`/fans/${f[1]}`) }

  return (
    <div className="relative">
      <label htmlFor="fan-search" className="sr-only">Search a supporter</label>
      <input id="fan-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) open(results[0]) }}
        placeholder={`Search ${fmtInt(index.fans.length)} supporters by name, email or fan ID…`}
        className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-[15px] shadow-sm outline-none placeholder:text-ink-muted/70 focus:border-union-blue focus:ring-2 focus:ring-union-blue-2" />
      {q.trim() && (
        <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">No supporter found.</li>}
          {results.map((f) => (
            <li key={f[0]}>
              <button type="button" onClick={() => open(f)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left text-sm hover:bg-canvas">
                <span><b>{f[2]}</b> <span className="text-ink-muted">· {f[3] ?? 'no email'} · {f[1]}</span></span>
                <SegmentBadge segment={f[5]} short />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SeasonChips({ fan }: { fan: FanProfile }) {
  const seasons: [string, boolean][] = [['2023-24', fan.st_2023_24], ['2024-25', fan.st_2024_25], ['2025-26', fan.st_2025_26]]
  return (
    <div className="flex flex-wrap gap-2">
      {seasons.map(([s, held]) => (
        <span key={s} className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${held ? 'bg-union-navy text-white' : 'border border-dashed border-line text-ink-muted'}`}>
          {held ? '✓' : '—'} {s}
        </span>
      ))}
    </div>
  )
}

function Identities({ fan }: { fan: FanProfile }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-ink-muted">
            <th className="px-4 pb-2 font-semibold sm:px-2">Source</th>
            <th className="px-4 pb-2 font-semibold sm:px-2">As recorded there</th>
            <th className="px-4 pb-2 font-semibold sm:px-2">Linked by</th>
            <th className="px-4 pb-2 text-right font-semibold sm:px-2">Records</th>
          </tr>
        </thead>
        <tbody>
          {fan.identities.map((i, n) => (
            <tr key={n} className="border-b border-line align-top last:border-0">
              <td className="px-4 py-2.5 sm:px-2"><SourceBadge source={i.source} /></td>
              <td className="px-4 py-2.5 sm:px-2">
                <span className="font-medium">{[i.first_name, i.last_name].filter(Boolean).join(' ') || '—'}</span>
                <span className="block text-xs text-ink-muted">{i.email ?? 'no email'} · {i.postcode ?? 'no postcode'}</span>
              </td>
              <td className="px-4 py-2.5 sm:px-2">
                {i.match_method === 'email'
                  ? <span>Email</span>
                  : <span className="rounded bg-union-yellow-2 px-1.5 py-0.5 font-semibold">Name + postcode · {Math.round(i.match_score)}%</span>}
              </td>
              <td className="tabular px-4 py-2.5 text-right sm:px-2">
                {fmtInt(i.records)}
                <span className="block text-xs text-ink-muted">e.g. {i.source === 'webshop' ? '#' : i.source === 'newsletter' ? 'row ' : ''}{i.example_record_id}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Tickets({ fan }: { fan: FanProfile }) {
  const bySeason = useMemo(() => {
    const m = new Map<string, FanProfile['tickets']>()
    for (const t of fan.tickets) m.set(t.season, [...(m.get(t.season) ?? []), t])
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [fan])
  if (!bySeason.length) return <p className="text-sm text-ink-muted">No tickets bought.</p>
  return (
    <div className="space-y-2">
      {bySeason.map(([season, ts]) => {
        const st = ts.some((t) => t.ticket_type === 'season')
        const total = ts.reduce((s, t) => s + t.price, 0)
        return (
          <details key={season} className="group rounded-xl border border-line">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
              <span><b>{season}</b> · {st ? 'Season ticket' : 'Single tickets'} · {ts[0].stand}</span>
              <span className="tabular text-ink-muted">{ts.length} match{ts.length > 1 ? 'es' : ''} · <b className="text-ink">{fmtEurCents(total)}</b> <span className="inline-block transition-transform group-open:rotate-90">›</span></span>
            </summary>
            <ul className="tabular border-t border-line px-3 py-2 text-xs">
              {ts.map((t) => (
                <li key={t.ticket_id} className="flex justify-between gap-2 py-1">
                  <span>{fmtDate(t.match_date)} · vs {t.opponent}</span>
                  <span className="text-ink-muted">{t.ticket_id} · {fmtEurCents(t.price)}</span>
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </div>
  )
}

function Profile({ fan }: { fan: FanProfile }) {
  return (
    <div className="space-y-4 sm:space-y-6">
      {fan.needs_review && (
        <div role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm">
          <b>⚠ Flagged for review.</b> This fan ID holds two season tickets for the same matches:
          two different people (often relatives at the same address) were probably merged on a
          similar name. A person should confirm or split this record.
        </div>
      )}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">{fan.fan_code}</p>
            <h2 className="mt-1 font-display text-3xl">{fullName(fan)}</h2>
            <p className="mt-1 text-sm text-ink-muted">{fan.email ?? 'no email'} · {fan.postcode ?? 'no postcode'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <SegmentBadge segment={fan.segment} />
              {fan.sources.map((s) => <SourceBadge key={s} source={s} />)}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-muted">Season ticket</p>
            <SeasonChips fan={fan} />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat accent label="Total value" value={fmtEur(fan.total_value)} context="tickets + webshop, 3 seasons" />
        <Stat label="Matches" value={fmtInt(fan.matches_attended)} context={`${fan.matches_current_season} this season`} />
        <Stat label="Ticket spend" value={fmtEur(fan.ticket_spend)} />
        <Stat label="Webshop spend" value={fmtEur(fan.shop_spend)} context={`${fan.n_orders} order${fan.n_orders === 1 ? '' : 's'}`} />
      </div>

      <Card title="Where this data comes from"
        subtitle="Every source record behind this supporter, and how it was linked. Nothing is merged without a trace.">
        <Identities fan={fan} />
      </Card>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card title="Tickets" subtitle="Source: ticketing platform">
          <Tickets fan={fan} />
        </Card>
        <div className="space-y-4 sm:space-y-6">
          <Card title="Webshop orders" subtitle="Source: online shop">
            {fan.orders.length === 0 && <p className="text-sm text-ink-muted">No orders.</p>}
            <ul className="divide-y divide-line">
              {[...fan.orders].reverse().map((o) => (
                <li key={o.order_id} className="py-2.5 text-sm">
                  <div className="tabular flex justify-between gap-2">
                    <span><b>#{o.order_id}</b> · {fmtDate(o.date)}</span><b>{fmtEurCents(o.total)}</b>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">{o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}× ` : ''}${i.product}`).join(' · ')}</p>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Newsletter" subtitle="Source: newsletter tool">
            {fan.newsletter.length === 0 && <p className="text-sm text-ink-muted">Not in the newsletter audience.</p>}
            {fan.newsletter.map((n) => (
              <div key={n.row_no} className="tabular flex flex-wrap justify-between gap-2 text-sm">
                <span className={n.status === 'subscribed' ? 'font-semibold text-emerald-700' : 'font-semibold text-ink-muted'}>
                  {n.status === 'subscribed' ? '✓ Subscribed' : 'Unsubscribed'}
                </span>
                <span className="text-ink-muted">since {fmtDate(n.opt_in_date)} · opens {fmtPct(n.open_rate, 0)} · {n.email}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}

export default function FanProfilePage() {
  const { code } = useParams()
  const { data: index, error } = useJson<FanIndex>('fans/index.json')
  const [fan, setFan] = useState<FanProfile | null | undefined>(undefined)
  const fanId = code ? fanIdFromCode(code) : index?.examples[0]

  useEffect(() => {
    if (!index || !fanId) return
    let alive = true
    loadFan(fanId, index.shards).then((f) => alive && setFan(f))
    return () => { alive = false }
  }, [index, fanId])

  if (!index) return <Loading error={error} />
  const shownFan = fan && fan.fan_id === fanId ? fan : undefined

  return (
    <>
      <PageHeader eyebrow="Fan profile" title={<>Everything about one supporter, <span className="mark-yellow">in one place</span></>}>
        Search by name, email or fan ID. Each block says which tool the information comes from.
      </PageHeader>
      <div className="mb-6"><Search index={index} /></div>
      {!code && (
        <p className="mb-3 text-sm text-ink-muted">
          Example: a supporter found in all three tools, partly linked on name + postcode. Others:{' '}
          {index.examples.slice(1).map((id, i) => {
            const row = index.fans[id - 1]
            return <span key={id}>{i > 0 && ' · '}<Link className="font-semibold text-union-blue hover:underline" to={`/fans/${row[1]}`}>{row[2]}</Link></span>
          })}
        </p>
      )}
      {fan === null && <p className="text-sm text-ink-muted">Supporter {code} not found.</p>}
      {shownFan ? <Profile fan={shownFan} /> : fan !== null && <Loading />}
    </>
  )
}
