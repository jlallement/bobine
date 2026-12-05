# ADR-0085 — Git light : Bobine voit, committe et crée le worktree d'une fille ; l'agent fait le reste

- **Statut** : accepté (décision de Jérôme, 2026-12-05 : « fais le ménage »)
- **Date** : 2026-12-05
- **Fiche** : [329](../features/329-git-light.md)
- **Remplace** : ADR-0022, ADR-0041, ADR-0081. **Précise** : ADR-0036, 0037, 0056, 0061, 0072,
  0082, 0083, 0084.

## Contexte

De la 0.4 à la 1.4, Bobine est devenue un client git : fusion d'un worktree et des travaux,
conflits, abandon, mise de côté, PR et MR avec suivi de CI, poussée, nettoyage, orphelins, purge,
une barrière de commandes et un harnais d'invariants. Dans la 1.4, ce git pèse ≈ 28k lignes de
prod et ≈ 35k d'essais, et 105 de ses 131 commits sont des correctifs. Les pertes trouvées la
semaine du 2026-12-01 (« Abandonner », mise de côté, renommage) viennent toutes de gestes que git,
un terminal ou l'agent font déjà, et mieux. L'inventaire du 2026-12-05 (`inventaire-git.md`, hors
dépôt) mesure le poids et les défauts de chaque geste.

## Décision

1. **Bobine garde trois gestes git** : voir les modifications, committer (vue Git sobre de la 327,
   message rédigé par l'agent), créer le worktree d'une tâche fille. S'y ajoute la suppression
   d'une conversation avec son worktree, gardée par les refus de git, sans renommage ni purge.
2. **Le reste passe par l'agent, le terminal ou l'éditeur.** « Demander à l'agent de fusionner »
   envoie une consigne à l'agent de la conversation mère (à la conversation elle-même sans mère).
   « Ouvrir le terminal » et « Ouvrir dans l'éditeur » restent. Bobine ne fusionne plus, ne résout
   plus de conflit, n'abandonne plus de fusion, ne met plus rien de côté, ne défait plus de commit,
   ne pousse plus, n'ouvre plus de PR ni de MR, ne suit plus la CI, ne nettoie plus de worktree.
3. **Le code part, pas seulement les boutons** : modules, canaux IPC, types partagés, clés i18n,
   CSS, essais, e2e et job de CI de ces gestes. Un essai statique (`git-light.test.ts`) échoue si
   l'un d'eux revient.
4. **Rien ne reste muet** : les worktrees sans conversation restent listés en Réglages › Données,
   en lecture seule, avec « Ouvrir le terminal ».
5. **Jamais rien au distant** (ADR-0083) reste vrai, plus simplement : Bobine ne pousse plus rien,
   et la barrière refuse `push`, `fetch`, gh et glab. L'essai statique `no-remote-delete.test.ts`
   reste.

## Ce que cela change aux ADR existants

| ADR | Effet |
|---|---|
| 0022 Fusion dans le worktree | **remplacé** : Bobine ne fusionne plus |
| 0041 Adaptateur de forge | **remplacé** : plus de PR, de MR, ni de suivi |
| 0081 Pousser et publier | **remplacé** ; ses décisions D1 (rien de coché d'office) et D6 (pas de commit pendant un tour) restent, portées par la 327 |
| 0036 Mère tech lead | décision 4 caduque (`recommend_merge`, bouton Fusionner) ; 1 à 3 restent |
| 0037 Préparation des worktrees | `archive` ne se lance plus qu'à la suppression d'une conversation avec son worktree |
| 0056 Message rédigé par l'agent | les endroits liés à la fusion (carte Fusion refusée, « Committer puis fusionner ») et `gitChanged` après fusion, Défaire ou nettoyage sont caducs ; le cœur reste |
| 0061 Carte de groupe | décisions 4 et 5 caduques (fusion dans la carte, origine `merge`) ; 1 à 3 restent, la carte porte « Demander à l'agent de fusionner » |
| 0072 Tour de table | la mention de `recommend_merge` parmi les outils exclus devient sans objet |
| 0082 Worktrees sous le dépôt | points 1 et 2 restent ; 3 et 5 (Nettoyer, orphelins actionnables) caducs ; 6 et 7 (garde-fou, mesure des pertes) restent pour la suppression d'une conversation |
| 0083 Rien sur un distant | principe et essai statique restent ; point 4 (harnais d'invariants) retiré ; point 5 devient « Bobine ne pousse rien » |
| 0084 Barrière à l'exécution | reste pour git, réduite aux formes encore lancées ; formes gh, glab, `push`, `fetch`, poussée figée et ajouts du 2026-12-02 caducs |

Les ADR acceptés ne sont pas réécrits : leur ligne de statut reçoit « remplacé par ADR-0085 » ou
« précisé par ADR-0085 ».

## Alternatives écartées

- **Cacher les boutons, garder le code** : la dette reste, et le code mort finit par servir.
- **Garder une fusion simple** (`merge` puis `--ff-only`, refus sinon) : plus petit, mais c'est
  encore Bobine qui écrit dans la branche de base et qui doit expliquer les refus ; l'agent le fait
  dans la conversation, avec le contexte.
- **Garder « Ouvrir une PR » en `--web`** : un raccourci de plus vers gh ou glab, et sa barrière ;
  l'agent ou le terminal le font.

## Conséquences

- Régression visible pour les utilisateurs de la 1.3 : fusion, PR, suivi de CI, Défaire et
  Nettoyer disparaissent. Le CHANGELOG le dit, avec le remplacement.
- Plusieurs défauts connus de la 1.3 disparaissent avec leur geste : suppression de la branche
  distante au nettoyage, `--force` et `-D` sur les orphelins, abandon sans question, écrasement
  d'un fichier ignoré à la fusion.
- Le harnais d'invariants de la fiche 316 n'a plus d'objet et part avec son job de CI.
- Les anciens fils gardent leurs éléments de fusion ; ils s'affichent comme une ligne inerte.
