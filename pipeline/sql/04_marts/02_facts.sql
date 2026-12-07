-- Facts: the clean source events, keyed by fan_id.

-- Season tickets: the export has one row per match with 1/17th of the season price,
-- so summing price gives the real season-ticket revenue.
CREATE TABLE fact_ticket AS
SELECT t.ticket_id, l.fan_id, t.match_date, t.season, t.opponent, t.stand,
       t.ticket_type, t.price
FROM cln_tickets t
JOIN fan_source_link l ON l.source = 'ticketing' AND l.source_record_id = t.ticket_id;

CREATE INDEX ON fact_ticket (fan_id);

CREATE TABLE fact_order AS
SELECT o.order_id, li.line_no, l.fan_id, o.created_at, o.order_date, o.season,
       li.sku, li.product, li.category, li.quantity, li.unit_price, li.amount
FROM cln_orders o
JOIN cln_order_lines li USING (order_id)
JOIN fan_source_link l ON l.source = 'webshop' AND l.source_record_id = o.order_id::text
WHERE NOT o.is_test;

CREATE INDEX ON fact_order (fan_id);

CREATE TABLE fact_newsletter AS
SELECT l.fan_id, n.row_no, n.email, n.status, n.opt_in_date, n.open_rate
FROM cln_newsletter n
JOIN fan_source_link l ON l.source = 'newsletter' AND l.source_record_id = n.row_no::text
WHERE NOT n.is_duplicate;

CREATE INDEX ON fact_newsletter (fan_id);
