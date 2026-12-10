-- Tatort Tracker: initiales Datenmodell
--
-- Katalog (teams, episodes, episode_cast): für alle angemeldeten User lesbar,
-- Schreiben nur über den Service-Role-Key (Import-Skript / Server-Abgleich).
-- Nutzerdaten (profiles, ratings, comments): für alle angemeldeten User lesbar,
-- ändern darf jeder nur seine eigenen Zeilen.

-- ---------------------------------------------------------------------------
-- Hilfsfunktion: updated_at automatisch setzen
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: Anzeigename je User (1:1 zu auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Legt beim Anlegen eines Users (auch manuell im Dashboard) automatisch ein Profil an.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      split_part(new.email, '@', 1),
      'User'
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profile für User nachtragen, die schon vor dieser Migration angelegt wurden
insert into public.profiles (id, display_name)
select id, coalesce(nullif(raw_user_meta_data ->> 'display_name', ''), split_part(email, '@', 1), 'User')
from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- teams: Ermittlerteams (z. B. "Ballauf und Schenk")
-- ---------------------------------------------------------------------------
create table public.teams (
  id              bigint generated always as identity primary key,
  name            text not null unique,
  region          text,               -- Hauptstandort laut Wikipedia
  broadcaster     text,
  wikipedia_title text,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- episodes: der Folgenkatalog
-- Eigene ID als Schlüssel; die Folgennummer ist nur ein Attribut.
-- ORF-eigene Produktionen (1985–1989) laufen außerhalb der Zählung als "168a" usw.:
-- episode_number = 168, episode_suffix = 'a'.
-- Teams und Orte stehen in episode_teams, weil gemeinsame Folgen mehrere Teams haben.
-- ---------------------------------------------------------------------------
create table public.episodes (
  id              bigint generated always as identity primary key,
  episode_number  integer not null check (episode_number > 0),
  episode_suffix  text not null default '' check (episode_suffix ~ '^[a-z]?$'),
  orf_exclusive   boolean not null default false,
  title           text not null,
  broadcaster     text,
  air_date        date,
  investigators   text,               -- Ermittler laut Folgenliste, z. B. "Borowski / Lindholm"
  notes           text,               -- "Besonderheiten"
  wikipedia_title text,               -- für Quellenangabe und Server-Abgleich
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (episode_number, episode_suffix)
);

create index episodes_air_date_idx on public.episodes (air_date);

create trigger episodes_set_updated_at
  before update on public.episodes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- episode_teams: welche Teams in einer Folge ermitteln (gemeinsame Folgen: mehrere)
-- Die Stadt hängt an der Zuordnung, weil manche Teams umgezogen sind (z. B. Lindholm)
-- und bei gemeinsamen Folgen jedes Team aus seiner Stadt kommt.
-- Gastauftritte zählen nicht als Team.
-- ---------------------------------------------------------------------------
create table public.episode_teams (
  episode_id bigint not null references public.episodes (id) on delete cascade,
  team_id    bigint not null references public.teams (id) on delete cascade,
  position   smallint not null default 1,   -- 1 = zuerst genanntes Team
  city       text,
  primary key (episode_id, team_id)
);

create index episode_teams_team_id_idx on public.episode_teams (team_id);
create index episode_teams_city_idx on public.episode_teams (city);

-- ---------------------------------------------------------------------------
-- episode_cast: Besetzung je Folge (Quelle für Lieblings-/Hassfigur)
-- ---------------------------------------------------------------------------
create table public.episode_cast (
  id         bigint generated always as identity primary key,
  episode_id bigint not null references public.episodes (id) on delete cascade,
  position   smallint not null,
  actor      text not null,
  role       text not null,
  unique (episode_id, position)
);

-- ---------------------------------------------------------------------------
-- ratings: eine Zeile je User und Folge
-- Nicht bewertete Kategorien sind NULL (nicht 0), damit sie den Schnitt nicht drücken.
-- ---------------------------------------------------------------------------
create table public.ratings (
  user_id            uuid not null references auth.users (id) on delete cascade,
  episode_id         bigint not null references public.episodes (id) on delete cascade,

  case_quality       smallint check (case_quality between 1 and 5),   -- Fallqualität
  team_rating        smallint check (team_rating between 1 and 5),    -- Team
  direction          smallint check (direction between 1 and 5),      -- Inszenierung
  suspense           smallint check (suspense between 1 and 5),       -- Spannung
  scariness          smallint check (scariness between 1 and 5),      -- gruselig (Kissenfaktor)

  -- Durchschnitt nur über die vergebenen Kategorien (ohne "gruselig")
  overall numeric(3, 2) generated always as (
    (coalesce(case_quality, 0) + coalesce(team_rating, 0) + coalesce(direction, 0) + coalesce(suspense, 0))::numeric
    / nullif(
        (case_quality is not null)::int + (team_rating is not null)::int
        + (direction is not null)::int + (suspense is not null)::int,
        0
      )
  ) stored,

  first_seen         date,
  watch_count        smallint not null default 0 check (watch_count >= 0),
  favorite_character text check (char_length(favorite_character) <= 200),
  hated_character    text check (char_length(hated_character) <= 200),

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, episode_id)
);

create index ratings_episode_id_idx on public.ratings (episode_id);

create trigger ratings_set_updated_at
  before update on public.ratings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- private_notes: persönliche Notizen je Folge, nur für den Besitzer sichtbar
-- (das frühere Feld "Kommentare" der PWA)
-- ---------------------------------------------------------------------------
create table public.private_notes (
  user_id    uuid not null references auth.users (id) on delete cascade,
  episode_id bigint not null references public.episodes (id) on delete cascade,
  body       text not null check (char_length(body) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

create index private_notes_episode_id_idx on public.private_notes (episode_id);

create trigger private_notes_set_updated_at
  before update on public.private_notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- comments: öffentliche Diskussion je Folge, mit optionalen Antworten
-- ---------------------------------------------------------------------------
create table public.comments (
  id         bigint generated always as identity primary key,
  episode_id bigint not null references public.episodes (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  parent_id  bigint references public.comments (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index comments_episode_created_idx on public.comments (episode_id, created_at);
create index comments_parent_id_idx on public.comments (parent_id);
create index comments_user_id_idx on public.comments (user_id);

create trigger comments_set_updated_at
  before update on public.comments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- episode_stats: Community-Werte je Folge (respektiert RLS des Aufrufers)
-- ---------------------------------------------------------------------------
create view public.episode_stats
with (security_invoker = true)
as
select
  e.id                                         as episode_id,
  round(avg(r.overall), 2)                     as avg_overall,
  round(avg(r.scariness), 2)                   as avg_scariness,
  count(r.overall)                             as rating_count,
  count(*) filter (where r.watch_count > 0)    as watcher_count,
  (select count(*) from public.comments c where c.episode_id = e.id) as comment_count
from public.episodes e
left join public.ratings r on r.episode_id = e.id
group by e.id;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.teams        enable row level security;
alter table public.episodes     enable row level security;
alter table public.episode_cast enable row level security;
alter table public.episode_teams enable row level security;
alter table public.ratings      enable row level security;
alter table public.comments     enable row level security;
alter table public.private_notes enable row level security;

-- Katalog: nur lesen
create policy "Katalog lesbar für angemeldete User" on public.teams
  for select to authenticated using (true);
create policy "Katalog lesbar für angemeldete User" on public.episodes
  for select to authenticated using (true);
create policy "Katalog lesbar für angemeldete User" on public.episode_teams
  for select to authenticated using (true);
create policy "Katalog lesbar für angemeldete User" on public.episode_cast
  for select to authenticated using (true);

-- Profile
create policy "Profile lesbar für angemeldete User" on public.profiles
  for select to authenticated using (true);
create policy "Eigenes Profil ändern" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Bewertungen
create policy "Bewertungen lesbar für angemeldete User" on public.ratings
  for select to authenticated using (true);
create policy "Eigene Bewertung anlegen" on public.ratings
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Eigene Bewertung ändern" on public.ratings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Eigene Bewertung löschen" on public.ratings
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Kommentare
create policy "Kommentare lesbar für angemeldete User" on public.comments
  for select to authenticated using (true);
create policy "Eigenen Kommentar schreiben" on public.comments
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Eigenen Kommentar ändern" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Eigenen Kommentar löschen" on public.comments
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Private Notizen: nur der Besitzer
create policy "Eigene Notizen verwalten" on public.private_notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
