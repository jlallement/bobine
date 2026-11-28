# ADR-0080 — `main` porte la dernière version stable ; une branche par version en préparation

- **Statut** : accepté (décision de Jérôme, 2026-11-28)
- **Date** : 2026-11-28
- **Remplace** : [ADR-0068](0068-preversions-ligne-suivante-depuis-sa-branche.md) et
  [ADR-0073](0073-ligne-1-2.md) pour la table des lignes de publication (sans modifier leur contenu)
- **Fiches** : [059](../features/059-dmg-github.md), [218](../features/218-publication-preversion.md),
  [274](../features/274-avis-nouvelle-version.md) (avis de nouvelle version, ADR-0066),
  [288](../features/288-plancher-electron.md) (fumée sur le plancher d'Electron, ADR-0074)

## Contexte

Jusqu'ici, une branche par ligne publiée, chacune recevant la précédente et jamais fusionnée dans
une plus ancienne (ADR-0068, ADR-0073) : `main` = 1.0.x (dernière : 1.0.1), `1.1` (jamais sortie
en finale, son contenu est dans la 1.2), `1.2`. La **1.2.0 finale** est publiée le 2026-11-28
(tag `v1.2.0`, « Latest ») depuis `1.2`. Résultat : la branche par défaut du dépôt public, celle
que voient les visiteurs et où partent la nuit les workflows planifiés, porte une version plus
ancienne que la stable ; la fumée du plancher d'Electron devait viser `1.2` en dur ; et les
chantiers 1.3 (fiches 293, 295, 296) n'ont pas de branche de ligne où atterrir. Garder quatre
lignes en parallèle multiplie les fusions et les déclencheurs pour une seule personne qui publie.

## Décision

1. **`main` porte la dernière version stable publiée** (aujourd'hui la 1.2.x) : `1.2` y est
   fusionnée par un vrai commit de fusion (arbre identique à `v1.2.0`). Les correctifs 1.2.x
   partent de `main`, les tags `v1.2.*` se posent sur `main`.
2. **Une branche par version en préparation** : `1.3`, ouverte depuis ce `main`, reçoit `main`
   (correctifs de la stable) ; les préversions `v1.3.*-<suffixe>` partent de `1.3`.
3. **La finale d'une ligne se fusionne dans `main` ; `main` porte toujours la dernière stable.**
   À la 1.3.0 : fusionner `1.3` dans `main`, passer `v1.3.*` à `main` dans la table de
   `release.yml` (dans ce même lot), puis taguer `v1.3.0` sur `main`. Le `guard` refuse donc une
   finale `v1.3.*` depuis `1.3`. Ouvrir la branche de la version suivante (`1.4`) et fermer
   `v1.2.*` se font alors selon cette même règle (table de `release.yml`, fiche 218), sans nouvel
   ADR ; un correctif d'une stable déjà remplacée demanderait, lui, une nouvelle décision.
4. **Lignes 1.0 et 1.1 closes** : la 1.0 s'arrête à la 1.0.1, la 1.1 n'aura pas de finale. Le
   `guard` refuse tout tag `v1.0.*` ou `v1.1.*` avec un message qui cite cet ADR. Les branches
   `1.1` et `1.2` restent en place comme archives ; rien n'est supprimé ni réécrit.
5. **Table fermée** (job `guard` de `release.yml`) : `v1.2.*` depuis `main` ; `v1.3.*-<suffixe>`
   depuis `1.3` ; `v1.0.*`, `v1.1.*`, finale `v1.3.*` et toute autre ligne refusées. `ci.yml`
   tourne sur les poussées de `main` et de `1.3` (plus `1.1` ni `1.2`) et sur les pull requests.
6. **Le reste ne change pas** : version du tag = `package.json` ; `ci.yml` vert sur macOS, Linux
   et Windows pour le commit tagué ; notes tirées des deux changelogs du commit tagué ; préversion
   jamais « Latest ». Une finale est désormais marquée « Latest » explicitement (`--latest`) :
   elle ne peut partir que de `main`.

## Alternatives écartées

- **Garder quatre lignes (`main` 1.0, `1.1`, `1.2`, `1.3`)** — la branche par défaut resterait
  sur une version close, les workflows planifiés viseraient des branches en dur, et chaque
  correctif traverserait quatre branches ; aucune ligne plus ancienne ne reçoit plus rien.
- **Repartir d'un `main` réécrit (`reset` sur `1.2`, poussée forcée)** — perd l'historique public
  de `main` (README, workflows de nuit), casse les clones et les liens vers ses commits, et
  demande de lever la protection de la branche ; la fusion donne le même arbre sans rien perdre.

## Conséquences

- **Arbre** : après la fusion, `main` a exactement l'arbre de `v1.2.0` ; les commits propres à
  `main` (README de la page d'accueil, fumée du plancher, corrections `ci:`) étaient déjà dans
  `1.2`, à l'identique, ou cèdent au texte publié de la 1.2 (README, `SECURITY.md`, feuille de
  route).
- **Ordre** : `release.yml` et `ci.yml` jouent la version **du commit tagué ou poussé**. Ces
  changements doivent être dans `main` avant le prochain tag `v1.2.*`, et `1.3` doit partir de ce
  `main` (ou le recevoir) avant le premier tag `v1.3.*`.
- **Tags croisés** : un tag `v1.3.*-<suffixe>` posé sur un commit de `main` passe la règle de
  branche (`main` est ancêtre de `1.3`), mais pas celle de la version (`package.json` de `main` en
  1.2.x). Un tag `v1.2.*` sur un ancien commit de `1.2` passe la règle de branche (ancêtre de
  `main`), pas celle de la version sauf `v1.2.0`, déjà publiée (le tag existe).
- **« Latest »** : une préversion 1.3 ne l'est jamais (`--prerelease --latest=false`) ; un
  correctif 1.2.x l'est (`--latest`, explicite). La réserve des ADR-0068 et 0073 (une finale
  d'une ligne plus ancienne publiée après une plus récente) disparaît : seule `main` publie des
  finales.
- **Avis de nouvelle version (fiche 274, ADR-0066)** : aucun changement de code. `pickUpdate`
  (`src/shared/update-check.ts`) ne lit ni branche ni « Latest » : il lit la liste des Releases,
  le drapeau préversion et le numéro semver. Une finale installée ne voit que des finales plus
  récentes (une 1.2.0 voit une 1.2.1, jamais une 1.3.0-beta.N) ; une préversion ne voit que des
  préversions de sa majeure.mineure et les finales plus récentes (une 1.3.0-beta.1 voit la
  1.3.0-beta.2 et la 1.3.0, jamais une 1.2.x, plus ancienne). Couvert par les essais existants de
  `src/shared/update-check.test.ts` (deux lignes en parallèle, préversions, finales).
- **Workflows planifiés** : `e2e.yml` (nuit, et Linux à chaque poussée de `main`) et la fumée du
  plancher d'Electron (`electron-floor.yml`) jouent désormais la stable, sur `main`, sans branche
  en dur. Rien n'essaie `1.3` la nuit ; ses e2e se lancent à la main (onglet Actions, méthode de
  l'ADR-0069).
- **Essais** : `scripts/release-lines.test.ts` joue le vrai script du `guard` avec bash pour
  chaque cas de la table, et lit les déclencheurs de `ci.yml`, `e2e.yml` et `electron-floor.yml`.
- **Réglages GitHub (propriétaire)** : protéger `1.3` comme `main` (ruleset : pas de poussée
  forcée, pas de suppression, CI requise si c'est le cas pour `main`) ; retirer `1.1` et `1.2` des
  règles qui exigent une CI (elle n'y tourne plus) et, si souhaité, les verrouiller en lecture
  seule (archives) ; la branche par défaut reste `main`.
