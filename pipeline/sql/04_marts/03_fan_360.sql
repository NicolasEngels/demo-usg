-- The single customer view: one row per supporter with everything the business asks for.
-- Current season = 2025-26 (data snapshot: 30 June 2026). Change the two literals to roll over.
CREATE VIEW fan_360 AS
WITH t AS (
    SELECT fan_id,
           count(*)                                                        AS matches_attended,
           count(*) FILTER (WHERE season = '2025-26')                      AS matches_current_season,
           bool_or(ticket_type = 'season' AND season = '2023-24')          AS st_2023_24,
           bool_or(ticket_type = 'season' AND season = '2024-25')          AS st_2024_25,
           bool_or(ticket_type = 'season' AND season = '2025-26')          AS st_2025_26,
           count(DISTINCT season) FILTER (WHERE ticket_type = 'season')    AS seasons_as_sth,
           sum(price)                                                      AS ticket_spend,
           max(match_date)                                                 AS last_match
    FROM fact_ticket GROUP BY fan_id
),
o AS (
    SELECT fan_id,
           count(DISTINCT order_id) AS n_orders,
           sum(amount)              AS shop_spend,
           max(order_date)          AS last_order
    FROM fact_order GROUP BY fan_id
),
n AS (
    SELECT fan_id,
           CASE WHEN bool_or(status = 'subscribed') THEN 'subscribed' ELSE 'unsubscribed' END AS newsletter_status,
           max(open_rate)   AS open_rate,
           max(opt_in_date) AS newsletter_opt_in
    FROM fact_newsletter GROUP BY fan_id
),
-- Sanity check on the matching: one person cannot hold two season tickets for the same
-- match. When that happens, two different people were probably merged: flag for review.
review AS (
    SELECT DISTINCT fan_id FROM fact_ticket
    WHERE ticket_type = 'season'
    GROUP BY fan_id, match_date HAVING count(*) > 1
),
base AS (
    SELECT d.fan_id, d.fan_code, d.first_name, d.last_name, d.email, d.postcode, d.sources,
           coalesce(t.matches_attended, 0)         AS matches_attended,
           coalesce(t.matches_current_season, 0)   AS matches_current_season,
           coalesce(t.st_2023_24, false)           AS st_2023_24,
           coalesce(t.st_2024_25, false)           AS st_2024_25,
           coalesce(t.st_2025_26, false)           AS st_2025_26,
           coalesce(t.seasons_as_sth, 0)           AS seasons_as_sth,
           coalesce(t.ticket_spend, 0)             AS ticket_spend,
           coalesce(o.n_orders, 0)                 AS n_orders,
           coalesce(o.shop_spend, 0)               AS shop_spend,
           coalesce(t.ticket_spend, 0) + coalesce(o.shop_spend, 0) AS total_value,
           greatest(t.last_match, o.last_order, n.newsletter_opt_in) AS last_interaction,
           coalesce(n.newsletter_status, 'not subscribed') AS newsletter_status,
           n.open_rate,
           (r.fan_id IS NOT NULL)                  AS needs_review
    FROM dim_fan d
    LEFT JOIN t USING (fan_id)
    LEFT JOIN o USING (fan_id)
    LEFT JOIN n USING (fan_id)
    LEFT JOIN review r USING (fan_id)
)
SELECT base.*,
       CASE
           WHEN st_2025_26                                  THEN 'Loyal season-ticket holder'
           WHEN st_2024_25                                  THEN 'Lapsed season-ticket holder'
           WHEN n_orders > 0 AND seasons_as_sth = 0         THEN 'Shop buyer, no season ticket'
           WHEN matches_attended = 0 AND n_orders = 0
                AND newsletter_status <> 'not subscribed'   THEN 'Newsletter only'
           ELSE                                                  'Occasional'
       END AS segment
FROM base;
