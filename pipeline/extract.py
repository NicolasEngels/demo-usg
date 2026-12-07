"""Extract: load the three raw exports into the staging tables, untouched (all text)."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import psycopg

from pipeline.db import copy_df

RAW = Path("data/raw")


def load_tickets(conn: psycopg.Connection) -> int:
    df = pd.read_csv(RAW / "ticketing.csv", dtype=str, keep_default_na=False)
    return copy_df(conn, "stg_tickets", df)


def load_orders(conn: psycopg.Connection) -> tuple[int, int]:
    orders = json.loads((RAW / "webshop_orders.json").read_text())
    heads, lines = [], []
    for o in orders:
        ship = o.get("shipping_address") or {}
        cust = o.get("customer") or {}
        heads.append({
            "order_id": str(o["order_id"]), "order_name": o.get("name"),
            "created_at": o.get("created_at"), "test": str(o.get("test", False)).lower(),
            "financial_status": o.get("financial_status"), "currency": o.get("currency"),
            "total_price": o.get("total_price"), "customer_email": cust.get("email"),
            "customer_name": cust.get("name"), "shipping_zip": ship.get("zip"),
            "shipping_city": ship.get("city"), "shipping_country": ship.get("country_code"),
        })
        for i, li in enumerate(o.get("line_items", []), start=1):
            lines.append({
                "order_id": str(o["order_id"]), "line_no": i, "sku": li.get("sku"),
                "title": li.get("title"), "product_type": li.get("product_type"),
                "quantity": str(li.get("quantity")), "price": li.get("price"),
            })
    return copy_df(conn, "stg_orders", pd.DataFrame(heads)), copy_df(
        conn, "stg_order_lines", pd.DataFrame(lines)
    )


def load_newsletter(conn: psycopg.Connection) -> int:
    df = pd.read_csv(RAW / "newsletter.csv", dtype=str, keep_default_na=False)
    df.insert(0, "row_no", range(1, len(df) + 1))
    return copy_df(conn, "stg_newsletter", df)


def extract_all(conn: psycopg.Connection) -> dict[str, int]:
    n_orders, n_lines = load_orders(conn)
    return {
        "stg_tickets": load_tickets(conn),
        "stg_orders": n_orders,
        "stg_order_lines": n_lines,
        "stg_newsletter": load_newsletter(conn),
    }
