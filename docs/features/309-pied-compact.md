# 309 — Actions d'une réponse en densité compacte

- **Statut** : fait, en relecture
- **Dépend de** : 159 (densité compacte), 261 (pied du tour)
- **Agents** : les deux (interface seule)

## Pourquoi

Retour de l'utilisateur sur la 1.3.0-rc.1 (densité compacte, thème sombre, OpenCode) : au survol
d'une réponse suivie d'outils, la rangée « copier · 17:34 » chevauchait d'une demi-ligne le résumé
replié « 4 lectures et 4 commandes » et son icône.

## Cause

Les actions au survol d'une réponse (`.msg-agent-actions`, hors pied du tour) sont posées en
position absolue sous la réponse (`bottom: -24px`), « sans prendre de place dans le fil ». Elles
comptent sur l'écart entre les éléments (`--density-thread-gap`) et la marge haute de la ligne
d'outils (`--density-tool-pad`) : 18 + 6 = 24 px en densité normale, juste assez ; 10 + 3 = 13 px
en compacte, 11 px de moins que leur hauteur (24 px). Mesuré dans une instance pilotée : bas des
actions 11 px sous le haut du texte de la ligne suivante en compacte, 0 en normale.

## Critères d'acceptation

- [x] En compacte, les actions finissent au plus au haut du texte de la ligne d'outils suivante.
- [x] En normale, rien ne bouge (place réservée nulle, mêmes mesures avant/après).
- [x] Le pied du tour (dans le flux, toujours visible) n'est pas touché.
- [x] Clair et sombre (captures `captures-revue/compact-{avant,apres}-{compact,normal}-{light,dark}.png`).

## Plan

`styles.css` : `--msg-actions-room = max(0, 24px − écart du fil − marge de la ligne d'outils)`,
réservée sous une réponse qui a ces actions (`:has`), et les actions remontées d'autant.
Essai : `msg-actions-css.test.ts`.

## Journal

- 2026-11-30 — Fait. Reproduit dans une instance pilotée (profil temporaire, agent factice
  `fil-long`, survol forcé par `CSS.forcePseudoState`) : chevauchement de 11 px en compacte, 0 en
  normale ; après le correctif, 0 et 0, la densité normale identique au pixel près. Essai
  `msg-actions-css.test.ts` (5) : règle et formule relues dans le CSS, et pour chaque densité de
  `DENSITY_TOKENS`, les actions finissent au plus au haut du texte suivant ; rouge sur le code
  d'origine (règles absentes). Pas d'étape e2e ajoutée : la géométrie est couverte par
  l'arithmétique des jetons et mesurée dans l'instance pilotée.
