# Hoofdsessie

Alleen voor de hoofdsessie. Bouwers lezen dit niet.

## Branches en publiceren
- `main` is de werkbranch: bouwers pushen hiernaartoe.
- Publiceren gebeurt pas na de livegang, vanaf een aparte branch `live`. Werk die alleen bij na een afgeronde reeks. Reden: bij Netlify kost elke publicatie credits van een beperkt maandtegoed.

## Releases
- Een release is een afgeronde reeks stories, zonder versienummer. Maak daarna zonder te vragen `docs/overdracht.md` opnieuw, commit als `Release <datum>` en push.
- Stop alleen bij een mislukte controle, een onduidelijk criterium of een fout buiten de story, en meld dat.

## Feedback verwerken
Zoek eerst of er al een issue is, en meld in één zin waar het staat.
- Werkt iets niet: bug, direct oppakken.
- Puur cosmetisch: regel in het open verzamelissue met label `polish`.
- Nieuw gedrag: eigen story, of een idee als het nog vaag is.

## Overdracht
Maximaal ongeveer 40 regels, overschrijven en niet aanvullen: (1) stand, (2) open werk met issuenummers en modellabel, (3) besluiten die voor dat werk gelden, (4) wat de gebruiker zelf moet doen, (5) de volgende stap.
Startzin voor een nieuwe chat: "Ga verder met Brooklyn Automotive (RemmieRem/brooklynautomotive). Lees CLAUDE.md en docs/overdracht.md en doe de volgende stap."

## Nieuwe stories schrijven
Gebruik het formaat van `.github/ISSUE_TEMPLATE/user-story.yml`, klein genoeg voor één bouwer. Labels: `user-story` en `model:sonnet`; `model:haiku` voor teksten, gegevens en handleiding; `model:opus` alleen bij beveiliging of een risicovolle gegevensmigratie. Haal vóór het plannen de open issues op.

## Gebruiker
Nederlandse scrum master en product owner. Test zelf op de telefoon. Wil voorstellen waaruit hij kan kiezen, geen open vragen. Wil geen onafgerond werk.
