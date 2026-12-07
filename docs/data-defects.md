# Injected data defects

`scripts/generate.py` (seed 42) deliberately breaks the data the way real exports are broken.
The counts below come from `data/raw/_defects_summary.json`. They are identical on every run.

| Source | Defect | Count | How the pipeline handles it |
|---|---|---:|---|
| Ticketing | Rows exported twice (same `ticket_id`) | 759 | `DISTINCT ON (ticket_id)` in `cln_tickets` |
| Ticketing | Email in capitals / with spaces (per account and season) | 840 | `clean_email()`: lower-case, strip whitespace |
| Ticketing | Postcode malformed (`B-1060`, ` 1060`) | 667 | `clean_postcode()`: keep the 4 digits |
| Ticketing | Postcode missing | 411 | kept NULL; matching falls back to email |
| Ticketing | Surname typed in capitals (`DUPONT`) | ~8 % of accounts | `clean_name()`: recase when all caps |
| Ticketing | One-letter typo in the surname for one season | 220 | same email → merged anyway |
| Ticketing | New email address in 2025-26 | 141 | name + postcode fuzzy match |
| Webshop | Email in capitals / with spaces | 403 | `clean_email()` |
| Webshop | Customer uses another email than in ticketing | 142 | name + postcode fuzzy match |
| Webshop | Customer changes email between orders | 56 | name + postcode fuzzy match |
| Webshop | Typo in the surname (`Dupont` → `Dupond`) | 113 | fuzzy match, threshold 90 |
| Webshop | No shipping address (click & collect) | 152 | kept NULL; email only |
| Webshop | Malformed postcode | 117 | `clean_postcode()` |
| Webshop | Test orders (flagged `test: true` or not!) | 30 | test flag, test email or test name → excluded |
| Newsletter | Email in capitals / with spaces | 184 | `clean_email()` |
| Newsletter | Same contact imported twice | 81 | latest opt-in kept, others marked `is_duplicate` |
| Newsletter | Subscribed with another email than they buy with | 57 | **not recoverable**: no surname, no postcode |
| All | Two different people with the same name (different postcode) | 33 | blocking on postcode keeps them apart |

## Ground truth

The generator also writes `data/raw/_ground_truth.csv`: which fictitious person is behind each
source record. The pipeline never uses it to match; it only uses it afterwards to **score** the
matching (precision 99.84 %, recall 99.91 %, see the Data quality page).
