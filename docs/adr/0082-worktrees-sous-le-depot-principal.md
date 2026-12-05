# ADR-0082 — Worktrees toujours rangés sous le dépôt principal

- **Statut** : accepté (décision du tech lead, fiche 316) — points 3 et 5 (Nettoyer, orphelins) remplacés par ADR-0085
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
   (`mainFolder`), jamais du worktree d'une autre conversation. Trois notions nommées dans
   `worktree-folders.ts` : `storageRepo` (où il est rangé), `startFolder` (d'où il part, où la base
   avance), `mainFolder` (dossier principal d'une conversation qui en sort).
6. **Garde-fou de toute suppression** (relu par la revue de la fiche 316, P1 : sortir la fille du
   worktree de sa mère retirait la protection « imbriqué », sans rien à la place) : un worktree
   n'est jamais supprimé tant qu'une autre conversation (historique ou corbeille) le tient
   (« Repartir ») ou part de lui ou de sa branche (fille de fille). Le gestionnaire branche la liste
   des worktrees tenus (`Worktrees.held`) ; chaque suppression dit qui supprime (`by`).
7. **Un seul compte de ce qui serait perdu** (`worktree-loss.ts`), pour la vue, la boîte de
   suppression, les orphelins et le garde-fou : commits de la branche **et de la tête du worktree**
   qu'aucune autre référence ne garde — le suivi distant de la même branche ne compte pas, plus de
   `^<départ>` (un commit de la mère gardé seulement par la fille compte) ; modifications non
   commitées ; fichiers ignorés (hors copies du dossier de départ). Tout est **recompté au moment de
   supprimer** ; au-delà de ce que l'utilisateur a vu et confirmé, refusé et dit. `--force` seulement
   s'il y a des modifications, confirmées. Illisible : refusé, jamais « 0 ». Dans le doute, refuser.

## Conséquences

- Nettoyer une mère n'emporte plus le worktree de ses filles. Tant qu'une fille part d'elle, la
  mère n'est pas supprimée (« fusionnez-la ou nettoyez-la d'abord ») : comme en 1.3, mais dit et
  vérifié par le gestionnaire plutôt que par l'imbrication des dossiers.
- Les dossiers des filles de filles ne sont plus sous celui de leur mère : l'agent de la mère ne
  les voit plus dans son arbre (ils étaient déjà exclus de git).
- Pas de déplacement des worktrees existants : déplacer un worktree vivant (`git worktree move`)
  sous un agent au travail est plus risqué que de le laisser où il est.
