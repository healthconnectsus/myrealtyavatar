-- How much one address did in a short time (src/lib/guard.ts). Only a keyed hash of the address is kept, for two days at most.
create table hit (
  who text not null,
  what text not null,
  since timestamptz not null,
  amount bigint not null,
  primary key (who, what, since)
);
create index on hit (since);

-- Closes every table to any database role other than the site's own, which owns them. If Neon's public Data API is ever
-- turned on, it answers with nothing until somebody writes a policy. A migration that adds a table should do the same.
do $$
declare name text;
begin
  for name in select tablename from pg_tables where schemaname = 'public' and tableowner = current_user loop
    execute format('alter table public.%I enable row level security', name);
  end loop;
end $$;
