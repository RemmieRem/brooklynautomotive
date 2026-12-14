# Lokaal bijwerken: kopie gelijktrekken en projectbord bijwerken

Voor Claude Code op de eigen computer. Houd de uitvoer kort.

## Lokale kopie
1. `git status --short`. Niet schoon: niets weggooien, maar `git stash push -u` en meld dat.
2. `git fetch --all --prune`, ga naar `main`, `git pull --rebase origin main`.

## Projectbord RemmieRem/5
1. Ontbreekt bij `gh auth status` de scope `project`, vraag dan om `gh auth refresh -s project`.
2. Haal velden en items op met `gh project field-list 5 --owner RemmieRem --format json` en `gh project item-list 5 --owner RemmieRem --limit 200 --format json`.
3. Voeg ontbrekende issues toe met `gh project item-add 5 --owner RemmieRem --url <issue-url>`.
4. Zet de status gelijk met de werkelijkheid: gesloten is klaar, de volgende stap uit `docs/overdracht.md` is klaar om te bouwen, de rest is backlog. Verwijder niets.

Meld aan het eind kort: kopie gelijk (ja/nee) en aantal items toegevoegd en gewijzigd.
