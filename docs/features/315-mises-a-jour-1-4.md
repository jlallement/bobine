# 315 — Mises à jour du début de la 1.4 : Electron 45.5.0, mineures, SDK ACP 2.12

- **Statut** : en cours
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
- [ ] Lot B : SDK ACP 2.12.0, tout par `src/shared/acp-sdk.mts` (ADR-0038).
- [ ] Aucune chaîne envoyée pour une option booléenne (`session-controls.ts`).
- [ ] Sondes `pnpm bob-probe` et `pnpm opencode-probe --offline`, sans vrai modèle.
- [ ] Ligne « SDK ACP 2.12 » dans `docs/acp.md`.
- [ ] `./scripts/verify` vert ; suite e2e complète en local (`pnpm build && pnpm e2e
      --if-needed`) ; `pnpm package --dry-run`.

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

Mermaid 12.4.1 et lucide-react 1.85.0, publiées le jour même (2026-12-01), ne sont pas prises :
la feuille de route vise 12.4 et le délai de pnpm (ADR-0057, point 2) les écarterait.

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
