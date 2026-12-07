"""Export: write the aggregates the dashboard needs as static JSON files.

dashboard/public/data/
  overview.json        KPIs, monthly sales, segments
  opportunities.json   season-ticket prospects and lapsed holders, with their value
  quality.json         the data-quality report
  fans/index.json      light search index (one array per fan)
  fans/NNN.json        full 360° profiles, sharded by fan_id % N_SHARDS
                       (tickets as compact arrays, see "ticket_columns")
"""

from __future__ import annotations

import json
import shutil
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path

import pandas as pd
import psycopg

from pipeline.db import query_df

OUT = Path("dashboard/public/data")
N_SHARDS = 128
CURRENT, PREVIOUS = "2025-26", "2024-25"
SNAPSHOT_DATE = "2026-06-30"

# Business assumptions shown next to every "potential value" on the dashboard.
PROSPECT_CONVERSION = 0.10   # shop buyers converted to a season ticket by a campaign
LAPSED_WINBACK = 0.35        # lapsed holders won back by a reminder campaign


def _default(o):
    if isinstance(o, Decimal):
        return float(o)
    if isinstance(o, (date, datetime)):
        return o.isoformat()
    raise TypeError(type(o))


def _write(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    # allow_nan=False: a pandas NaN must never leak into the files (it is not valid JSON).
    path.write_text(json.dumps(payload, default=_default, ensure_ascii=False,
                               separators=(",", ":"), allow_nan=False))


def _records(df: pd.DataFrame) -> list[dict]:
    return df.astype(object).where(df.notna(), None).to_dict("records")


def _scalar_row(conn, sql: str) -> dict:
    return _records(query_df(conn, sql))[0]


# --------------------------------------------------------------------------- overview
def overview(conn: psycopg.Connection) -> dict:
    kpis = _scalar_row(conn, f"""
        SELECT
          (SELECT value FROM dq_report WHERE metric = 'raw_customer_records') AS raw_customer_records,
          (SELECT count(*) FROM dim_fan)                                     AS unique_fans,
          count(*) FILTER (WHERE st_2025_26)                                 AS sth_current,
          count(*) FILTER (WHERE st_2024_25)                                 AS sth_previous,
          count(*) FILTER (WHERE st_2024_25 AND st_2025_26)                  AS sth_renewed,
          round(count(*) FILTER (WHERE st_2024_25 AND st_2025_26)::numeric
                / nullif(count(*) FILTER (WHERE st_2024_25), 0), 4)          AS renewal_rate,
          (SELECT sum(price) FROM fact_ticket WHERE season = '{CURRENT}')    AS ticket_revenue_current,
          (SELECT sum(amount) FROM fact_order WHERE season = '{CURRENT}')    AS shop_revenue_current,
          (SELECT sum(price) FROM fact_ticket WHERE season = '{PREVIOUS}')   AS ticket_revenue_previous,
          (SELECT sum(amount) FROM fact_order WHERE season = '{PREVIOUS}')   AS shop_revenue_previous
        FROM fan_360""")
    seasons = _records(query_df(conn, """
        SELECT s.season,
               (SELECT count(DISTINCT fan_id) FROM fact_ticket t WHERE t.season = s.season AND ticket_type = 'season') AS sth,
               (SELECT sum(price) FROM fact_ticket t WHERE t.season = s.season)  AS ticket_revenue,
               (SELECT sum(amount) FROM fact_order o WHERE o.season = s.season)  AS shop_revenue
        FROM (VALUES ('2023-24'), ('2024-25'), ('2025-26')) s(season) ORDER BY 1"""))
    monthly = _records(query_df(conn, """
        WITH m AS (
            SELECT to_char(match_date, 'YYYY-MM') AS month, sum(price) AS tickets, 0 AS shop
            FROM fact_ticket GROUP BY 1
            UNION ALL
            SELECT to_char(order_date, 'YYYY-MM'), 0, sum(amount) FROM fact_order GROUP BY 1
        ),
        months AS (
            SELECT to_char(d, 'YYYY-MM') AS month
            FROM generate_series('2023-07-01'::date, '2026-06-01'::date, '1 month') d
        )
        SELECT months.month, coalesce(sum(tickets), 0) AS tickets, coalesce(sum(shop), 0) AS shop
        FROM months LEFT JOIN m USING (month)
        GROUP BY months.month ORDER BY months.month"""))
    segments = _records(query_df(conn, """
        SELECT segment, count(*) AS fans, sum(ticket_spend) AS ticket_spend,
               sum(shop_spend) AS shop_spend, round(avg(total_value), 2) AS avg_value
        FROM fan_360 GROUP BY segment ORDER BY fans DESC"""))
    categories = _records(query_df(conn, f"""
        SELECT category, sum(amount) AS revenue, sum(quantity) AS units
        FROM fact_order WHERE season = '{CURRENT}' GROUP BY 1 ORDER BY 2 DESC"""))
    return {"snapshot_date": SNAPSHOT_DATE, "current_season": CURRENT,
            "previous_season": PREVIOUS, "kpis": kpis, "seasons": seasons,
            "monthly": monthly, "segments": segments, "shop_categories": categories}


# --------------------------------------------------------------------------- opportunities
def opportunities(conn: psycopg.Connection) -> dict:
    avg_st = query_df(conn, f"""
        SELECT round(avg(p), 2) AS v FROM (
          SELECT fan_id, sum(price) p FROM fact_ticket
          WHERE season = '{CURRENT}' AND ticket_type = 'season' GROUP BY fan_id) x""")["v"][0]
    prospects = query_df(conn, f"""
        SELECT f.fan_code, f.first_name, f.last_name, f.email, f.postcode,
               f.n_orders, f.shop_spend, f.matches_attended,
               f.matches_current_season, o.last_order, f.newsletter_status,
               {avg_st}::numeric AS potential_value
        FROM fan_360 f
        LEFT JOIN (SELECT fan_id, max(order_date) AS last_order FROM fact_order GROUP BY 1) o USING (fan_id)
        WHERE segment = 'Shop buyer, no season ticket'
        ORDER BY f.matches_current_season DESC, f.shop_spend DESC, f.fan_code""")
    lapsed = query_df(conn, f"""
        WITH last_st AS (
            SELECT fan_id, min(stand) AS stand, sum(price) AS last_season_price
            FROM fact_ticket WHERE season = '{PREVIOUS}' AND ticket_type = 'season'
            GROUP BY fan_id)
        SELECT f.fan_code, f.first_name, f.last_name, f.email, f.postcode,
               f.seasons_as_sth, l.stand AS last_stand, l.last_season_price,
               f.matches_current_season, f.shop_spend, f.newsletter_status,
               f.last_interaction, l.last_season_price AS potential_value
        FROM fan_360 f JOIN last_st l USING (fan_id)
        WHERE segment = 'Lapsed season-ticket holder'
        ORDER BY f.seasons_as_sth DESC, f.matches_current_season DESC, l.last_season_price DESC, f.fan_code""")

    def block(df: pd.DataFrame, rate: float) -> dict:
        potential = float(df["potential_value"].astype(float).sum())
        return {"count": len(df), "potential_value": round(potential, 2),
                "conversion_rate": rate, "expected_value": round(potential * rate, 2),
                "rows": _records(df)}

    return {"current_season": CURRENT, "avg_season_ticket_price": avg_st,
            "prospects": block(prospects, PROSPECT_CONVERSION),
            "lapsed": block(lapsed, LAPSED_WINBACK)}


# --------------------------------------------------------------------------- quality
def quality(conn: psycopg.Connection) -> dict:
    rows = _records(query_df(conn, "SELECT * FROM dq_report ORDER BY sort_order"))
    return {"snapshot_date": SNAPSHOT_DATE, "checks": rows}


# --------------------------------------------------------------------------- fan profiles
def fans(conn: psycopg.Connection) -> int:
    folder = OUT / "fans"
    shutil.rmtree(folder, ignore_errors=True)
    f360 = query_df(conn, "SELECT * FROM fan_360 ORDER BY fan_id")
    index = [[r["fan_id"], r["fan_code"], f"{r['first_name'] or ''} {r['last_name'] or ''}".strip(),
              r["email"], r["postcode"], r["segment"]] for r in _records(f360)]
    # Showcase profiles: found in all three tools and partly linked on name + postcode,
    # typo matches (score < 100) first because they show the fuzzy matching at work.
    examples = query_df(conn, """
        SELECT f.fan_id
        FROM fan_360 f
        JOIN (SELECT fan_id, min(match_score) AS best_fuzzy FROM fan_source_link
              WHERE match_method = 'fuzzy_name_postcode' GROUP BY fan_id) z USING (fan_id)
        WHERE cardinality(f.sources) = 3 AND NOT f.needs_review
        ORDER BY (z.best_fuzzy < 100) DESC, f.n_orders DESC, f.total_value DESC
        LIMIT 5""")["fan_id"].tolist()
    _write(folder / "index.json", {"shards": N_SHARDS, "examples": examples, "fans": index})

    ticket_cols = ["ticket_id", "match_date", "season", "opponent", "stand", "ticket_type", "price"]
    tickets = query_df(conn, f"""SELECT fan_id, {', '.join(ticket_cols)}
                                 FROM fact_ticket ORDER BY match_date""")
    orders = query_df(conn, """SELECT fan_id, order_id, order_date, product, category, quantity, amount
                               FROM fact_order ORDER BY order_date, order_id, line_no""")
    news = query_df(conn, """SELECT fan_id, row_no, email, status, opt_in_date, open_rate
                             FROM fact_newsletter""")
    idents = query_df(conn, """
        SELECT l.fan_id, l.source, sc.email, sc.first_name, sc.last_name, sc.postcode,
               l.match_method, max(l.match_score) AS match_score, count(*) AS records,
               min(l.source_record_id) AS example_record_id
        FROM fan_source_link l JOIN source_contact sc USING (source, source_record_id)
        GROUP BY 1, 2, 3, 4, 5, 6, 7 ORDER BY 1, 2, records DESC""")

    t_by = dict(tuple(tickets.groupby("fan_id")))
    o_by = dict(tuple(orders.groupby("fan_id")))
    n_by = dict(tuple(news.groupby("fan_id")))
    i_by = dict(tuple(idents.groupby("fan_id")))
    shards: dict[int, dict] = {i: {} for i in range(N_SHARDS)}

    for rec in _records(f360):
        fid = rec["fan_id"]
        t = t_by.get(fid)
        o = o_by.get(fid)
        order_list = []
        if o is not None:
            for oid, g in o.groupby("order_id", sort=False):
                order_list.append({
                    "order_id": oid, "date": g["order_date"].iloc[0],
                    "total": float(g["amount"].astype(float).sum()),
                    "items": _records(g[["product", "category", "quantity", "amount"]])})
        shards[fid % N_SHARDS][fid] = {
            **{k: rec[k] for k in rec if k not in ("sources",)},
            "sources": list(rec["sources"]),
            "identities": _records(i_by[fid].drop(columns="fan_id")) if fid in i_by else [],
            "tickets": t[ticket_cols].values.tolist() if t is not None else [],
            "orders": order_list,
            "newsletter": _records(n_by[fid].drop(columns="fan_id")) if fid in n_by else [],
        }
    for i, payload in shards.items():
        _write(folder / f"{i:03d}.json", {"ticket_columns": ticket_cols, "fans": payload})
    return len(f360)


def export_all(conn: psycopg.Connection) -> dict[str, int]:
    OUT.mkdir(parents=True, exist_ok=True)
    _write(OUT / "overview.json", overview(conn))
    opp = opportunities(conn)
    _write(OUT / "opportunities.json", opp)
    _write(OUT / "quality.json", quality(conn))
    n = fans(conn)
    return {"fan_profiles": n, "prospects": opp["prospects"]["count"],
            "lapsed": opp["lapsed"]["count"]}
