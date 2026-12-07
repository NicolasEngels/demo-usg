"""Run the whole pipeline: extract -> clean -> identity resolution -> marts -> quality -> export.

    uv run python -m pipeline.run

Full refresh: the schema is rebuilt on every run, so the result only depends on data/raw.
"""

from __future__ import annotations

import time
from pathlib import Path

import pandas as pd

from pipeline.db import connect, copy_df, query_df, run_sql_dir
from pipeline.export import export_all
from pipeline.extract import extract_all
from pipeline.identity import evaluate, resolve

GROUND_TRUTH = Path("data/raw/_ground_truth.csv")


def step(name: str):
    print(f"\n▸ {name}")
    return time.perf_counter()


def main() -> None:
    start = time.perf_counter()
    with connect() as conn:
        t = step("Reset schema")
        conn.execute("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;")

        t = step("Extract raw files into staging")
        run_sql_dir(conn, "01_staging")
        for table, n in extract_all(conn).items():
            print(f"  {table:<18} {n:>8,} rows")

        t = step("Clean (SQL)")
        for f in run_sql_dir(conn, "02_clean"):
            print(f"  {f}")

        t = step("Identity resolution")
        run_sql_dir(conn, "03_identity")
        contacts = query_df(conn, "SELECT * FROM source_contact")
        result = resolve(contacts)
        metrics = dict(result.metrics)
        if GROUND_TRUTH.exists():
            truth = pd.read_csv(GROUND_TRUTH, dtype={"source_record_id": str})
            metrics.update(evaluate(result.links, truth))
        copy_df(conn, "fan_source_link", result.links)
        copy_df(conn, "identity_metrics",
                pd.DataFrame(list(metrics.items()), columns=["metric", "value"]))
        for k, v in metrics.items():
            print(f"  {k:<22} {v:,}")
        print(f"  ({time.perf_counter() - t:.1f}s)")

        t = step("Build marts (SQL)")
        for f in run_sql_dir(conn, "04_marts"):
            print(f"  {f}")
        seg = query_df(conn, "SELECT segment, count(*) n FROM fan_360 GROUP BY 1 ORDER BY 2 DESC")
        for r in seg.itertuples():
            print(f"  {r.segment:<32} {r.n:>6,}")

        t = step("Data-quality report")
        run_sql_dir(conn, "05_quality")

        t = step("Export JSON for the dashboard")
        for k, v in export_all(conn).items():
            print(f"  {k:<18} {v:>8,}")

    print(f"\n✔ Pipeline finished in {time.perf_counter() - start:.1f}s")


if __name__ == "__main__":
    main()
