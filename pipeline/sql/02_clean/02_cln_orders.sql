-- Webshop orders. Test orders are flagged (not deleted) so the quality report can count them.
-- A test order is either flagged by the shop, or was placed by staff with a test identity.
CREATE TABLE cln_orders AS
SELECT
    order_id::bigint                                   AS order_id,
    created_at::timestamptz                            AS created_at,
    (created_at::timestamptz AT TIME ZONE 'Europe/Brussels')::date AS order_date,
    season_of((created_at::timestamptz AT TIME ZONE 'Europe/Brussels')::date) AS season,
    total_price::numeric(10, 2)                        AS total_price,
    customer_email                                     AS email_raw,
    clean_email(customer_email)                        AS email,
    clean_name(split_part(trim(customer_name), ' ', 1))                         AS first_name,
    clean_name(substr(trim(customer_name), length(split_part(trim(customer_name), ' ', 1)) + 2)) AS last_name,
    shipping_zip                                       AS postcode_raw,
    clean_postcode(shipping_zip)                       AS postcode,
    CASE
        WHEN test = 'true'                                         THEN 'flagged as test by the shop'
        WHEN clean_email(customer_email) ~ '^(test|qa\+|dev\.test)' THEN 'test email address'
        WHEN customer_name ~* '^test\s'                            THEN 'test customer name'
    END                                                AS test_reason
FROM stg_orders;

ALTER TABLE cln_orders ADD COLUMN is_test boolean;
UPDATE cln_orders SET is_test = test_reason IS NOT NULL;

CREATE TABLE cln_order_lines AS
SELECT
    order_id::bigint            AS order_id,
    line_no,
    sku,
    title                       AS product,
    product_type                AS category,
    quantity::int               AS quantity,
    price::numeric(10, 2)       AS unit_price,
    quantity::int * price::numeric(10, 2) AS amount
FROM stg_order_lines;
