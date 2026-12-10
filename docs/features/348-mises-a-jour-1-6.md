# 348 — Mises à jour de la 1.6 : dépendances, outillage, essai de TypeScript 7

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 315, 333, 288, ADR-0057, ADR-0074
- **Agents** : les deux (SDK ACP générique ; aucune différence propre à un agent)

## Pourquoi

Au démarrage de la 1.6 (branche `1.6` ouverte depuis la 1.5.0), tenir à jour tout ce que le projet
tire de l'extérieur : dépendances npm, Electron, actions GitHub, outils téléchargés par les
scripts, gestionnaire de paquets. Jérôme a accepté d'**essayer TypeScript 7**, gardé seulement si
`verify` et la suite e2e passent sans bricolage.

## Critères d'acceptation

- [x] Inventaire complet : `pnpm outdated`, actions GitHub, outils téléchargés par les scripts,
      dépendances Swift, versions de Node et de pnpm.
- [x] Mineures et correctifs montés, un commit par famille ; aucune nouvelle dépendance.
- [x] `@types/node` aligné sur le Node d'Electron 45 (Node 24.23.0) : pas de 26.
- [x] SDK ACP : changelog lu, confronté à « Compatibilité Bob » (`docs/acp.md`), scénario
      d'agent factice pour ce qu'un agent peut désormais envoyer (`acp-1-36`).
- [x] Electron : plancher de la fiche 288 respecté (45.2.3, même majeure), doc qui cite la
      version mise à jour.
- [x] Avis de licence régénérés (`pnpm build && pnpm third-party-notices`) à chaque famille livrée.
- [x] TypeScript 7 essayé dans un commit à part ; refusé, raison écrite ici et dans l'ADR-0094.
- [x] `./scripts/verify` vert ; suite e2e complète verte (voir Journal).

## Inventaire (2026-12-10)

| Élément | Avant | Après | Remarque |
|---|---|---|---|
| `electron` | 45.6.1 | **45.7.0** | publiée le 2026-12-09 ; reprises de correctifs ANGLE, Chromium, Dawn, ICU, Skia, V8, WebRTC ; Chromium 156.0.8078.129 et Node 24.23.0 inchangés ; 46 seulement en bêta |
| `@agentclientprotocol/sdk` | 2.12.1 | **2.13.2** | schéma ACP 1.35 → 1.36.1 ; la 2.14.0 (schéma 1.37) est sortie le jour même, laissée pour un lot suivant |
| `koffi` | 3.4.0 | **3.5.0** | app Windows seulement (objets de tâche, ADR-0050) |
| `@radix-ui/react-dialog` | 1.3.2 | **1.3.4** | interface, version exacte gardée |
| `@radix-ui/react-dropdown-menu`, `-popover`, `-tooltip` | 2.2.2, 1.3.2, 1.4.2 | **2.2.4, 1.3.4, 1.4.4** | interface |
| `lucide-react` | 1.88.0 | **1.89.0** | interface |
| `vite` (et `rolldown`) | 8.4.1 (1.3.4) | **8.4.2** (1.4.0) | construction ; `rolldown` est dans l'inventaire des avis |
| `typescript-eslint` | 8.74.0 | **8.75.0** | outillage |
| `pnpm` (`packageManager`) | 12.11.2 | **12.28.0** | CI : lu par `pnpm/action-setup` |
| `typescript` | 6.0.3 | **6.0.3** | TypeScript 7.0.2 essayé, refusé (ADR-0094) ; 6.0.3 est le dernier correctif de la 6.0 |
| `@types/node` | 24.19.4 | **24.19.4** | 24.19.5 publiée le jour même : refusée par le délai de pnpm (`minimumReleaseAge`), pas d'exception ajoutée ; la 26 attend un Electron sur Node 26 |
| Actions GitHub (`checkout` 7.0.1, `setup-node` 7.2.0, `upload-artifact` 7.0.2, `download-artifact` 8.0.2, `setup-python` 7.1.0, `attest-build-provenance` 4.2.2, `pnpm/action-setup` 6.1.1) | — | inchangées | toutes à la dernière version, épinglées par empreinte |
| Node (CI, `.nvmrc`, `engines`) | 24 | 24 | Node d'Electron 45 |
| `node-gyp` (compilation de node-pty sous Linux : `ci.yml`, `e2e.yml`, `release.yml`, `scripts/package`, Docker) | `@12` | `@12` | la 13.2.0 est une majeure, essayable seulement sur un Linux de la CI : lot à part |
| `corepack` (image Docker des e2e Linux) | 0.36.0 | 0.36.0 | 0.37.0 disponible ; Docker non lancé ici, image non reconstruite : laissé |
| Image Ubuntu 24.04 (Docker) | empreinte fixée | inchangée | reconstruction non essayée (Docker) |
| OpenCode (sonde de la CI) | — | — | `scripts/ci/fetch-opencode.sh` prend la dernière version publiée, rien d'épinglé |
| Swift (`native/sim-helper`) | — | — | aucune dépendance distante (code d'idb repris dans le dépôt) |
| Autres dépendances npm | — | — | à jour selon `pnpm outdated` (electron-builder 26.18.1 = `v26`, la 27 en alpha) |

`pnpm audit` : 4 alertes, les mêmes qu'à la fiche 333, toutes dans electron-builder (outillage) :
`cross-spawn` 7.0.6 (épinglé exprès pour `makensis` sous Windows) et `glob` 7 ; attendent
electron-builder 27.

## Plan

Un commit par famille, vérifications ciblées entre chaque, `./scripts/verify` et suite e2e
complète à la fin :

1. Electron 45.7.0, doc (`docs/installation.md`, `scripts/electron-local`), avis.
2. SDK ACP 2.13.2, `docs/acp.md`, scénario `acp-1-36`, essai de l'hôte, avis.
3. koffi 3.5.0.
4. Radix et lucide-react (interface), avis.
5. vite et typescript-eslint (outillage), avis (`rolldown`).
6. pnpm 12.28.0.
7. TypeScript 7 : essai, puis ADR.

## Journal

### 2026-12-10

- **Electron 45.7.0** : `ELECTRON_RUN_AS_NODE` donne 45.7.0, Chromium 156.0.8078.129, Node
  24.23.0. Plancher inchangé (`electron-floor.mts status 45.2.3 45.7.0` → `floor`) ; exemples
  d'archive de `docs/installation.md` et `scripts/electron-local` passés à 45.7.0. Pas de ligne
  au CHANGELOG (rien de visible, comme au lot C de la fiche 315).
- **SDK ACP 2.13.2** (2.13.0 : schéma 1.36.1 ; 2.13.1 : analyse plus rapide des
  `session/update`, `initialize` répété en v2 ; 2.13.2 : `data` d'une erreur gardée, v2). Schéma
  comparé à celui de la 2.12.1 : en stable, `auth/status` et la notification
  `auth/status_update` (capacité `auth.status` de l'agent) et la catégorie de réglage `speed` ;
  en instable, `quota/status`. L'app n'en demande aucun ; une `auth/status_update` reçue est
  ignorée (pas de gestionnaire, le SDK ne répond rien à une notification), un réglage `speed`
  s'affiche sous le nom de l'agent (`control-name.ts`, catégorie non nommée). Nouvelle étape
  `auth-status` de l'agent factice, scénario `acp-1-36`, essai
  `src/main/agent/agent-host-acp-1-36.test.ts` (tour fini, aucun avis, réglage proposé).
  `docs/acp.md` (« Compatibilité Bob ») et `docs/mock-agent.md` à jour. `pnpm opencode-probe
  --offline` (OpenCode 2.4.5 local, sans modèle) : vert, réponses identiques. `pnpm bob-probe` (Bob 2.1.0, 0 bobcoin, HOME jetable, ajoutée le
  2026-12-10 à la demande du tech lead) : contrat **12/12**, réponses identiques à la référence
  2.1.0 du 2026-11-14.
- **koffi 3.5.0** : `TypeError` au lieu d'un arrêt pour un entier mal typé, optimisations,
  correctifs ARM32, RISC-V, Power ; refuse une fonction variadique sans paramètre nommé (l'app
  n'en déclare aucune, `job-api-koffi.ts`). Hors des apps Mac et Linux ; non essayé sous Windows
  ici (CI Windows de `ci.yml`).
- **Radix, lucide-react** : renderer vérifié (`tsc`, 3159 essais du projet `renderer`).
- **vite 8.4.2, typescript-eslint 8.75.0** : lint et build verts ; `rolldown` 1.4.0 entre dans
  l'inventaire des avis. `@types/node` 24.19.5 essayée puis retirée : pnpm 12 a voulu ajouter
  d'office une exception `minimumReleaseAgeExclude` dans `pnpm-workspace.yaml` (publiée 8 h plus
  tôt) ; pas d'exception pour un correctif de types (ADR-0057, point 2).
- **pnpm 12.28.0** : verrou réécrit pour les binaires `@pnpm/exe.*` seulement.
- **TypeScript 7.0.2** (commit d'essai non gardé) : `pnpm typecheck` vert **sans aucune
  modification** (8 s contre 30 s en 6.0.3), mais `typescript-eslint` 8.75.0 refuse de se charger
  (« typescript-eslint does not support TS 7.0 », pair `typescript >=4.8.4 <6.1.0`, aussi en
  `canary`) et renvoie au montage côte à côte (TypeScript 6 pour ESLint, 7 sous alias pour
  `tsc`). C'est la contorsion que la consigne exclut : **refusé**, reste en 6.0.3. ADR-0094.
- **Vérifications** : `./scripts/verify` vert (931 fichiers, 10 598 essais, 8 sautés ; 117 s).
  Un premier passage, sous une charge de 16 (autres sessions), avait dépassé deux délais de 20 s
  dans `conformance-bob.test.ts` ; le fichier seul passe 14/14, le second passage entier est vert.
  `pnpm build && pnpm e2e --jobs 2` (sous le verrou partagé) : **150/150** en 21 min 36 s, clair
  et sombre selon le catalogue, aucun processus restant. Suites sur GitHub (`e2e.yml`) : au tech
  lead, au moment de pousser.
- **Reste à faire** (hors de ce lot) : SDK ACP 2.14.0 (schéma 1.37) ; `node-gyp` 13 sur la CI
  Linux ; `corepack` 0.37.0 avec une reconstruction de l'image Docker ; nommer la catégorie
  `speed` dans l'interface (« Vitesse ») si un agent l'envoie un jour ; TypeScript 7 quand
  typescript-eslint le prend.
