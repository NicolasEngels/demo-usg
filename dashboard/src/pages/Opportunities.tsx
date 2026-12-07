import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, Card, Loading, PageHeader } from '../components/ui'
import { downloadCsv } from '../lib/csv'
import { useJson, type LapsedRow, type Opportunities, type OpportunityBlock, type ProspectRow } from '../lib/data'
import { fmtDate, fmtEur, fmtEurCents, fmtInt, fmtPct, fullName, prevSeason } from '../lib/format'

const PAGE = 15

interface Column<T> { header: string; cell: (r: T) => ReactNode; align?: 'right'; hideOnMobile?: boolean }

function FanCell({ r }: { r: { fan_code: string; first_name: string; last_name: string; email: string } }) {
  return (
    <Link to={`/fans/${r.fan_code}`} className="group block min-w-0">
      <span className="font-semibold group-hover:text-union-blue group-hover:underline">{fullName(r)}</span>
      <span className="block max-w-[10.5rem] truncate text-xs text-ink-muted sm:max-w-[14rem]">{r.email}</span>
    </Link>
  )
}

function NewsletterCell({ status }: { status: string }) {
  const sub = status === 'subscribed'
  return <span className={sub ? 'text-emerald-700' : 'text-ink-muted'}>{sub ? '✓ Subscribed' : status === 'unsubscribed' ? 'Unsubscribed' : '—'}</span>
}

function OpportunityTable<T extends { fan_code: string }>({ rows, columns }: { rows: T[]; columns: Column<T>[] }) {
  const [shown, setShown] = useState(PAGE)
  return (
    <>
      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="tabular w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-muted">
              {columns.map((c) => (
                <th key={c.header} className={`px-4 pb-2 font-semibold sm:px-2 ${c.align === 'right' ? 'text-right' : ''} ${c.hideOnMobile ? 'hidden md:table-cell' : ''}`}>{c.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r) => (
              <tr key={r.fan_code} className="border-b border-line last:border-0 hover:bg-canvas">
                {columns.map((c) => (
                  <td key={c.header} className={`px-4 py-2.5 align-top sm:px-2 ${c.align === 'right' ? 'text-right whitespace-nowrap' : ''} ${c.hideOnMobile ? 'hidden md:table-cell' : ''}`}>{c.cell(r)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ink-muted">
        <span>Showing {fmtInt(Math.min(shown, rows.length))} of {fmtInt(rows.length)}, highest priority first</span>
        {shown < rows.length && <Button variant="ghost" onClick={() => setShown(shown + PAGE * 2)}>Show more</Button>}
      </div>
    </>
  )
}

function Summary<T>({ block, peopleLabel, rateLabel, potentialNote }: {
  block: OpportunityBlock<T>; peopleLabel: string; rateLabel: string; potentialNote: string
}) {
  const tiles = [
    { label: peopleLabel, short: 'People', value: fmtInt(block.count), note: '' },
    { label: 'Potential value', short: 'Potential', value: fmtEur(block.potential_value), note: potentialNote },
    { label: `Expected at ${fmtPct(block.conversion_rate, 0)} ${rateLabel}`, short: `At ${fmtPct(block.conversion_rate, 0)} ${rateLabel}`,
      value: fmtEur(block.expected_value), note: 'conservative campaign assumption', accent: true },
  ]
  return (
    <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((t) => (
        <div key={t.short} className="relative overflow-hidden rounded-xl border border-line p-2.5 sm:rounded-2xl sm:p-4">
          <span className={`absolute inset-x-0 top-0 h-1 ${t.accent ? 'bg-union-yellow' : 'bg-union-blue-1'}`} />
          <p className="text-[11px] font-medium leading-tight text-ink-muted sm:text-sm">
            <span className="sm:hidden">{t.short}</span><span className="hidden sm:inline">{t.label}</span>
          </p>
          <p className="tabular mt-1 text-base font-extrabold tracking-tight sm:text-[28px]">{t.value}</p>
          {t.note && <p className="mt-1 hidden text-xs text-ink-muted sm:block">{t.note}</p>}
        </div>
      ))}
    </div>
  )
}

export default function OpportunitiesPage() {
  const { data, error } = useJson<Opportunities>('opportunities.json')
  if (!data) return <Loading error={error} />
  const { prospects, lapsed } = data
  const season = data.current_season
  const previous = prevSeason(season)

  const prospectCols: Column<ProspectRow>[] = [
    { header: 'Supporter', cell: (r) => <FanCell r={r} /> },
    { header: 'Postcode', cell: (r) => r.postcode ?? '—', hideOnMobile: true },
    { header: 'Orders', cell: (r) => fmtInt(r.n_orders), align: 'right', hideOnMobile: true },
    { header: 'Shop spend', cell: (r) => fmtEur(r.shop_spend), align: 'right' },
    { header: 'Matches this season', cell: (r) => r.matches_current_season ? <b>{r.matches_current_season}</b> : '—', align: 'right' },
    { header: 'Newsletter', cell: (r) => <NewsletterCell status={r.newsletter_status} />, hideOnMobile: true },
    { header: 'Last order', cell: (r) => fmtDate(r.last_order), hideOnMobile: true },
  ]
  const lapsedCols: Column<LapsedRow>[] = [
    { header: 'Supporter', cell: (r) => <FanCell r={r} /> },
    { header: 'Seasons held', cell: (r) => r.seasons_as_sth, align: 'right', hideOnMobile: true },
    { header: 'Last stand', cell: (r) => r.last_stand, hideOnMobile: true },
    { header: 'Last price', cell: (r) => fmtEurCents(r.last_season_price), align: 'right' },
    { header: 'Matches this season', cell: (r) => r.matches_current_season ? <b>{r.matches_current_season}</b> : '—', align: 'right' },
    { header: 'Newsletter', cell: (r) => <NewsletterCell status={r.newsletter_status} />, hideOnMobile: true },
    { header: 'Last seen', cell: (r) => fmtDate(r.last_interaction), hideOnMobile: true },
  ]
  const csvRows = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r }) as Record<string, unknown>)

  return (
    <>
      <PageHeader eyebrow="Opportunities"
        title={<><span className="mark-yellow">{fmtInt(prospects.count)} shop buyers</span> have never had a season ticket</>}>
        And <b className="text-ink">{fmtInt(lapsed.count)} season-ticket holders</b> from {previous} did not renew for {season}.
        Together they represent <b className="text-ink">{fmtEur(prospects.potential_value + lapsed.potential_value)}</b> of
        season-ticket value, of which about <b className="text-ink">{fmtEur(prospects.expected_value + lapsed.expected_value)}</b> is
        realistic with two targeted campaigns. Both lists are ready to export to the CRM or newsletter tool.
      </PageHeader>

      <div className="space-y-6">
        <Card title="Season-ticket prospects"
          subtitle={`Bought in the webshop, never held a season ticket. Valued at the average ${season} season ticket (${fmtEurCents(data.avg_season_ticket_price)}). Those already coming to matches are listed first.`}
          action={<Button onClick={() => downloadCsv(`season-ticket-prospects-${season}.csv`, csvRows(prospects.rows))}>⬇ Export CSV</Button>}>
          <Summary block={prospects} peopleLabel="Shop buyers without a season ticket" rateLabel="conversion"
            potentialNote="if every one of them took a season ticket" />
          <OpportunityTable rows={prospects.rows} columns={prospectCols} />
        </Card>

        <Card title="Lapsed season-ticket holders"
          subtitle={`Held a season ticket in ${previous}, not in ${season}. Valued at the price they paid last season. Long-time holders listed first.`}
          action={<Button onClick={() => downloadCsv(`lapsed-season-ticket-holders-${season}.csv`, csvRows(lapsed.rows))}>⬇ Export CSV</Button>}>
          <Summary block={lapsed} peopleLabel="Holders who did not renew" rateLabel="win-back"
            potentialNote="if every one of them renewed at last season's price" />
          <OpportunityTable rows={lapsed.rows} columns={lapsedCols} />
        </Card>
      </div>
    </>
  )
}
