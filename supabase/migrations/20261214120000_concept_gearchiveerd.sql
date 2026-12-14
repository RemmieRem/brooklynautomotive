-- Concept en gearchiveerd: auto's die bezoekers niet zien.
-- Bestaande rijen worden niet gewijzigd; ze houden hun status.
-- Faalt een constraint op een bestaande rij, dan wordt de hele migratie teruggedraaid.

-- Een concept mag onvolledig zijn (bijvoorbeeld alleen een kenteken).
alter table public.autos
  alter column merk           drop not null,
  alter column model          drop not null,
  alter column bouwjaar       drop not null,
  alter column kilometerstand drop not null,
  alter column prijs          drop not null;

alter table public.autos drop constraint autos_status_check;
alter table public.autos add constraint autos_status_check
  check (status in ('concept', 'beschikbaar', 'gereserveerd', 'verkocht', 'gearchiveerd'));

-- Publieke statussen alleen met een volledige auto. Merk, model en bouwjaar waren al verplicht;
-- die eis blijft zo voor alles wat bezoekers kunnen zien.
alter table public.autos add constraint autos_publiek_volledig
  check (
    status in ('concept', 'gearchiveerd')
    or (btrim(kenteken) <> '' and prijs is not null and kilometerstand is not null
        and merk is not null and model is not null and bouwjaar is not null)
  );

-- Bezoekers (anon) lezen alleen auto's en fotorijen met een publieke status.
-- De ingelogde beheerder ziet alles via de bestaande policies "Beheerder wijzigt ..." (for all).
drop policy "Iedereen leest autos" on public.autos;
create policy "Bezoekers lezen publieke autos" on public.autos
  for select to anon
  using (status in ('beschikbaar', 'gereserveerd', 'verkocht'));

drop policy "Iedereen leest fotos" on public.fotos;
create policy "Bezoekers lezen fotos van publieke autos" on public.fotos
  for select to anon
  using (exists (
    select 1 from public.autos a
    where a.id = fotos.auto_id and a.status in ('beschikbaar', 'gereserveerd', 'verkocht')
  ));
