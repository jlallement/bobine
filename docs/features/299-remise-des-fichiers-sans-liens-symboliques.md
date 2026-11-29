# 299 — Remise des fichiers : jamais hors du dossier, même par un lien symbolique

- **Statut** : fait (1.3), en relecture
- **Dépend de** : 023 (modifier un message et repartir), 043 (« Annuler cette modification » de la
  vue Modifications), 089 (`branching.ts`)
- **Agents** : tous. Rien ne dépend de l'agent : c'est la garde du main qui écrit ou supprime les
  fichiers remis (ADR-0011 : rien dans les profils).

## Pourquoi

Correctif de sécurité relevé par deux revues indépendantes, décidé par Jérôme (« Oui, tout de
suite »). Remettre des fichiers en état (fiche 023, et l'annulation d'une modification, fiche 043)
gardait le dossier de la conversation en comparant seulement le **texte** des chemins, puis
écrivait avec `writeFile`, qui suit les liens symboliques. Si un dossier `d` de la conversation est
(ou devient, par l'agent par exemple) un lien vers l'extérieur, remettre `d/f.txt` écrivait dehors ;
de même pour la suppression d'un fichier créé, et pour un fichier qui est lui-même un lien.

## Critères d'acceptation

- [x] Un essai reproduit le défaut sur le code d'avant : écriture dehors par un dossier lien,
  suppression dehors d'un fichier « créé », écriture dehors par un fichier lien.
- [x] Le dossier parent, liens résolus (`realpath`), doit être dans le dossier de la conversation
  (résolu lui aussi) ; un fichier qui est un lien symbolique (`lstat`) est refusé, qu'il pointe
  dehors ou dedans.
- [x] Un fichier refusé suit le chemin existant « non touché : hors du dossier de la conversation »
  (`conversations.notice.why.outside`, `changes.revertFailed.outside`) : aucun nouveau texte.
- [x] Revérifié juste avant chaque écriture ou suppression ; écriture sans suivre de lien final
  (`O_NOFOLLOW`, POSIX).
- [x] Un dossier de conversation atteint lui-même par un lien (ex. `/var` → `/private/var` sous
  macOS) continue de fonctionner.
- [x] Essais unitaires : rouges sans le correctif, verts avec ; sautés sous Windows (créer un lien
  y demande des droits qu'on n'a pas toujours).

## Plan

- `src/main/conversations/restore-files.ts` : `insideForReal()` (parent `realpath` + `lstat`),
  appelée par `planRestore` (statut `outside`) et revérifiée dans `applyRestore` ; `writeFile` avec
  `O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW`.
- Essais : `restore-files.test.ts` (bloc « liens symboliques (fiche 299) »), `branching.test.ts`
  (annulation par un dossier lien → `outside`).
- Aucune dépendance, aucun texte d'interface.

## Journal

- 2026-11-29 — Preuve d'abord : sur le code d'avant, `applyRestore` écrit `"avant"` dans
  `dehors/f.txt` (par le dossier lien `d`), supprime `dehors/nouveau.txt`, écrit dans
  `dehors/cle.txt` (par `lien.txt`). Cinq essais rouges sans le correctif, verts avec.
- Autres chemins regardés : les deux seuls appelants sont `prepareBranch` / `previewBranch`
  (fiche 023) et `revertChange` (fiche 043, `ConversationManager.revertFile`), tous par
  `planRestore` / `applyRestore`. Bobine n'écrit pas de fichier pour l'agent (capacités ACP
  `fs.writeTextFile: false`) ; les autres écritures du main visent les données de l'app, un fichier
  choisi par l'utilisateur, ou la copie `.worktreeinclude` (déjà gardée contre les liens, fiche 175).
- Non prouvé par un essai : la course entre la vérification et l'écriture (un dossier remplacé par
  un lien dans cet intervalle) ; la revérification juste avant d'écrire la réduit sans l'abolir
  pour un dossier intermédiaire (`O_NOFOLLOW` ne protège que le dernier élément). Un lien physique
  (hard link) vers un fichier extérieur n'est pas détecté. Ces cas demandent qu'un processus local
  agisse pendant la remise.
