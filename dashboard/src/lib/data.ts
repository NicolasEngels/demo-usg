import { useEffect, useState } from 'react'

// ---------------------------------------------------------------- shapes of the exported JSON
export type Segment =
  | 'Loyal season-ticket holder'
  | 'Lapsed season-ticket holder'
  | 'Shop buyer, no season ticket'
  | 'Newsletter only'
  | 'Occasional'

export interface Overview {
  snapshot_date: string
  current_season: string
  previous_season: string
  kpis: {
    raw_customer_records: number
    unique_fans: number
    sth_current: number
    sth_previous: number
    sth_renewed: number
    renewal_rate: number
    ticket_revenue_current: number
    shop_revenue_current: number
    ticket_revenue_previous: number
    shop_revenue_previous: number
  }
  seasons: { season: string; sth: number; ticket_revenue: number; shop_revenue: number }[]
  monthly: { month: string; tickets: number; shop: number }[]
  segments: { segment: Segment; fans: number; ticket_spend: number; shop_spend: number; avg_value: number }[]
  shop_categories: { category: string; revenue: number; units: number }[]
}

export interface ProspectRow {
  fan_code: string; first_name: string; last_name: string; email: string; postcode: string | null
  n_orders: number; shop_spend: number; matches_attended: number; matches_current_season: number
  last_order: string; newsletter_status: string; potential_value: number
}
export interface LapsedRow {
  fan_code: string; first_name: string; last_name: string; email: string; postcode: string | null
  seasons_as_sth: number; last_stand: string; last_season_price: number; matches_current_season: number
  shop_spend: number; newsletter_status: string; last_interaction: string; potential_value: number
}
export interface OpportunityBlock<T> {
  count: number; potential_value: number; conversion_rate: number; expected_value: number; rows: T[]
}
export interface Opportunities {
  current_season: string
  avg_season_ticket_price: number
  prospects: OpportunityBlock<ProspectRow>
  lapsed: OpportunityBlock<LapsedRow>
}

export interface QualityCheck {
  sort_order: number; section: 'Sources' | 'Cleaning' | 'Matching'; metric: string
  label: string; value: number; unit: 'count' | 'pct' | 'eur'; explanation: string
}
export interface Quality { snapshot_date: string; checks: QualityCheck[] }

/** [fan_id, fan_code, name, email, postcode, segment] */
export type FanIndexRow = [number, string, string, string | null, string | null, Segment]
export interface FanIndex { shards: number; examples: number[]; fans: FanIndexRow[] }

export interface FanIdentity {
  source: Source; email: string | null; first_name: string | null; last_name: string | null
  postcode: string | null; match_method: 'email' | 'fuzzy_name_postcode'; match_score: number
  records: number; example_record_id: string
}
export type Source = 'ticketing' | 'webshop' | 'newsletter'
export interface FanTicket {
  ticket_id: string; match_date: string; season: string; opponent: string; stand: string
  ticket_type: 'season' | 'single'; price: number
}
export interface FanProfile {
  fan_id: number; fan_code: string; first_name: string | null; last_name: string | null
  email: string | null; postcode: string | null; sources: Source[]
  matches_attended: number; matches_current_season: number
  st_2023_24: boolean; st_2024_25: boolean; st_2025_26: boolean; seasons_as_sth: number
  ticket_spend: number; n_orders: number; shop_spend: number; total_value: number
  last_interaction: string | null; newsletter_status: string; open_rate: number | null
  segment: Segment
  needs_review: boolean
  identities: FanIdentity[]
  tickets: FanTicket[]
  orders: { order_id: number; date: string; total: number; items: { product: string; category: string; quantity: number; amount: number }[] }[]
  newsletter: { row_no: number; email: string; status: string; opt_in_date: string; open_rate: number }[]
}
interface FanShard {
  ticket_columns: (keyof FanTicket)[]
  fans: Record<string, Omit<FanProfile, 'tickets'> & { tickets: (string | number)[][] }>
}

// ---------------------------------------------------------------- loading (static files, cached)
const cache = new Map<string, Promise<unknown>>()

export function fetchJson<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, fetch(`/data/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
      return r.json()
    }))
  }
  return cache.get(path) as Promise<T>
}

export function useJson<T>(path: string | null): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>(
    { path: null, data: null, error: null })
  useEffect(() => {
    if (!path) return
    let alive = true
    fetchJson<T>(path)
      .then((data) => alive && setState({ path, data, error: null }))
      .catch((e: Error) => alive && setState({ path, data: null, error: e.message }))
    return () => { alive = false }
  }, [path])
  return state.path === path ? state : { data: null, error: null }
}

export async function loadFan(fanId: number, shards: number): Promise<FanProfile | null> {
  const shard = await fetchJson<FanShard>(`fans/${String(fanId % shards).padStart(3, '0')}.json`)
  const raw = shard.fans[String(fanId)]
  if (!raw) return null
  const tickets = raw.tickets.map((row) =>
    Object.fromEntries(shard.ticket_columns.map((c, i) => [c, row[i]])) as unknown as FanTicket)
  return { ...raw, tickets }
}

export const fanIdFromCode = (code: string) => Number(code.replace(/\D/g, ''))
