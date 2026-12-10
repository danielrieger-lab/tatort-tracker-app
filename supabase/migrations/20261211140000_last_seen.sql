-- "zuletzt gesehen": Datum der letzten Sichtung, nur sinnvoll ab der zweiten (watch_count > 1).
alter table public.ratings
  add column last_seen date;
