-- ============================================================================
--  What's Your Story — Events migration
--  Adds the `events` table so administrators can manage the public /events
--  page from the admin panel without editing source code.
-- ============================================================================
--  HOW TO RUN
--    1. Open your Supabase project → SQL Editor → New query
--    2. Paste this WHOLE file and press "Run"
--    3. No existing tables, rows, or policies are affected.
--
--  SAFE TO RE-RUN
--   • "create table if not exists" — no-op when the table already exists.
--   • "drop policy if exists" — affects only access rules, never rows.
--   • "create or replace trigger" — idempotent.
-- ============================================================================


-- ============================================================================
--  1. TABLE
-- ============================================================================

-- ---------------------------------------------------------------------------
--  events
--  One row per event. Admins manage these; the public page reads only rows
--  where is_published = true, ordered by display_order ASC.
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  description   text not null default '',
  image_1_url   text not null default '',
  image_1_alt   text not null default '',
  image_2_url   text not null default '',
  image_2_alt   text not null default '',
  linkedin_url  text not null default '',
  display_order integer not null default 0,
  is_published  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);


-- ============================================================================
--  2. INDEXES
-- ============================================================================
create index if not exists events_published_order_idx
  on public.events (is_published, display_order);

create index if not exists events_created_idx
  on public.events (created_at desc);


-- ============================================================================
--  3. updated_at TRIGGER
--  Reuses public.set_updated_at() from supabase_setup.sql (already present).
-- ============================================================================
create or replace trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();


-- ============================================================================
--  4. ROW LEVEL SECURITY
-- ============================================================================
alter table public.events enable row level security;

-- Anonymous visitors may SELECT only published events.
grant select on public.events to anon;
-- Authenticated users (admins) get full DML access; RLS still applies.
grant select, insert, update, delete on public.events to authenticated;

-- Public read: only published events are visible.
drop policy if exists "Public can read published events" on public.events;
create policy "Public can read published events"
  on public.events for select
  to anon, authenticated
  using (is_published = true);

-- Admin full access (uses the existing is_admin() SECURITY DEFINER function).
drop policy if exists "Admins manage events" on public.events;
create policy "Admins manage events"
  on public.events for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- ============================================================================
--  STORAGE
--  No new bucket is required. Event images are stored under events/ inside
--  the existing public `story-images` bucket. The existing admin
--  upload/delete policies from supabase_setup.sql already cover every object
--  in that bucket (bucket_id = 'story-images' AND is_admin()).
-- ============================================================================


-- ============================================================================
--  DONE
--  After running this script:
--    1. Add events through Admin → Events.
--    2. The /events public page will display all published events.
-- ============================================================================
