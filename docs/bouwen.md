# Bouwen aan Brooklyn Automotive – vaste kennis

## Starten en controleren
- Lokaal bekijken: `start-demo.bat` (Windows) of `python3 -m http.server 8080`, daarna <http://localhost:8080>.
- Controleer elke zichtbare wijziging op 320, 375 en 1366 px breed: geen horizontaal scrollen, geen fouten in de console.
- Dat gaat automatisch met `node tools/controle.mjs` (Node 22+ en Edge of Chrome, geen installatie). Bij een fout noemt het de pagina en de breedte.
- Screenshots en tijdelijke testscripts horen buiten de repo.

## Waar staat wat
- `index.html`, `occasions.html`, `auto.html` – de pagina's
- `assets/js/main.js` – menu, openingstijden, auto's, reviews, filter, carousels
- `assets/css/style.css` – opmaak; kleuren staan bovenaan als variabelen
- Het aanbod komt uit Supabase; `data/autos.json` is alleen nog voorbeelddata voor de controle, `data/reviews.json` demoreviews
- `README.md` – velden van een auto en de nog in te vullen placeholders

## Ontwerp
- Donker thema. Gebruik de variabelen uit `style.css`, geen losse kleuren.
- Op mobiel is de vaste onderbalk de plek voor bellen en WhatsApp.

## RDW Open Data (geen sleutel nodig)
- Voertuig: `https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=<KENTEKEN>` (hoofdletters, zonder streepjes).
- Brandstof staat in een aparte dataset: `https://opendata.rdw.nl/resource/8ys7-d773.json?kenteken=<KENTEKEN>`.
- Voertuig levert ook `inrichting` (carrosserie), `eerste_kleur` en `aantal_deuren`; de brandstofdataset levert `nettomaximumvermogen` (kW, anders `netto_max_vermogen_elektrisch`). Pk = kW x 1,36, afgerond. Ontbrekende velden zijn normaal en geen fout; bij hybrides moet het vermogen gecontroleerd worden.
- Kilometerstand en transmissie levert de RDW niet; die vult de eigenaar zelf in.

## Supabase
- URL en publishable key staan in `assets/js/config.js`. De inlog van de testgebruiker staat in `.env` (zie `.env.example`).
- Nieuwe tabellen zijn niet vanzelf bereikbaar via de Data API: geef in hetzelfde script per rol een expliciete `GRANT`, zet RLS aan en schrijf de policies.
- Databasewijzigingen als migratie in `supabase/migrations/`, toepassen met `npx supabase db push --remote`. Dat wijzigt de echte database: daarvoor is toestemming van de gebruiker nodig.
