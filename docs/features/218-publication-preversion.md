# 218 — Publier une préversion (1.0.0-beta.1) depuis un dépôt public

- **Statut** : fait (sauf l'essai réel du workflow Release, au premier tag)
- **Dépend de** : 059, 105, 111, 145
- **Agents** : aucun (générique)

## Pourquoi

La prochaine version sera la **1.0.0-beta.1**, une bêta publique, et le dépôt devient public.
L'audit d'ouverture a relevé que le chemin de publication refusait un numéro de préversion
(`verify` cassé par le titre `## 1.0.0-beta.1 — date`, Release marquée « Latest », Info.plist au
format non Apple, comparaison de versions qui ignore le suffixe), et que les workflows n'étaient
pas prêts pour un dépôt public (jeton en écriture pour tout le job, actions non épinglées, entrée
interpolée dans un `run:`, base gitleaks périmée).

## Critères d'acceptation

- [x] Réglages › Nouveautés et ses tests acceptent un titre `## 1.0.0-beta.1 — date` (et `-rc.2`) ;
      `verify` passe avec un tel titre en tête des deux changelogs.
- [x] Un tag `vX.Y.Z-suffixe` crée une Release **préversion**, jamais « Latest » ; un tag
      `vX.Y.Z` reste une Release normale.
- [x] App macOS d'une préversion : `CFBundleShortVersionString` = `1.0.0` (trois entiers),
      `CFBundleVersion` et `app.getVersion()` = `1.0.0-beta.1`.
- [x] Ordre semver des versions de l'app : `1.0.0-beta.1 < 1.0.0-beta.2 < 1.0.0` (marque du
      profil), testé.
- [x] `release.yml` : jeton en lecture partout sauf le job `publish` ; `persist-credentials:
      false` ; une Release ne part que d'un commit de `main`.
- [x] Actions tierces épinglées par SHA complet (commentaire `# vX.Y.Z`) dans tous les workflows ;
      `.github/dependabot.yml` (npm, github-actions ; hebdomadaire, groupé).
- [x] `e2e.yml` : `inputs.suites` passe par `env:`, validé.
- [x] `gitleaks` sur tout l'historique : 0 alerte (empreintes factices dans `.gitleaksignore`) ;
      job gitleaks dans `ci.yml`.
- [x] `SECURITY.md` : pendant la bêta, la dernière préversion est la version suivie.
- [x] `actionlint` sans erreur sur les workflows.

## Plan

Fichiers :

1. **Nouveautés** — `AboutSettings.tsx` : `parseChangelog(texte)` pure (le découpage existant,
   qui accepte déjà `1.0.0-beta.1 — date`), `changelogVersions` l'utilise ; tests dans
   `SettingsDialog.test.tsx` (titre de préversion, regex des titres réels élargies au suffixe
   semver, comparaison FR/EN version pour version, suffixe compris).
2. **Ordre des versions** — l'ordre semver d'`agent/agent-version.ts` (déjà juste : préversion
   avant finale, identifiants numériques comparés en nombres) déplacé dans `src/main/semver.ts`,
   ré-exporté par `agent-version.ts` ; `profile-format.ts › compareVersions` s'en sert (texte
   illisible : égal, comme avant). AXe (`simulator/axe.ts`) : versions `x.y.z` d'un outil, sans
   préversion, laissé tel quel. Pas de nouvelle dépendance.
3. **Info.plist** — `scripts/package` passe `-c.mac.bundleShortVersion=<X.Y.Z>` (partie numérique
   de la version) à electron-builder ; `CFBundleVersion` reste la version complète (défaut
   d'electron-builder : `bundleVersion` ← `buildVersion` ← `version`), `app.getVersion()` lit
   `package.json` (Electron). Version finale : rien ne change.
4. **`release.yml`** — `permissions: contents: read` en tête ; job `guard` (Ubuntu) : tag ↔
   `package.json` (déplacé) et commit tagué sur `origin/main` (`git merge-base --is-ancestor`) ;
   `dmg` et `linux` construisent et déposent leurs fichiers en artefacts (7 jours), sans jeton en
   écriture ; job `publish` (`contents: write`, seulement au tag) : télécharge les artefacts,
   notes tirées de `CHANGELOG.md`, `gh release create` avec `--prerelease --latest=false` si la
   version a un suffixe. Linux ne dépend plus du `.dmg` (en parallèle). `persist-credentials:
   false` partout.
5. **Épinglage** — `actions/checkout`, `actions/setup-node`, `actions/upload-artifact`,
   `actions/download-artifact`, `pnpm/action-setup` : SHA de la version que résout aujourd'hui
   l'étiquette `v4` (comportement inchangé ; Dependabot proposera les versions majeures).
6. **Dependabot** — `.github/dependabot.yml`.
7. **`e2e.yml`** — `SUITES` en `env:`, refus de tout caractère hors `[a-z0-9 -]`.
8. **gitleaks** — `.gitleaksignore` (10 empreintes factices relevées par l'audit) ; job `secrets`
   dans `ci.yml` : binaire gitleaks 8.30.1 officiel, SHA-256 vérifié, historique complet (pas
   l'action `gitleaks-action` : licence exigée pour les organisations, et un binaire suffit).
9. **Docs** — `SECURITY.md`, fiche 059 (procédure : préversion, `main` poussé avant le tag),
   `AGENTS.md` (ligne « Publier une version »), index des fiches.

## Journal

- 2026-11-10 — Fiche créée, plan écrit.
- 2026-11-10 — Fait (branche de travail, rien poussé). Vérifications :
  - `./scripts/verify` vert (421 fichiers, 3 787 tests). Avec les titres des deux changelogs
    renommés `1.0.0-beta.1 — …` (essai, non gardé) : tests de Nouveautés verts ; extraction des
    notes par l'`awk` de `release.yml` : section de la bêta trouvée, rien pour `1.0.0`.
  - `pnpm package` avec `package.json` en `1.0.0-beta.1` (essai, non gardé) :
    `Bobine-1.0.0-beta.1-arm64.dmg`, Info.plist `CFBundleShortVersionString` = `1.0.0`,
    `CFBundleVersion` = `1.0.0-beta.1`, `package.json` de l'asar en `1.0.0-beta.1`,
    `codesign --verify --deep --strict` valide ; `pnpm e2e:packaged` vert.
  - `pnpm build && pnpm e2e --changed` dans le même état (tout, `package.json` touché) :
    191/192 en 15 min 28 s ; seul échec `command light`, presse-papiers écrit au même moment par
    « Copier les infos techniques » de la suite `about` (jobs parallèles) ; `pnpm e2e command
    about` relancé seul : 4/4. Capture `o2-nouveautes` (clair, sombre) regardée : « 1.0.0-beta.1 »
    et sa date séparés, version de l'app « 1.0.0-beta.1 ».
  - `actionlint` 1.7.12 (avec shellcheck) : aucune remarque sur les quatre workflows.
  - `gitleaks detect --log-opts=--all` (8.30.1) : 814 commits, aucune fuite (10 alertes avant
    `.gitleaksignore`, toutes relues : valeurs factices des tests).
  - SHA des actions résolus par `gh api …/git/ref/tags/…` : l'étiquette `v4` de `checkout`,
    `setup-node`, `upload-artifact`, `download-artifact` pointe sur le même commit que
    `v4.4.0`, `v4.4.0`, `v4.6.2`, `v4.3.0` ; `pnpm/action-setup` : étiquettes annotées
    déréférencées, `v4` = `v4.3.0` (`b906aff`), pas `v4.4.0` (qui passe à Node 24) — épinglé sur
    `v4.3.0` pour ne rien changer.

- 2026-11-10 — Première passe de Dependabot sur le dépôt public (10 PR). Fusionnées : actions
  `checkout` 7, `setup-node` 7, `upload-artifact` 7, `download-artifact` 8, `pnpm/action-setup` 6
  (CI verte ; `release.yml` pas encore rejoué avec elles : à surveiller au prochain tag),
  `react-i18next` 17.1.13, `lucide-react` 1.70.0 et `vite` 8.3.6 (avis de licence régénérés et
  poussés sur la PR, puis `verify` ; e2e `base` et `startup` pour vite). Fermée : `@types/node` 26
  (Electron 45 embarque Node 24) — majeures de `@types/node` ignorées dans `dependabot.yml`.
  Laissées ouvertes : `i18next` 27 (typage de `t()` cassé, à monter avec `react-i18next` 18) et
  `jsdom` 31 (trois tests du pilote, clic par libellé). Le générateur d'avis écrit
  `inventory.json` sans le format de Prettier : passer `prettier --write` après lui.
- 2026-11-23 — Préversions de la ligne suivante depuis sa branche (ADR-0068, décision de
  Jérôme) : `guard` accepte un tag `v1.0.*` sur `origin/main` et un tag `v1.1.*` sur
  `origin/1.1`, refuse toute autre ligne ou un tag sur la mauvaise branche (`::error::`) ;
  `ci.yml` tourne aussi sur les poussées de `1.1`. Script du `guard` rejoué en local contre
  `origin/main` et `origin/1.1` (sept cas) ; `actionlint` propre. `publish` inchangé : `v1.1.0-rc.1`
  → préversion, `--latest=false` ; une 1.0.x finale publiée ensuite devient « Latest ». Avis de
  nouvelle version : cas des deux lignes ajoutés aux tests (`update-check.test.ts`), aucun
  changement de code. Non prouvé sur GitHub : premier tag `v1.1.*`, après fusion de `main` dans
  `1.1` (le tag lance le `release.yml` du commit tagué).
- 2026-11-25 — Troisième ligne (ADR-0073, décision de Jérôme) : `guard` accepte aussi un tag
  `v1.2.*` sur `origin/1.2` (première préversion : `1.2.0-beta.1`) ; `ci.yml` tourne sur les
  poussées de `main`, `1.1` et `1.2`. Lignes : `v1.0.*` ← `main`, `v1.1.*` ← `1.1`,
  `v1.2.*` ← `1.2` ; toute autre refusée. Script du `guard` rejoué en local contre
  `origin/main`, `origin/1.1` et `origin/1.2` (sept cas, dont `v1.3.0-beta.1` refusé) ;
  `actionlint` propre (hors l'étiquette de runner `ubuntu-26.04`, inconnue de sa version
  locale). Avis de nouvelle version : aucun changement (constat dans l'ADR-0073). Non prouvé sur
  GitHub : premier tag `v1.2.*`, après que ces changements sont dans `1.2`.
- 2026-11-28 — `main` porte la stable (ADR-0080, décision de Jérôme ; remplace les ADR-0068 et
  0073 pour la table) : `1.2` fusionnée dans `main` (arbre identique à `v1.2.0`). `guard` :
  `v1.2.*` ← `main` ; préversions `v1.3.*-<suffixe>` ← `1.3` ; finale `v1.3.*` refusée depuis
  `1.3` (la finale d'une ligne se fusionne dans `main` et la table passe `v1.3.*` à `main`) ;
  `v1.0.*` et `v1.1.*` refusés (lignes closes) ; toute autre ligne refusée. `ci.yml` sur les
  poussées de `main` et `1.3` (plus `1.1` ni `1.2`). `publish` : finale marquée « Latest »
  explicitement (`--latest`), préversion toujours `--prerelease --latest=false`. Essai :
  `scripts/release-lines.test.ts` joue le vrai script du `guard` (bash, `git` simulé) pour
  chaque cas, et lit les déclencheurs de `ci.yml`, `e2e.yml`, `electron-floor.yml`. Non prouvé
  sur GitHub : premier tag `v1.2.*` depuis `main`, premier tag `v1.3.*` depuis `1.3`.
- 2026-12-01 — 1.3.0 finale (règle de l'ADR-0080, point 3, sans nouvel ADR) : contenu de la
  1.3.0-rc.3, `1.3` fusionnée dans `main` par avance rapide (`main` en est un ancêtre), puis tag
  `v1.3.0` sur `main`. `guard` : `v1.3.*` ← `main` (finales, correctifs et leurs préversions) ;
  préversions `v1.4.*-<suffixe>` ← `1.4` ; finale `v1.4.*` refusée depuis `1.4` ; `v1.0.*`,
  `v1.1.*` et `v1.2.*` refusés (lignes closes) ; toute autre ligne refusée. `ci.yml` sur les
  poussées de `main` et `1.4` (plus `1.3`). `scripts/release-lines.test.ts` suit la nouvelle
  table (dont `v1.3.0` accepté sur un commit présent sur `main` et `1.3`) ; contrôles du `guard`
  (version, branche) rejoués en local sur un clone où `origin/main` est avancé jusqu'au commit
  de la 1.3.0 : acceptés ; refusés tant que `main` n'est pas avancée. Non prouvé sur GitHub :
  tag `v1.3.0` sur `main`, premier tag `v1.4.*` depuis `1.4`.
- 2026-12-06 — 1.4.0 finale (même règle, ADR-0080 point 3, sans nouvel ADR) : contenu de la
  1.4.0-rc.3, `1.4` fusionnée dans `main` par avance rapide (`main` = 1.3.0 en est un ancêtre),
  puis tag `v1.4.0` sur `main`. `guard` : `v1.4.*` ← `main` ; préversions `v1.5.*-<suffixe>` ←
  `1.5` (branche à ouvrir) ; finale `v1.5.*` refusée depuis `1.5` ; `v1.0.*` à `v1.3.*` refusés
  (lignes closes) ; toute autre ligne refusée. `ci.yml` sur les poussées de `main` et `1.5` (plus
  `1.4`). `scripts/release-lines.test.ts` suit la nouvelle table (dont `v1.4.0` accepté sur un
  commit présent sur `main` et `1.4`). Non prouvé sur GitHub : tag `v1.4.0` sur `main`, premier
  tag `v1.5.*` depuis `1.5`.
- 2026-12-10 — 1.5.0 finale (même règle, ADR-0080 point 3, sans nouvel ADR) : contenu de la
  1.5.0-rc.1, `1.5` fusionnée dans `main` par avance rapide (`main` = 1.4.0 en est un ancêtre),
  puis tag `v1.5.0` sur `main`. `guard` : `v1.5.*` ← `main` ; préversions `v1.6.*-<suffixe>` ←
  `1.6` (branche à ouvrir) ; finale `v1.6.*` refusée depuis `1.6` ; `v1.0.*` à `v1.4.*` refusés
  (lignes closes) ; toute autre ligne refusée. `ci.yml` sur les poussées de `main` et `1.6` (plus
  `1.5`). `scripts/release-lines.test.ts` suit la nouvelle table.

## Écarts au plan

- Le contrôle tag ↔ `package.json` a quitté le job `dmg` pour `guard` (Ubuntu, avant le Mac).
- `release.yml` vérifie aussi Info.plist après la construction (`test` sur les deux clés).
- Pas de ligne au CHANGELOG : rien ne change dans l'app pour l'utilisateur.

## Reste à faire / à vérifier

- **Non vérifié en vrai** : le workflow Release lui-même (jobs `guard` et `publish`, artefacts,
  `gh release create --prerelease --latest=false --verify-tag`) ne tournera qu'au premier tag.
  Conseil : un lancement à la main (onglet Actions) avant le tag vérifie `guard`, `dmg` et les
  artefacts ; `publish` ne se voit qu'au tag. Après la Release : `gh release view
  v1.0.0-beta.1 --json isPrerelease`, et `releases/latest` toujours sur 0.11.2.
- Dependabot npm avec pnpm 12 : prise en charge du lockfile à confirmer à la première passe.
- ~~Notes de Release toujours en français (`CHANGELOG.md`) ; anglais ou les deux : décision.~~
  Décidé : anglais puis français (fiche 220).
- Réglages GitHub (jour J, propriétaire) : rulesets `main` et tags `v*`, signalement privé,
  secret scanning, approbation des workflows de forks, actions autorisées / `sha_pinning_required`.
- Paquet `.deb` d'une préversion (`1.0.0~beta.1`) si Linux est publié pendant la bêta.
