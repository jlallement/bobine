# ADR-0083 — Bobine ne supprime ni ne réécrit jamais rien sur un dépôt distant

- **Statut** : accepté (décision de l'utilisateur, 2026-12-01, relayée par le tech lead) — point 4 (invariants) et point 5 (poussée) remplacés par ADR-0085
- **Date** : 2026-12-01
- **Remplace** : la décision D19 de la recette 0.9.1 (fiche [176](../features/176-suivi-pr-ci.md)) :
  « Nettoyer » après une PR fusionnée supprimait aussi la branche distante (bail
  `--force-with-lease` sur la tête de la PR). Aucun ADR ne la portait ; celui-ci la retire.
- **Fiches** : [176](../features/176-suivi-pr-ci.md), [301](../features/301-fiabilite-git-et-filles.md),
  [316](../features/316-fiabilite-git-worktrees.md)

## Contexte

La revue de la fiche 316 a montré que « Nettoyer » pouvait supprimer la branche distante **d'un
collègue** : l'agent prend `develop` dans son worktree (`git switch develop`), `gh pr view develop`
rend une ancienne PR fusionnée, et le bail est satisfait. Même borné, supprimer sur un distant est
irréversible pour l'utilisateur et touche d'autres personnes. L'utilisateur a tranché : perdre du
code ou effacer quoi que ce soit sur un distant, c'est hors de question.

## Décision

1. **Bobine ne supprime jamais de branche distante**, et ne réécrit jamais rien sur un distant :
   `WorktreeCycle.deleteRemoteBranch` est retirée, avec tout ce qui l'appelait (nettoyage après une
   PR fusionnée, IPC, note « branche supprimée aussi sur GitHub » de l'onglet Modifications).
2. Au nettoyage, la branche distante **reste toujours** ; la question le dit : GitHub peut la
   supprimer lui-même, selon le réglage du dépôt (« Automatically delete head branches »).
3. **Essai statique** (`src/main/changes/no-remote-delete.test.ts`) sur tout `src/` : aucune
   commande `git push` de l'app ne porte `--delete`, `-d`, `--force`, `-f`, `--force-with-lease`,
   `--mirror` ou `--prune`, ni une refspec en `:` ou en `+` ; `gh pr merge` jamais avec
   `--delete-branch`. Il échoue si quelqu'un en réintroduit une.
4. L'essai d'invariants au hasard (`worktree-invariants-316.test.ts`) vérifie, sans exception,
   qu'aucune référence du distant ne disparaît ni ne recule pendant une opération de Bobine.
5. Ce que Bobine pousse reste : `git push -u <distant> <branche>` (« Ouvrir une PR », « Pousser vers
   la PR », fiches 110 et 176 ; « Pousser » et « Publier » de la fiche 312), sans force.

## Conséquences

- Des branches `bobine/…` restent sur le distant après les PR fusionnées, sauf si le dépôt les
  supprime lui-même. C'est assumé : un oubli visible vaut mieux qu'une suppression de trop.
- La PR suivie (fiche 176 : suivi, corrections et fusion d'office) est toujours celle de la branche
  créée par Bobine, jamais d'une branche que l'agent a prise (fiche 316).
