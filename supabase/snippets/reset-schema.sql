-- Entfernt alle Tabellen, Views, Trigger und Funktionen des Tatort-Trackers,
-- damit die Migration in supabase/migrations neu eingespielt werden kann.
--
-- ACHTUNG: Löscht alle Bewertungen, Kommentare, Notizen und Profile in diesen Tabellen.
-- Die User in Authentication bleiben erhalten; ihre Profile legt die Migration neu an.
-- Nur in der Entwicklungsphase verwenden.

drop trigger if exists on_auth_user_created on auth.users;

drop view if exists public.episode_stats;

drop table if exists public.comments cascade;
drop table if exists public.private_notes cascade;
drop table if exists public.ratings cascade;
drop table if exists public.episode_cast cascade;
drop table if exists public.episode_teams cascade;
drop table if exists public.episodes cascade;
drop table if exists public.teams cascade;
drop table if exists public.profiles cascade;

drop function if exists public.handle_new_user();
drop function if exists public.set_updated_at();
