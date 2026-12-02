# 322 — Un `./scripts/verify` plus rapide

- **Statut** : fait, en relecture
- **Dépend de** : 043 (projets vitest), 089 (bornes ESLint), 229 et 250 (CI sur trois systèmes)
- **Agents** : sans objet (outillage du dépôt, rien dans l'app)

## Pourquoi

`./scripts/verify` est le contrat de « fini » : chaque agent de code le lance plusieurs fois par
tâche. Relevé du 2026-11-30 (feuille de route 1.4, D4) : 2 min 26 s sur le Mac, dont 76 s de
création de jsdom (une fois par fichier du renderer). Lint, typecheck et tests passaient l'un
après l'autre, sans cache. Élément 12 de la sélection 1.4.

## Critères d'acceptation

- [x] Les mêmes vérifications : documentation, ESLint, Prettier, types des traductions, les deux
      typecheck, tous les tests.
- [x] Le même nombre de tests exécutés : 8 894 (8 888 passés, 6 sautés comme avant), 827 fichiers.
- [x] Aucun test désactivé, aucun code de l'app modifié (essais et agent factice seulement, suites
      du 2026-12-01 ci-dessous).
- [x] Aucune isolation perdue : chaque fichier du renderer garde son contexte, ses modules, son DOM
      et son `localStorage` (sonde ci-dessous).
- [x] Un échec reste lisible : sortie entière de chaque étape, son code de sortie et sa durée ;
      `verify` sort en 1 dès qu'une étape échoue (essayé avec une erreur ESLint, Prettier et
      TypeScript à la fois).
- [x] Durée nettement réduite (mesures ci-dessous).
- [ ] CI verte sur Linux, macOS et Windows : à constater au premier passage de `ci.yml` (rien n'est
      poussé par cette fiche ; le mode CI a été joué en local avec `CI=true`).

## Plan

1. `package.json` : `lint` découpé en `lint:eslint` et `lint:format`, chacun avec son cache
   (`--cache --cache-strategy content`, dans `node_modules/.cache/`, déjà ignoré par git).
2. `vitest.config.ts` : le projet `renderer` en `pool: 'vmThreads'`. D'abord avec un projet
   `renderer-forks` pour 4 fichiers qui remplaçaient `window` ou `document` ; retiré ensuite
   (suite 1 du journal), ces fichiers adaptés.
3. `scripts/verify` : ESLint, Prettier, les deux typecheck et les tests en parallèle, sorties
   gardées à part puis rendues dans l'ordre ; en CI, les tests après les vérifications statiques.
4. `AGENTS.md` : la ligne « Vérifier » dit ce qui tourne en parallèle et où sont les caches.

Pas de nouvelle dépendance.

## Ce qui a été mesuré

**Machine** : Mac, 15 cœurs, Node 26.13. **Elle n'était pas calme** : d'autres chantiers
tournaient, charge moyenne (1 min) de **38 à 121** pendant toutes les mesures (relevée au début et
à la fin de chaque passage). Les chiffres absolus sont donc bien plus hauts que les 2 min 26 s du
relevé D4 ; seuls les écarts entre « avant » et « après », mesurés en alternance pour subir la même
charge, ont un sens.

### `verify` complet, 3 passages alternés

« Avant » : les commandes exactes de l'ancien `verify` (1.4 @ 3c1b3c9b), ancien `vitest.config.ts`.
« Après » : le nouveau `verify`, caches d'ESLint et de Prettier chauds (cas courant : deuxième
`verify` d'une tâche). Les deux avec les `*.tsbuildinfo` déjà présents.

| Passage | Avant | Après | Charge début → fin (avant / après) |
|---|---|---|---|
| 1 | 495 s | 172 s | 77 → 113 / 113 → 39 |
| 2 | 406 s | 249 s | 39 → 60 / 60 → 60 |
| 3 | 352 s | 245 s | 60 → 57 / 57 → 55 |
| **Médiane** | **406 s** | **245 s** | gain ≈ 40 % |

Tous les passages exécutent 8 894 tests. Quelques passages, avant comme après, ont eu 1 ou 2
rouges dans le projet `node` (inchangé par cette fiche) : délais dépassés sous cette charge
(`log.test.ts`, `file-tree.test.ts`, et « relecture trop tardive » de
`roundtables-recette.test.ts`, minuté par nature) ; les mêmes essais tombaient déjà dans le relevé
de départ, et passent au passage suivant.

Dans le nouveau `verify`, les étapes statiques durent 3 à 10 s chacune et finissent bien avant les
tests : la durée totale est celle des tests, plus 2 à 4 s.

### Option par option

| Option | Avant | Après | Gardée ? |
|---|---|---|---|
| ESLint (`--cache`, cache chaud) | 98 s, 129 s (sans cache, puis 1er passage qui remplit le cache) | 0,8 à 6 s | oui |
| Prettier (`--cache`, cache chaud) | 86 s | 3 à 10 s | oui |
| Typecheck incrémental | déjà en place : `composite` écrit les `*.tsbuildinfo` (26 s à froid, 5 à 9 s ensuite) | — | rien à changer |
| Projet `renderer` en `vmThreads` (3 passages alternés, 2 627 tests) | forks : 115 s, 92 s, 78 s | 25 s, 41 s, 44 s | oui |
| `isolate: false` pour le renderer | — | — | **écartée** : modules, globales et DOM partagés entre fichiers (sonde) |
| Projet `node` (6 267 tests) en `threads` (3 passages alternés) | forks : 275 s, 255 s, 235 s | threads : 301 s, 179 s, 296 s | **écartée** : pas de gain net (le temps y est dans les vrais processus et le disque), et un risque de plus (modules natifs, `node-pty`, Windows) |
| Projet `node` en `vmThreads` (1 passage) | forks : 238 s | 336 s, 3 rouges (dont « Paramètre invalide : device », objets d'un autre contexte) | **écartée** |
| Étapes en parallèle | lint, puis typecheck, puis tests | tout en même temps | oui en local, caches chauds ; en CI et à caches froids, tests seuls après le statique, sortie en direct |

### Sonde d'isolation (`vmThreads`, un seul worker)

Trois fichiers jetables joués à la suite dans le même worker : chacun vérifie qu'il ne voit ni le
module, ni la globale, ni le `document.body`, ni le `localStorage`, ni le `window.api` que le
précédent a modifiés, puis les modifie. En `vmThreads` : 3 sur 3 verts. Témoin en
`isolate: false` : 2 sur 3 rouges (la sonde voit bien une fuite quand il y en a une). Fichiers
retirés après l'essai.

Seule exception, relevée par la revue indépendante : `process` (une variable d'environnement
écrite, des écouteurs `process.on`) est partagé entre les fichiers d'un même worker. Aucun essai du
renderer n'y touche ; ESLint l'interdit désormais dans `src/renderer/**` (`no-restricted-globals`,
et `globalThis.process`, `window.process` par `no-restricted-properties`).

**D'où vient le gain** (correction de la revue) : vitest crée toujours un `new JSDOM` par fichier
(`setupVM`). Ce qui n'est plus refait à chaque fichier, c'est le chargement du module jsdom et du
code des dépendances, une fois par worker au lieu d'un processus neuf par fichier. Le DOM, lui,
n'est jamais partagé.

### `window` et `document` dans le pool `vmThreads`

Dans un contexte VM, `window` et `document` ne se redéfinissent pas : `vi.stubGlobal('window', …)`
y lève « Cannot redefine property ». Quatre fichiers le faisaient (6 essais) ; d'abord joués à
part en `forks` (projet `renderer-forks`), ils ont été adaptés le jour même (journal, suite 1) :
`vi.stubGlobal('api', …)` pour remplacer `window.api` (rendu d'origine après l'essai, ce que
`Object.assign(window, …)` ne faisait pas), et `document.fonts` posé sur le `document` de l'essai.
Une seule configuration du renderer.

## Journal

- **2026-12-01** — Mesures de départ, puis les trois changements en trois commits, `verify` vert.
  - Écart au plan : aucun. Le cache de `tsc` n'avait rien à gagner (déjà incrémental).
  - (Remplacé le soir même, suite 3 : plus de `set -m`.) `set -m` dans `verify` hors Windows : sans groupe de processus à part, bash fait ignorer
    Ctrl-C aux commandes en arrière-plan d'un script, et vitest aurait survécu à l'arrêt.
  - Le cache d'ESLint tient compte de la configuration et des versions des greffons (leur
    `meta`) ; celui de Prettier, de ses options et de sa version. Pour repartir de zéro :
    `rm -rf node_modules/.cache/eslint node_modules/.cache/prettier`.
  - Avertissement de Vite sur `configLoader: 'native'` : une fois par projet vitest, il existait
    déjà (2 fois, 3 maintenant). Sans effet.
  - Reste : constater `ci.yml` vert sur les trois systèmes au premier passage ; remesurer sur une
    machine calme pour avoir des chiffres absolus comparables au relevé D4.
- **2026-12-01, suites demandées à la relecture.**
  1. **Projet `renderer-forks` retiré.** `appearance.test.ts` pose `document.fonts` sur le
     `document` (jsdom n'en a pas) et le retire après chaque essai ; `useComposerRoles.test.ts`,
     `roles/save-as-role.test.ts` et `ChildReportSaveRole.test.tsx` remplacent `window.api` par
     `vi.stubGlobal('api', …)`. Mêmes vérifications (les essais constatent que leur double est bien
     appelé), 8 894 essais, `verify` vert.
  2. **Trois essais instables sous charge, à la cause, sans allonger un délai.**
     - `log.test.ts`, « erreur en boucle » : 2 000 écritures synchrones dans le journal (une
       ligne de plus de 1 Ko par erreur, sa pile), 5 ms chacune sous charge (10 s mesurées pour
       2 000 `appendFileSync` seuls). 60 suffisent pour une dizaine de rotations ; l'essai vérifie
       en plus que la première erreur a quitté le journal courant et que la dernière y est.
     - `files/file-tree.test.ts`, deux essais de la borne d'un dossier : 2 500 fichiers et 2 300
       liens créés puis effacés (le crochet `afterEach` dépassait ses 10 s). La borne
       (`MAX_DIR_ENTRIES`, 2 000) est ramenée à 100 pour ce fichier par `vi.mock('@shared/files')` :
       même logique, 16 fois moins d'accès au disque.
     - `roundtables-recette.test.ts`, « relecture trop tardive » : course contre l'horloge. Le coût
       de l'échange d'avant s'écrivait 3 s après la réponse ; si les participants mettaient plus
       longtemps (agents lancés sur une machine chargée), la relecture finissait avant le départ
       de la synthèse, et le départ devenait connu. Désormais sans durée : l'échange de la mère
       reste ouvert (`--verrou-fin-de-tour`) jusqu'aux avis, la synthèse part dès sa fin, et le
       coût reste retenu par un nouveau verrou de l'agent factice, `--cout-bob-verrou <fichier>`
       (écritures dans l'ordre, `verrou-fin-de-tour.mts`, essai à part, `docs/mock-agent.md`),
       jusqu'à ce que le départ soit dit inconnu.
     - **Preuve, 20 passages de suite** des trois (fichiers `log` et `file-tree` entiers, 39
       essais ; l'essai du tour de table par son nom) : **20 sur 20** à charge 11 à 28, puis
       encore **20 sur 20** pendant qu'une suite `node` complète tournait en boucle à côté
       (charge 14 à 61).
     - Durée des essais concernés, même charge (≈ 35), avant → après : « erreur en boucle »
       3 530 → 137 ms ; « borne le nombre d'entrées » 2 270 → 169 ms ; « borne avant d'interroger
       le disque » 1 841 → 90 ms ; « liens : résolus après la borne » 1 530 → 148 ms. Le
       tour de table ne dépend plus d'aucune durée (seul reste le délai de 200 ms de l'app, qu'une
       machine chargée ne peut que faire expirer, ce que l'essai attend).
     - Honnêtement : sous cette charge-là (au plus 67), les **anciennes** versions ont aussi passé
       10 sur 10 ; les rouges du soir venaient de charges de 60 à 120. La preuve est donc la cause
       retirée (moins de disque, plus de course contre l'horloge), pas une reproduction du rouge.
- **2026-12-01 soir, correctifs de la revue indépendante** (verdict : fusionnable après correctifs ;
  les sept points traités).
  1. **Caches froids** : si le cache d'ESLint ou de Prettier manque, si un `*.tsbuildinfo` manque,
     ou si `eslint.config.mjs`, `.prettierrc`, `.prettierignore`, `package.json` ou
     `pnpm-lock.yaml` est plus récent que le cache, les tests partent après les vérifications
     statiques, comme en CI (« caches froids » est affiché). La revue avait vu 6 rouges minutés à
     froid avec tout en parallèle.
  2. **Sortie en direct** : une étape qui tourne seule (les tests en CI ou à froid) affiche sa
     sortie au fil de l'eau (`tee`, journal gardé aussi). Sur un signal, la fin (200 lignes) de
     chaque journal déjà écrit est affichée avant l'effacement.
  3. **Signaux sans `set -m`** : toutes les étapes restent dans le groupe de processus de
     `verify` ; un SIGKILL envoyé au groupe les emporte toutes. Sur SIGHUP, SIGINT ou SIGTERM :
     `kill -TERM 0` si `verify` mène son groupe (terminal, `timeout`), sinon SIGTERM à ses seuls
     descendants. **Écart à la consigne** (`trap - INT TERM; kill -TERM 0` tel quel) : en CI,
     `verify` partage le groupe du programme qui le lance (le runner de GitHub) ; `kill 0` l'aurait
     tué aussi. Et le piège ignore les signaux le temps de nettoyer, au lieu de les remettre par
     défaut, sans quoi `verify` mourrait avant d'afficher les journaux et d'effacer son dossier.
     Codes 129, 130, 143 ; plus de « Terminated: 15 » ; un « Killed: 9 » d'une étape tombe dans
     son journal, sous elle. Un dossier laissé par un `verify` tué net (SIGKILL, rien ne peut
     l'effacer) est balayé au passage suivant (PID dans le nom du dossier).
     - Essai : le vrai script, faux `pnpm` dont les étapes dorment (`sleep` enfant), sous
       `/bin/bash` 3.2 : INT au groupe (comme Ctrl-C), TERM au PID et au groupe, HUP, INT et TERM
       au PID quand `verify` ne mène pas son groupe (l'appelant survit), TERM pendant les tests en
       direct (CI et froid) : **0 processus restant, 0 dossier**, codes attendus, aucune ligne
       « Terminated » ou « Killed » parasite. SIGKILL au groupe : 0 processus restant, dossier
       balayé au passage suivant. Bash récent (Linux) : **pas joué** (absent de la machine).
  4. Les « Types des traductions » et la « Documentation » ont leur ligne ✗ et leur ligne au
     récapitulatif « Durées » (essayé : `i18n-types` en échec et fiche absente de l'index).
  5. ESLint : `process` interdit dans `src/renderer/**` (`no-restricted-globals`, et
     `globalThis.process`, `window.process`, `self.process`), message qui explique le partage en
     `vmThreads`. Essayé sur un fichier jetable : 3 erreurs ; le renderer actuel passe.
  6. Commentaire de `vitest.config.ts` et fiche corrigés : un DOM neuf par fichier ; seuls le module
     jsdom et le code des dépendances sont chargés une fois par worker.
  7. `log.test.ts` : `main.old.log` ne contient plus « n° 0 » non plus (au moins deux rotations).
  - **Fusion de `origin/1.4`** (Electron 45.5, vitest 5.1.2, SDK 2.12…) : conflit de l'index des
    fiches seulement, les deux côtés gardés ; `pnpm install`. `verify` vert : 832 fichiers,
    8 922 essais (8 916 passés, 6 sautés), 402 s à charge 8 → 53 (lockfile neuf, donc caches dits
    froids : tests après le statique). **Cache entièrement froid** (clone jetable, sans
    `node_modules/.cache` ni `*.tsbuildinfo`) : vert, mêmes 8 922 essais, 246 s à charge 51 → 33,
    aucun rouge.
  - Reste : CI verte sur les trois systèmes (rien n'est poussé) ; arrêt sur signal sous Windows
    (sous-shells seulement, comme avant) et sous bash 5 non joués.
- **2026-12-02, suites de la contre-revue** (code fusionnable, les deux écarts acceptés).
  - **Témoin des caches chauds** : ESLint et Prettier ne réécrivent pas leur cache quand rien n'a
    changé ; comparer les configurations à leur cache laissait le mode froid bloqué après un pull
    ou un changement de branche. Désormais, `node_modules/.cache/verify-static-ok` est touché après
    des étapes statiques toutes vertes ; froid si ce témoin manque, si un cache ou un
    `*.tsbuildinfo` manque, ou si `eslint.config.mjs`, `.prettierrc`, `.prettierignore`,
    `package.json`, `pnpm-lock.yaml` ou un `tsconfig*.json` est plus récent que lui. Essai
    `scripts/verify.test.ts` (vrai script, faux dépôt, faux `pnpm` ; hors Windows) : sans témoin,
    après un pull (cache d'ESLint plus vieux que la configuration), après un échec statique, sans
    `tsbuildinfo`, et la ligne ✗ des types des traductions. Joué contre la version d'avant : 3
    rouges sur 5.
  - **Limite connue** : pendant le nettoyage qui suit un premier Ctrl-C (arrêt des étapes, fin des
    journaux), un deuxième Ctrl-C est ignoré ; le nettoyage dure le temps que les étapes meurent
    (une à deux secondes d'ordinaire). SIGKILL reste possible, au prix du dossier de journaux, balayé
    au passage suivant.
  - **Incident de l'essai à froid du 2026-12-01** : la copie jetable avait ses entrées de
    `node_modules` liées à celles du worktree, `.bin` compris ; le `pnpm` de la copie a réécrit les
    12 lanceurs de `node_modules/.bin` du worktree vers la copie (00:02:48), effacée ensuite. Le
    `verify` vert du worktree (23:55 → 00:02) avait fini avant ; celui de la copie a tourné avec des
    lanceurs qui menaient, par les liens, aux mêmes paquets. Réparé par `pnpm install` (état de
    l'installation effacé pour forcer les liens). Leçon : une copie jetable a son propre
    `node_modules`, jamais un lien vers celui d'un worktree.
