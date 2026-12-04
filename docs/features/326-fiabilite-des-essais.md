# 326 — Fiabilité des essais (action C du diagnostic e2e)

- **Statut** : en cours
- **Dépend de** : 250 (essais instables), 295 (taille et thème du navigateur), 316 (invariants git)
- **Agents** : sans objet (essais, CI, et un défaut d'affichage du navigateur intégré sous Linux)

## Pourquoi

La CI rougissait souvent sans défaut du produit : 115 jobs en trois semaines pour des attentes,
des courses, l'horloge ou la charge (diagnostic du 2026-12-04, `diagnostic-e2e.md` hors dépôt).
Chaque rouge coûte une relance de 15 à 47 min. L'action C : fermer les rouges ouverts à la cause,
reprendre la chasse aux bornes en temps écoulé, empêcher leur retour, et rendre visibles les rouges
d'un job non bloquant.

## Critères d'acceptation

- [x] `worktrees` « même tirage dans la même minute » : horloge injectée, rouge reproduit (minute qui
  tourne) puis vert.
- [x] Les 29 bornes en temps écoulé des essais unitaires, plus `diff.test.ts:165`, remplacées par
  une preuve que la charge n'étire pas ; aucun seuil relevé (le `waitFor` de 20 à 45 s refusé).
- [x] Règle ESLint contre `expect(Date.now() - x).toBeLessThan(n)` (et `performance.now()`) dans les
  essais, avec ce qu'il faut faire à la place.
- [x] Sur GitHub, chaque tâche e2e rouge est annotée (`::error::`) et listée dans le résumé du run,
  même quand le job ne bloque pas (e2e Linux).
- [x] Navigateur intégré sous Linux : la page dessinée remplit sa vue après un choix d'appareil de
  même rapport (bande blanche corrigée à la cause).
- [x] `browser-device` « page plantée » sur le runner Linux de GitHub : une sonde dit, par un échec
  nommé, qu'un rendu planté n'y est pas signalé ; ailleurs, les contrôles se jouent comme avant.
- [ ] `filles`, `fun`, `degrade-haut`, `session`, `browser` : non reproduits (voir journal).

## Plan

1. Horloge injectable dans `Worktrees` (`now`), essais de collision à minute figée.
2. Chasse : appliquer le travail en suspens du worktree `1.4-hunt-flaky` sur 1.4, revue cas par
   cas, quatre reprises (quota, film Android, durée du tour d'arrière-plan, tour de table).
3. `NO_WALL_CLOCK_BOUND` dans `eslint.config.mjs`, à côté de `NO_FIXED_TEST_PAUSE`.
4. `failureReport` (`scripts/e2e-select.mts`), appelé par `e2e/run.mjs` sur GitHub.
5. `BrowserManager.layout` : montrer la vue avant de la poser.

Aucune nouvelle dépendance.

## Journal

### 2026-12-04

- **Même minute** (`worktrees.test.ts`) : rouge sur verify macOS (1.4 @ 05ebda7d). Les noms de
  worktree prennent l'heure à la minute ; quand la minute tourne entre deux créations, la collision
  voulue n'a pas lieu. `Worktrees` reçoit `now` ; les trois essais de collision figent la minute.
  Preuve : avec une horloge qui avance d'une minute par appel, deux essais rouges (« expected
  'bobine/20261204-1545-abcd' to match /-beef$/ », le même message qu'en CI) ; figée, verts.
- **Chasse aux bornes en temps écoulé** : le travail en suspens du worktree `1.4-hunt-flaky` (27
  fichiers non commités, 233 commits de retard) appliqué sur 1.4, un conflit résolu
  (`manager.test.ts`, constructeur de `Worktrees`). Reprises après revue :
  - `quota.test.ts` : le délai de 300 ms est prouvé par la raison écrite au journal (« … après
    300 ms ») ; à 400 ms, l'essai rougit.
  - `android-tools.test.ts` : le faux adb reste ouvert 120 s (et non 30 s, égal au délai des essais
    sous Windows en CI).
  - `agent-host-background.test.ts` : la durée du second tour vaut exactement sa réponse moins son
    envoi (même horloge) ; une fin décalée de 1 s la fait rougir.
  - `roundtables-recette.test.ts` : l'attente de la synthèse reste à 20 s (la monter à 45 s était
    un seuil relevé, refusé).
  - `diff.test.ts:165`, arrivée depuis : temps processeur, même seuil.
  855 essais des 25 fichiers verts.
- **Garde-fou** : `NO_WALL_CLOCK_BOUND` (ESLint, essais seulement). Les bornes basses
  (`toBeGreaterThanOrEqual`) restent permises : la charge les rend plus faciles à tenir. Ne voit que
  la forme directe (une durée rangée dans une variable lui échappe).
- **Rouges visibles sur GitHub** : `failureReport` donne une annotation `::error::` par tâche
  (premier contrôle, nombre des autres) et un tableau pour `GITHUB_STEP_SUMMARY`. Preuve : un
  contrôle de `about` forcé à faux, lancé avec `GITHUB_ACTIONS=true`, donne l'annotation et le
  tableau ; code de sortie inchangé.
- **Bande blanche sous Linux** (`browser-device-bar`, rouge chaque nuit) : reproduite dans Docker
  (`pnpm e2e:linux`), visible à l'écran (page dessinée à 82 % de sa vue). Une sonde dans
  `view-pose.ts` montre que l'aller-retour d'un pixel est bien fait au retour du menu d'appareils,
  mais sur une vue encore cachée : `layout` posait la vue puis la montrait. Chromium sous Linux ne
  redimensionne pas le rendu d'une vue cachée. Correctif : montrer avant de poser. Docker : vert ;
  essai unitaire `browser-device-revue-5.test.ts` rouge sans le correctif, vert avec.
- **Page plantée** (`browser-device`, runner Linux de GitHub) : rouge sur le runner, sur `main` et
  sur 1.4 (passe 47388583421), vert dans Docker sur les deux, même limité à 2 processeurs. Le rendu
  écrit « Crashing because hung », mais ne meurt pas : `isCrashed()` reste faux. Environnement du
  runner. Sonde (validée par le tech lead) : une fenêtre jetable, cachée, sans boîte, est plantée ;
  signalé en 5 s au plus, les contrôles du plantage se jouent comme avant (Mac ≈ 280 ms, Docker
  ≈ 5 ms, passe verte en verbeux) ; sinon un échec nommé le dit, jamais un vert, et la suite repart
  de la page intacte (prouvé en forçant la sonde : un échec, « refus du main » et « barre fermée »
  verts).
- **Nouvelle règle à l'œuvre** : elle a trouvé une borne dans `scripts/pilote/cible.test.mjs`,
  remplacée par la preuve du message (« page fermée », pas le délai de 30 s).
- **Vérifications** : `./scripts/verify` vert ; suites navigateur vertes sur Mac et dans Docker
  Linux, deux thèmes ; passe e2e par défaut (ce que `--changed` désigne : tout) lancée sous le
  verrou.
- **Non reproduits** : `filles`, `fun`, `degrade-haut`, `session` six fois de suite sous dix
  processus de charge sur le Mac, verts ; les mêmes plus `browser` sur le runner Linux sur 1.4
  (passe 47388583421), verts. `filles` et `browser` ont le même aspect à l'échec (fil arrêté juste
  après un envoi, flèche « N nouveaux ») ; une hypothèse (défilement borné par le navigateur pris
  pour un défilement vers le haut) a été essayée en essai unitaire et ne se vérifie pas. Rien
  changé sans preuve : les annotations les diront dès leur prochain rouge.

### 2026-12-04, après revue indépendante

- **B1** : onze bornes retirées par la chasse ne tenaient plus que par le délai de l'essai (une
  attente parasite de moins de 15 s passait). Chacune est maintenant prouvée par le délai qui a
  joué : horloge simulée réglée au délai exact, horloge qui n'avance pas pour un chemin qui ne doit
  pas attendre, délai remis à `execFile`, délais de l'agent factice notés par un préchargement.
  Chaque mutant de la revue (ou équivalent) est rouge. Liste dans le rapport hors dépôt
  (`rapport-fiabilite-essais.md`).
- **M1** : horloge figée pendant les diffs bornés. **M2** : course du pid du shell reproduite, puis
  corrigée. **M4** : faux glab de 120 s sous Windows.
- **M3** : un onglet de fond reçoit son aller-retour d'un pixel une fois montré (`poseView`
  reçoit `visible`, `reshape` diffère sur une vue cachée) ; deux essais sonde rouges puis verts.
- Mineurs : règle ESLint élargie (`expect.soft`, `.not.toBeGreaterThan`, formes inversée, booléenne
  et arrondie), partition propre à la sonde de plantage, résumé GitHub échappé, espion restauré,
  plus de `sleep` orphelin.
- `./scripts/verify` vert ; e2e par défaut verte (154 tâches) ; suites navigateur vertes dans
  Docker, et sur Mac après un échec isolé de clic de menu (8/8 ensuite). Reste : passes sur les
  runners GitHub (Linux pour la sonde, Windows pour M3).
