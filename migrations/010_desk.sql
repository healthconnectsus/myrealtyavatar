-- Accounts and the dashboards for clients, agencies and the platform.
-- A sandbox holds the sample agency one visitor plays with. Real rows have no sandbox.
create table sandbox (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);
create index on sandbox (expires_at);

create table agency (
  id uuid primary key default gen_random_uuid(),
  sandbox_id uuid references sandbox on delete cascade,
  name text not null,
  city text not null default '',
  advisor text not null default 'nina',
  greeting text not null default '',
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now()
);
create index on agency (sandbox_id);

create table account (
  id uuid primary key default gen_random_uuid(),
  sandbox_id uuid references sandbox on delete cascade,
  agency_id uuid references agency on delete cascade,
  role text not null check (role in ('user', 'agent', 'admin', 'super')),
  name text not null default '',
  email text not null default '',
  photo text,
  pass_hash text,
  invite_hash text unique,         -- the link that lets this person choose a password; used once
  invite_until timestamptz,
  status text not null default 'invited' check (status in ('invited', 'active', 'suspended')),
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  check (role in ('user', 'super') or agency_id is not null)
);
create unique index on account (lower(email)) where sandbox_id is null and email <> '';
create index on account (sandbox_id);
create index on account (agency_id);

create table session (
  token_hash text primary key,
  account_id uuid not null references account on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days'
);
create index on session (account_id);

create table client (
  id uuid primary key default gen_random_uuid(),
  sandbox_id uuid references sandbox on delete cascade,
  agency_id uuid references agency on delete cascade,
  account_id uuid unique references account on delete set null,
  agent_id uuid references account on delete set null,
  member_id uuid references member on delete set null,        -- the client in their own home file
  agent_member_id uuid references member on delete set null,  -- the agent in that same file
  name text not null,
  side text not null default 'buyer' check (side in ('buyer', 'seller')),
  stage text not null default 'new' check (stage in ('new', 'working', 'offer', 'contract', 'closed')),
  area text not null default '',
  budget integer not null default 0 check (budget between 0 and 999999999),
  note text not null default '',
  created_at timestamptz not null default now(),
  moved_at timestamptz not null default now()
);
create index on client (sandbox_id);
create index on client (agency_id);

create table task (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references client on delete cascade,
  owner text not null default 'agent' check (owner in ('client', 'agent')),
  title text not null,
  due date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on task (client_id);

-- What a client needs in order to say yes. The limit and the wish list stay with the client;
-- only "sent" (the line, the price and what sets it) is shown to the agency.
create table client_decision (
  client_id uuid primary key references client on delete cascade,
  side text not null default 'buyer' check (side in ('buyer', 'seller')),
  money_limit integer not null default 0 check (money_limit between 0 and 999999999),
  down integer not null default 20 check (down between 0 and 100),
  musts jsonb not null default '[]',
  sent jsonb,
  counter jsonb,
  answer text check (answer in ('go', 'hold')),
  updated_at timestamptz not null default now()
);

create table shortlist (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references client on delete cascade,
  address text not null,
  city text not null default '',
  price integer not null check (price between 1 and 999999999),
  beds integer not null default 0,
  baths numeric(4, 1) not null default 0,
  sqft integer not null check (sqft > 0),
  verdict text not null default 'maybe' check (verdict in ('maybe', 'yes', 'no')),
  created_at timestamptz not null default now()
);
create index on shortlist (client_id);

create table inquiry (
  id uuid primary key default gen_random_uuid(),
  sandbox_id uuid references sandbox on delete cascade,
  name text not null,
  email text not null,
  topic text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'open', 'done')),
  created_at timestamptz not null default now()
);
create index on inquiry (sandbox_id, created_at desc);

create table desk_log (
  id bigserial primary key,
  sandbox_id uuid references sandbox on delete cascade,
  agency_id uuid references agency on delete cascade,
  actor text not null,
  text text not null,
  created_at timestamptz not null default now()
);
create index on desk_log (sandbox_id, id desc);

-- Which advisors agencies may choose. No row means the advisor is offered.
create table advisor_offer (
  sandbox_id uuid references sandbox on delete cascade,
  advisor text not null,
  offered boolean not null,
  unique nulls not distinct (sandbox_id, advisor)
);

-- Sign-ins and messages per address in the last day, as a one-way hash.
create table attempt (
  kind text not null,
  who text not null,
  created_at timestamptz not null default now()
);
create index on attempt (kind, who, created_at);
