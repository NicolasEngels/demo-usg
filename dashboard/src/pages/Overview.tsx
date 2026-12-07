import { Link } from 'react-router'
import { MonthlyColumns, RankedBars, SeasonKey } from '../components/charts'
import { Card, Delta, Loading, PageHeader, SEGMENT_STYLE, Stat } from '../components/ui'
import { useJson, type Overview } from '../lib/data'
import { fmtDate, fmtEur, fmtEurCompact, fmtInt, fmtPct } from '../lib/format'

export default function OverviewPage() {
  const { data, error } = useJson<Overview>('overview.json')
  if (!data) return <Loading error={error} />
  const k = data.kpis
  const change = (cur: number, prev: number) => (cur - prev) / prev

  return (
    <>
      <PageHeader eyebrow={`Overview · season ${data.current_season}`}
        title={<>Three tools, <span className="mark-yellow">one view</span> of every supporter</>}>
        Ticketing, webshop and newsletter data, cleaned and matched into a single fan record.
        Figures as of {fmtDate(data.snapshot_date)}.
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <Stat accent label="Unique supporters" value={fmtInt(k.unique_fans)}
          context={<>from <b className="text-ink">{fmtInt(k.raw_customer_records)}</b> customer records in 3 tools</>} />
        <Stat label="Season-ticket holders" value={fmtInt(k.sth_current)}
          context={<Delta value={change(k.sth_current, k.sth_previous)} />} />
        <Stat accent label="Renewal rate" value={fmtPct(k.renewal_rate)}
          context={`${fmtInt(k.sth_renewed)} of ${fmtInt(k.sth_previous)} holders from ${data.previous_season} renewed`} />
        <Stat label="Ticketing revenue" value={fmtEurCompact(k.ticket_revenue_current)}
          context={<Delta value={change(k.ticket_revenue_current, k.ticket_revenue_previous)} />} />
        <Stat label="Webshop revenue" value={fmtEurCompact(k.shop_revenue_current)}
          context={<Delta value={change(k.shop_revenue_current, k.shop_revenue_previous)} />} />
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 lg:grid-cols-2">
        <Card title="Ticketing revenue by month"
          subtitle="Season tickets spread over the 17 home matches; single tickets on match day"
          action={<SeasonKey currentSeason={data.current_season} />}>
          <MonthlyColumns data={data.monthly} field="tickets" unit="Ticketing" currentSeason={data.current_season} />
        </Card>
        <Card title="Webshop revenue by month"
          subtitle="Peaks at the summer kit launch, in December and at the end of the season"
          action={<SeasonKey currentSeason={data.current_season} />}>
          <MonthlyColumns data={data.monthly} field="shop" unit="Webshop" currentSeason={data.current_season} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Supporters by segment"
          subtitle="Yellow: the two groups targeted on the Opportunities page"
          action={<Link to="/opportunities" className="text-sm font-semibold text-union-blue hover:underline">See opportunities →</Link>}>
          <RankedBars rows={data.segments.map((s) => ({
            label: s.segment, value: s.fans, highlight: SEGMENT_STYLE[s.segment].target,
            detail: `avg. ${fmtEur(s.avg_value)} spent`,
          }))} />
        </Card>
        <Card className="lg:col-span-2" title="Season by season" subtitle="Ticketing and webshop revenue">
          <table className="tabular w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="pb-2 font-semibold">Season</th>
                <th className="pb-2 text-right font-semibold">Holders</th>
                <th className="pb-2 text-right font-semibold">Tickets</th>
                <th className="pb-2 text-right font-semibold">Shop</th>
              </tr>
            </thead>
            <tbody>
              {data.seasons.map((s) => (
                <tr key={s.season} className="border-b border-line last:border-0">
                  <td className="py-2.5 font-semibold">{s.season}</td>
                  <td className="py-2.5 text-right">{fmtInt(s.sth)}</td>
                  <td className="py-2.5 text-right">{fmtEurCompact(s.ticket_revenue)}</td>
                  <td className="py-2.5 text-right">{fmtEurCompact(s.shop_revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mt-6 mb-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
            Webshop {data.current_season} by category
          </h3>
          <ul className="space-y-1.5 text-sm">
            {data.shop_categories.map((c) => (
              <li key={c.category} className="tabular flex justify-between gap-2">
                <span>{c.category}</span>
                <span><b>{fmtEur(c.revenue)}</b> <span className="text-ink-muted">· {fmtInt(c.units)} items</span></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
