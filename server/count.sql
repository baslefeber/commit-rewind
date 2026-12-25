-- The table for server/count.ts: totals per day, nothing about people. Only that function writes here.
create table public.commit_rewind_counts (
  day date not null default ((now() at time zone 'utc')::date),
  event text not null check (event in ('visit', 'visit_friend', 'story', 'story_friend', 'share', 'star')),
  total bigint not null default 0,
  primary key (day, event)
);
alter table public.commit_rewind_counts enable row level security;
revoke all on public.commit_rewind_counts from public, anon, authenticated;

create function public.commit_rewind_count(what text) returns void
language sql security invoker set search_path = '' as $$
  insert into public.commit_rewind_counts as c (event, total) values (what, 1)
  on conflict (day, event) do update set total = c.total + 1;
$$;
revoke all on function public.commit_rewind_count(text) from public, anon, authenticated;
grant execute on function public.commit_rewind_count(text) to service_role;
grant select, insert, update on public.commit_rewind_counts to service_role;
