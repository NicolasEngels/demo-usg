"""Generate three fictitious source exports for the Fan 360° demo.

    uv run python -m scripts.generate

Writes to data/raw/:
  ticketing.csv          ticketing platform export (one row per ticket)
  webshop_orders.json    Shopify-like order export
  newsletter.csv         Mailchimp-like audience export
  _ground_truth.csv      which real (fictitious) person is behind each source record,
                         used only to measure identity-resolution accuracy
  _defects_summary.json  how many defects of each kind were injected

Every person, email and order is invented. Email domains use the reserved
`.example` TLD so no address can belong to a real person.
"""

from __future__ import annotations

import json
import random
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

import pandas as pd
from rapidfuzz import fuzz, process

from pipeline.normalize import full_name_key, normalize_name, strip_accents

SEED = 42
N_PEOPLE = 6000
SEASONS = ["2023-24", "2024-25", "2025-26"]
MATCHES_PER_SEASON = 17
OUT = Path("data/raw")

r = random.Random(SEED)

# --------------------------------------------------------------------------- names
FIRST_NAMES = """
Jean Marie Lucas Emma Louis Chloé Hélène François Noé Zoé Arthur Louise Jules Alice
Victor Camille Hugo Léa Théo Manon Gabriel Juliette Nathan Clara Maxime Sarah Thomas
Pauline Antoine Margaux Julien Élise Nicolas Céline Olivier Sophie Philippe Isabelle
Bernard Martine Christophe Nathalie Benoît Véronique Laurent Catherine Didier Anne
Jan Pieter Lotte Wout Sander Femke Bram Lien Jens Eline Tom Sofie Koen Ann Dries Lies
Joris Hanne Stijn Nele Pieterjan Marieke Ruben Fien Kobe Ine Senne Jolien Wim Els
Mohamed Yasmine Ayoub Fatima Karim Inès Mehdi Sara Adam Nour Bilal Amina Rayan Salma
Youssef Imane Hamza Lina Ilyas Meryem Omar Aya Samir Leila Anas Hajar Ismaël Rania
Lukas Ana Marco Giulia Tomasz Elena Pedro Sofia Andrei Ioana Pablo Lucia Matteo Chiara
Kevin Jessica Dylan Kelly Steve Cindy Jonathan Laura David Julie Michael Charlotte
""".split()

LAST_NAMES = """
Dupont Dubois Lambert Martin Peeters Janssens Maes Jacobs Mertens Willems Claes
Goossens Wouters De_Smet Lemaire Leclercq Dumont Laurent Simon Renard Van_Damme
Vermeulen Desmet Hermans Michiels Coppens Lenaerts Aerts Dewulf Pauwels Vandenberghe
Verstraete Declercq Smets Bogaert Van_den_Broeck Thys Stevens Wuyts Cools Segers
Devos Fontaine Gilson Delvaux Collard Lejeune Mathieu Hubert Denis Masson Bertrand
Charlier Leroy Henrard Mercier Moreau Petit Gérard Rousseau Lefèvre Baudoin Pirard
Delhaye Lecomte Wauters Vanderstraeten Deschamps Collignon Noël Lemmens Vervoort
El_Amrani Benali Bouzid Haddad El_Idrissi Ait_Ouali Ben_Salah Chakir Ouali Belkacem
Amrani Bakkali Tahiri Ziani Mansouri Rahmouni Benjelloun Khaldi El_Mansouri Saidi
Rossi Ferreira Silva Kowalski Nowak Garcia Martinez Fernandes Popescu Ionescu
Lopez Romano Costa Santos Wiśniewski Russo Esposito Gomes Rodrigues Pereira
Vandermeulen Debruyne Cornelis Huybrechts Van_Acker De_Backer Verhoeven Hendrickx
Van_Hove Claessens Vanhoutte Dierickx Pieters Van_Dyck Mahieu Vandamme Bastin
Dethier Lacroix Marchal Gillet Remy Gauthier Bodart Hanssens Leonard Piron Wilmet
""".split()
LAST_NAMES = [n.replace("_", " ") for n in LAST_NAMES]

# Postcode -> (municipality, weight). Saint-Gilles and the southern Brussels
# communes dominate, then the rest of Brussels, the periphery and other cities.
POSTCODES = {
    "1060": ("Saint-Gilles", 14), "1190": ("Forest", 9), "1180": ("Uccle", 8),
    "1050": ("Ixelles", 8), "1070": ("Anderlecht", 6), "1000": ("Bruxelles", 5),
    "1040": ("Etterbeek", 3), "1030": ("Schaerbeek", 3), "1080": ("Molenbeek", 3),
    "1081": ("Koekelberg", 1), "1082": ("Berchem-Sainte-Agathe", 1),
    "1083": ("Ganshoren", 1), "1090": ("Jette", 2), "1120": ("Neder-over-Heembeek", 1),
    "1130": ("Haren", 1), "1140": ("Evere", 2), "1150": ("Woluwe-Saint-Pierre", 2),
    "1160": ("Auderghem", 2), "1170": ("Watermael-Boitsfort", 2),
    "1200": ("Woluwe-Saint-Lambert", 2), "1210": ("Saint-Josse", 1),
    "1600": ("Sint-Pieters-Leeuw", 2), "1620": ("Drogenbos", 1), "1640": ("Rhode-Saint-Genèse", 2),
    "1630": ("Linkebeek", 1), "1410": ("Waterloo", 2), "1420": ("Braine-l'Alleud", 1),
    "1700": ("Dilbeek", 2), "1930": ("Zaventem", 1), "1300": ("Wavre", 1),
    "1500": ("Halle", 1), "3000": ("Leuven", 1), "9000": ("Gent", 1),
    "2000": ("Antwerpen", 1), "4000": ("Liège", 1), "5000": ("Namur", 1),
    "1348": ("Louvain-la-Neuve", 1), "1780": ("Wemmel", 1),
}
PC_CODES = list(POSTCODES)
PC_WEIGHTS = [w for _, w in POSTCODES.values()]

DOMAINS = ["mailbox.example", "inbox.example", "post.example", "webmail.example",
           "telenet.example", "proximus.example", "skynet.example"]

# --------------------------------------------------------------------------- stadium
STANDS = {  # season-ticket price, single-ticket price (2023-24 base)
    "Main Stand": (395, 32),
    "East Stand": (315, 26),
    "North Stand": (225, 18),
    "South Stand": (255, 22),
}
STAND_WEIGHTS = [0.25, 0.25, 0.30, 0.20]
PRICE_INDEX = {"2023-24": 1.00, "2024-25": 1.03, "2025-26": 1.06}

OPPONENTS = ["Club Brugge", "Anderlecht", "Antwerp", "Genk", "Gent", "Standard",
             "Charleroi", "Mechelen", "OH Leuven", "Westerlo", "Cercle Brugge",
             "Sint-Truiden", "Kortrijk", "Dender", "Beerschot", "RWDM"]
BIG_CLUBS = {"Club Brugge", "Anderlecht", "Antwerp", "Genk", "Gent", "Standard"}

# --------------------------------------------------------------------------- shop
PRODUCTS = [  # sku, title, category, price, base weight
    ("JRS-HOME", "Home Jersey", "Jerseys", 85.0, 10),
    ("JRS-AWAY", "Away Jersey", "Jerseys", 85.0, 6),
    ("JRS-KIDS", "Kids Home Kit", "Kids", 60.0, 4),
    ("SCF-CLASSIC", "Classic Scarf", "Accessories", 20.0, 9),
    ("BNE-KNIT", "Knitted Beanie", "Accessories", 22.0, 5),
    ("CAP-LOGO", "Cap", "Accessories", 25.0, 3),
    ("TRN-TOP", "Training Top", "Training", 55.0, 4),
    ("HDY-CLUB", "Club Hoodie", "Training", 65.0, 4),
    ("MUG-CLUB", "Club Mug", "Home & Gifts", 12.0, 4),
    ("FLG-CLUB", "Supporter Flag", "Home & Gifts", 18.0, 2),
]
# Monthly demand index: kit launch in summer, gifts at Christmas, end-of-season peak.
MONTH_WEIGHT = {7: 1.4, 8: 1.4, 9: 0.8, 10: 0.8, 11: 1.3, 12: 2.2,
                1: 0.6, 2: 0.5, 3: 0.6, 4: 0.8, 5: 1.6, 6: 0.9}

ARCHETYPES = {  # share of people; the segment the pipeline should rediscover
    "loyal": 0.40, "lapsed": 0.12, "shop": 0.15, "newsletter": 0.13, "occasional": 0.20,
}

defects: dict[str, int] = defaultdict(int)


# --------------------------------------------------------------------------- helpers
def season_of(d: date) -> str:
    start = d.year if d.month >= 7 else d.year - 1
    return f"{start}-{str(start + 1)[2:]}"


def typo(last: str) -> str:
    """A realistic one-character mistake: Dupont -> Dupond, Lefèvre -> Lefevre..."""
    options = []
    if last[-1] in "td":
        options.append(last[:-1] + {"t": "d", "d": "t"}[last[-1]])
    if normalize_name(last) != last.lower():
        options.append(strip_accents(last))
    if " " in last:
        options.append(last.replace(" ", ""))
    if len(last) > 4:
        i = r.randrange(1, len(last) - 2)
        options.append(last[:i] + last[i + 1] + last[i] + last[i + 2:])  # swap two letters
        j = r.randrange(1, len(last) - 1)
        options.append(last[:j] + last[j] + last[j:])  # doubled letter
    return r.choice(options) if options else last + "e"


def messy_email(email: str) -> str:
    kind = r.random()
    if kind < 0.45:
        return email.upper()
    if kind < 0.75:
        local, dom = email.split("@")
        return f"{local.title()}@{dom.capitalize()}"
    return r.choice([" ", "  ", "\t"]) + email + r.choice([" ", "", "  "])


def messy_postcode(pc: str) -> str:
    return r.choice([f"B-{pc}", f" {pc}", f"{pc} ", f"B{pc}"])


def make_email(first: str, last: str, used: set[str]) -> str:
    f, l = normalize_name(first).replace(" ", ""), normalize_name(last).replace(" ", "")
    pattern = r.random()
    if pattern < 0.55:
        local = f"{f}.{l}"
    elif pattern < 0.75:
        local = f"{f[0]}{l}"
    elif pattern < 0.9:
        local = f"{f}{l}{r.randint(60, 99)}"
    else:
        local = f"{l}.{f}"
    email = f"{local}@{r.choice(DOMAINS)}"
    while email in used:
        email = f"{local}{r.randint(1, 999)}@{r.choice(DOMAINS)}"
    used.add(email)
    return email


def random_dt(start: date, end: date) -> datetime:
    days = (end - start).days
    d = start + timedelta(days=r.randrange(days + 1))
    return datetime(d.year, d.month, d.day, r.randint(7, 23), r.randint(0, 59), r.randint(0, 59))


# --------------------------------------------------------------------------- people
def build_people() -> list[dict]:
    people: list[dict] = []
    names_by_pc: dict[str, list[str]] = defaultdict(list)
    used_emails: set[str] = set()
    archetypes = r.choices(list(ARCHETYPES), weights=list(ARCHETYPES.values()), k=N_PEOPLE)

    for pid, arch in enumerate(archetypes, start=1):
        homonym_of = None
        for _ in range(100):
            if people and r.random() < 0.006:  # deliberate namesake living elsewhere
                src = r.choice(people)
                first, last = src["first"], src["last"]
                homonym_of = src["pid"]
            else:
                first, last = r.choice(FIRST_NAMES), r.choice(LAST_NAMES)
                homonym_of = None
            pc = r.choices(PC_CODES, weights=PC_WEIGHTS)[0]
            key = full_name_key(first, last)
            # No two *different* people with (almost) the same name in the same postcode.
            if names_by_pc[pc] and process.extractOne(
                key, names_by_pc[pc], scorer=fuzz.token_sort_ratio, score_cutoff=95
            ):
                continue
            break
        names_by_pc[pc].append(key)
        if homonym_of:
            defects["homonyms_different_people"] += 1
        people.append({
            "pid": pid, "arch": arch, "first": first, "last": last, "postcode": pc,
            "email": make_email(first, last, used_emails), "stand": None,
            "alt_email": None,
        })
    for p in people:  # a second address some people use in another tool
        p["alt_email"] = make_email(p["first"], p["last"], used_emails)
    return people


# --------------------------------------------------------------------------- matches
def build_matches() -> dict[str, list[dict]]:
    matches: dict[str, list[dict]] = {}
    for season in SEASONS:
        y = int(season[:4])
        start, end = date(y, 7, 29), date(y + 1, 5, 20)
        step = (end - start).days / (MATCHES_PER_SEASON - 1)
        opponents = r.sample(OPPONENTS, 15) + r.sample(sorted(BIG_CLUBS), 2)  # 2 play-off rematches
        rows = []
        for i in range(MATCHES_PER_SEASON):
            d = start + timedelta(days=round(i * step) + r.randint(-3, 3))
            d += timedelta(days=(5 - d.weekday()) % 7 if d.weekday() not in (5, 6) else 0)
            if date(y, 12, 30) <= d <= date(y + 1, 1, 12):  # winter break
                d += timedelta(days=14)
            rows.append({"date": d, "opponent": opponents[i], "big": opponents[i] in BIG_CLUBS})
        matches[season] = sorted(rows, key=lambda m: m["date"])
    return matches


# --------------------------------------------------------------------------- ticketing
def build_tickets(people: list[dict], matches: dict[str, list[dict]]):
    rows, truth = [], []
    counter = 0

    def add(p, season, m, ticket_type, ident):
        nonlocal counter
        counter += 1
        base_st, base_single = STANDS[p["stand"]]
        idx = PRICE_INDEX[season]
        if ticket_type == "season":
            price = round(base_st * idx / MATCHES_PER_SEASON, 2)
        else:
            price = round((base_single + (8 if m["big"] else 0)) * idx, 2)
        tid = f"TK{season[2:4]}-{counter:06d}"
        rows.append({
            "ticket_id": tid, "email": ident["email"], "first_name": ident["first"],
            "last_name": ident["last"], "postcode": ident["postcode"],
            "match_date": m["date"].isoformat(), "opponent": m["opponent"],
            "stand": p["stand"], "price": price, "ticket_type": ticket_type,
        })
        truth.append(("ticketing", tid, p["pid"]))

    for p in people:
        arch = p["arch"]
        st, singles = [], {}
        if arch == "loyal":
            x = r.random()
            st = SEASONS if x < 0.6 else SEASONS[1:] if x < 0.8 else SEASONS[2:]
        elif arch == "lapsed":
            st = SEASONS[:2] if r.random() < 0.65 else SEASONS[1:2]
            if r.random() < 0.4:
                singles["2025-26"] = r.randint(1, 3)
        elif arch == "occasional":
            if r.random() < 0.15:  # stopped their season ticket two seasons ago
                st = SEASONS[:1]
                if r.random() < 0.5:
                    singles[r.choice(SEASONS[1:])] = r.randint(1, 2)
            else:
                active = [s for s in SEASONS if r.random() < 0.5] or [r.choice(SEASONS)]
                singles = {s: r.randint(1, 4) for s in active}
        elif arch == "shop":
            if r.random() < 0.45:
                singles = {s: r.randint(1, 3) for s in r.sample(SEASONS, r.randint(1, 2))}
        if not st and not singles:
            continue
        p["stand"] = r.choices(list(STANDS), weights=STAND_WEIGHTS)[0]
        p["has_tickets"] = True

        # How this person's account looks in the ticketing tool, per season.
        upper_last = r.random() < 0.08
        base = {"email": p["email"], "first": p["first"],
                "last": p["last"].upper() if upper_last else p["last"], "postcode": p["postcode"]}
        changed_email_season = "2025-26" if r.random() < 0.03 else None
        identities = {}
        for season in SEASONS:
            ident = dict(base)
            if season == changed_email_season:
                ident["email"] = p["alt_email"]
                defects["ticketing_second_email"] += 1
            if r.random() < 0.06:
                ident["email"] = messy_email(ident["email"])
                defects["ticketing_messy_email_accounts"] += 1
            if r.random() < 0.03:
                ident["postcode"] = ""
                defects["ticketing_missing_postcode_accounts"] += 1
            elif r.random() < 0.05:
                ident["postcode"] = messy_postcode(ident["postcode"])
                defects["ticketing_malformed_postcode_accounts"] += 1
            if r.random() < 0.015:
                ident["last"] = typo(p["last"])
                defects["ticketing_name_typos"] += 1
            identities[season] = ident

        for season in st:
            for m in matches[season]:
                add(p, season, m, "season", identities[season])
        for season, n in singles.items():
            weights = [2 if m["big"] else 1 for m in matches[season]]
            for m in {id(m): m for m in r.choices(matches[season], weights=weights, k=n)}.values():
                add(p, season, m, "single", identities[season])

    df = pd.DataFrame(rows)
    dupes = df.sample(frac=0.006, random_state=SEED)  # rows exported twice
    defects["ticketing_duplicate_rows"] = len(dupes)
    df = pd.concat([df, dupes]).sort_values(["match_date", "ticket_id"]).reset_index(drop=True)
    return df, truth


# --------------------------------------------------------------------------- webshop
def order_month_pool() -> list[tuple[int, int]]:
    months = []
    for y in (2023, 2024, 2025, 2026):
        for mth in range(1, 13):
            if date(2023, 7, 1) <= date(y, mth, 1) <= date(2026, 6, 1):
                months.append((y, mth))
    return months


def build_orders(people: list[dict]):
    months = order_month_pool()
    month_w = [MONTH_WEIGHT[m] * (1.15 if (y, m) >= (2025, 7) else 1.0) for y, m in months]
    orders, truth = [], []

    def pick_products(dt: datetime) -> list[dict]:
        weights = []
        for sku, _, cat, _, w in PRODUCTS:
            if dt.month in (7, 8) and cat in ("Jerseys", "Kids"):
                w *= 2.5
            if dt.month == 12 and cat in ("Accessories", "Home & Gifts", "Kids"):
                w *= 2.0
            weights.append(w)
        n = r.choices([1, 2, 3], weights=[0.6, 0.3, 0.1])[0]
        chosen = {p[0]: p for p in r.choices(PRODUCTS, weights=weights, k=n)}.values()
        items = []
        for sku, title, cat, price, _ in chosen:
            season = season_of(dt.date())
            if cat in ("Jerseys", "Kids"):
                title = f"{title} {season.replace('-', '/')}"
                sku = f"{sku}-{season[2:4]}{season[5:]}"
            items.append({"sku": sku, "title": title, "product_type": cat,
                          "quantity": r.choices([1, 2], weights=[0.88, 0.12])[0],
                          "price": f"{price:.2f}"})
        return items

    def shop_identity(p):
        email = p["email"]
        if p.get("has_tickets") and r.random() < 0.07:
            email = p["alt_email"]  # uses another address on the webshop
            defects["shop_customer_different_email_than_ticketing"] += 1
        last = typo(p["last"]) if r.random() < 0.05 else p["last"]
        if last != p["last"]:
            defects["shop_name_typos"] += 1
        return {"email": email, "first": p["first"], "last": last}

    plan = []
    for p in people:
        arch, n = p["arch"], 0
        if arch == "shop":
            n = 1 + min(int(r.expovariate(1 / 1.4)), 7)
        elif arch == "loyal" and r.random() < 0.45:
            n = 1 + min(int(r.expovariate(1 / 1.1)), 6)
        elif arch == "lapsed" and r.random() < 0.30:
            n = 1 + min(int(r.expovariate(1 / 0.7)), 4)
        elif arch == "occasional" and r.random() < 0.10:
            n = 1
        if not n:
            continue
        ident = shop_identity(p)
        for k in range(n):
            o_ident = dict(ident)
            if k > 0 and r.random() < 0.04:
                o_ident["email"] = p["alt_email"]
                defects["shop_customer_second_email"] += 1
            y, mth = r.choices(months, weights=month_w)[0]
            last_day = (date(y + (mth == 12), mth % 12 + 1, 1) - timedelta(days=1)).day
            dt = random_dt(date(y, mth, 1), date(y, mth, last_day))
            plan.append((dt, p, o_ident))

    for i in range(30):  # test orders created by staff while configuring the shop
        y, mth = r.choice(months)
        dt = random_dt(date(y, mth, 1), date(y, mth, 28))
        plan.append((dt, None, {"email": r.choice(["test@shop.example", f"qa+{i}@shop.example",
                                                   "dev.test@shop.example"]),
                                "first": "Test", "last": r.choice(["Order", "Test", "QA"])}))

    plan.sort(key=lambda t: t[0])
    for n, (dt, p, ident) in enumerate(plan, start=10001):
        email = ident["email"]
        if r.random() < 0.10:
            email = messy_email(email)
            defects["shop_messy_emails"] += 1
        shipping = None
        if p is not None:
            pc = p["postcode"]
            if r.random() < 0.04:  # click & collect at the stadium: no shipping address
                defects["shop_missing_postcode"] += 1
            else:
                if r.random() < 0.03:
                    pc = messy_postcode(pc)
                    defects["shop_malformed_postcode"] += 1
                shipping = {"zip": pc, "city": POSTCODES[p["postcode"]][0], "country_code": "BE"}
        items = pick_products(dt)
        total = sum(float(it["price"]) * it["quantity"] for it in items)
        offset = "+02:00" if 4 <= dt.month <= 10 else "+01:00"
        is_test = p is None
        orders.append({
            "order_id": n,
            "name": f"#{n}",
            "created_at": dt.isoformat() + offset,
            "test": is_test and r.random() < 0.6,  # some test orders were not flagged
            "financial_status": "paid",
            "currency": "EUR",
            "total_price": f"{total:.2f}",
            "customer": {"email": email, "name": f"{ident['first']} {ident['last']}"},
            "shipping_address": shipping,
            "line_items": items,
        })
        if is_test:
            defects["shop_test_orders"] += 1
        else:
            truth.append(("webshop", str(n), p["pid"]))
    return orders, truth


# --------------------------------------------------------------------------- newsletter
def build_newsletter(people: list[dict]):
    share = {"newsletter": 1.0, "loyal": 0.55, "lapsed": 0.45, "shop": 0.40, "occasional": 0.30}
    rows, truth_people = [], []
    for p in people:
        if r.random() >= share[p["arch"]]:
            continue
        email = p["email"]
        if p["arch"] != "newsletter" and r.random() < 0.03:
            email = p["alt_email"]
            defects["newsletter_different_email"] += 1
        unsub = r.random() < (0.25 if p["arch"] == "lapsed" else 0.10)
        open_rate = r.betavariate(2, 6) if unsub else r.betavariate(
            5 if p["arch"] == "loyal" else 3, 4)
        opt_in = random_dt(date(2019, 1, 1), date(2026, 6, 15)).date()
        row = {"email": email, "first_name": p["first"] if r.random() > 0.1 else "",
               "opt_in_date": opt_in.isoformat(),
               "status": "unsubscribed" if unsub else "subscribed",
               "open_rate": round(open_rate, 3)}
        if r.random() < 0.06:
            row["email"] = messy_email(email)
            defects["newsletter_messy_emails"] += 1
        rows.append(row)
        truth_people.append(p["pid"])
        if r.random() < 0.025:  # same contact imported twice from another audience
            dup = dict(row, email=messy_email(email),
                       opt_in_date=(opt_in + timedelta(days=r.randint(30, 400))).isoformat())
            rows.append(dup)
            truth_people.append(p["pid"])
            defects["newsletter_duplicate_contacts"] += 1
    if not rows:
        return pd.DataFrame(), []
    order = list(range(len(rows)))
    r.shuffle(order)
    rows = [rows[i] for i in order]
    truth = [("newsletter", str(row_no), truth_people[i]) for row_no, i in enumerate(order, start=1)]
    return pd.DataFrame(rows), truth


# --------------------------------------------------------------------------- main
def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    people = build_people()
    matches = build_matches()
    tickets, t_truth = build_tickets(people, matches)
    orders, o_truth = build_orders(people)
    newsletter, n_truth = build_newsletter(people)

    tickets.to_csv(OUT / "ticketing.csv", index=False)
    (OUT / "webshop_orders.json").write_text(json.dumps(orders, ensure_ascii=False, indent=1))
    newsletter.to_csv(OUT / "newsletter.csv", index=False)
    truth = pd.DataFrame(t_truth + o_truth + n_truth,
                         columns=["source", "source_record_id", "person_id"]).drop_duplicates()
    truth.to_csv(OUT / "_ground_truth.csv", index=False)

    summary = {
        "people": N_PEOPLE,
        "archetypes": {a: sum(p["arch"] == a for p in people) for a in ARCHETYPES},
        "rows": {"ticketing": len(tickets), "webshop_orders": len(orders),
                 "newsletter": len(newsletter)},
        "defects": dict(sorted(defects.items())),
    }
    (OUT / "_defects_summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
