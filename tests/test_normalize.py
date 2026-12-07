import math

import pytest

from pipeline.normalize import (
    full_name_key,
    normalize_email,
    normalize_name,
    normalize_postcode,
)


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("Jean.Dupont@Mailbox.EXAMPLE", "jean.dupont@mailbox.example"),
        ("  jean.dupont@mailbox.example ", "jean.dupont@mailbox.example"),
        ("\tJEAN.DUPONT@MAILBOX.EXAMPLE  ", "jean.dupont@mailbox.example"),
        ("jean. dupont@mailbox.example", "jean.dupont@mailbox.example"),
    ],
)
def test_email_case_and_whitespace(raw, expected):
    assert normalize_email(raw) == expected


@pytest.mark.parametrize("raw", ["", "   ", "not-an-email", "jean@", None, math.nan])
def test_invalid_email_is_none(raw):
    assert normalize_email(raw) is None


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("DUPONT", "dupont"),
        ("Hélène", "helene"),
        ("  Van   Damme ", "van damme"),
        ("Van-Damme", "van damme"),
        ("Wiśniewski", "wisniewski"),
        ("Lefèvre", "lefevre"),
        (None, ""),
    ],
)
def test_name(raw, expected):
    assert normalize_name(raw) == expected


def test_full_name_key_ignores_case_and_accents():
    assert full_name_key("HÉLÈNE", "lefèvre") == full_name_key("Helene", "Lefevre")


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("1060", "1060"),
        (" 1060 ", "1060"),
        ("B-1060", "1060"),
        ("B1060", "1060"),
        ("1060.0", "1060"),  # postcode read as a float by a spreadsheet
        ("", None),
        (None, None),
        ("Brussels", None),
        ("0999", None),
    ],
)
def test_postcode(raw, expected):
    assert normalize_postcode(raw) == expected
