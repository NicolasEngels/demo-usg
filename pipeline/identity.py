"""Identity resolution: give every real supporter one fan_id across the three tools.

Two passes, merged with a union-find:

1. Exact match on the normalised email. Every record with the same email is the same fan.
2. Fuzzy match on full name + postcode, for people who used two email addresses or
   whose name has a typo. Names are only compared inside the same postcode
   ("blocking"), and two name keys are linked when rapidfuzz's token_sort_ratio is
   at least FUZZY_THRESHOLD *and* the first names are identical once normalised.
   The first-name guard stops household members (Koen and Kobe Romano, same
   address) from being merged; it costs a few missed links when a first name is
   misspelled. Records without a postcode or a last name (e.g. the newsletter,
   which only has a first name) can only be linked by email.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
import pandas as pd
from rapidfuzz import fuzz
from rapidfuzz.process import cdist

from pipeline.normalize import full_name_key, normalize_email, normalize_name, normalize_postcode

FUZZY_THRESHOLD = 90  # 0-100. 'jean dupont' vs 'jean dupond' scores 90.9.
SOURCE_ORDER = {"ticketing": 0, "webshop": 1, "newsletter": 2}


class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = list(range(n))

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> int | None:
        """Merge the two sets; return the root that was absorbed (None if already merged)."""
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return None
        loser = max(ra, rb)
        self.parent[loser] = min(ra, rb)
        return loser


@dataclass
class Resolution:
    links: pd.DataFrame  # source, source_record_id, fan_id, match_method, match_score
    metrics: dict[str, float] = field(default_factory=dict)


def resolve(contacts: pd.DataFrame, threshold: float = FUZZY_THRESHOLD) -> Resolution:
    """contacts: columns source, source_record_id, email, first_name, last_name, postcode."""
    df = contacts.reset_index(drop=True).copy()
    df["email_key"] = df["email"].map(normalize_email)
    df["name_key"] = [full_name_key(f, l) for f, l in zip(df["first_name"], df["last_name"])]
    df["first_key"] = df["first_name"].map(normalize_name)
    df["pc"] = df["postcode"].map(normalize_postcode)

    # ---- pass 1: one node per normalised email (records without email are their own node)
    no_email = df["email_key"].isna()
    df.loc[no_email, "email_key"] = "__no_email__" + df.index[no_email].astype(str)
    df["node"] = pd.factorize(df["email_key"])[0]
    n_nodes = int(df["node"].max()) + 1
    uf = UnionFind(n_nodes)

    # ---- pass 2: fuzzy name match inside each postcode
    fuzzy_edges: dict[int, float] = {}  # absorbed node -> score of the link that absorbed it
    has_full_name = df["name_key"].str.count(" ") >= 1
    profiles = df.loc[df["pc"].notna() & has_full_name,
                      ["node", "name_key", "first_key", "pc"]].drop_duplicates()
    first_of = dict(zip(profiles["name_key"], profiles["first_key"]))
    for _, block in profiles.groupby("pc"):
        names = block["name_key"].unique()
        nodes_by_name = block.groupby("name_key")["node"].apply(list).to_dict()
        # identical name, same postcode -> same person
        for nodes in nodes_by_name.values():
            for other in nodes[1:]:
                if (loser := uf.union(nodes[0], other)) is not None:
                    fuzzy_edges[loser] = 100.0
        if len(names) < 2:
            continue
        scores = cdist(names, names, scorer=fuzz.token_sort_ratio,
                       score_cutoff=threshold, dtype=np.uint8)
        ii, jj = np.nonzero(np.triu(scores, k=1))
        for i, j in zip(ii, jj):
            if first_of[names[i]] != first_of[names[j]]:
                continue  # same surname + address, different first name: a relative
            a, b = nodes_by_name[names[i]][0], nodes_by_name[names[j]][0]
            if (loser := uf.union(a, b)) is not None:
                fuzzy_edges[loser] = float(scores[i, j])

    # ---- assign fan ids, deterministic: ordered by first source record
    df["root"] = [uf.find(n) for n in df["node"]]
    df["_order"] = df["source"].map(SOURCE_ORDER)
    first_seen = (df.sort_values(["_order", "source_record_id"])
                    .drop_duplicates("root")["root"].tolist())
    fan_of_root = {root: i for i, root in enumerate(first_seen, start=1)}
    df["fan_id"] = df["root"].map(fan_of_root)

    # A node is "email-matched" if it is the anchor node of its fan; nodes that joined
    # the fan through a name + postcode match carry the fuzzy score.
    df["match_method"] = np.where(
        df["node"] == df["root"], "email", "fuzzy_name_postcode")
    df["match_score"] = [
        100.0 if n == r else fuzzy_edges.get(n, threshold) for n, r in zip(df["node"], df["root"])
    ]

    links = df[["fan_id", "source", "source_record_id", "match_method", "match_score"]]
    n_email_nodes = int((~df["email_key"].str.startswith("__no_email__")).groupby(df["node"]).first().sum())
    metrics = {
        "source_records": len(df),
        "distinct_emails": n_email_nodes,
        "fans": len(fan_of_root),
        "fuzzy_links": int((df.drop_duplicates("node")["match_method"] == "fuzzy_name_postcode").sum()),
        "fuzzy_threshold": threshold,
    }
    return Resolution(links=links, metrics=metrics)


def evaluate(links: pd.DataFrame, truth: pd.DataFrame) -> dict[str, float]:
    """Compare fan_ids with the generator's ground truth (fictitious people)."""
    m = links.merge(truth, on=["source", "source_record_id"], how="inner")
    m = m.drop_duplicates(["source", "source_record_id"])
    pairs = lambda s: float((s * (s - 1) / 2).sum())  # noqa: E731
    tp = pairs(m.groupby(["fan_id", "person_id"]).size())
    pred = pairs(m.groupby("fan_id").size())
    true = pairs(m.groupby("person_id").size())
    people_per_fan = m.groupby("fan_id")["person_id"].nunique()
    fans_per_person = m.groupby("person_id")["fan_id"].nunique()
    return {
        "eval_people": int(m["person_id"].nunique()),
        "eval_pair_precision": round(tp / pred, 4) if pred else 1.0,
        "eval_pair_recall": round(tp / true, 4) if true else 1.0,
        "eval_false_merges": int((people_per_fan > 1).sum()),
        "eval_missed_links": int((fans_per_person > 1).sum()),
    }
