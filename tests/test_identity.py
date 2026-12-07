import pandas as pd

from pipeline.identity import FUZZY_THRESHOLD, evaluate, resolve

COLUMNS = ["source", "source_record_id", "email", "first_name", "last_name", "postcode"]


def contacts(*rows) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=COLUMNS)


def fan_of(result, source, record_id) -> int:
    links = result.links
    row = links[(links.source == source) & (links.source_record_id == record_id)]
    assert len(row) == 1
    return int(row.fan_id.iloc[0])


def test_same_email_different_case_is_one_fan():
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1001", "  JEAN.DUPONT@Mail.Example ", "Jean", "Dupont", None),
        ("newsletter", "7", "Jean.Dupont@MAIL.example", "Jean", None, None),
    ))
    assert res.metrics["fans"] == 1
    assert set(res.links.match_method) == {"email"}


def test_typo_in_last_name_with_another_email_is_matched_on_name_and_postcode():
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1001", "jd1974@other.example", "Jean", "Dupond", "B-1060"),
    ))
    assert res.metrics["fans"] == 1
    shop = res.links[res.links.source == "webshop"].iloc[0]
    assert shop.match_method == "fuzzy_name_postcode"
    assert shop.match_score >= FUZZY_THRESHOLD


def test_accents_and_capitals_do_not_block_a_match():
    res = resolve(contacts(
        ("ticketing", "T1", "h.lefevre@mail.example", "Hélène", "LEFÈVRE", "1190"),
        ("webshop", "1001", "helene@other.example", "Helene", "Lefevre", "1190"),
    ))
    assert res.metrics["fans"] == 1


def test_two_different_people_with_the_same_name_stay_apart():
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("ticketing", "T2", "dupont.jean@post.example", "Jean", "Dupont", "1410"),
    ))
    assert res.metrics["fans"] == 2
    assert fan_of(res, "ticketing", "T1") != fan_of(res, "ticketing", "T2")


def test_relatives_at_the_same_address_stay_apart():
    res = resolve(contacts(
        ("ticketing", "T1", "koen.romano@mail.example", "Koen", "Romano", "1180"),
        ("ticketing", "T2", "kobe.romano@mail.example", "Kobe", "Romano", "1180"),
    ))
    assert res.metrics["fans"] == 2


def test_different_surnames_in_same_postcode_stay_apart():
    res = resolve(contacts(
        ("ticketing", "T1", "a@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1002", "c@mail.example", "Jean", "Dubois", "1060"),
    ))
    assert res.metrics["fans"] == 2


def test_known_limit_one_letter_surnames_at_same_postcode_are_merged():
    # 'Dupont' and 'Dumont' are two real surnames, but one letter apart: with the same
    # first name, the same postcode and no shared email they are merged. Documented in
    # the README; in production a human review queue would handle scores of 90-95.
    res = resolve(contacts(
        ("ticketing", "T1", "a@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1001", "b@mail.example", "Jean", "Dumont", "1060"),
    ))
    assert res.metrics["fans"] == 1


def test_no_postcode_means_no_fuzzy_match():
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1001", "other@mail.example", "Jean", "Dupont", None),
    ))
    assert res.metrics["fans"] == 2


def test_merges_are_transitive_across_sources():
    # ticket and newsletter share an email; shop order shares name + postcode with the ticket
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("newsletter", "3", "JEAN.DUPONT@mail.example", "Jean", None, None),
        ("webshop", "1001", "jd@work.example", "Jean", "Dupont", "1060"),
    ))
    assert res.metrics["fans"] == 1


def test_fan_ids_are_deterministic():
    rows = contacts(
        ("webshop", "1001", "b@mail.example", "Ana", "Silva", "1050"),
        ("ticketing", "T9", "a@mail.example", "Tom", "Peeters", "1000"),
    )
    first = resolve(rows).links.sort_values("source_record_id").fan_id.tolist()
    again = resolve(rows.iloc[::-1]).links.sort_values("source_record_id").fan_id.tolist()
    assert first == again


def test_evaluate_against_ground_truth():
    res = resolve(contacts(
        ("ticketing", "T1", "jean.dupont@mail.example", "Jean", "Dupont", "1060"),
        ("webshop", "1001", "JEAN.DUPONT@mail.example", "Jean", "Dupont", "1060"),
        ("ticketing", "T2", "x@mail.example", "Jean", "Dupont", "1410"),
    ))
    truth = pd.DataFrame(
        [("ticketing", "T1", 1), ("webshop", "1001", 1), ("ticketing", "T2", 2)],
        columns=["source", "source_record_id", "person_id"],
    )
    scores = evaluate(res.links, truth)
    assert scores["eval_pair_precision"] == 1.0
    assert scores["eval_pair_recall"] == 1.0
    assert scores["eval_false_merges"] == 0
