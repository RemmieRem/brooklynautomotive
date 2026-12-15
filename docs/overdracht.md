# Overdracht (stand 15 december 2026, na release beheerportaal ronde 3)

## Stand
- Gebouwd: #1, #2, #4 t/m #10 en #12 t/m #26. Open: #3, #11 en idee #27.
- Beheer (`beheer.html`): aanbod als startscherm, concept en archief, status direct wijzigen, publiceren, foto's slepen. Handleiding in `docs/handleiding.md`.
- Ronde 3 toegevoegd: uitloggen na een uur zonder activiteit (#21), pijltje bij status in het aanbod (#22), statusbalk in dezelfde stijl (#23), rood sterretje bij verplichte velden (#24), oranje Gereserveerd-lint op de plek van Verkocht (#25), RDW vult ook carrosserie, kleur, deuren en vermogen in (#26).
- Controle: `node tools/controle.mjs` (dekt `beheer.html` niet, want dat zit achter inlog).
- GitHub Pages publiceert `main` direct op https://remmierem.github.io/brooklynautomotive/ (met `noindex`).

## Open werk
- #3 Echte gegevens invullen (`model:haiku`): wacht op de eigenaar.
- #11 Livegang (`model:sonnet`): na #3.
- #27 Google-reviews (idee): wacht op bedrijfsgegevens en account van de eigenaar.

## Besluiten
- Hosting komt later (waarschijnlijk Netlify, domein brooklynautomotive.nl).
- Geen VWE, geen AI-advertentietekst, niet automatisch plaatsen op Marktplaats of AutoTrack.
- Elke ingelogde gebruiker is beheerder: registreren blijft uit en er komen geen extra gebruikers bij zonder strengere regels.
- Databasewijzigingen: `npx supabase db push --remote`, alleen na toestemming van de gebruiker.
- Status wijzigt altijd direct (lijst en advertentiepagina); alle andere wijzigingen pas bij Opslaan.

## Nog te doen door de gebruiker
- Ronde 3 ingelogd op de telefoon testen; de bouwers konden het beheer niet zelf zien. Let op:
  - uitloggen na een uur (tijdelijk `INACTIEF_MS` in `assets/js/beheer.js` op 1 minuut zetten, niet committen), ook met schermslot en in twee tabbladen;
  - pijltje bij status en de statusbalk in dezelfde kleuren;
  - rode sterretjes, en bij een gepubliceerde auto met een leeg veld de melding "Vul dit veld in.";
  - Gereserveerd-lint rechtsboven, niet afgekapt op een smal scherm (320 px);
  - kenteken 3XLL56 (hybride): carrosserie, kleur, deuren en pk verschijnen, met de hint over het vermogen.
- Ronde 2 op de telefoon testen, vooral foto's slepen, terugvegen en de knoppenbalk met open toetsenbord.
- Bij de eigenaar de echte gegevens en foto's opvragen.
- Op het bord onder Workflows "Auto-add to project" en "Item closed" aanzetten.

## Volgende stap
Testresultaten van de gebruiker verwerken (bugs direct, cosmetisch in `polish`). Daarna #3 zodra de gegevens binnen zijn, dan #11.
