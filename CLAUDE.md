# Brooklyn Automotive – afspraken voor Claude

## Project
Website met beheerportaal voor garagebedrijf Brooklyn Automotive in Breukelen. Gewone HTML, CSS en JavaScript, zonder build-stap. Gepland: Supabase (database, foto's, inlog) en RDW Open Data. Taal van de site en van commits: Nederlands. Mobiel eerst.

## Vaste regels
- De repo is openbaar: nooit sleutels, wachtwoorden of klantgegevens in Git. De Supabase publishable key is bedoeld voor in de browser (`assets/js/config.js`); de secret key komt nergens in de repo.
- Alleen foto's waarvoor toestemming is.
- Geen beheerfunctie die echt iets wijzigt zonder inlog en toegangsregels (RLS).
- `noindex` en het demolabel blijven staan tot de livegang.
- Vaste kennis voor bouwers staat in `docs/bouwen.md`.

## Werkwijze (bouwers)
- Werk vanuit een issue. Elk acceptatiecriterium moet aantoonbaar werken.
- De eerste regel van de commit is een korte Nederlandse samenvatting van wat er op de site verandert, met `closes #<nr>`.

## Kosten
De site is klein: goed tegen redelijke kosten.
- Eén story per bouwer. De bouwer leest alleen `CLAUDE.md`, `docs/bouwen.md` en het issue, en zoekt niet breed door de repo.
- Geen extra functies. `model:opus` alleen als het label dat zegt.

## Hoofdsessie
- Plant, verwerkt feedback en bewaakt de releases. Lees `docs/hoofdsessie.md`.
- Laat elke story bouwen door één subagent uit `.claude/agents/`, na elkaar: `story-bouwer-opus` bij label `model:opus`, `story-bouwer-haiku` bij `model:haiku`, anders `story-bouwer-sonnet`.

## Leerregels
Na een correctie van de gebruiker of een fout die extra bouwwerk kostte, komt er één korte regel bij. Maximaal ongeveer 10 regels.
- Laat geen screenshots of tijdelijke bestanden achter in de repo.
- Het projectbord is vanuit een cloudsessie niet bij te werken; dat gebeurt lokaal met `/bijwerken`.
