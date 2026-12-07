-- Cleaning rules as SQL functions, mirrored in pipeline/normalize.py (which is unit-tested).

-- '  Jean.Dupont@Mailbox.EXAMPLE ' -> 'jean.dupont@mailbox.example'; NULL if not an email.
CREATE OR REPLACE FUNCTION clean_email(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN e
    END
    FROM (SELECT lower(regexp_replace(coalesce(raw, ''), '\s', '', 'g')) AS e) x
$$;

-- 'B-1060', ' 1060 ' -> '1060'; NULL when no 4-digit Belgian postcode is present.
CREATE OR REPLACE FUNCTION clean_postcode(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN m BETWEEN '1000' AND '9999' THEN m END
    FROM (SELECT substring(coalesce(raw, '') FROM '(\d{4})') AS m) x
$$;

-- 'DUPONT' -> 'Dupont' (only when typed in capitals, so 'Van den Broeck' is kept as is).
CREATE OR REPLACE FUNCTION clean_name(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT NULLIF(CASE WHEN t = upper(t) THEN initcap(t) ELSE t END, '')
    FROM (SELECT regexp_replace(trim(coalesce(raw, '')), '\s+', ' ', 'g') AS t) x
$$;

-- Football seasons run July -> June: 2025-03-14 -> '2024-25'.
CREATE OR REPLACE FUNCTION season_of(d date) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT y::text || '-' || right((y + 1)::text, 2)
    FROM (SELECT CASE WHEN extract(month FROM d) >= 7
                      THEN extract(year FROM d)::int
                      ELSE extract(year FROM d)::int - 1 END AS y) x
$$;
