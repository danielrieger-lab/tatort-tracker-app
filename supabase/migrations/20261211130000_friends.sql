-- Social: Freundescodes, Freundschaften und für Freunde sichtbare Kommentare.
--
-- friend_codes: 6-stelliger Code je User. Nur der Inhaber kann ihn lesen; das Hinzufügen
--   läuft über add_friend(), damit niemand die Codes anderer auslesen kann.
-- friendships:  gegenseitig – beim Hinzufügen entstehen beide Richtungen auf einmal.
-- rating_comments (vorher private_notes): Kommentar je Folge, lesbar für Besitzer und Freunde.

-- ---------------------------------------------------------------------------
-- Freundescodes
-- ---------------------------------------------------------------------------
create table public.friend_codes (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  code       text not null unique check (code ~ '^[0-9]{6}$'),
  created_at timestamptz not null default now()
);

create or replace function public.generate_friend_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  candidate text;
begin
  loop
    candidate := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.friend_codes where code = candidate);
  end loop;
  return candidate;
end;
$$;

create or replace function public.handle_new_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.friend_codes (user_id, code) values (new.id, public.generate_friend_code());
  return new;
end;
$$;

create trigger on_profile_created
  after insert on public.profiles
  for each row execute function public.handle_new_profile();

-- Codes für bestehende Profile
insert into public.friend_codes (user_id, code)
select id, public.generate_friend_code() from public.profiles p
where not exists (select 1 from public.friend_codes c where c.user_id = p.id);

-- ---------------------------------------------------------------------------
-- Freundschaften
-- ---------------------------------------------------------------------------
create table public.friendships (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  friend_id  uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create index friendships_friend_id_idx on public.friendships (friend_id);

-- Für Policies: Ist "other" mit dem angemeldeten User befreundet?
create or replace function public.is_friend(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where user_id = (select auth.uid()) and friend_id = other
  );
$$;

-- Freund über Code hinzufügen (beide Richtungen). Gibt die ID des Freundes zurück.
create or replace function public.add_friend(friend_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  other uuid;
begin
  if me is null then
    raise exception 'Nicht angemeldet.';
  end if;
  select user_id into other from public.friend_codes where code = trim(friend_code);
  if other is null then
    raise exception 'Kein Benutzer mit diesem Freundescode gefunden.';
  end if;
  if other = me then
    raise exception 'Das ist dein eigener Freundescode.';
  end if;
  insert into public.friendships (user_id, friend_id) values (me, other), (other, me)
  on conflict do nothing;
  return other;
end;
$$;

-- Freundschaft beenden (beide Richtungen)
create or replace function public.remove_friend(friend uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.friendships
  where (user_id = (select auth.uid()) and friend_id = friend)
     or (user_id = friend and friend_id = (select auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Kommentare (bisher private_notes)
-- ---------------------------------------------------------------------------
alter table public.private_notes rename to rating_comments;
drop policy "Eigene Notizen verwalten" on public.rating_comments;

create policy "Kommentare lesbar für Besitzer und Freunde" on public.rating_comments
  for select to authenticated
  using ((select auth.uid()) = user_id or public.is_friend(user_id));
create policy "Eigene Kommentare anlegen" on public.rating_comments
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Eigene Kommentare ändern" on public.rating_comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Eigene Kommentare löschen" on public.rating_comments
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Zugriff
-- ---------------------------------------------------------------------------
alter table public.friend_codes enable row level security;
alter table public.friendships  enable row level security;

create policy "Eigenen Freundescode lesen" on public.friend_codes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Eigene Freundschaften lesen" on public.friendships
  for select to authenticated using ((select auth.uid()) = user_id);

-- Schreiben nur über add_friend()/remove_friend()
grant select on public.friend_codes, public.friendships to authenticated;
grant all privileges on public.friend_codes, public.friendships to service_role;

revoke execute on function public.generate_friend_code(), public.handle_new_profile() from public, anon, authenticated;
revoke execute on function public.is_friend(uuid), public.add_friend(text), public.remove_friend(uuid) from public, anon;
grant execute on function public.is_friend(uuid), public.add_friend(text), public.remove_friend(uuid) to authenticated;
