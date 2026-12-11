-- Private Notizen je Folge, nur für den Besitzer sichtbar.
-- (Die frühere Tabelle private_notes heißt seit 20261211130000 rating_comments und ist für Freunde lesbar.)
create table public.private_notes (
  user_id    uuid not null references auth.users (id) on delete cascade,
  episode_id bigint not null references public.episodes (id) on delete cascade,
  body       text not null check (char_length(body) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);

-- eigener Indexname: private_notes_episode_id_idx gehört noch zur umbenannten Tabelle rating_comments
create index private_notes_episode_idx on public.private_notes (episode_id);

create trigger private_notes_set_updated_at
  before update on public.private_notes
  for each row execute function public.set_updated_at();

alter table public.private_notes enable row level security;

create policy "Eigene private Notizen verwalten" on public.private_notes
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.private_notes to authenticated;
grant all on public.private_notes to service_role;
