-- Profilbild wie in der PWA: quadratisches JPEG (192 × 192) als Data-URL direkt am Profil.
-- Lesbar für alle angemeldeten User (wie der Anzeigename), änderbar nur durch den Inhaber
-- (bestehende Policy "Eigenes Profil ändern").
alter table public.profiles
  add column avatar text
  check (avatar is null or (avatar like 'data:image/jpeg;base64,%' and char_length(avatar) <= 350000));
