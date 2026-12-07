-- Data-quality report, written for a non-technical reader.
-- One row per check: section, key, plain-English label, value, and what it means.
CREATE TABLE dq_report (
    sort_order  numeric,
    section     text,
    metric      text,
    label       text,
    value       numeric,
    unit        text,      -- count | pct | eur
    explanation text
);

INSERT INTO dq_report
-- ------------------------------------------------------------------ sources
SELECT 10, 'Sources', 'rows_ticketing', 'Ticketing rows received',
       (SELECT count(*) FROM stg_tickets), 'count', 'Tickets and season-ticket match passes exported by the ticketing platform.'
UNION ALL SELECT 11, 'Sources', 'rows_webshop', 'Webshop orders received',
       (SELECT count(*) FROM stg_orders), 'count', 'Orders exported by the online shop.'
UNION ALL SELECT 12, 'Sources', 'rows_newsletter', 'Newsletter contacts received',
       (SELECT count(*) FROM stg_newsletter), 'count', 'Contacts exported by the newsletter tool.'

-- ------------------------------------------------------------------ cleaning
UNION ALL SELECT 20, 'Cleaning', 'dup_ticket_rows', 'Duplicate ticket rows removed',
       (SELECT count(*) FROM stg_tickets) - (SELECT count(*) FROM cln_tickets), 'count',
       'The same ticket appeared twice in the export. Kept once, so revenue is not double counted.'
UNION ALL SELECT 21, 'Cleaning', 'dup_newsletter', 'Duplicate newsletter contacts merged',
       (SELECT count(*) FROM cln_newsletter WHERE is_duplicate), 'count',
       'Same email registered twice (e.g. different capitals). The most recent opt-in is kept.'
UNION ALL SELECT 22, 'Cleaning', 'emails_fixed', 'Email addresses corrected',
       (SELECT count(DISTINCT email_raw) FROM cln_tickets WHERE email_raw <> email)
       + (SELECT count(DISTINCT email_raw) FROM cln_orders WHERE NOT is_test AND email_raw <> email)
       + (SELECT count(DISTINCT email_raw) FROM cln_newsletter WHERE email_raw <> email), 'count',
       'Capital letters or stray spaces removed (e.g. " Jean.Dupont@Mail.example " → "jean.dupont@mail.example"). Counted per distinct address.'
UNION ALL SELECT 23, 'Cleaning', 'invalid_emails', 'Unusable email addresses',
       (SELECT count(*) FROM source_contact WHERE email IS NULL AND source <> 'newsletter')
       + (SELECT count(*) FROM cln_newsletter WHERE email IS NULL), 'count',
       'Records whose email could not be read. They can still be matched on name and postcode.'
UNION ALL SELECT 24, 'Cleaning', 'postcodes_fixed', 'Postcodes repaired',
       (SELECT count(DISTINCT (email, postcode_raw)) FROM cln_tickets WHERE postcode IS NOT NULL AND postcode_raw <> postcode)
       + (SELECT count(*) FROM cln_orders WHERE NOT is_test AND postcode IS NOT NULL AND postcode_raw <> postcode), 'count',
       'Formats like "B-1060" or " 1060" rewritten as "1060" (per ticketing account and per webshop order).'
UNION ALL SELECT 25, 'Cleaning', 'postcodes_missing_ticketing', 'Ticketing accounts without a postcode',
       (SELECT count(DISTINCT email) FROM cln_tickets WHERE postcode IS NULL), 'count',
       'Postcode left empty at purchase. Matching still works through the email.'
UNION ALL SELECT 26, 'Cleaning', 'postcodes_missing_webshop', 'Webshop orders without a postcode',
       (SELECT count(*) FROM cln_orders WHERE NOT is_test AND postcode IS NULL), 'count',
       'Mostly click & collect orders, which have no shipping address.'
UNION ALL SELECT 27, 'Cleaning', 'names_recased', 'Names typed in capitals, recased',
       (SELECT count(DISTINCT last_name_raw) FROM cln_tickets WHERE last_name_raw = upper(last_name_raw) AND last_name_raw <> last_name), 'count',
       '"DUPONT" becomes "Dupont" so the same person looks the same everywhere.'
UNION ALL SELECT 28, 'Cleaning', 'test_orders', 'Test orders excluded',
       (SELECT count(*) FROM cln_orders WHERE is_test), 'count',
       'Orders placed by staff to test the shop (flagged, or with a test email/name). Not counted as revenue.'
UNION ALL SELECT 29, 'Cleaning', 'test_orders_value', 'Value of test orders excluded',
       (SELECT coalesce(sum(total_price), 0) FROM cln_orders WHERE is_test), 'eur',
       'Revenue that would have been overstated without this check.'

-- ------------------------------------------------------------------ matching
UNION ALL SELECT 30, 'Matching', 'raw_customer_records', 'Customer records across the three tools',
       (SELECT count(DISTINCT (source, coalesce(email, source_record_id))) FROM source_contact), 'count',
       'One per distinct email in each tool: how many "customers" the club would count without matching.'
UNION ALL SELECT 31, 'Matching', 'unique_fans', 'Unique supporters after matching',
       (SELECT count(*) FROM dim_fan), 'count',
       'Real people behind those records, each with one fan ID.'
UNION ALL SELECT 32, 'Matching', 'records_merged', 'Duplicate customer records merged',
       (SELECT count(DISTINCT (source, coalesce(email, source_record_id))) FROM source_contact) - (SELECT count(*) FROM dim_fan), 'count',
       'Records recognised as a person already known in another tool, or under another email.'
UNION ALL SELECT 33, 'Matching', 'fuzzy_links', 'Matches found on name + postcode',
       (SELECT value FROM identity_metrics WHERE metric = 'fuzzy_links'), 'count',
       'Same person, different email or a typo in the name (Dupont / Dupond). Linked when names are at least 90% similar in the same postcode.'
UNION ALL SELECT 34, 'Matching', 'multi_source_fans', 'Supporters found in 2+ tools',
       (SELECT round(100.0 * count(*) FILTER (WHERE cardinality(sources) > 1) / count(*), 1) FROM dim_fan), 'pct',
       'Share of supporters whose data was spread across several tools.'
UNION ALL SELECT 35, 'Matching', 'shop_matched_to_ticketing', 'Shop customers matched to ticketing',
       (SELECT round(100.0 * count(*) FILTER (WHERE 'ticketing' = ANY (sources)) / nullif(count(*), 0), 1)
        FROM dim_fan WHERE 'webshop' = ANY (sources)), 'pct',
       'Share of webshop customers who also bought a match ticket.'
UNION ALL SELECT 36, 'Matching', 'newsletter_matched', 'Newsletter contacts matched to a buyer',
       (SELECT round(100.0 * count(*) FILTER (WHERE cardinality(sources) > 1) / nullif(count(*), 0), 1)
        FROM dim_fan WHERE 'newsletter' = ANY (sources)), 'pct',
       'Share of newsletter contacts who also bought a ticket or a shop item.'
UNION ALL SELECT 36.5, 'Matching', 'review_queue', 'Supporters flagged for review',
       (SELECT count(*) FROM fan_360 WHERE needs_review), 'count',
       'Two season tickets for the same match under one fan ID: probably two relatives merged by mistake. Sent to a person to check.'
UNION ALL SELECT 37, 'Matching', 'eval_pair_precision', 'Matching accuracy (precision)',
       (SELECT 100 * value FROM identity_metrics WHERE metric = 'eval_pair_precision'), 'pct',
       'Checked against the answer key of the fictitious data: of the links made, how many are right.'
UNION ALL SELECT 38, 'Matching', 'eval_pair_recall', 'Matching completeness (recall)',
       (SELECT 100 * value FROM identity_metrics WHERE metric = 'eval_pair_recall'), 'pct',
       'Of the links that should exist, how many were found. Missed ones are mostly people with two emails and no postcode.';

DELETE FROM dq_report WHERE value IS NULL;
