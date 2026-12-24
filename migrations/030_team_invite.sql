-- People asked by email to join the team of a home. The row goes when they join, when it is taken back, or a day after it runs out.
create table home_invite (
  id uuid primary key default gen_random_uuid(),
  home_id uuid not null references home on delete cascade,
  sent_by uuid not null references account on delete cascade,
  email text not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create unique index on home_invite (home_id, lower(email));
create index on home_invite (expires_at);
