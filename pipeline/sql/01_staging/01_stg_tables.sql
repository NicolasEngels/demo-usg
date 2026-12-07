-- Staging: a faithful, all-text copy of each source export.
-- Nothing is cleaned here so every later fix can be traced back to the raw value.

CREATE TABLE stg_tickets (
    ticket_id    text,
    email        text,
    first_name   text,
    last_name    text,
    postcode     text,
    match_date   text,
    opponent     text,
    stand        text,
    price        text,
    ticket_type  text,
    _loaded_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stg_orders (
    order_id          text,
    order_name        text,
    created_at        text,
    test              text,
    financial_status  text,
    currency          text,
    total_price       text,
    customer_email    text,
    customer_name     text,
    shipping_zip      text,
    shipping_city     text,
    shipping_country  text,
    _loaded_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stg_order_lines (
    order_id      text,
    line_no       integer,
    sku           text,
    title         text,
    product_type  text,
    quantity      text,
    price         text,
    _loaded_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE stg_newsletter (
    row_no       integer,      -- position in the export file: the only stable id Mailchimp gives us
    email        text,
    first_name   text,
    opt_in_date  text,
    status       text,
    open_rate    text,
    _loaded_at   timestamptz NOT NULL DEFAULT now()
);
