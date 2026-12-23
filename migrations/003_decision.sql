-- Each person's own answers in the decision walk. Nobody sees another person's answers before finishing their own.
create table decision (
  member_id uuid primary key references member on delete cascade,
  home_id uuid not null references home on delete cascade,
  answers jsonb not null default '{}',
  done boolean not null default false,
  updated_at timestamptz not null default now()
);
create index on decision (home_id);

-- "Tell me when": a mortgage rate or a price at which this person would think again.
create table watch (
  member_id uuid not null references member on delete cascade,
  home_id uuid not null references home on delete cascade,
  kind text not null check (kind in ('rate', 'price')),
  below float8 not null,
  met_at timestamptz,
  primary key (member_id, kind)
);
create index on watch (home_id);
