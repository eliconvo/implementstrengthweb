create table public.training_logs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  snapshot jsonb not null check (
    (snapshot->>'schemaVersion' = '1' and
     jsonb_typeof(snapshot->'profile') = 'object' and
     jsonb_typeof(snapshot->'workoutLogs') = 'array' and
     jsonb_typeof(snapshot->'implements') = 'array' and
     jsonb_typeof(snapshot->'exercises') = 'array' and
     jsonb_typeof(snapshot->'eventGroups') = 'array') is true
  )
);
alter table public.training_logs enable row level security;
revoke all on public.training_logs from public, anon, authenticated;
grant select, insert, update (revision, snapshot) on public.training_logs to authenticated;
create policy "Read own log" on public.training_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Create own log" on public.training_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Save own log" on public.training_logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
