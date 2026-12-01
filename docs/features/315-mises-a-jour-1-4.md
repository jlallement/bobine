# 315 — Mises à jour du début de la 1.4 : Electron 45.5.0, mineures, SDK ACP 2.12

- **Statut** : fait, en relecture (sonde de Bob et e2e GitHub restantes)
- **Dépend de** : 278 (lot précédent), 217 (avis de licence), 288 (plancher d'Electron),
  ADR-0057 (politique de montée de version), ADR-0070 (SDK ACP sous sondes), ADR-0074 (plancher),
  ADR-0038 (entrée unique du SDK ACP)
- **Agents** : les deux (aucun code propre à un agent)

## Pourquoi

Décidé par l'utilisateur le 2026-11-30 pour l'ouverture de la 1.4 (feuille de route 1.4, § 1 et
« Décisions du 30 novembre », branche `1.4-preparation`) : lots A (mineures, dont Electron
45.5.0 et ses correctifs de sécurité de Chromium) et B (SDK ACP 2.12, schéma 1.35). Electron 46
et TypeScript 7 sont exclus de la 1.4.

## Critères d'acceptation

- [x] Lot A : Electron 45.5.0, Vite 8.4, Vitest et `@vitest/coverage-v8` 5.1.2, ESLint 10.16,
      typescript-eslint 8.74, i18next 27.2.10, Mermaid 12.4, lucide-react, `@types/react`.
- [x] Avis de licence régénérés (`pnpm build && pnpm third-party-notices`, `--check` vert).
- [x] Plancher inchangé : `scripts/electron-floor.json` reste à 45.2.3 (ADR-0074, fiche 288).
- [x] Textes qui citaient 45.4.1 comme version du projet mis à jour.
- [x] Lot B : SDK ACP 2.12.0, tout par `src/shared/acp-sdk.mts` (ADR-0038).
- [x] Aucune chaîne envoyée pour une option booléenne (`session-controls.ts`) : essai contre
      l'agent factice (`initial-controls.test.ts`).
- [x] `pnpm opencode-probe --offline`, sans modèle : contrat 12/12.
- [ ] `pnpm bob-probe` : non lancée (vrai Bob, lecture de `~/.bob`), à lancer par Jérôme.
- [x] Ligne « SDK ACP 2.12 » dans `docs/acp.md`.
- [x] `./scripts/verify` vert ; suite e2e complète en local (`pnpm build && pnpm e2e
      --if-needed`) : 254/254 ; `pnpm package --dry-run` OK.
- [ ] Suites e2e sur GitHub (`e2e.yml`, macOS + Linux) : au tech lead.

## Plan

Un commit par lot. Aucune nouvelle dépendance ; seulement les montées listées (pas `ignore`
7.0.17, pas `@types/node` 26, pas TypeScript 7, pas Electron 46).

## Versions

| Paquet | Avant | Après | Publiée | Livré |
|---|---|---|---|---|
| `electron` | 45.4.1 | **45.5.0** (Chromium 156.0.8078.109, Node 24.22.3) | 2026-11-24 | app |
| `vite` | 8.3.8 | **8.4.0** (tire rolldown 1.2.19 → 1.3.4) | 2026-11-26 | construction |
| `vitest`, `@vitest/coverage-v8` | 5.1.1 | **5.1.2** | 2026-11-25 | non (outillage) |
| `eslint` | 10.15.0 | **10.16.0** | 2026-11-27 | non (outillage) |
| `typescript-eslint` | 8.73.0 | **8.74.0** | 2026-11-23 | non (outillage) |
| `i18next` | 27.2.4 | **27.2.10** | 2026-11-27 | main, interface |
| `mermaid` | 12.3.0 | **12.4.0** | 2026-11-27 | interface |
| `lucide-react` | 1.77.0 | **1.84.0** | 2026-11-29 | interface |
| `@types/react` | 19.3.0 | **19.3.3** | 2026-11-25 | non (types) |
| `@agentclientprotocol/sdk` (lot B) | 2.9.1 | **2.12.0** (schéma 1.35) | 2026-11-24 | main |

**Dépendances transitives** (lockfile, toutes d'outillage, rien de livré de plus) :

- **Nouvelle** : `napi-windows-process-start-time@0.1.0` (MIT), dépendance **facultative** de
  Vite 8.4, binaire natif précompilé pour Windows seulement (`os: [win32]`, x64 et arm64), sans
  script d'installation : rien à ajouter à `allowBuilds`. Non installée sur macOS et Linux.
- **Montées** : `postcss` 8.5.32 → 8.5.34 (Vite) ; `source-map-js` 1.3.0 ajoutée à côté de la
  1.2.2 (gardée) ; `rolldown` 1.2.19 → 1.3.4 et `@oxc-project/types` 0.156.0 → 0.160.0 ;
  `ast-v8-to-istanbul` 1.0.7 → 1.0.8 (couverture).
- **Retirées** : la chaîne WebAssembly de rolldown 1.2.19 (`@emnapi/core` et `@emnapi/runtime`
  2.0.0-beta.2, `@emnapi/wasi-threads` 2.2.0, `@napi-rs/wasm-runtime` 1.2.6,
  `@tybys/wasm-util` 0.10.4), plus une entrée orpheline `ignore@7.0.14`.

Mermaid 12.4.1 et lucide-react 1.85.0, publiées le jour même (2026-12-01), ne sont pas prises :
la feuille de route vise 12.4 et le délai de pnpm (ADR-0057, point 2) les écarterait.

## SDK ACP 2.9.1 → 2.12.0 (schéma 1.34 → 1.35)

Notes de la feuille de route relues ; `dist/` des deux versions comparés (types et validateurs
zod) :

- **Types v1** (entrée instable, celle de l'app) : un seul ajout, `sessionId` et `toolCallId`
  facultatifs sur la requête instable `mcp/message` (MCP sur ACP, 2.10). Non utilisé. `tsc` passe
  sans changement de code.
- **Validation** (`core/schema-deserialize.js`, `untaggedFallback`) : côté agent, un
  `session/set_config_option` `{ type: "boolean", value: "on" }` est refusé (`-32602`) au lieu
  d'être lu comme l'identifiant `"on"` ; un serveur MCP dont le `type` n'est ni absent ni `"stdio"`
  n'est plus pris pour un serveur stdio. L'app envoie `type: "boolean"` seulement avec un booléen
  (`sendControl`, `initial-controls.ts`) et refuse avant l'envoi une chaîne pour un réglage
  booléen (`isValidValue`, `session-controls.ts`, déjà essayé) ; son seul serveur MCP est `http`
  (`src/main/mcp/tools.ts`).
- 2.11 (décision d'admission), 2.12 (annulation du résolveur d'attribution), MCP sur ACP : API du
  SDK que l'app n'appelle pas. Schéma v2 (`2.0.0-beta.4`) : non utilisé.

## Journal

- 2026-12-01 : lot A. `pnpm add` des versions ci-dessus ; avis de licence régénérés (183
  paquets, Electron 45.5.0 ; inventaire reformaté par Prettier, comme à la fiche 278). Les
  messages de `check-electron`, `pnpm package` et `electron-local` lisent la version de
  `package.json` : rien à changer ; l'exemple d'archive de `scripts/electron-local` et de
  `docs/installation.md` passe à 45.5.0. Les relevés datés (« relevé sur Electron 45.4.1 » dans
  les essais du navigateur, recettes, audits, ADR) restent tels quels : ce sont des faits passés.
  Premier `verify` du worktree neuf : `pilote.test.mjs` en échec, binaire d'Electron téléchargé
  au premier `require` par plusieurs fichiers d'essai à la fois (« File exists », déjà vu à la
  fiche 278) ; binaire réinstallé (`node install.js`), `ELECTRON_RUN_AS_NODE` donne 45.5.0,
  Chromium 156.0.8078.109, Node 24.22.3. Ensuite : essais 827/827 fichiers verts, lint, typecheck
  verts. Le correctif du correcteur d'orthographe de 45.5.0 vise `webFrame.setSpellCheckProvider`,
  que Bobine n'utilise pas : une seule ligne de CHANGELOG (sécurité).
- 2026-12-01 : lot B. SDK 2.12.0 par `src/shared/acp-sdk.mts`, inchangé. `sendControl` prend
  `Pick<ClientConnection, 'agent'>` (seul champ lu) pour être essayé directement contre l'agent
  factice : `initial-controls.test.ts` envoie un booléen et une valeur de liste (acceptés), puis
  `{ type: "boolean", value: "on" }` à la main, refusé par le schéma 1.35 avant le gestionnaire
  de l'agent factice (`data.type` : « reserved by another variant »). Avis de licence régénérés
  (version du SDK). `pnpm opencode-probe --offline` (OpenCode 2.3.0 local, `HOME` jetable, sans
  modèle) : contrat 12/12, « rien de nouveau » ; sortie 1 attendue, seul écart
  `session/new.commands` (`automation` de la référence 2.4.1, absente de la 2.3.0), comme à la
  fiche 278. **`pnpm bob-probe` non lancée** : elle lance le vrai Bob et lit `~/.bob`
  (colonnes de `bob.db`, `licenseConsent`), hors du cadre de ce lot ; à lancer par Jérôme
  (ADR-0070).
- 2026-12-01 : `./scripts/verify` vert (828 fichiers d'essai). Suite e2e complète en local, sous
  le verrou partagé `~/Dev/bobine-oss-wt/.e2e-lock` : `pnpm build && pnpm e2e --if-needed`,
  **254/254 verts** en 14 min 22 s (5 tâches, deux thèmes où le catalogue le demande), aucun
  processus restant ; captures Mermaid regardées (`m0-mermaid-*`, rendu inchangé avec 12.4).
  `pnpm package --dry-run` : configuration et droits lus, signature à blanc OK. Vite 8.4 affiche
  un avis (`configLoader: 'native'` à venir, `vitest.config.ts` chargé en CommonJS) : sans effet
  aujourd'hui, à traiter le jour où Vite en fait le défaut.
- Reste : `pnpm bob-probe` (Jérôme), suites e2e touchées sur GitHub (macOS + Linux).
