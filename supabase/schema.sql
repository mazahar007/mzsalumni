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
--  Make someone a committee admin (after they have logged in once):
--    insert into public.admins (user_id) select id from auth.users where email = 'name@example.com';
-- =====================================================================
