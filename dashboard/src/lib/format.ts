const int = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 })
const eur = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const eur2 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat('en-GB', { notation: 'compact', maximumFractionDigits: 1 })
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const fmtInt = (n: number) => int.format(n)
export const fmtEur = (n: number) => eur.format(n)
export const fmtEurCents = (n: number) => eur2.format(n)
export const fmtEurCompact = (n: number) => `€${compact.format(n)}`
export const fmtPct = (ratio: number, digits = 1) => `${(ratio * 100).toFixed(digits)}%`

/** '2025-03' -> "Mar '25" */
export const fmtMonth = (ym: string) => `${months[Number(ym.slice(5, 7)) - 1]} '${ym.slice(2, 4)}`

/** '2025-03-14' -> '14 Mar 2025' */
export const fmtDate = (iso: string | null) => {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${Number(d)} ${months[Number(m) - 1]} ${y}`
}

export const fullName = (f: { first_name: string | null; last_name: string | null }) =>
  [f.first_name, f.last_name].filter(Boolean).join(' ') || 'Unknown name'

/** Season of a 'YYYY-MM' month: football seasons run July to June. */
export const seasonOfMonth = (ym: string) => {
  const y = Number(ym.slice(0, 4))
  const start = Number(ym.slice(5, 7)) >= 7 ? y : y - 1
  return `${start}-${String(start + 1).slice(2)}`
}

/** '2025-26' -> '2024-25' */
export const prevSeason = (season: string) => {
  const start = Number(season.slice(0, 4)) - 1
  return `${start}-${String(start + 1).slice(2)}`
}
