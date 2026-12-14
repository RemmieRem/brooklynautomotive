# Overdracht (stand 14 december 2026, na de eerste release)

## Stand
- Gebouwd: #1, #2, #4 t/m #10 en #12. Site, beheer (`beheer.html`) en database werken; handleiding in `docs/handleiding.md`.
- De database is leeg, dus de site toont nu geen auto's. `data/autos.json` wordt alleen nog door de controle gebruikt.
- Controle: `node tools/controle.mjs`.
- GitHub Pages publiceert `main` direct op https://remmierem.github.io/brooklynautomotive/ (met `noindex`).

## Open werk
Beheerportaal ronde 2, in deze volgorde:
- #13 Concept en gearchiveerd in de database (`model:opus`)
- #14 Aanbod als startscherm (`model:sonnet`)
- #15 Gebruikersmenu (`model:sonnet`)
- #16 Status direct wijzigen vanuit het aanbod (`model:sonnet`)
- #17 Advertentiepagina aanpassen (`model:sonnet`)
- #18 Advertentie maken, met concept (`model:sonnet`)
- #19 Foto's slepen en verwijderen (`model:sonnet`)
- #20 Handleiding bijwerken (`model:haiku`)

Daarna: #3 Echte gegevens invullen (wacht op de eigenaar) en #11 Livegang.

## Besluiten
- Hosting komt later (waarschijnlijk Netlify, domein brooklynautomotive.nl).
- Geen VWE, geen AI-advertentietekst, niet automatisch plaatsen op Marktplaats of AutoTrack.
- Elke ingelogde gebruiker is beheerder: registreren blijft uit en er komen geen extra gebruikers bij zonder strengere regels.
- Databasewijzigingen: `npx supabase db push --remote`, alleen na toestemming van de gebruiker.
- Status wijzigt altijd direct (lijst en advertentiepagina); alle andere wijzigingen pas bij Opslaan.

## Nog te doen door de gebruiker
- Op de telefoon testen: inloggen, proefauto toevoegen (ook met kenteken), aanpassen, verkocht melden, verwijderen.
- Bij de eigenaar de echte gegevens en foto's opvragen.
- Op het bord onder Workflows "Auto-add to project" en "Item closed" aanzetten.

## Volgende stap
Bouw de stories van ronde 2, te beginnen met #13.
