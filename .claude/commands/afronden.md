---
description: Controleer of de overdracht klopt, daarna kun je /clear typen
---
Controleer dat `docs/overdracht.md` de huidige stand beschrijft, dat `git status --porcelain` leeg is en dat `HEAD` gelijk is aan `origin/main`.
- Klopt alles: zeg alleen "Overdracht klopt. Typ /clear; de overdracht wordt daarna vanzelf geladen." Doe verder niets.
- Klopt iets niet: los ze op (werk `docs/overdracht.md` bij volgens `docs/hoofdsessie.md`, commit en push), controleer opnieuw, en zeg pas "Typ /clear" als alles klopt.
