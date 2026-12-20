-- Human Behavioural Simulation — Supabase PostgreSQL Schema
-- Run this migration in your Supabase SQL Editor when deploying with Supabase.

create table if not exists public.experiments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  prompt text not null default 'Which variation do you like the most?',
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint participants_unique_name_per_exp unique (experiment_id, name)
);

create index if not exists idx_participants_exp_name
  on public.participants (experiment_id, name asc);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references public.experiments(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  choice text not null check (choice in ('V1', 'V2', 'V3', 'V4')),
  created_at timestamptz not null default now(),
  constraint votes_one_per_participant unique (experiment_id, participant_id)
);

alter table public.experiments enable row level security;
alter table public.participants enable row level security;
alter table public.votes enable row level security;

-- Public read access for live tallies, history, and Voted/Not-Voted status.
-- Note: API routes control what fields are returned (never exposing individual choices).
create policy "Public read experiments" on public.experiments for select using (true);
create policy "Public read participants" on public.participants for select using (true);

-- Atomic Vote Lock RPC (Strictly permanent 1-time vote per participant)
create or replace function public.cast_human_vote(
  p_experiment_slug text,
  p_participant_id uuid,
  p_choice text
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_exp_id uuid;
  v_v1 int;
  v_v2 int;
  v_v3 int;
  v_v4 int;
  v_total int;
begin
  select id into v_exp_id
  from public.experiments
  where slug = p_experiment_slug;

  if v_exp_id is null then
    raise exception 'Experiment not found';
  end if;

  if not exists (
    select 1 from public.participants
    where id = p_participant_id and experiment_id = v_exp_id
  ) then
    raise exception 'Participant not registered for this experiment';
  end if;

  -- Permanent Lock: reject if already voted
  if exists (
    select 1 from public.votes
    where experiment_id = v_exp_id and participant_id = p_participant_id
  ) then
    raise exception 'VOTE_ALREADY_LOCKED';
  end if;

  insert into public.votes (experiment_id, participant_id, choice)
  values (v_exp_id, p_participant_id, p_choice);

  select
    count(*) filter (where choice = 'V1'),
    count(*) filter (where choice = 'V2'),
    count(*) filter (where choice = 'V3'),
    count(*) filter (where choice = 'V4'),
    count(*)
  into v_v1, v_v2, v_v3, v_v4, v_total
  from public.votes
  where experiment_id = v_exp_id;

  return jsonb_build_object(
    'V1', v_v1,
    'V2', v_v2,
    'V3', v_v3,
    'V4', v_v4,
    'total', v_total
  );
end;
$$;


-- Explicit schema/table/function privileges (needed when default privileges are restricted)
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.experiments to service_role;
grant all on table public.participants to service_role;
grant all on table public.votes to service_role;
grant select on table public.experiments to anon, authenticated;
grant select on table public.participants to anon, authenticated;
grant execute on function public.cast_human_vote(text, uuid, text) to anon, authenticated, service_role;
