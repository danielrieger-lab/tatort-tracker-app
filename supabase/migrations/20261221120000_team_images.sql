-- Teambilder liegen nicht mehr in der App, sondern im öffentlichen Storage-Bucket "team-images".
-- teams.image nennt die Bilddatei des Teams (Name mit Inhalts-Hash, z. B. "thiel-und-boerne-1a2b3c4d5e.webp").
-- Ein geändertes Bild bekommt so einen neuen Dateinamen, und die Apps laden es ohne Cache-Probleme neu.
-- Hochgeladen wird mit scripts/catalog/team-images.mjs (Secret-Key, umgeht RLS).
-- Mehrfaches Ausführen ist unbedenklich.
alter table public.teams
  add column if not exists image text;

-- Öffentlicher Bucket: Lesen über die Public-URL ohne Policy, Schreiben nur mit dem Secret-Key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-images', 'team-images', true, 1048576, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
