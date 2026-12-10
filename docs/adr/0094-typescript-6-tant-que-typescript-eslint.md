# ADR-0094 — TypeScript reste en 6.0 tant que typescript-eslint ne prend pas TypeScript 7

- **Statut** : accepté (Jérôme, 2026-12-10)
- **Date** : 2026-12-10

## Contexte

TypeScript 7.0 (le compilateur réécrit en Go, 7.0.2 publiée le 2026-07-08) est la version
`latest` de `typescript`. Le paquet ne livre plus l'API JavaScript du compilateur : son entrée
principale ne donne que la version, le reste passe par des entrées `unstable/*`. Pour démarrer la
1.6, Jérôme a accepté de l'essayer (fiche 348), à condition de le garder seulement si `verify` et
la suite e2e passent sans bricolage : pas de `@ts-ignore`, pas de règle désactivée, pas de seuil
remonté.

Essai du 2026-12-10, sur la branche `348-mises-a-jour` :

- `tsc` 7.0.2 vérifie les deux projets (`tsconfig.node.json`, `tsconfig.web.json`) **sans une
  modification** de la configuration ni du code : `pnpm typecheck` en 8 s, contre 30 s avec 6.0.3.
- `typescript-eslint` 8.75.0 (dernière version, et son canal `canary`) déclare
  `typescript >=4.8.4 <6.1.0` et **refuse de se charger** : « typescript-eslint does not support
  TS 7.0 ». Il renvoie au montage « côte à côte » de l'annonce de TypeScript 7 (TypeScript 6 pour
  l'API dont il a besoin, TypeScript 7 installé sous un autre nom pour `tsc`) ; sa prise en charge
  est suivie pour TypeScript 7.1 et plus (typescript-eslint, issue 10940), avec un moteur `tsgo`
  encore expérimental.
- Vite, Vitest, electron-vite et `@vitejs/plugin-react` n'importent pas le paquet `typescript`
  (vérifié dans leurs `dist`) : ils ne bloquent rien.

## Décision

TypeScript reste en **6.0.x** (6.0.3, dernier correctif) tant que typescript-eslint ne prend pas
officiellement en charge la version 7 sous le nom `typescript`. On ne monte pas le montage côte à
côte.

## Alternatives écartées

- **Montage côte à côte** (`typescript` 6 pour ESLint, `@typescript/native` ou un alias vers
  `typescript@7` pour `tsc`) — deux compilateurs à tenir à jour, deux lectures du même code qui
  peuvent diverger (les règles typées d'ESLint jugeraient avec TypeScript 6 un code vérifié par
  TypeScript 7), un pair `typescript` non satisfait que pnpm signale à chaque installation ; c'est
  la contorsion que la consigne refuse, pour un gain de vitesse de `typecheck` (≈ 22 s par
  `verify`) seulement.
- **Moteur `tsgo` expérimental de typescript-eslint** — expérimental, des plantages ouverts
  (issue 13303) ; pas pour un `verify` bloquant sur trois systèmes.
- **Retirer typescript-eslint** — perdrait les règles de la fiche 089 (taille, complexité) et
  celles du projet (imports du SDK ACP, textes en dur) : hors de question pour une montée de
  version.

## Conséquences

- Aucune modification de code ni de configuration : `typescript` reste `~6.0.3`.
- À refaire quand typescript-eslint publie une version dont le pair accepte `typescript` 7 (sans
  doute avec TypeScript 7.1) : l'essai de la fiche 348 se rejoue tel quel (installer, `pnpm
  typecheck`, `./scripts/verify`, suite e2e), et un nouvel ADR remplace celui-ci.
- Les montées de TypeScript 6.0.x restent permises dans la plage `~6.0.3`.
