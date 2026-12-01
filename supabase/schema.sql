-- =====================================================================
--  ময়মনসিংহ জিলা স্কুল অ্যালামনাই — Supabase database
--  Run this whole file once in Supabase → SQL Editor → New query → Run.
--  Safe to run again (it only creates what is missing).
-- =====================================================================

-- ---------- committee members (admins) ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- nobody reads or writes this table from the website; it is managed in the SQL editor

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- member profiles ----------
-- draft     : what the member is editing in the dashboard (only they and the committee see it)
-- submitted : the copy sent for approval
-- published : the approved copy everyone sees (phone/email removed unless the member chose to show them)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  draft jsonb not null default '{}'::jsonb,
  submitted jsonb,
  published jsonb,
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  draft_updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  approved_at timestamptz
);
alter table public.profiles enable row level security;

drop policy if exists "own profile: read" on public.profiles;
create policy "own profile: read" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "own profile: create" on public.profiles;
create policy "own profile: create" on public.profiles for insert with check (id = auth.uid());
drop policy if exists "own profile: edit draft" on public.profiles;
create policy "own profile: edit draft" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- members may only write their own draft; status/submitted/published change through the functions below
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, draft) on public.profiles to authenticated;
grant update (draft) on public.profiles to authenticated;

create or replace function public.touch_draft() returns trigger language plpgsql as $$
begin
  if new.draft is distinct from old.draft then new.draft_updated_at := now(); end if;
  return new;
end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_draft();

-- member: send my draft for approval
create or replace function public.submit_profile() returns text
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  select draft into d from profiles where id = auth.uid();
  if d is null then raise exception 'প্রোফাইল পাওয়া যায়নি'; end if;
  if coalesce(trim(d->>'name'), '') = '' or coalesce(d->>'batch', '') = '' then raise exception 'আগে নাম আর ব্যাচ পূরণ করুন'; end if;
  update profiles set submitted = d, status = 'pending', submitted_at = now() where id = auth.uid();
  return 'pending';
end $$;
grant execute on function public.submit_profile() to authenticated;

-- committee: approve / reject / take down
create or replace function public.approve_profile(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s jsonb;
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  select submitted into s from profiles where id = uid;
  if s is null then raise exception 'জমা পড়া কিছু নেই'; end if;
  -- private fields never reach the public copy
  s := s - 'photoSrc' - 'photoOriginal' - 'coverSrc' - 'reviewState' - 'reviewId' - 'reviewKey' - 'createdAt' - 'status';
  if coalesce((s->>'showPhone')::boolean, false) is not true then s := s - 'phone'; end if;
  if coalesce((s->>'showEmail')::boolean, false) is not true then s := s - 'email'; end if;
  update profiles set published = s, status = 'approved', approved_at = now(), submitted = null where id = uid;
end $$;

create or replace function public.reject_profile(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update profiles set submitted = null, status = case when published is null then 'rejected' else 'approved' end where id = uid;
end $$;

create or replace function public.unpublish_profile(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'not allowed'; end if;
  update profiles set published = null, approved_at = null, status = 'draft' where id = uid;
end $$;
grant execute on function public.approve_profile(uuid), public.reject_profile(uuid), public.unpublish_profile(uuid) to authenticated;

-- what everyone may see: approved profiles only
create or replace view public.public_profiles as
  select id, published as profile, approved_at from public.profiles where published is not null;
grant select on public.public_profiles to anon, authenticated;

-- ---------- gallery photos ----------
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  batch int not null check (batch between 1940 and 2100),
  category text not null,
  caption text not null default '' check (char_length(caption) <= 200),
  path text not null,
  url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
alter table public.photos enable row level security;
drop policy if exists "photos: read" on public.photos;
create policy "photos: read" on public.photos for select using (status = 'approved' or user_id = auth.uid() or public.is_admin());
drop policy if exists "photos: members add (pending only)" on public.photos;
create policy "photos: members add (pending only)" on public.photos for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
drop policy if exists "photos: committee approves" on public.photos;
create policy "photos: committee approves" on public.photos for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "photos: committee or owner deletes" on public.photos;
create policy "photos: committee or owner deletes" on public.photos for delete using (public.is_admin() or (user_id = auth.uid() and status = 'pending'));
grant select on public.photos to anon, authenticated;
grant insert (name, batch, category, caption, path, url) on public.photos to authenticated;
grant update (status, approved_at) on public.photos to authenticated;
grant delete on public.photos to authenticated;

-- ---------- file storage ----------
-- one public bucket; every member may only write inside a folder named after their own user id
insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;

drop policy if exists "media: members upload to own folder" on storage.objects;
create policy "media: members upload to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media: members replace own files" on storage.objects;
create policy "media: members replace own files" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "media: owner or committee deletes" on storage.objects;
create policy "media: owner or committee deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- =====================================================================
--  PART 2 — Python admin panel (served at /admin)
--  The panel talks to this database with the service_role key (kept only in Vercel's
--  environment variables, never in the website), so none of the tables below has a
--  public write policy. The website itself may only READ published content.
-- =====================================================================

-- photos added directly by the committee have no member behind them
alter table public.photos alter column user_id drop not null;

-- why a profile was sent back (shown to the member)
alter table public.profiles add column if not exists review_note text;

-- ---------- admin panel accounts ----------
-- one super_admin (created with ADMIN_SETUP_KEY), everyone else is an admin who must be approved first
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  email text not null,
  password_hash text not null,
  role text not null default 'admin' check (role in ('super_admin', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid,
  last_login timestamptz
);
create unique index if not exists staff_email_key on public.staff (lower(email));
create unique index if not exists staff_one_super_admin on public.staff (role) where role = 'super_admin';
alter table public.staff enable row level security;
revoke all on public.staff from anon, authenticated;            -- no policies: only service_role can touch it

-- ---------- everything the committee posts ----------
-- kind: notice | event | report | committee | leader | history | recipient   (fields live in data)
create table if not exists public.site_content (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('notice', 'event', 'report', 'committee', 'leader', 'history', 'recipient', 'faq', 'plan')),
  data jsonb not null default '{}'::jsonb,
  sort int not null default 0,
  published boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists site_content_kind on public.site_content (kind, sort);
alter table public.site_content enable row level security;
drop policy if exists "content: public reads published" on public.site_content;
create policy "content: public reads published" on public.site_content for select to anon, authenticated using (published);
revoke insert, update, delete on public.site_content from anon, authenticated;
grant select on public.site_content to anon, authenticated;

-- ---------- site settings: contact {email,phone,address,facebook,youtube}, fund {goal,raised}, membership {general,life,donor} ----------
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists "settings: public read" on public.site_settings;
create policy "settings: public read" on public.site_settings for select to anon, authenticated using (true);
revoke insert, update, delete on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;

-- ---------- messages from the website (visitors may only add; only the panel reads them) ----------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  batch text not null default '' check (char_length(batch) <= 20),
  message text not null check (char_length(message) between 1 and 2000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.contact_messages enable row level security;
drop policy if exists "messages: anyone may send" on public.contact_messages;
create policy "messages: anyone may send" on public.contact_messages for insert to anon, authenticated with check (true);
revoke all on public.contact_messages from anon, authenticated;
grant insert (name, batch, message) on public.contact_messages to anon, authenticated;

create table if not exists public.scholarship_applications (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  class text not null default '' check (char_length(class) <= 40),
  roll text not null default '' check (char_length(roll) <= 20),
  phone text not null default '' check (char_length(phone) <= 30),
  reason text not null default '' check (char_length(reason) <= 2000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.scholarship_applications enable row level security;
drop policy if exists "applications: anyone may send" on public.scholarship_applications;
create policy "applications: anyone may send" on public.scholarship_applications for insert to anon, authenticated with check (true);
revoke all on public.scholarship_applications from anon, authenticated;
grant insert (name, class, roll, phone, reason) on public.scholarship_applications to anon, authenticated;

-- ---------- who did what in the admin panel ----------
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  staff_id uuid,
  staff_name text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;

-- the admin panel connects as service_role: make sure it may use every table
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- (the older committee functions above — is_admin(), approve_profile() … and the `admins` table — still work
--  but the admin panel no longer needs them: it approves with the service_role key.)

-- =====================================================================
--  PART 3 — event registrations and member <-> committee chat
-- =====================================================================
create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.site_content (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  batch text not null default '' check (char_length(batch) <= 20),
  phone text not null check (char_length(phone) between 5 and 30),
  guests int not null default 0 check (guests between 0 and 10),
  created_at timestamptz not null default now()
);
create unique index if not exists event_reg_once on public.event_registrations (event_id, phone);
alter table public.event_registrations enable row level security;
drop policy if exists "event reg: anyone may register" on public.event_registrations;
create policy "event reg: anyone may register" on public.event_registrations for insert to anon, authenticated with check (true);
revoke all on public.event_registrations from anon, authenticated;
grant insert (event_id, name, batch, phone, guests) on public.event_registrations to anon, authenticated;

-- one conversation per member; the committee answers from the admin panel
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users (id) on delete cascade,
  sender text not null check (sender in ('member', 'staff')),
  staff_name text,
  body text not null check (char_length(body) between 1 and 2000),
  seen boolean not null default false,          -- member messages: read by the committee
  created_at timestamptz not null default now()
);
-- attachments: only the storage path is kept (the panel and the site build the link themselves)
alter table public.chat_messages add column if not exists file_path text check (file_path is null or char_length(file_path) <= 200);
alter table public.chat_messages add column if not exists file_name text check (file_name is null or char_length(file_name) <= 120);
alter table public.chat_messages add column if not exists file_kind text check (file_kind is null or file_kind in ('image', 'file'));
create index if not exists chat_member_time on public.chat_messages (member_id, created_at);
alter table public.chat_messages enable row level security;
drop policy if exists "chat: member reads own" on public.chat_messages;
create policy "chat: member reads own" on public.chat_messages for select to authenticated using (member_id = auth.uid());
drop policy if exists "chat: member writes own" on public.chat_messages;
create policy "chat: member writes own" on public.chat_messages for insert to authenticated with check (member_id = auth.uid() and sender = 'member');
revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to authenticated;
grant insert (member_id, sender, body, file_path, file_name, file_kind) on public.chat_messages to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- =====================================================================
--  PART 4 — FAQ and membership plans are managed from the admin panel too
-- =====================================================================
alter table public.site_content drop constraint if exists site_content_kind_check;
alter table public.site_content add constraint site_content_kind_check
  check (kind in ('notice', 'event', 'report', 'committee', 'leader', 'history', 'recipient', 'faq', 'plan'));

-- =====================================================================
--  PART 5 — batch group chat: an approved member sees and writes only in the group of THEIR batch
-- =====================================================================
-- the batch comes from the committee-approved copy of the profile (members cannot edit that copy)
create or replace function public.my_batch() returns int
language sql stable security definer set search_path = public as $$
  select case when (published->>'batch') ~ '^[0-9]{4}$' then (published->>'batch')::int end
  from public.profiles where id = auth.uid() and status = 'approved' and published is not null;
$$;
grant execute on function public.my_batch() to authenticated;

create table if not exists public.group_messages (
  id uuid primary key default gen_random_uuid(),
  batch int not null check (batch between 1940 and 2100),
  member_id uuid references auth.users (id) on delete cascade,       -- null = posted by the committee
  staff_name text,
  body text not null check (char_length(body) between 1 and 2000),
  file_path text check (file_path is null or char_length(file_path) <= 200),
  file_name text check (file_name is null or char_length(file_name) <= 120),
  file_kind text check (file_kind is null or file_kind in ('image', 'file')),
  created_at timestamptz not null default now(),
  check (member_id is not null or staff_name is not null)
);
create index if not exists group_batch_time on public.group_messages (batch, created_at);
alter table public.group_messages enable row level security;
drop policy if exists "group: read own batch" on public.group_messages;
create policy "group: read own batch" on public.group_messages for select to authenticated using (batch = public.my_batch());
drop policy if exists "group: write own batch" on public.group_messages;
create policy "group: write own batch" on public.group_messages for insert to authenticated
  with check (batch = public.my_batch() and member_id = auth.uid() and staff_name is null);
revoke all on public.group_messages from anon, authenticated;
grant select on public.group_messages to authenticated;
grant insert (batch, member_id, body, file_path, file_name, file_kind) on public.group_messages to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- =====================================================================
--  PART 6 — a member may unsend (delete) their own live-chat messages
-- =====================================================================
drop policy if exists "chat: member deletes own" on public.chat_messages;
create policy "chat: member deletes own" on public.chat_messages for delete to authenticated using (member_id = auth.uid() and sender = 'member');
grant delete on public.chat_messages to authenticated;

-- ... and their own messages in the batch group chat
drop policy if exists "group: member deletes own" on public.group_messages;
create policy "group: member deletes own" on public.group_messages for delete to authenticated using (member_id = auth.uid());
grant delete on public.group_messages to authenticated;

-- =====================================================================
--  PART 7 — which admin wrote a live-chat reply (each admin may unsend only their own)
-- =====================================================================
alter table public.chat_messages add column if not exists staff_id uuid;

-- =====================================================================
--  The admin panel is at  /admin  — the first visit shows "সুপার এডমিন তৈরি করুন" (needs ADMIN_SETUP_KEY).
--  Nothing has to be inserted by hand any more.
-- =====================================================================
