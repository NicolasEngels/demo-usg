-- One row per ticket. The ticketing export contains rows exported twice
-- (same ticket_id): keep one.
CREATE TABLE cln_tickets AS
SELECT DISTINCT ON (ticket_id)
    ticket_id,
    email                            AS email_raw,
    clean_email(email)               AS email,
    clean_name(first_name)           AS first_name,
    clean_name(last_name)            AS last_name,
    last_name                        AS last_name_raw,
    postcode                         AS postcode_raw,
    clean_postcode(postcode)         AS postcode,
    match_date::date                 AS match_date,
    season_of(match_date::date)      AS season,
    opponent,
    stand,
    price::numeric(10, 2)            AS price,
    ticket_type
FROM stg_tickets
ORDER BY ticket_id, _loaded_at;

CREATE INDEX ON cln_tickets (ticket_id);
