import { Card, Loading, PageHeader } from '../components/ui'
import { useJson, type Quality, type QualityCheck } from '../lib/data'
import { fmtDate, fmtEur, fmtInt } from '../lib/format'

const fmtValue = (c: QualityCheck) =>
  c.unit === 'pct' ? `${c.value.toFixed(1)}%` : c.unit === 'eur' ? fmtEur(c.value) : fmtInt(c.value)

function CheckRow({ c }: { c: QualityCheck }) {
  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-x-4 border-b border-line py-3 last:border-0 sm:grid-cols-[7rem_1fr]">
      <span className="tabular text-right text-xl font-extrabold">{fmtValue(c)}</span>
      <span>
        <span className="block text-sm font-semibold">{c.label}</span>
        <span className="block text-xs leading-relaxed text-ink-muted">{c.explanation}</span>
      </span>
    </li>
  )
}

export default function DataQuality() {
  const { data, error } = useJson<Quality>('quality.json')
  if (!data) return <Loading error={error} />
  const by = Object.fromEntries(data.checks.map((c) => [c.metric, c]))
  const section = (s: QualityCheck['section']) => data.checks.filter((c) => c.section === s)
  const v = (m: string) => by[m]?.value ?? 0

  const flow = [
    { label: 'Ticketing rows', value: fmtInt(v('rows_ticketing')) },
    { label: 'Webshop orders', value: fmtInt(v('rows_webshop')) },
    { label: 'Newsletter contacts', value: fmtInt(v('rows_newsletter')) },
  ]

  return (
    <>
      <PageHeader eyebrow="Data quality"
        title={<><span className="mark-yellow">{fmtInt(v('raw_customer_records'))}</span> customer records, {fmtInt(v('unique_fans'))} real supporters</>}>
        Each tool keeps its own customer list, with its own mistakes. Before any figure reaches the
        dashboard, the pipeline cleans the data, removes duplicates and test orders, and links the
        same person across tools. This page shows what it found, as of {fmtDate(data.snapshot_date)}.
      </PageHeader>

      {/* the flow, from raw exports to unique supporters */}
      <div className="mb-6 grid items-stretch gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <div className="grid gap-2">
          {flow.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between rounded-xl border border-line bg-surface px-4 py-2.5">
              <span className="text-sm text-ink-muted">{f.label}</span><b className="tabular">{f.value}</b>
            </div>
          ))}
        </div>
        <span aria-hidden className="hidden self-center text-2xl text-ink-muted sm:block">→</span>
        <div className="flex flex-col justify-center rounded-xl border border-line bg-surface px-4 py-4">
          <span className="text-sm text-ink-muted">Customer records (one per email, per tool)</span>
          <b className="tabular text-2xl">{fmtInt(v('raw_customer_records'))}</b>
          <span className="mt-1 text-xs text-ink-muted">after cleaning · {fmtInt(v('test_orders'))} test orders and {fmtInt(v('dup_ticket_rows'))} duplicate tickets removed</span>
        </div>
        <span aria-hidden className="hidden self-center text-2xl text-ink-muted sm:block">→</span>
        <div className="flex flex-col justify-center rounded-xl bg-union-navy px-4 py-4 text-white">
          <span className="text-sm text-white/75">Unique supporters</span>
          <b className="tabular text-3xl text-union-yellow">{fmtInt(v('unique_fans'))}</b>
          <span className="mt-1 text-xs text-white/75">{fmtInt(v('records_merged'))} duplicate records merged · {v('multi_source_fans').toFixed(1)}% appear in 2+ tools</span>
        </div>
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card title="Cleaning" subtitle="What was fixed or removed before anything was counted">
          <ul>{section('Cleaning').map((c) => <CheckRow key={c.metric} c={c} />)}</ul>
        </Card>
        <div className="space-y-4 sm:space-y-6">
          <Card title="Matching" subtitle="Linking the same person across the three tools">
            <ul>{section('Matching').filter((c) => !c.metric.startsWith('eval_')).map((c) => <CheckRow key={c.metric} c={c} />)}</ul>
          </Card>
          <Card title="Can we trust the matching?"
            subtitle="Because the data is fictitious we know the right answer, so the matching can be scored">
            <div className="grid grid-cols-2 gap-3">
              {section('Matching').filter((c) => c.metric.startsWith('eval_')).map((c) => (
                <div key={c.metric} className="rounded-xl bg-union-yellow-1 p-4">
                  <p className="tabular text-3xl font-extrabold">{fmtValue(c)}</p>
                  <p className="mt-1 text-sm font-semibold">{c.label}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">{c.explanation}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
