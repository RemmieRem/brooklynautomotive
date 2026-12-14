-- Aanbod: tabellen voor auto's en foto's, fotoopslag en toegangsregels.
-- Iedereen mag lezen; alleen de ingelogde beheerder mag wijzigen en uploaden.
-- Let op: "authenticated" is de beheerder omdat zelf registreren in Supabase uitstaat.
-- Zet dat niet aan zonder eerst deze regels aan te scherpen.

create table public.autos (
  id             text primary key default gen_random_uuid()::text,
  merk           text not null,
  model          text not null,
  uitvoering     text not null default '',
  bouwjaar       integer not null,
  kilometerstand integer not null check (kilometerstand >= 0),
  prijs          integer not null check (prijs >= 0),
  brandstof      text not null default '',
  transmissie    text not null default '',
  carrosserie    text not null default '',
  kleur          text not null default '',
  vermogen_pk    integer,
  deuren         integer,
  kenteken       text not null default '',
  status         text not null default 'beschikbaar'
                 check (status in ('beschikbaar', 'gereserveerd', 'verkocht')),
  uitgelicht     boolean not null default false,
  toegevoegd     date not null default current_date,
  verkocht_op    date,
  beschrijving   text not null default '',
  opties         text[] not null default '{}'
);

-- Eén rij per foto; de laagste volgorde is de hoofdfoto.
create table public.fotos (
  id       bigint generated always as identity primary key,
  auto_id  text not null references public.autos (id) on update cascade on delete cascade,
  src      text not null,
  alt      text not null default '',
  credit   jsonb,
  volgorde integer not null default 0
);

create index fotos_auto_id_idx on public.fotos (auto_id, volgorde);

alter table public.autos enable row level security;
alter table public.fotos enable row level security;

revoke all on public.autos, public.fotos from anon, authenticated;
grant select on public.autos, public.fotos to anon;
grant select, insert, update, delete on public.autos, public.fotos to authenticated;
grant all on public.autos, public.fotos to service_role;

create policy "Iedereen leest autos" on public.autos
  for select to anon, authenticated using (true);
create policy "Beheerder wijzigt autos" on public.autos
  for all to authenticated using (true) with check (true);

create policy "Iedereen leest fotos" on public.fotos
  for select to anon, authenticated using (true);
create policy "Beheerder wijzigt fotos" on public.fotos
  for all to authenticated using (true) with check (true);

-- Openbare bucket: foto's zijn via hun URL te bekijken, uploaden kan alleen ingelogd.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('autofotos', 'autofotos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Beheerder beheert autofotos" on storage.objects
  for all to authenticated
  using (bucket_id = 'autofotos')
  with check (bucket_id = 'autofotos');
