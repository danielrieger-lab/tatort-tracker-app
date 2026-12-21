-- Platz des angemeldeten Users unter allen Nutzern nach Anzahl gesehener Fälle.
-- Gezählt wird wie im Profil: jeder ausgestrahlte Fall einmal, ORF-Doppelfolgen (a/b) als ein Fall.
-- Wer noch nichts gesehen hat, zählt nicht mit (dann liefert die Funktion keine Zeile).
-- Gibt nur die eigenen Werte zurück, nichts über andere Nutzer.
--   place        Platz; bei Gleichstand teilen sich Nutzer den Platz (1, 2, 2, 4)
--   participants Anzahl der Nutzer mit mindestens einem gesehenen Fall
--   is_shared    mindestens ein anderer Nutzer hat gleich viele Fälle
--   next_place   nächstbesserer Platz (null auf Platz 1)
--   behind       Fälle, die bis dahin fehlen (null auf Platz 1)
--   ahead        Vorsprung auf den nächstschlechteren Nutzer (null, wenn es keinen gibt)
create or replace function public.my_seen_placement()
returns table (place int, participants int, is_shared boolean, next_place int, behind int, ahead int)
language sql
stable
security definer
set search_path = ''
as $$
  with counts as (
    select r.user_id, count(distinct e.episode_number)::int as seen
    from public.ratings r
    join public.episodes e on e.id = r.episode_id
    where r.watch_count > 0
      and (e.air_date is null or e.air_date <= (now() at time zone 'Europe/Berlin')::date)
    group by r.user_id
  ),
  me as (
    select seen from counts where user_id = (select auth.uid())
  ),
  neighbours as (
    select
      (select min(c.seen) from counts c where c.seen > me.seen) as better,
      (select max(c.seen) from counts c where c.seen < me.seen) as worse
    from me
  )
  select
    (select count(*) from counts c where c.seen > me.seen)::int + 1,
    (select count(*) from counts)::int,
    (select count(*) from counts c where c.seen = me.seen) > 1,
    case when n.better is not null
      then (select count(*) from counts c where c.seen > n.better)::int + 1 end,
    n.better - me.seen,
    me.seen - n.worse
  from me cross join neighbours n;
$$;

revoke execute on function public.my_seen_placement() from public, anon;
grant execute on function public.my_seen_placement() to authenticated;
