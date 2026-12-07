-- Every customer-bearing record from every source, in one shape.
-- pipeline/identity.py reads this table and writes fan_source_link.
CREATE TABLE source_contact AS
SELECT 'ticketing' AS source, ticket_id AS source_record_id,
       email, first_name, last_name, postcode
FROM cln_tickets
UNION ALL
SELECT 'webshop', order_id::text, email, first_name, last_name, postcode
FROM cln_orders
WHERE NOT is_test
UNION ALL
SELECT 'newsletter', row_no::text, email, first_name, NULL, NULL
FROM cln_newsletter;

CREATE TABLE fan_source_link (
    fan_id            integer NOT NULL,
    source            text    NOT NULL,
    source_record_id  text    NOT NULL,
    match_method      text    NOT NULL,   -- email | fuzzy_name_postcode
    match_score       numeric(5, 1) NOT NULL,
    PRIMARY KEY (source, source_record_id)
);

CREATE TABLE identity_metrics (
    metric  text PRIMARY KEY,
    value   numeric
);
