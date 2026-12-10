-- Tabellenrechte für die API-Rollen.
--
-- Neuere Supabase-Projekte geben neue Tabellen nicht mehr automatisch für
-- anon/authenticated/service_role frei. Ohne diese Grants schlägt jeder Zugriff
-- mit "permission denied for table ..." fehl – auch mit dem Secret-Key.
-- Welche Zeilen ein User sehen oder ändern darf, regeln weiterhin die RLS-Policies.

grant usage on schema public to anon, authenticated, service_role;

-- Service-Role (Import-Skript, Server-Abgleich): voller Zugriff, umgeht RLS
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Angemeldete User: Katalog und Community-Daten lesen
grant select on
  public.teams,
  public.episodes,
  public.episode_teams,
  public.episode_cast,
  public.episode_stats,
  public.profiles,
  public.ratings,
  public.comments,
  public.private_notes
to authenticated;

-- Angemeldete User: eigene Daten schreiben (RLS beschränkt auf eigene Zeilen)
grant update on public.profiles to authenticated;
grant insert, update, delete on public.ratings, public.comments, public.private_notes to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Nicht angemeldete Besucher (anon) bekommen bewusst keinen Zugriff.
