-- One demo home per visitor. People join it with a link, so there are no accounts and no passwords.
create table home (
  id uuid primary key default gen_random_uuid(),
  invite_token text not null unique,
  deck_token text not null unique,
  mode text not null default 'buyer' check (mode in ('buyer', 'seller')),
  address text not null,
  city text not null,
  price integer not null check (price between 1 and 999999999),
  beds integer not null,
  baths numeric(4, 1) not null,
  sqft integer not null check (sqft > 0),
  payoff integer not null default 0,
  works jsonb not null default '[]',
  deck jsonb not null default '{}',
  deck_published boolean not null default false,
  is_sample boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);
create index on home (expires_at);

create table member (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references home on delete cascade,
  name text not null,
  role text not null default '',
  token_hash text unique,          -- null: a sample teammate, nobody can sign in as them
  is_owner boolean not null default false,
  seen_event bigint not null default 0,
  active_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on member (home_id);

create table note (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references home on delete cascade,
  member_id uuid not null references member on delete cascade,
  title text not null,
  body text not null default '',
  audio bytea,
  mime text,
  sample_url text,
  seconds integer not null default 0,
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index on note (home_id, created_at desc);

create table photo (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references home on delete cascade,
  member_id uuid not null references member on delete cascade,
  room text not null default '',
  data bytea,
  mime text,
  sample_url text,
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index on photo (home_id, created_at);

create table event (
  id bigserial primary key,
  home_id uuid not null references home on delete cascade,
  member_id uuid not null references member on delete cascade,
  kind text not null,
  text text not null,
  ref uuid,
  created_at timestamptz not null default now()
);
create index on event (home_id, id desc);

-- How many homes one address opened lately. Only a one-way hash is kept, for one day.
create table visit (
  who text not null,
  created_at timestamptz not null default now()
);
create index on visit (who, created_at);
