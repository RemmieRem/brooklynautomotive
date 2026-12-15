# Overdracht (stand 14 december 2026, na release beheerportaal ronde 2)

## Stand
- Gebouwd: #1, #2, #4 t/m #10 en #12 t/m #20. Alleen #3 en #11 staan open.
- Beheer (`beheer.html`): aanbod als startscherm, concept en archief, status direct wijzigen, publiceren, foto's slepen. Handleiding in `docs/handleiding.md`.
- Controle: `node tools/controle.mjs`.
- GitHub Pages publiceert `main` direct op https://remmierem.github.io/brooklynautomotive/ (met `noindex`).

## Open werk
Ronde 3 (feedback na ronde 2), allemaal `model:sonnet`:
- #21 Sessie-timeout na een uur, #22 pijltje bij status in het aanbod, #23 statusbalk in dezelfde stijl, #24 rood sterretje bij verplichte velden, #25 Gereserveerd-lint op de plek van Verkocht, #26 RDW vult meer velden in
- #27 Google-reviews: idee, wacht op bedrijfsgegevens en account van de eigenaar

Eerder:
- #3 Echte gegevens invullen (`model:haiku`): wacht op de eigenaar.
- #11 Livegang (`model:sonnet`): na #3.

## Besluiten
- Hosting komt later (waarschijnlijk Netlify, domein brooklynautomotive.nl).
- Geen VWE, geen AI-advertentietekst, niet automatisch plaatsen op Marktplaats of AutoTrack.
- Elke ingelogde gebruiker is beheerder: registreren blijft uit en er komen geen extra gebruikers bij zonder strengere regels.
- Databasewijzigingen: `npx supabase db push --remote`, alleen na toestemming van de gebruiker.
- Status wijzigt altijd direct (lijst en advertentiepagina); alle andere wijzigingen pas bij Opslaan.

## Nog te doen door de gebruiker
- Ronde 2 op de telefoon testen, vooral foto's slepen, terugvegen en de knoppenbalk met open toetsenbord.
- Bij de eigenaar de echte gegevens en foto's opvragen.
- Op het bord onder Workflows "Auto-add to project" en "Item closed" aanzetten.

## Volgende stap
Bouw #21 t/m #26. Daarna #3 zodra de gegevens binnen zijn.
