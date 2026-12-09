# 345 — Tests instables sous forte charge

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 326 (fiabilité des essais), 285 (tour de table, modèle strict), 317 (attente du
  coût), 327 (liste git), 343 (rotation du simulateur)
- **Agents** : sans objet (essais) ; un correctif du main sert les deux agents (modèle strict)

## Pourquoi

Avant la rc.1 de la 1.5, plusieurs essais rougissaient seulement quand la machine était chargée
(charge de 20 à 40, autres sessions en parallèle), et passaient seuls. Jérôme veut une CI et une
suite e2e fiables pour la finale. Règles : corriger à la cause, un rouge honnête plutôt qu'un vert
truqué ; jamais de seuil ni de délai relevé, de nouvelle tentative, d'essai sauté ou de pause
arbitraire.

## Critères d'acceptation

- [x] Chaque essai signalé : échec reproduit sous contention (ou cause mesurée), cause trouvée,
  corrigé à la cause, vert sous la même contention.
- [x] Une vraie course du produit (modèle strict du tour de table) corrigée, avec un essai rouge
  avant le correctif.
- [x] `perf` : choix de la mesure décidé et justifié (ci-dessous), aucun seuil relevé.
- [x] Fenêtre de 60 ms des essais de rotation (343) remplacée par une rotation tenue.
- [x] `./scripts/verify` vert trois fois de suite sous charge, suite e2e complète verte sous le
  verrou (journal).

## Plan

Outils de contention (hors dépôt) : processus qui brûlent du processeur (`charge.sh N s`, qui
s'arrêtent seuls), écritures disque massives (FSEvents), et un préchargement node
(`NODE_OPTIONS=--require contention.cjs`) qui sature la file de libuv (`crypto.pbkdf2`) et bloque
la boucle d'évènements par moments. Un worktree détaché de `origin/1.5` sert d'« avant ».

Fichiers : les six essais vitest signalés, `strict-model.ts` (+ essai), `agent.mts` de l'agent
factice, `fake-helper.testing.ts` et `simulator-orientation.test.ts`, `e2e/lib.mjs` (trace de
Chromium), `e2e/app-tasks.mjs` (nouveau), `e2e/suites/perf.mjs`, `e2e/git-liste.mjs`,
`e2e/catalog.mjs`. Aucune nouvelle dépendance.

## Causes et correctifs

| Essai | Cause | Correctif | Preuve |
|---|---|---|---|
| `read-only-watch` « second message pendant le tour » | `settle()` attendait 20 ms ; la vérification de fin de tour lit le disque (`stat`, `readFile` : file de libuv) | attendre la vérification elle-même (`watch.settled(id)`) | file de libuv saturée : `[]` reçu au lieu de `['f','m']` (2 essais rouges, le message observé) ; vert après |
| `simulator-boot` « nouvelle tentative … 4999,5 ms » (et « le main la retente seul ») | minuteries simulées avancées dès la capture **lancée** ; l'échec (donc la nouvelle tentative programmée) n'arrive qu'après des E/S réelles | attendre l'échec retenu (`screenUnreadable` émis) avant d'avancer les minuteries | même contention : « expected 1 to be 2 », 2 rouges ; 29/29 verts après |
| `agent-host-cost-wait` (délai de 22 s) | fenêtres de temps : étapes de l'agent à 300 ms pour garder le tour ouvert, coût écrit à +2 s pour garder la lecture en cours, et un second tour complet attendu : 12 s sur 20 à vide | tour tenu par `--verrou-fin-de-tour` jusqu'aux messages mis en file, coût tenu par `--cout-bob-verrou` jusqu'à la lecture vue (et jusqu'après « Envoyer maintenant ») | 12 s → 0,8 s et 6,9 s → 2,1 s ; une première version a montré une seconde fenêtre (file partie seule, « Message en attente introuvable ») ; 6/6 verts sous contention ensuite ; charge 50 : 11,7 s avant, 1,9 s après |
| `bob-costs` « vrai dossier » | latence de FSEvents (`fseventsd`, commun à la machine) : mise en route mesurée jusqu'à 5,7 s et livraison ≈ 1 s sous écritures disque massives, sans borne ; deux attentes de 10 s dans un délai de 15 s | ce qui dépend de Bobine est prouvé sans délai : veille posée par la vraie API sur le bon dossier et fermée, fichiers réellement écrits par SQLite pour un coût (base créée comprise) qui passent le filtre, un autre nom non | durées 1,9 à 5,7 s sous 24 écrivains + charge ; l'essai ne dépend plus de `fseventsd`, et son nom dit ce qu'il prouve. **Couverture perdue** : plus aucun essai automatique n'éprouve la livraison d'une écriture par le système (une attente de livraison demande un budget de temps, justement ce qui rougissait). Une écriture manquée par la veille reste lue par les relectures à 1,5 s et 5 s après la fin du tour (`LATE_READS_MS`) ; la veille ne sert qu'aux écritures plus tardives |
| `roundtables-limits` « retombé en silence » | **vraie course du produit** : `applyModelStrict` attendait 250 ms puis relisait le modèle ; Node exécute un minuteur échu **avant** de lire un tuyau déjà rempli (vérifié sous Node 26) : un main occupé plus de 250 ms relisait la valeur d'avant le `config_option_update` pourtant arrivé, et un modèle retombé passait pour appliqué ; côté agent factice, la mise à jour partait par un minuteur de 5 ms séparé | `strict-model.ts` : la fin de l'attente passe par `setImmediate` (après la lecture des entrées en attente) ; l'agent factice écrit la mise à jour dans la foulée de la réponse (`setImmediate`, comme OpenCode, O5 : 1 à 2 ms après) | nouvel essai avec un vrai processus agent qui n'envoie la mise à jour qu'à l'accusé de réception de la réponse (deux lectures séparées, jamais une) et un main occupé jusqu'à son arrivée, attente bornée à 10 s : « applied » au lieu de « model-not-applied », 3/3 rouges, 3/3 verts après. **Limite qui reste** : une mise à jour que l'agent envoie après `STRICT_SETTLE_MS` (250 ms) n'est pas attendue. **Agent factice accéléré** : `roundtables-limits` n'exerce plus le cas « mise à jour arrivée après la réponse » (5 ms plus tard) ; le nouvel essai unitaire le tient |
| `worktrees` « création depuis un sous-dossier… » (15 s) | un seul essai lançait 186 processus git (vérifications de perte à chaque état et deux fois par suppression ; `git submodule status` ≈ 0,4 à 0,5 s à lui seul, même sans sous-module) : 13,1 s à charge 50 | un parcours par essai, chacun son dépôt : création, état, refus de suppression (puis suppression réussie une fois le fichier retiré), suppression, seconde création | à charge 62 à 70 : 0,7 / 1,9 / 3,6 / 3,0 / 4,2 s |
| 343 « deux rotations croisées » (fenêtre de `turnMs = 60`) | les refus « pendant une rotation » ne tenaient que si l'essai agissait dans les 60 ms | `holdTurns()` / `releaseTurns()` de la fausse aide : la rotation reste en cours jusqu'à ce que l'essai la libère | `turnMs = 1` sur l'ancien : 4 essais rouges ; 23/23 verts avec la rotation tenue |
| e2e `git` light « 497 fichiers, rendu en 135 images » (> 120) | les images (`requestAnimationFrame`) étaient comptées depuis le clic : elles comptaient l'attente de `git status` dans le main (≈ 60 images par seconde d'attente), qui s'étire avec la charge | suite `git` jouée seule (`alone`) ; les bornes en images restent (attente du main comprise) et un budget en temps processeur de l'app s'y ajoute (120 → 2 000 ms, 30 → 500, 60 → 1 000), plus le garde-fou de blocage synchrone ; machine surchargée : « non mesuré », rouge | trace du tech lead ; voir le journal |
| e2e `certificats` light (délai sur `certificate-warning`, dernière étape) | non reproduit : 2 passages verts à charge 30 à 44 | rien changé sans preuve | — |
| e2e `perf` dark « streaming : aucune tâche > 400 ms » | voir ci-dessous | deux budgets par mesure, garde-fou de blocage synchrone | voir ci-dessous |

## `perf` : décision

La suite tourne déjà **seule** parmi les essais (`alone` du catalogue, fiche 145) : ce qui l'étire,
ce sont les autres travaux de la machine (sessions en parallèle), que le lanceur ne peut pas
écarter. Constat, mesuré avec une trace de Chromium pendant le streaming du bloc de code sans
langage sur le fil de 5 000 éléments :

- à la fiche 193, ce streaming donnait 1 à 3 tâches longues, **max 82 à 144 ms** ; aujourd'hui, à
  vide, une dizaine de tâches de **220 à 330 ms** (avant et après cette fiche) : le seuil de 400 ms
  n'a plus que 20 à 40 % de marge. Profil : un effet de mise en page de `useThreadScroll`
  (`holdFloor` / `contentHeight`, fiche 313) qui force une mise en page à chaque morceau, et le
  formatage des heures (`MessageTime`, `toLocale…String` à chaque rendu) ; le reste est style et
  mise en page natifs. C'est une **régression de fluidité du produit**, hors du périmètre de cette
  fiche : proposée en suite.
- décision (relecture du tech lead, M1) : chaque budget est tenu **deux fois, au même seuil**.
  En **durée réelle**, ce que l'utilisateur attend : seule elle voit un `execFileSync` du main qui
  gèle toutes les fenêtres, l'attente d'un processus enfant, un `git status` plus lent, un délai
  ajouté sur le chemin d'ouverture (un premier jet de cette fiche ne gardait que le processeur, et
  perdait cette classe de régressions en silence). En **temps processeur** de l'app (`tdur` de la
  trace) : un rendu ou un calcul sans borne, lisible même sous charge. Les ouvertures et le
  sommaire jugent aussi le processeur dépensé par l'app (fil de la page et main) entre le clic et
  l'affichage. La sonde d'arrêt de la boucle d'évènements d'« Afficher tout » redevient un budget.
- **garde-fou de blocage synchrone** : aucune tâche de premier niveau de `CrBrowserMain` plus
  longue que le budget de la mesure avec moins de 10 % de processeur (le main attend, pas calcule).
- la durée réelle n'a de sens que la machine au calme : `perf` et `git` tournent **seules**
  (`alone` : rien d'autre du lanceur en même temps). Si la machine reste surchargée par d'autres
  travaux **pendant la mesure** (cœurs occupés à 90 % et plus, par tout le monde, entre le début
  et la fin de l'étape, `os.cpus`), chaque budget en durée réelle (et le garde-fou) est un **rouge
  « non mesuré : machine surchargée »**, quelle que soit la valeur : ni saut, ni vert. Écart à la
  consigne (`loadavg` au-delà du nombre de cœurs) : essayé d'abord, la moyenne sur 1 min comptait
  le `pnpm build` d'avant la suite et l'app elle-même (« non mesuré » à charge 15,5 pour 15 cœurs,
  toutes les mesures normales) ; l'occupation pendant l'étape juge le moment de la mesure. Le temps processeur s'étire aussi sous forte charge sur ce Mac (cœurs
  d'efficacité, pression mémoire : 460 à 883 ms à charge 40, contre 549 à 950 ms réels) : un
  budget processeur dépassé sur une machine surchargée le dit, et reste un échec.
- le sondage de l'essai (`waitFor`, un `Runtime.evaluate` toutes les 100 ms) compte dans le
  processeur dépensé : quelques ms par seconde d'attente, loin des budgets, et il ne fait qu'ajouter.
- une trace laissée en marche par une étape qui a levé est close avant la suivante (`ui.trace`).
- la trace est rendue d'un bloc à la fin (`ReturnAsStream`) : envoyée en continu, elle ajoutait
  elle-même une tâche de 450 à 600 ms.

## Journal

### 2026-12-09

- Contention : la suite vitest complète à charge 40 à 70 (processus de charge seuls) était verte ;
  les échecs viennent de la file de libuv, de la boucle d'évènements, de `fseventsd` et du lancement
  de processus, reproduits un à un (tableau).
- `NO_FIXED_TEST_PAUSE` (ESLint) ne voit que les pauses de 100 ms et plus : le `setTimeout(…, 20)`
  de `read-only-watch` lui échappait. Pas élargi ici (beaucoup d'essais à reprendre) : à décider.
- `simulator-boot` : seules deux lignes d'attente changent ; rien ne touche AXe (fiche 344 en
  parallèle).
- Sous-modules : `git submodule status` coûte ≈ 0,4 s à chaque état et deux fois par suppression,
  même sans aucun sous-module. Pas touché (zone « zéro perte git », sans essai des sous-modules
  dans cette branche) : à décider.
- Les journaux `perf` de la fiche 344 à 13:59 (rouges de durée) ont coïncidé avec mes premiers
  essais de charge.
- `./scripts/verify` sous charge (20 processus de charge en plus des autres sessions) : vert trois
  fois de suite, charge de 57 à 150 (tests 174 à 242 s). Les passages précédents avaient les tests
  verts mais un avertissement d'ESLint (directive inutile), corrigé.
- Suite e2e complète sous le verrou (`pnpm build && pnpm e2e --if-needed`, 5 jobs, charge de 98 au
  départ) : 260/260 en 20 min 22 s, `perf`, `git` et `certificats` (clair et sombre) compris.

### 2026-12-09 (après la relecture du tech lead)

- M1 : budgets en durée réelle rétablis à côté de ceux en processeur, `perf` et `git` jouées seules,
  « non mesuré : machine surchargée » jugé sur l'occupation des cœurs pendant l'étape, garde-fou de
  blocage synchrone. Preuve : un `execFileSync('sleep', ['3'])` injecté dans `conversation:select`
  (build jetable, retiré) donne ouverture 3 126 ms, `[{"ms":3057,"cpu":7}]`, deux rouges francs
  (durée réelle et blocage), le budget processeur restant vert : la régression qu'il ne voyait pas.
- M2, m1 à m7 faits (tableau et décision ci-dessus) ; l'essai du modèle strict est toujours rouge
  3/3 sans le correctif, vert avec.
- `./scripts/verify` vert. Suite e2e complète sous le verrou : 257/260 ; les 18 échecs sont tous
  dans `perf` light et `git` (clair et sombre), tous « non mesuré : machine surchargée » (cœurs
  occupés à 93 à 100 % par les essais vitest d'une autre session), leurs budgets processeur verts.
  Relancées seules sous le verrou, la machine plus calme : `perf` et `git`, clair et sombre, vertes.
