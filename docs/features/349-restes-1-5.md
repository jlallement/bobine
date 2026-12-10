# 349 — Restes techniques de la 1.5

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 225 (vitrine), 347 (fluidité du streaming), 346 (presse-papiers du simulateur)
- **Agents** : les deux (rien de propre à un agent)

## Pourquoi

Quatre restes notés pendant la 1.5, gardés pour l'ouverture de la 1.6 : des captures du README
qui changent avec l'heure du passage, un budget de fluidité à resserrer, un composant du fil trop
gros, une course connue dans la saisie du simulateur iOS.

## Critères d'acceptation

- [x] **Vitrine** : jour et heure fixés par une horloge injectée (pas de bricolage dans
  l'interface) ; captures fr et en regénérées et regardées ; `roles-menu.png` sans ligne coupée.
- [x] **Budget** : `streamTaskMs` de 400 à 300 ms ; `perf` verte à froid, mesures avant et après
  (sous charge : voir le journal).
- [x] **`Transcript`** : découpé sans changement de comportement, sous les seuils ESLint, essais
  existants verts.
- [x] **Presse-papiers** : course `pbcopy` / relecture / ⌘V reproduite par un essai, corrigée à
  la cause.

## Plan

1. Horloge : `BOBINE_CLOCK` lue par le main, passée au renderer par sa ligne de commande (comme
   la langue, fiche 074), exposée par le preload (`window.api.app.clock`), lue par `appNow()` ;
   salutation et astuce du jour de l'accueil passent par elle ; `pnpm vitrine` la fixe.
2. Budget : `e2e/suites/perf.mjs`.
3. `Transcript` : pages mémoïsées (le reste proposé par la fiche 347).
4. Simulateur : une saisie collée à la fois par appareil (`SimulatorManager.type`).

Aucune dépendance nouvelle.

## Journal

### 2026-12-10

- **Vitrine** : `src/shared/clock.ts` (`BOBINE_CLOCK` = `HH:MM` ou `AAAA-MM-JJTHH:MM`, ignorée si
  mal écrite), argument `--bobine-clock=` ajouté par `renderer-windows.ts`, lu par le preload
  (`window.api.app.clock`), `appNow()` dans le renderer ; `greeting()` et l'astuce du jour
  (`useHomeExtras`) passent par lui. Sans la variable, rien ne change.
  - **Écart au diagnostic de départ** : la salutation n'était pas la cause de la ligne coupée.
    Avec l'heure seule fixée (15:00, « Bon après-midi » comme la bonne image du 7), `roles-menu.png`
    restait coupée : l'accueil est centré, l'**astuce du jour** sous les suggestions tient sur une
    ou deux lignes selon le jour, ce qui déplace l'accueil d'environ 12 px ; le menu `@` prend
    la hauteur restante et finit alors au milieu d'une ligne (`@terminal`). Preuve : premières
    images du GIF du 7 (bonne) et du 10 (coupée), toutes deux l'après-midi, décalées de 12 px.
    D'où une horloge qui fixe aussi le jour ; `pnpm vitrine` fixe `2026-12-07T15:00`, jour de la
    dernière bonne image.
  - Captures regénérées (`pnpm vitrine --lang fr`, puis `--lang en` : sans `--lang`, la langue
    par défaut du script est le français), regardées : `docs/images/readme/fr/roles-menu.png` et
    `docs/images/readme/en/roles-menu.png` (finissent sur `@git-changes`, rien de coupé),
    `docs/images/readme/fr/roles.gif` (premières images), `docs/images/social-preview.png`. Les
    autres images ne changent qu'au pixel près (anticrénelage, horloges des messages).
- **Budget** : `streamTaskMs` 300 ms dans `e2e/suites/perf.mjs`. Mesures (agent factice, fil de
  5 000 éléments, bloc de code en 40 morceaux, `pnpm e2e perf` seule sous le verrou, premier
  passage après chaque build). La machine était chargée par d'autres sessions (charge 6 à 22 sur
  15 cœurs) ; `perf` marque alors « non mesuré » les budgets en temps réel quand les cœurs passent
  90 %, sans toucher aux budgets en temps processeur :

  | Passage | Charge | Tâches du streaming, processeur (ms) | Réel (ms) |
  |---|---|---|---|
  | Avant (`Transcript` d'`origin/1.6`) 1 | ≈ 20 | 134, 128, 105, 80, 73 | 110, 73, 131, 136, 80 |
  | Avant 2 | ≈ 20, surchargée | 188, 186, 148, 96, … (12 tâches) | 224 max (non mesuré) |
  | Après 1 | 22 | 108, 101, 97, 62 | 99, 109, 102, 62 |
  | Après 2 | ≈ 6 | 129, 114, 85, 83 | 85, 115, 130, 91 |
  | Après 3 | ≈ 20, surchargée | 249, 183, 142, … (12 tâches) | 449 max (non mesuré) |
  | Après 4 | ≈ 20 | 106, 102, 87, 62 | 87, 107, 104, 61 |

  Budget de 300 ms tenu partout en temps processeur, et en temps réel à chaque passage mesuré.
  À cette charge, avant et après ne se distinguent pas : le gain attendu des pages (≈ 6 ms par
  morceau d'après la fiche 347) est sous le bruit. Pas de ligne « plus fluide » au CHANGELOG
  faute de preuve ; à remesurer au calme.
- **`Transcript`** : pages mémoïsées (`TranscriptPages.tsx`) : entrées regroupées par l'identifiant
  de leur premier élément (64 par page), page sautée d'un bloc quand ses éléments sont les mêmes
  (composant, clé, props par identité, pied par valeur comme `sameItemProps`, enfants). Aucun nœud
  ajouté au DOM. Une entrée ne change pas de page quand un élément plus haut disparaît (page tirée
  de l'identifiant, pas de la position), donc garde son état. Crochet `useStableActions` sorti de
  `Transcript` (301 → sous 300 lignes). Essais : `TranscriptPages.test.tsx` (pages, comparaison,
  page inchangée sans rendu, pas d'enveloppe) ; essais du renderer verts (358 fichiers).
- **Presse-papiers** : essai `simulator-tools.test.ts` (« deux saisies collées en même temps ») :
  trois `ios_type` concurrents sur le même appareil, presse-papiers lent ; **rouge avant** (deux
  saisies sur trois refusées, la relecture trouvant le texte d'une autre), vert après. Cause :
  `pbcopy`, relecture et ⌘V de deux conversations s'entrelaçaient sur le même appareil. Correctif :
  `OneAtATime` (une action à la fois par clé, un échec ne bloque pas la suivante) autour des trois
  étapes, par appareil, dans `SimulatorManager.type` ; essai propre dans `one-at-a-time.test.ts`.
  Limite : un ⌘V est envoyé, iOS lit le presse-papiers juste après ; une autre saisie qui
  passerait dans cet intervalle n'est pas couverte (non observé, pas essayé sur un vrai appareil).

- **Preuves** : `./scripts/verify` vert (934 fichiers d'essais ; deux passages précédents
  rouges sur des délais dépassés d'essais sans lien, `commit-draft`, `conformance-bob`,
  `agent-host`, machine à une charge de 29, verts une fois la charge retombée). e2e
  `pnpm e2e --changed --base origin/1.6 --themes both --jobs 3` sous le verrou : 259/260 en
  26 min ; seul échec, `demarrer-appareil-onglets` sombre (« capture bloquée : false », attente
  de l'onglet), vert au rejeu aux deux thèmes (`perf` comprise, au budget de 300 ms). Captures
  e2e regardées : `e2e/captures/277-longue-large-dark.png`,
  `e2e/captures/276-longue-ancien-message-light.png` (fil long et sommaire inchangés).
  Instabilité possible de `demarrer-appareil-onglets` (sombre, sous charge) : non mise en
  quarantaine, un seul échec vu.
