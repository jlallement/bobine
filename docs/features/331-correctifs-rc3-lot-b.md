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

- [x] Une animation réelle, même petite (points de 6 à 8 px sur fond sombre), donne plusieurs
      cases, sur un téléphone comme sur un écran jusqu’à environ 1 300 unités de large (au-delà, un point couvre plus de 8 unités et un petit élément peut passer inaperçu, comme avant) ; une page immobile (texte clair ou sombre,
      curseur de saisie qui clignote, y compris à 375 px et 390 pt), une seule.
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

### D2 (`src/main/filmstrip/select.ts`, `sheet.ts`), seconde version après relecture

- Vignettes de comparaison **proportionnelles à l'écran** : un point couvre 8 unités (pixels CSS,
  points, dp ; `THUMB_UNIT`), au plus 128 points par côté (`THUMB_MAX` ; au-delà de 1 024 unités,
  un point en couvre davantage et le critère devient moins sensible).
- Deux images diffèrent si l'écart moyen atteint 1,5 (inchangé) **ou** si un carré de 2 × 2
  points (16 × 16 unités, n'importe où) change en moyenne d'au moins 24 sur 255 (`SAME_SPOT`,
  `spotDifference`, moyenne des trois couleurs). Le critère compte une surface changée de même
  taille sur tous les écrans : un trait de 1 à 2 unités de large (curseur de saisie) n'y pèse
  que ≈ 16, un point de 8 unités ≈ 45 à 70.
- Mémoire : au plus 128 × 128 × 4 octets par vignette, ≈ 19,7 Mo pour les 300 images d'un film
  (maximum des trois panneaux), transitoires le temps de faire la planche ; ≈ 5,7 Mo pour un
  téléphone en 375 × 812 (47 × 102 points).
- Première version, refusée en relecture : vignettes de 96 px pour tous, un seul point ≥ 40. À
  375 px, un point de vignette couvrait ≈ 4 unités et un curseur qui clignote le changeait de 65
  à 125 : une page immobile avec un champ actif aurait donné plusieurs cases, aussi sur
  `ios_filmstrip` et `android_filmstrip`, qui n'avaient pas le défaut. Mes mesures de cette
  version ne le voyaient pas : à 800 px seulement, et le curseur natif ne clignotait pas dans la
  fenêtre de la sonde (sans focus).

Mesures dans Chromium (Electron 45.6.1, sonde hors dépôt qui filme comme `CdpTab.film`, 2 s,
fenêtre de 600 px de haut ; « carré » : plus grand écart moyen d'un carré de 2 × 2 points par
rapport à la première image ; images gardées avec le seuil 24) :

| Page | 800 px (vignette 100) : carré ; gardées | 375 px (vignette 47) : carré ; gardées |
|---|---|---|
| jeu, points jaunes de 8 px | 46 à 57 ; 158 à 162 sur ≈ 195 | 63 ; 180 sur 195 |
| jeu, points jaunes de 6 px | 32 ; 115 à 118 sur ≈ 195 | 40 ; 116 sur 195 |
| jeu, points blancs de 8 px | 60 à 65 ; 193 à 194 sur ≈ 195 | 72 ; 191 sur 195 |
| texte clair immobile | 4,8 ; 1 | 4,7 ; 1 |
| texte sombre immobile | 2,3 ; 1 | 2,4 ; 1 |
| trait bleu `#007aff` de 2 px × 22 qui clignote sur blanc (curseur iOS simulé en CSS) | 16,4 ; 1 | 16,6 ; 1 |

Pas mesuré : le curseur natif qui clignote (la fenêtre de la sonde n'a pas le focus, il ne
clignote pas ; un trait noir de 1 px vaut ≈ 16 par le calcul, essai unitaire), un vrai
simulateur iOS et un vrai émulateur Android (même critère, calculé sur leur taille en points ou
en dp ; leurs images viennent d'une seule source, sans l'écart Retina / film du navigateur). Un
point de 4 px qui bouge (≈ 9) n'est plus vu seul : seuil choisi pour laisser passer les curseurs.

### D3 (`src/renderer/src/useThreadScroll.ts`)

Une carte ne retient le fil que sur un geste : `pointerover` à la position déjà connue du
pointeur (le fil a bougé dessous) ne retient plus ; un vrai `pointermove` sur une carte la
retient, même sans changer d'élément. Le cas particulier de l'envoi (`sentAt`, fiche 272) devient
inutile et part.

Écarts assumés :
- fiche 272 (G8) : sans envoi non plus, une carte arrivée sous un pointeur immobile ne retient
  pas le fil ;
- fiche 250 : après un défilement à la molette (ou tout défilement sans `pointermove`), une carte
  passée sous le pointeur ne retient pas le fil ; si du nouveau arrive en bas avant que
  l'utilisateur bouge le pointeur, le fil suit et la carte peut glisser avant le clic. L'appui
  lui-même reste protégé (hauteur gardée de l'appui au relâché, `pressing`), et le moindre
  mouvement du pointeur sur la carte la retient.

## Plan

1. D2 : reproduire dans Electron (sonde hors dépôt), mesurer, corriger `select.ts` / `sheet.ts`,
   essais unitaires, page de jeu dans la suite e2e `browser`.
2. D3 : scénario `memoire-puis-question`, e2e dans la suite `memoire` (verrou de fin de tour pour
   amener le pointeur dans le fil), correctif dans `useThreadScroll`, essais unitaires.

## Journal

- 2026-12-06 — Fait (première version).
  - Essais ajoutés : `useThreadScroll.test.ts` « sans envoi, une carte qui arrive sous un pointeur
    au repos ne fige pas le fil (fiche 331) » (rouge avec l'ancien code : `expected 1000 to be
    1500`) et « pointeur amené sur une carte » ; l'essai « sans envoi, une carte qui arrive sous
    un pointeur immobile retient le fil » de la 272 est remplacé (comportement changé exprès).
    E2e : `browser` (jeu sombre en plusieurs images, page de test immobile en une ; rouge avec
    l'ancien code : « 0 images », écran jugé immobile), `memoire` (étape 3 bis, rouge avant le
    correctif).
  - Le scénario `memoire-puis-question` fait une pause de 25 pas entre la carte et la question,
    comme un modèle qui écrit son appel suivant : sans elle, les deux arrivent dans la même image
    et la carte n'est jamais sous le pointeur seule.
- 2026-12-06 — Relecture du tech lead : D3 accepté, D2 refusé (seuil mesuré à 800 px seulement,
  régression des curseurs sur téléphone). Seconde version de D2 (ci-dessus).
  - `sheet.test.ts` : « petit élément qui bouge sur un fond sombre (800 px, 375 px) : plusieurs
    cases » (rouge avec le code d'origine : `expected 1 to be 6`) ; « page immobile, trait noir de
    1 px qui clignote (375) » et « curseur iOS bleu de 2 pt qui clignote (390) : une seule case »,
    pour les 8 positions du curseur par rapport aux points (rouges avec la première version :
    `expected [0, 500, 1000, 1500] to deeply equal [0]`) ; « vignettes : 8 unités par point, 128
    points au plus ». `select.test.ts` : « un carré de 2 × 2 points qui change suffit ; un point
    isolé ou un bruit faible, non ».
  - `useThreadScroll.test.ts` : l'essai « pointeur amené sur une carte » joue les deux ordres
    (`pointerover` puis `pointermove`, et l'inverse).
