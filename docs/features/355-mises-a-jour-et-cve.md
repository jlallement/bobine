# 355 — Mises à jour mineures et alertes de l'outillage (1.6)

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 348, 333, 315, ADR-0057, ADR-0094
- **Agents** : les deux (SDK ACP générique ; aucune différence propre à un agent)

## Pourquoi

Après la 1.6.0-beta.1 : traiter les alertes de `pnpm audit` et de Dependabot (outillage seulement,
`pnpm audit --prod` est vide), et monter les mineures publiées depuis la fiche 348.

## Critères d'acceptation

- [x] Alertes examinées une à une : corrigée, ou risque accepté par écrit.
- [x] SDK ACP 2.14.0 : changelog et schéma lus, `docs/acp.md` à jour, essai contre l'agent factice.
- [x] Mineures montées, un commit par famille ; aucune nouvelle dépendance ; TypeScript,
      `@types/node` et Electron inchangés (ADR-0094 ; Electron 45.7.0 est la dernière stable).
- [x] Avis de licence régénérés quand une dépendance livrée bouge.
- [x] `./scripts/verify` vert, e2e touchées vertes (voir Journal), CI poussée.

## Inventaire (2026-12-12)

| Élément | Avant | Après | Remarque |
|---|---|---|---|
| `@agentclientprotocol/sdk` | 2.13.2 | **2.14.0** | schéma ACP 1.36.1 → 1.37.0 ; la 2.15.0, sortie le 2026-12-11, est laissée au lot suivant |
| `lucide-react` | 1.89.0 | **1.90.0** | interface |
| `i18next` | 27.2.11 | **27.2.12** | main, interface ; correctifs de formats et de chargement, sans effet sur nos clés |
| `jsdom` | 31.0.1 | **31.2.0** | essais seulement |
| `pnpm` (`packageManager`) | 12.28.0 | **12.29.0** | verrou : binaires `@pnpm/exe.*` seulement |
| `node-gyp` (node-pty sous Linux : `ci.yml`, `e2e.yml`, `release.yml`, `scripts/package`, Docker) | `@12` | **`@13`** | seule rupture : Node `^22.22.2 \|\| ^24.15.0 \|\| >=26` ; la CI et l'image prennent le dernier Node 24 |
| `corepack` (image Docker des e2e Linux) | 0.36.0 | 0.36.0 | **laissé** : Docker non lancé sur ce Mac, image non reconstructible ici ; à monter avec une reconstruction (`pnpm e2e:linux --reset`) |
| `esbuild` 0.28.2 (pair facultatif de Vite) | dans le verrou | **retiré** | pnpm 12.28 l'élague à la première résolution : rien ne le demande (Vite 8 passe par Rolldown et Oxc) ; build, essais et e2e verts sans lui |

## Alertes (`pnpm audit`, Dependabot)

`pnpm audit --prod` : aucune. `pnpm audit` : 4, toutes dans electron-builder 26.18.1 (outillage
de construction, rien de livré).

| Paquet | Version | Alertes | Décision |
|---|---|---|---|
| `cross-spawn` | 7.0.6 (pour `builder-util` seulement ; les autres prennent la 7.1.2) | GHSA-ghv9-86vm-4v8m (critique), GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f (hautes), corrigées en 7.1.1 | **Gardée, risque accepté** (décision du tech lead, 2026-12-12). La 7.0.6 ne vient pas d'une résolution du verrou mais de l'override voulu `'builder-util>cross-spawn': 7.0.6` de `pnpm-workspace.yaml` (alertes nommées en commentaire) : la 7.1 change l'échappement des arguments d'un `.cmd` sous Windows et a cassé l'appel de `makensis` par electron-builder à la release v1.4.0-rc.1 (2026-12-06, la 7.1.2 déjà publiée). Les trois failles visent des arguments contrôlés par un attaquant, passés à un `.cmd` sous Windows ; ici, c'est electron-builder qui écrit les arguments, sur nos runners de CI, et rien de `cross-spawn` n'est livré dans l'app. L'override se lève quand `builder-util` échappera correctement avec la 7.1, ou quand une release de préversion l'aura prouvé |
| `glob` | 7.2.3 | GHSA-c6wh-w8c3-cv3g (modérée), corrigée en 14.0.6 | **Risque accepté**, pas d'override d'une majeure (7 → 14). Tiré par `@electron/asar` (`^7`) et `electron-winstaller` : outillage de construction seulement. L'alerte demande un motif `ignore` absolu et un `root`/`cwd` avec des accolades : nos chemins de construction n'en ont pas. Attend electron-builder 27 |

## Plan

1. SDK ACP 2.14.0, `docs/acp.md`, option `--titre-modifiable` de l'agent factice, essai, avis.
2. lucide-react et i18next (livrées), avis.
3. jsdom.
4. pnpm 12.29.0.
5. node-gyp 13 (corepack laissé).
6. Fiche, `./scripts/verify`, build, e2e `--changed`, poussée de la branche, `ci.yml`.

## Journal

### 2026-12-12

- **SDK ACP 2.14.0** (schéma 1.37.0) : en stable, `session/set_title` (demande du client,
  capacité `sessionCapabilities.title`, réponse avec le titre gardé, `-32002` pour une session
  inconnue) ; en instable, code `-32004` pour le MCP par ACP. Typecheck vert sans changement :
  l'app n'envoie pas `session/set_title` (le titre d'une conversation reste le sien). Agent
  factice : `--titre-modifiable` (capacité, titre gardé en mémoire et sur disque, relu par
  `session/list`) ; essai `src/main/agent/agent-host-acp-1-37.test.ts` (contrat, refus sans la
  capacité, hôte de l'app servi comme avant). `docs/acp.md` et `docs/mock-agent.md` à jour.
  `pnpm opencode-probe --offline` (OpenCode 2.4.5) et `pnpm bob-probe` (Bob 2.1.0, 0 bobcoin) :
  verts, réponses identiques.
- **lucide-react, i18next, jsdom** : renderer vert (3177 essais), avis régénérés.
- **node-gyp 13** : notes de 13.0 à 13.2 lues (moteur Node, `tar` 8.0.2, correctifs Windows et de
  cache). Pas d'essai local possible (la compilation de node-pty ne sert que sous Linux) : preuve
  attendue de `ci.yml` (Linux) sur la branche.
- **CHANGELOG** : rien (aucune différence visible).
- **Vérifications** : `./scripts/verify` vert (10 676 essais, 8 sautés, 140 s). `pnpm build`
  puis `pnpm e2e --changed --base origin/1.6` sous le verrou partagé : **152/152** en 9 min 09 s
  (`package.json` touché : toute la suite est retenue). Trois processus Electron restants au
  relevé, vieux d'un jour, appartiennent au dossier `351-objectif-agent` : pas à ce lot.
- **Reste à faire** : SDK ACP 2.15.0 ; corepack 0.37.0 avec une reconstruction de l'image
  Docker ; envoyer un titre renommé à l'agent par `session/set_title` (fonction à part, si
  utile) ; lever l'override de `cross-spawn` aux conditions ci-dessus.
