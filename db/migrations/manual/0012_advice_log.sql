CREATE TABLE IF NOT EXISTS advice_log (
  id serial PRIMARY KEY,
  advice_date date NOT NULL,
  source text NOT NULL,
  stock text NOT NULL,
  action text NOT NULL,
  quantity integer,
  price double precision NOT NULL,
  target_price double precision,
  UNIQUE (source, advice_date, stock, action)
);
