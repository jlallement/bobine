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
- [x] Aucun test désactivé, aucun fichier de test ni code de l'app modifié.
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
2. `vitest.config.ts` : le projet `renderer` en `pool: 'vmThreads'` ; les fichiers qui remplacent
   `window` ou `document` par `vi.stubGlobal` (impossible dans un contexte VM) dans un projet
   `renderer-forks`, détectés à chaque passage.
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
| Projet `renderer` en `vmThreads` (3 passages alternés, 2 627 tests) | forks : 115 s, 92 s, 78 s | 25 s, 41 s, 44 s | oui, sauf 4 fichiers (ci-dessous) |
| `isolate: false` pour le renderer | — | — | **écartée** : modules, globales et DOM partagés entre fichiers (sonde) |
| Projet `node` (6 267 tests) en `threads` (3 passages alternés) | forks : 275 s, 255 s, 235 s | threads : 301 s, 179 s, 296 s | **écartée** : pas de gain net (le temps y est dans les vrais processus et le disque), et un risque de plus (modules natifs, `node-pty`, Windows) |
| Projet `node` en `vmThreads` (1 passage) | forks : 238 s | 336 s, 3 rouges (dont « Paramètre invalide : device », objets d'un autre contexte) | **écartée** |
| Étapes en parallèle | lint, puis typecheck, puis tests | tout en même temps | oui en local ; en CI, tests seuls après le statique |

### Sonde d'isolation (`vmThreads`, un seul worker)

Trois fichiers jetables joués à la suite dans le même worker : chacun vérifie qu'il ne voit ni le
module, ni la globale, ni le `document.body`, ni le `localStorage`, ni le `window.api` que le
précédent a modifiés, puis les modifie. En `vmThreads` : 3 sur 3 verts. Témoin en
`isolate: false` : 2 sur 3 rouges (la sonde voit bien une fuite quand il y en a une). Fichiers
retirés après l'essai.

### Pourquoi 4 fichiers restent en `forks`

Dans un contexte VM, `window` et `document` ne se redéfinissent pas : `vi.stubGlobal('window', …)`
y lève « Cannot redefine property » (6 essais, toujours les mêmes, dans `appearance.test.ts`,
`useComposerRoles.test.ts`, `roles/save-as-role.test.ts`,
`components/thread/ChildReportSaveRole.test.tsx`). Plutôt que de toucher à ces essais, la
configuration les repère (`vi.stubGlobal` sur `window`, `document`, `location`, `top` ou `self`)
et les joue dans le projet `renderer-forks`, comme avant. Un futur essai du même genre y part tout
seul. Adapter ces 4 fichiers (`Object.defineProperty`, `vi.spyOn`) permettrait de retirer ce
projet : à décider à part, ce n'était pas dans le périmètre (scripts et configuration seulement).

## Journal

- **2026-12-01** — Mesures de départ, puis les trois changements en trois commits, `verify` vert.
  - Écart au plan : aucun. Le cache de `tsc` n'avait rien à gagner (déjà incrémental).
  - `set -m` dans `verify` hors Windows : sans groupe de processus à part, bash fait ignorer
    Ctrl-C aux commandes en arrière-plan d'un script, et vitest aurait survécu à l'arrêt.
  - Le cache d'ESLint tient compte de la configuration et des versions des greffons (leur
    `meta`) ; celui de Prettier, de ses options et de sa version. Pour repartir de zéro :
    `rm -rf node_modules/.cache/eslint node_modules/.cache/prettier`.
  - Avertissement de Vite sur `configLoader: 'native'` : une fois par projet vitest, il existait
    déjà (2 fois, 3 maintenant). Sans effet.
  - Reste : constater `ci.yml` vert sur les trois systèmes au premier passage ; remesurer sur une
    machine calme pour avoir des chiffres absolus comparables au relevé D4.
