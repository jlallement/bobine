# 333 — Socle 1.5 : montées techniques

- **Statut** : en cours
- **Dépend de** : 273 (montées de la 1.1), 233 (override de minimatch), 217 (avis de licence),
  218 (Dependabot), 288 (plancher d'Electron) ; ADR-0057
- **Agents** : les deux (aucun code propre à un agent)

## Pourquoi

La 1.4.0 vient de sortir. Avant d'ouvrir les chantiers de la 1.5, on remet les dépendances et
l'outillage à jour, sans changement majeur risqué. Décision du propriétaire (2026-12-07) :
**Electron reste en 45** (dernière 45.x seulement, pour ses correctifs de sécurité). Les PR
Dependabot n° 31 (actions mineures), 32 (`actions/setup-python` 7.1.0) et 33 (mineures npm) sont
reprises ici ; le propriétaire les fermera après la fusion du lot.

## Critères d'acceptation

- [ ] Inventaire fait (`pnpm outdated`, `pnpm audit`, notes de version) et consigné ci-dessous.
- [ ] Electron sur la dernière 45.x ; `@agentclientprotocol/sdk` sur la dernière version.
- [ ] Contenu des PR Dependabot 31, 32 et 33 repris (actions épinglées par empreinte de commit,
      étiquette de version en commentaire, comme l'existant).
- [ ] Alertes de `pnpm audit` traitées quand un correctif tient dans la plage, sinon expliquées.
- [ ] TypeScript 7 seulement si typescript-eslint le prend officiellement en charge.
- [ ] Un commit par famille, `./scripts/verify` à 0 entre chaque ; avis de licence régénérés si une
      dépendance livrée change.
- [ ] `pnpm opencode-probe --offline` à 0 ; `pnpm bob-probe` lancé s'il ne coûte rien.
- [ ] `pnpm build && pnpm e2e` (suite complète, clair et sombre) à 0 ; `pnpm package --dry-run`
      si Electron ou electron-builder bouge.

## Inventaire (2026-12-07)

`pnpm outdated` (dépendances directes) : seules deux sont en retard sur leur `latest`.

| Paquet | Installé | Dernière | Décision |
|---|---|---|---|
| `electron` | 45.6.1 | 45.6.1 (`latest` et `45-x-y`) | déjà la dernière 45.x : rien à monter |
| `@agentclientprotocol/sdk` | 2.12.1 | 2.12.1 | à jour |
| `electron-builder` | 26.18.1 | 26.18.1 (`v26`) | à jour ; 27 seulement en `next` (alpha) |
| `vite` / `vitest` / `@vitest/coverage-v8` | 8.4.1 / 5.1.2 / 5.1.2 | idem | à jour |
| `eslint` / `typescript-eslint` | 10.16.0 / 8.74.0 | idem | à jour |
| `react` / `react-dom` | 19.3.1 | idem | à jour |
| `electron-vite` | 6.0.0 | 6.0.0 | à jour |
| `@types/node` | 24.19.2 | 24.19.4 (ligne 24) ; 26.6.11 (`latest`) | **24.19.4** (PR 33) ; pas la 26 : types de Node 24, celui d'Electron 45 et de `.nvmrc` |
| `typescript` | 6.0.3 | 7.0.2 | **reste en 6.0** : typescript-eslint 8.74.0 (et son canal `canary`) exige `typescript >=4.8.4 <6.1.0` ; TS 7 n'est accepté qu'en aperçu, sous le nom `@typescript/native`, pas comme `typescript` |

Pas de Playwright dans le projet (les e2e pilotent Electron sans lui).

`pnpm audit` : 7 alertes.

| Paquet | Version | Alerte | Chemin | Décision |
|---|---|---|---|---|
| `dompurify` | 3.4.17 | GHSA-hrxw-jjj6-2g2j (haute), GHSA-qm7q-q8h9-jg8q (modérée) | `mermaid` (**livré** dans le renderer) | **3.5.1**, dans la plage `^3.4.17` de mermaid 12.4.1 |
| `minimatch` | 11.0.8 | GHSA-3924-r96c-gp9w (basse) | eslint, override de la fiche 233 | **11.0.10** (override et résolution), outillage seulement |
| `cross-spawn` | 7.0.6 | GHSA-ghv9-86vm-4v8m (critique), GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f | `builder-util` (electron-builder) | **laissé** : épinglé exprès (`pnpm-workspace.yaml`) depuis la release v1.4.0-rc.1, la 7.1 casse l'appel de `makensis` sous Windows ; outillage de construction seulement, arguments écrits par electron-builder, pas par un tiers ; à revoir avec electron-builder 27 ou un essai Windows |
| `glob` | 7.2.3 | GHSA-c6wh-w8c3-cv3g (modérée) | electron-builder (`@electron/asar`, `electron-winstaller`) | **laissé** : outillage, pas de correctif dans la ligne 7 ; attend electron-builder 27 (comme les paquets dépréciés, fiche 273) |

Actions GitHub (PR 31 et 32) : `actions/setup-node` 7.1.0 → 7.2.0 (correctifs, pas de rupture) ;
`actions/setup-python` 6.3.0 → 7.1.0 (majeure : ESM, entrée `pip-install` retirée, que nos
workflows n'utilisent pas). Empreintes vérifiées contre les tags (`gh api …/git/ref/tags/…`).

Essai écarté : `pnpm update` sans argument (rafraîchir toutes les transitives dans leurs plages)
change 227 paquets du verrou, retire `esbuild` et tire `@emnapi/*` 2.0.0-beta.2 : trop large pour
le gain, abandonné au profit de montées ciblées.

## Plan

Un commit par famille, `./scripts/verify` entre chaque :

1. **CI** : `actions/setup-node` 7.2.0 (PR 31), `actions/setup-python` 7.1.0 (PR 32).
2. **Types de Node** : `@types/node` 24.19.4 (PR 33).
3. **dompurify** 3.5.1 (livré, via mermaid) ; `pnpm build && pnpm third-party-notices`.
4. **minimatch** 11.0.10 (outillage) : override de `pnpm-workspace.yaml` et résolution d'eslint.
5. Sondes (`opencode-probe --offline`), build, suite e2e complète. Pas de `package --dry-run` :
   ni Electron ni electron-builder ne bougent.

Aucune nouvelle dépendance.

## Journal

- 2026-12-07 — fiche ouverte, inventaire fait (branche `1.5-socle`, depuis `origin/1.5`).

## Hors lot (non fait, à décider)

- **TypeScript 7** : attend typescript-eslint (prise en charge officielle de `typescript` 7).
- **`@types/node` 26** : seulement avec un Node 26 (Electron d'une autre majeure).
- **Electron 46** : décision du propriétaire, reste en 45.
- **electron-builder 27** : seulement en alpha ; c'est lui qui retirera `cross-spawn` 7.0.6 et
  `glob` 7 de l'outillage.
