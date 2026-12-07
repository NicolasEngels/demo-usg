"""Tiny Postgres helper: connect, run .sql files, bulk-load DataFrames with COPY."""

from __future__ import annotations

import os
from pathlib import Path

import pandas as pd
import psycopg

DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://fan360:fan360@localhost:5433/fan360"
)
SQL_DIR = Path(__file__).parent / "sql"


def connect() -> psycopg.Connection:
    return psycopg.connect(DATABASE_URL, autocommit=True)


def run_sql_file(conn: psycopg.Connection, path: Path) -> None:
    conn.execute(path.read_text())


def run_sql_dir(conn: psycopg.Connection, folder: str) -> list[str]:
    files = sorted((SQL_DIR / folder).glob("*.sql"))
    for f in files:
        run_sql_file(conn, f)
    return [f.name for f in files]


def query_df(conn: psycopg.Connection, sql: str, params: tuple | None = None) -> pd.DataFrame:
    with conn.cursor() as cur:
        cur.execute(sql, params)
        cols = [d.name for d in cur.description]
        return pd.DataFrame(cur.fetchall(), columns=cols)


def scalar(conn: psycopg.Connection, sql: str):
    return conn.execute(sql).fetchone()[0]


def copy_df(conn: psycopg.Connection, table: str, df: pd.DataFrame) -> int:
    """Bulk insert with COPY. NaN/None become NULL."""
    cols = ", ".join(df.columns)
    clean = df.astype(object).where(df.notna(), None)
    with conn.cursor() as cur, cur.copy(f"COPY {table} ({cols}) FROM STDIN") as copy:
        for row in clean.itertuples(index=False, name=None):
            copy.write_row(row)
    return len(df)
