-- Newsletter contacts. The same contact can appear twice (two audiences merged,
-- different casing): the most recent opt-in wins, the others are marked as duplicates.
CREATE TABLE cln_newsletter AS
SELECT
    row_no,
    email                          AS email_raw,
    clean_email(email)             AS email,
    clean_name(first_name)         AS first_name,
    opt_in_date::date              AS opt_in_date,
    status,
    open_rate::numeric(4, 3)       AS open_rate,
    row_number() OVER (
        PARTITION BY clean_email(email)
        ORDER BY opt_in_date::date DESC, row_no
    ) > 1                          AS is_duplicate
FROM stg_newsletter;
