# ADR-0082 — Worktrees toujours rangés sous le dépôt principal

- **Statut** : accepté (décision du tech lead, fiche 316)
- **Date** : 2026-12-01
- **Complète** : [ADR-0022](0022-fusion-dans-le-worktree.md) (fusion dans le worktree), sans le modifier
- **Fiches** : [036](../features/036-sessions-paralleles.md), [301](../features/301-fiabilite-git-et-filles.md),
  [316](../features/316-fiabilite-git-worktrees.md)

## Contexte

Un worktree de Bobine était créé dans `<racine>/.worktrees/`, où `<racine>` est le
`--show-toplevel` du dossier de départ. Une fille lancée depuis le worktree de sa mère (fille de
fille, fiche 228) se retrouvait donc **dans** le worktree de sa mère
(`<dépôt>/.worktrees/M/.worktrees/G`). Comme `.worktrees/` est exclu de git, `git status` de la
mère ne le voit pas, et `git worktree remove` de la mère efface tout, worktree de la fille et
fichiers non commités compris. La 1.3 (fiche 301) refuse ces suppressions ; la cause restait.

## Décision

1. Un nouveau worktree est **toujours rangé sous le dépôt principal** : `<home>/.worktrees/<nom>`,
   où `home` est le premier de `git worktree list` (le dépôt qui n'est pas un worktree ajouté),
   dès que le dossier de départ est lui-même un worktree de Bobine (rangé dans
   `<home>/.worktrees/`). Un worktree que l'utilisateur a ajouté ailleurs, à la main, garde les
   siens chez lui, comme avant : c'est le dossier qu'il a ouvert, avec sa confiance et ses droits ;
   un dépôt nu n'a pas de copie de travail.
2. Le worktree **part toujours du même endroit** : commit et branche du dossier de départ (la
   branche de la mère pour une fille de fille). `WorktreeInfo.root` garde son sens (dossier d'où
   part le worktree : la fusion y fait avancer la base quand elle y est extraite, la préparation de
   la fiche 175 y lit sa configuration) ; `WorktreeInfo.home` (nouveau) dit où il est rangé.
3. Suppression, garde-fou et orphelins lancent git dans `home` (`root` si absent : enregistrements
   d'avant), qui existe encore quand le worktree de la mère a été nettoyé ; le cycle se replie sur
   `home` si `root` a disparu.
4. Les enregistrements d'avant restent tels quels (aucune migration, aucun déplacement de dossier) :
   un worktree déjà imbriqué reste protégé par le garde-fou de la fiche 301, et les orphelins sont
   cherchés aux deux endroits.
5. « Nouvelle conversation » et la sortie d'un worktree (« Nettoyer ») partent du dossier principal
   (`mainFolder`), jamais du worktree d'une autre conversation.

## Conséquences

- Nettoyer une mère n'emporte plus le worktree de ses filles ; une fille dont la mère est nettoyée
  garde son travail, et sa base (la branche de la mère, supprimée avec elle) est dite introuvable
  (fiche 301) plutôt que de disparaître avec le dossier.
- Les dossiers des filles de filles ne sont plus sous celui de leur mère : l'agent de la mère ne
  les voit plus dans son arbre (ils étaient déjà exclus de git).
- Pas de déplacement des worktrees existants : déplacer un worktree vivant (`git worktree move`)
  sous un agent au travail est plus risqué que de le laisser où il est.
