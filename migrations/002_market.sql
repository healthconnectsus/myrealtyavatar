-- Public market figures, added to the history saved in src/lib/market-snapshot.json.
create table market_point (
  series text not null,
  day date not null,
  value float8 not null,
  primary key (series, day)
);
create table market_check (
  source text primary key,
  tried_at timestamptz not null default 'epoch',
  worked_at timestamptz
);
insert into market_check (source) values ('realtor'), ('freddie'), ('fhfa'), ('bls');
