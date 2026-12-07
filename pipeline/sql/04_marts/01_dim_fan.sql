-- One row per supporter. "Best" values: the most frequent clean value, preferring
-- ticketing, then webshop, then newsletter (the most reliable source first).
CREATE TABLE dim_fan AS
WITH c AS (
    SELECT l.fan_id, l.source, sc.email, sc.first_name, sc.last_name, sc.postcode,
           CASE l.source WHEN 'ticketing' THEN 1 WHEN 'webshop' THEN 2 ELSE 3 END AS source_rank
    FROM fan_source_link l
    JOIN source_contact sc USING (source, source_record_id)
),
best_email AS (
    SELECT DISTINCT ON (fan_id) fan_id, email
    FROM c WHERE email IS NOT NULL
    GROUP BY fan_id, email
    ORDER BY fan_id, min(source_rank), count(*) DESC, email
),
best_name AS (
    SELECT DISTINCT ON (fan_id) fan_id, first_name, last_name
    FROM c WHERE first_name IS NOT NULL
    GROUP BY fan_id, first_name, last_name
    ORDER BY fan_id, (last_name IS NULL), min(source_rank), count(*) DESC, last_name
),
best_postcode AS (
    SELECT DISTINCT ON (fan_id) fan_id, postcode
    FROM c WHERE postcode IS NOT NULL
    GROUP BY fan_id, postcode
    ORDER BY fan_id, min(source_rank), count(*) DESC, postcode
),
summary AS (
    SELECT fan_id,
           count(*)                                         AS n_source_records,
           array_agg(DISTINCT source ORDER BY source)       AS sources,
           count(DISTINCT email)                            AS n_emails
    FROM c GROUP BY fan_id
)
SELECT s.fan_id,
       'FAN-' || lpad(s.fan_id::text, 5, '0')              AS fan_code,
       n.first_name,
       n.last_name,
       e.email,
       p.postcode,
       s.sources,
       s.n_emails,
       s.n_source_records
FROM summary s
LEFT JOIN best_email e    USING (fan_id)
LEFT JOIN best_name n     USING (fan_id)
LEFT JOIN best_postcode p USING (fan_id);

ALTER TABLE dim_fan ADD PRIMARY KEY (fan_id);
