-- Mitgliedsnummer je Profil (angezeigt als "T0001"), vergeben nach Alter des Accounts:
-- Bestehende Accounts werden nach ihrem Anlegedatum durchnummeriert, neue bekommen die nächste Nummer.
alter table public.profiles add column member_number integer;

update public.profiles p
set member_number = numbered.n
from (
  select u.id, row_number() over (order by u.created_at, u.id) as n
  from auth.users u
  join public.profiles pr on pr.id = u.id
) numbered
where numbered.id = p.id;

create sequence public.profiles_member_number_seq as integer owned by public.profiles.member_number;
select setval(
  'public.profiles_member_number_seq',
  coalesce((select max(member_number) from public.profiles), 0) + 1,
  false
);

alter table public.profiles
  alter column member_number set default nextval('public.profiles_member_number_seq'),
  alter column member_number set not null,
  add constraint profiles_member_number_key unique (member_number);

-- Nur Anzeigename und Profilbild dürfen selbst geändert werden – die Mitgliedsnummer nicht.
-- (Ein Update-Recht auf die ganze Tabelle würde Spaltenrechte aushebeln, daher spaltenweise.)
revoke update on public.profiles from authenticated;
grant update (display_name, avatar) on public.profiles to authenticated;
grant all on sequence public.profiles_member_number_seq to service_role;
