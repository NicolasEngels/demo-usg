"""Normalisation rules shared by the identity-resolution step and the tests.

The SQL clean layer (pipeline/sql/02_clean) applies the same rules to emails and
postcodes for storage; these Python versions build the match keys used to
compare people across sources.
"""

from __future__ import annotations

import re
import unicodedata

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_POSTCODE_RE = re.compile(r"(\d{4})")


def _is_missing(value: object) -> bool:
    return value is None or (isinstance(value, float) and value != value)  # NaN


def normalize_email(value: object) -> str | None:
    """Lower-case and strip every whitespace character. Return None if not an email."""
    if _is_missing(value):
        return None
    email = re.sub(r"\s+", "", str(value)).lower()
    return email if _EMAIL_RE.match(email) else None


def strip_accents(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)
    )


def normalize_name(value: object) -> str:
    """'  Hélène  VAN-DAMME ' -> 'helene van damme' (no accents, no punctuation)."""
    if _is_missing(value):
        return ""
    text = strip_accents(str(value)).lower()
    text = re.sub(r"[^a-z]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_postcode(value: object) -> str | None:
    """Belgian postcodes are 4 digits: 'B-1060', ' 1060 ', '1060.0' -> '1060'."""
    if _is_missing(value):
        return None
    text = str(value).strip()
    if text.endswith(".0"):
        text = text[:-2]
    match = _POSTCODE_RE.search(text)
    if not match:
        return None
    code = match.group(1)
    return code if 1000 <= int(code) <= 9999 else None


def full_name_key(first: object, last: object) -> str:
    return f"{normalize_name(first)} {normalize_name(last)}".strip()
