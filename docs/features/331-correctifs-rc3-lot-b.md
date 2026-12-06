# 331 — Correctifs rc.3 (recette rc.2) — lot B

- **Statut** : fait, en relecture du tech lead
- **Dépend de** : 075 (planche contact), 050, 124, 272 (suivi du bas du fil), 182 (mémoire)
- **Agents** : les deux. Les deux défauts sont génériques (outil MCP de l'app, fil) ; relevés avec
  OpenCode (ADR-0011).

## Pourquoi

La recette réelle de la 1.4.0-rc.2 (un agent construit un jeu sur Canvas dans Bobine avec
OpenCode) a relevé deux défauts retenus pour la rc.3 :

- **D2** — `browser_filmstrip` ne rendait qu'une vignette d'un jeu à fond sombre où de petits
  éléments lumineux bougent en continu.
- **D3** — après un long plan de l'agent suivi d'une carte « Retenir ce souvenir ? » puis d'une
  question, le fil restait au-dessus : la saisie disait « Répondez dans la carte ci-dessus »,
  aucune carte n'était visible (sous le pli, derrière la flèche ↓).

## Critères d'acceptation

- [x] Une animation réelle, même petite (points de 4 à 8 px sur fond sombre), donne plusieurs
      cases ; une page immobile (texte clair ou sombre, motif dense, curseur qui clignote), une
      seule.
- [x] Le fil qui suivait le bas y reste quand des cartes terminent le tour, même si le pointeur
      est au repos dans le fil ; un vrai mouvement du pointeur sur une carte la retient toujours
      (fiche 124) ; un fil remonté par l'utilisateur ne bouge pas.
- [x] Testé contre l'agent factice : scénarios `planche-contact-jeu` et `memoire-puis-question`.

## Causes

### D2 : le dédoublonnage par écart moyen, sur des vignettes de 32 px

Mesuré dans Electron 45.6.1 (film comme `CdpTab.film` : capture, `Page.startScreencast`,
capture ; page de 800 × 568, trois points de 8 px sur fond `#0b0d1a`, animés par
`requestAnimationFrame`) : 145 images reçues, mais l'écart moyen entre vignettes de 32 px ne
dépasse jamais 0,14 sur 255 (seuil `SAME_SCREEN` : 1,5) ; le plus grand écart d'un point,
22. Les images arrivent bien (ni la capture ni le moment des prises n'étaient en cause) :
`distinctFrames` les jugeait toutes identiques à la première, d'où une seule case. Un point de
8 px pèse 1/10 d'un point de vignette (25 × 25 px), et un point sur 768 dans la moyenne.

Mesures (même film, vignettes de largeur L, nombre d'images gardées avec l'écart moyen seul /
avec un écart d'un point ≥ 40) :

| Page | L = 32 | L = 96 | plus grand écart d'un point, page immobile (L = 96) |
|---|---|---|---|
| jeu, points de 4 px | 1 / 1 | 1 / 77 | — |
| jeu, points de 6 px | 1 / 1 | 1 / 141 | — |
| jeu, points de 8 px | 1 / 1 | 1 / 144 | — |
| texte clair immobile | 1 / 1 | 1 / 1 | 18 |
| texte sombre immobile | 1 / 1 | 1 / 1 | 13 |
| motif dense immobile | 1 / 1 | 1 / 1 | 5 |
| champ au curseur qui clignote | 1 / 1 | 1 / 1 | 19 |
| carré qui glisse (essai existant) | 20 / 61 | 20 / 75 | — |

Le bruit d'une page immobile vient surtout de la capture du début et de la fin (Retina,
1600 × 1136) comparée aux images du film (800 × 568).

### D3 : une carte arrivée sous le pointeur au repos figeait le suivi du bas

`MemoryProposalCard` porte `data-scroll-hold` (fiche 124 : le fil ne défile pas sous le pointeur
qui vise un bouton). Quand le fil suit le bas, la carte « Retenir ? » arrive et passe sous un
pointeur laissé dans le fil ; Chromium signale l'entrée (`pointerover`) sans que le pointeur ait
bougé, et `useThreadScroll` retenait le fil. La question qui suit arrivait sous le pli, avec la
flèche ↓. La fiche 272 n'écartait ce cas que juste après un envoi (`sentAt`) ; elle gardait
exprès « sans envoi, une carte qui arrive sous un pointeur immobile retient le fil ». Reproduit
en e2e (agent factice, pointeur amené dans le fil pendant le plan) : question à 628-844 px pour
une saisie à 684 px, écart au bas de 254 px, flèche ↓ (capture d'échec identique au constat).

## Correctifs

- **D2** (`src/main/filmstrip/select.ts`, `sheet.ts`) : vignettes de comparaison de 96 px au lieu
  de 32 ; deux images diffèrent si l'écart moyen atteint 1,5 (inchangé) **ou** si un seul point
  change d'au moins 40 sur 255 (`SAME_SPOT`, `peakDifference`, `changed`). Marge : bruit d'une
  page immobile ≤ 19, point de 4 px qui bouge ≥ 62. Vaut aussi pour `ios_filmstrip` et
  `android_filmstrip` (même code).
- **D3** (`src/renderer/src/useThreadScroll.ts`) : une carte ne retient le fil que sur un geste :
  `pointerover` à la position déjà connue du pointeur (le fil a bougé dessous) ne retient plus ;
  un vrai `pointermove` sur une carte la retient, même sans changer d'élément. Le cas particulier
  de l'envoi (`sentAt`, fiche 272) devient inutile et part. Écart assumé à la fiche 272 (G8) :
  sans envoi non plus, une carte arrivée sous un pointeur immobile ne retient pas le fil.

## Plan

1. D2 : reproduire dans Electron (sonde hors dépôt), mesurer, corriger `select.ts` / `sheet.ts`,
   essais unitaires, page de jeu dans la suite e2e `browser`.
2. D3 : scénario `memoire-puis-question`, e2e dans la suite `memoire` (verrou de fin de tour pour
   amener le pointeur dans le fil), correctif dans `useThreadScroll`, essais unitaires.

## Journal

- 2026-12-06 — Fait.
  - Essais ajoutés : `select.test.ts` « un seul point qui change nettement suffit ; un bruit faible
    partout, non » ; `sheet.test.ts` « petit élément qui bouge sur un fond sombre immobile :
    plusieurs cases » (rouge avec l'ancien code : `expected 1 to be 6` ; rouge aussi avec le
    nouveau choix et des vignettes de 32 px) ; `useThreadScroll.test.ts` « sans envoi, une carte
    qui arrive sous un pointeur au repos ne fige pas le fil (fiche 331) » (rouge avec l'ancien
    code : `expected 1000 to be 1500`) et « pointeur amené sur une carte : elle retient le fil » ;
    l'essai « sans envoi, une carte qui arrive sous un pointeur immobile retient le fil » de la
    272 est remplacé (comportement changé exprès). E2e : `browser` (jeu sombre en plusieurs
    images, page de test immobile en une), `memoire` (étape 3 bis, rouge avant le correctif).
  - Le scénario `memoire-puis-question` fait une pause de 25 pas entre la carte et la question,
    comme un modèle qui écrit son appel suivant : sans elle, les deux arrivent dans la même image
    et la carte n'est jamais sous le pointeur seule.
