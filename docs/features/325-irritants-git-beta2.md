# 325 — Irritants git de la recette 1.4 (beta.2)

- **Statut** : fait (en relecture) — en partie remplacée par la fiche 329 (git light)
- **Dépend de** : 312, 316, 323
- **Agents** : les deux (vue Git, fusion des worktrees et saisie : rien de propre à un agent)

## Pourquoi

La recette réelle de la partie git de la 1.4 (2026-12-02, `recette-1-4-final.md`, OpenCode
gratuit) est verte : rien n'a été perdu. Elle relève pourtant six textes ou écrans qui ne disent pas
vrai, ou qui se taisent. Cette fiche les corrige pour la beta.2, **sans changer ce que Bobine
écrase, efface ou pousse**.

## Critères d'acceptation

- [x] **1. Refus de fusion** : « pourrait les écraser » ne porte que sur les fichiers qui bloquent
      la fusion. Les non suivis que la fusion n'écrit pas (`MainDirty.untouched`, déjà calculé dans
      le main) sont listés à part : « ils restent en place ». La détection ne change pas.
- [x] **2. Bandeau de la branche fille** : « N modifications non commitées du dossier d'origine ne
      sont pas ici » est relu à chaque lecture de la vue, et compte le même dossier, de la même façon,
      que le refus de fusion. Il ne reste pas figé à la création du worktree.
- [x] **3. Message de commit** : le texte écrit par la machine (proposition de Bobine, ou brouillon
      de l'agent) arrive **sélectionné** dans le champ qui a le focus. La frappe le remplace au lieu
      de s'y coller ; Fin ou → le garde, pour le compléter. Une retouche n'est jamais remplacée sans
      clic (inchangé, fiche 246).
- [x] **4. Renommage** : dans « Committer d'abord » et dans la liste du refus, un fichier renommé
      montre son ancien nom (« ← ancien »).
- [x] **5. Conflit** : un fichier en conflit n'est jamais « apparu depuis ». Il est vu dès qu'il est
      listé, et le reste une fois le conflit résolu.
- [x] **6. Pastilles mode et modèle** (et agent, et l'onglet Session) grisées pendant un tour : la raison est dite
      (infobulle, `aria-description`, `data-reason`), selon le motif de `ReasonButton` (fiche 287).
- [x] Un essai rouge puis vert par irritant ; captures avant/après (clair, sombre, anglais).

## Plan

| # | Cause (code) | Texte vrai visé (I8) | Écran | Risque git |
|---|---|---|---|---|
| 1 | `MainDirtyCard.tsx` ignore `dirty.untouched` : le titre, la liste et `why` couvrent tous les fichiers. Dans le main, `mainDirty` (`worktree-cycle.ts`) ne refuse déjà que pour les suivis et les non suivis sur le chemin de la fusion. | Titre inchangé (le total, vrai). Liste et `why` : les fichiers qui bloquent. Puis, en gris, les non suivis hors de la fusion : « Non suivis, hors de la fusion : ils restent en place. » (vrai : `stashForMerge` les garde, `keep`). | Une liste et une ligne grise de plus dans la carte existante ; aucun bouton nouveau. | Aucun : le renderer seul change. Le refus, `stashForMerge` et « Committer d'abord » sont intacts. |
| 2 | `dirtyAtStart` est compté une fois, dans `Worktrees.startOf` à la création (`git status --porcelain`), et n'est jamais relu. Le refus relit `git status` du dossier principal à chaque fusion. | Même phrase, chiffre relu : `originDirty`, un `git --no-optional-locks status --porcelain=v1 -z -uall` du dossier d'origine (`worktree.root`) à chaque vue, compté comme `mainDirty`. La ligne du fil (« au départ ») garde l'instantané. | Le chiffre change ; la ligne disparaît quand le dossier est propre. | Lecture seule : `--no-optional-locks`, aucune écriture d'index. |
| 3 | `CommitForm` (barre du worktree, « Committer d'abord ») : `autoFocus` met le curseur au début de la proposition, et le brouillon arrivé dans un champ qui a le focus met le curseur à la fin (« pour compléter »). La frappe se colle donc au texte machine (« feat: add marques modulechore: wip marques »). Même chose dans le pupitre de la vue Git (`CommitDock`). | Rien à lire de plus : le texte machine est sélectionné, et ce qu'on tape le remplace. | Le champ montre le texte surligné. | Aucun (renderer). |
| 4 | `mainDirty` fait `{ path, status }` et perd `entry.from` ; `CommitFile` n'a pas de `from`. Le commit est juste : `renamedFrom()` rajoute l'ancien chemin. | « plan.md docs/ ← feuille-de-route.md » ; dans le refus, « docs/feuille-de-route.md → docs/plan.md ». | Une étiquette grise sur la ligne. | Aucun : `from` n'est qu'affiché. Les chemins committés restent ceux d'avant (`renamedFrom`). |
| 5 | `useSeen` (`useGitMemory.ts`) : la fusion est un geste de l'app, pas un tour. Le `README.md` en `UU` n'était pas dans `seen`, donc il est « apparu ». | Pas de « apparu depuis » ni de « 1 fichier est apparu… » pour un conflit. | La pastille et la note disparaissent. | Aucun : un fichier en conflit ne se commite pas (E2, fiche 312). |
| 6 | `ComposerBar` passe `disabled={status !== 'ready'}` à `ModeChip` et `ModelChip` (et `locked` à `AgentMenu`). Un bouton `disabled` n'a ni survol ni focus : son infobulle ne s'ouvre jamais. | Nouvelle clé `composer.busyReason` : « L'agent répond : ce réglage se choisit à la fin de son tour. » (en : “The agent is replying: you can change this when its turn ends.”). | Même puce grisée, atteignable, avec son infobulle. | Aucun. Le main refuse toujours `setControl` hors de `ready`. |

Fichiers : `MainDirtyCard.tsx`, `CommitChooser.tsx`, `CommitForm.tsx`, `git/CommitDock.tsx`,
`git/useGitMemory.ts`, `composer/ComposerBar.tsx`, `common/Menus.tsx`, `common/ModelMenu.tsx`,
`composer/AgentMenu.tsx`, `WorktreeBar.tsx`, `src/main/changes/worktree-cycle.ts`,
`src/shared/worktree-cycle.ts`, `fr.json` / `en.json`. Aucune dépendance nouvelle. Aucun écran nouveau
ni parcours nouveau : pas de maquette, captures avant/après.

## Journal

- 2026-12-04 — Plan, causes relevées dans le code (worktree `1.4-irritants-git`, depuis `origin/1.4`
  b53e9ce8).
- 2026-12-04 — Fait, un commit par irritant, chaque essai rouge sans le correctif puis vert :
  - e2e `git-irritants` (nouvelle, au catalogue) : les six scènes sur un dépôt jetable et l'agent
    factice. Jouée sur le code de départ (`ebd85ac6`) : rouge sur les six, captures « avant » ; puis
    verte, captures « après » (`~/Dev/bobine-oss-wt/irritants-git-captures/`).
  - 1 : `MainDirtyCard.test.tsx` (nouveau). 2 : `worktree-cycle.test.ts` (bandeau relu, même compte
    que le refus, `.git/index` inchangé octet pour octet) et `WorktreeBar.test.tsx`. 3 :
    `CommitDraft.test.tsx`. 4 : `worktree-cycle.test.ts` (renommage refusé, listé, rien ne bouge) et
    `CommitChooser.test.tsx`. 5 : `GitView.test.tsx`. 6 : `Composer.test.tsx`, `SessionTab.test.tsx`.
  - `pnpm invariants` : 16/16 verts.
- Écarts au plan :
  - 2 : la lecture du dossier d'origine est sortie dans `origin-status.ts` (`originFiles`,
    `countOriginDirty`), partagée par le refus et le bandeau (limite de 800 lignes de
    `worktree-cycle.ts`). La carte du fil, qui garde l'instantané, dit désormais « Au départ, N …
    n'ont pas été emportées ici » : à côté du bandeau relu, l'ancien présent (« ne sont pas ici »)
    se contredisait sur le même écran.
  - 4 : l'ancien nom cède la place au dossier (`flex` partagé), vu sur les captures (« do… »).
  - 6 : l'onglet Session a les mêmes puces, grisées sans raison : corrigé aussi (même règle). La
    puce de l'agent a sa propre raison, qui existait déjà (`handover.error.busy`, « …ou
    arrêtez-la »). Hors tour (`error`, `exited`…), les puces gardent leur `disabled` d'avant.
  - `styles.css` et `commit-chooser.css` touchés (états `aria-disabled` des puces, ancien nom) : le
    sombre joue pour toutes les suites avec `--changed` (ADR-0071).
- Hors de cette fiche (relevés par la recette, non traités ici) : f1 « mise de côté en tout ou
  rien » et son message, w1 refus brut de git sur un worktree verrouillé, « . » orphelin de la
  question de « Nettoyer », « Committer » de la barre grisé sans raison quand rien n'est coché,
  « Committer » actif pendant la rédaction (voulu par la fiche 312), « écrit encore » pour un agent
  qui attend une connexion.

- 2026-12-04 — Après les revues A (zéro perte) et B (interface et code) :
  - 3, décision de Jérôme : le texte de la machine arrive sélectionné, et ⌘Z (Annuler) le rend.
    C'est la pile d'annulation native qui le fait : la frappe qui remplace la sélection est une
    entrée de cette pile, et l'annuler remet la valeur d'avant. Pas de lien de plus à l'écran.
    Essai e2e : ⌘Z rend la proposition ; → et Fin (⌘→ sur macOS, où Fin fait défiler) la gardent.
    Sélectionné aussi quand le champ prend le focus, au Tab ou au clic (A, m1).
  - B1 : « Rédigé par… » ne s'affiche que si le champ contient le message de l'agent.
  - B2 : un renommage tient sur une ligne. Seul l'ancien chemin est coupé, au milieu ; le nouveau
    reste entier. Dans « Committer d'abord », l'ancien nom suit le nouveau, avant le dossier (m1).
  - B-M1 : les non suivis hors de la fusion sont nommés dans la phrase du refus (« Restent en place,
    hors de la fusion : … »). Pas de seconde liste : la carte garde ses quatre blocs.
  - B-M2 : la carte du fil ne donne plus de compte. Le seul nombre visible est celui du bandeau.
  - A-M1 : `blocked-trigger.test.tsx` essaie chaque voie à part (pointeur, clic, Entrée, Espace,
    flèche), avec un contrôle sans raison. Les quatre mutants de `blockedTrigger` sont rouges. Un
    vrai clic est aussi joué dans l'e2e. Une seule raison, courte, pour les trois puces (« Modifiable
    à la fin de la réponse. ») ; seul le contenu de la puce est atténué, l'anneau de focus reste
    entier.
  - B-M4 : un coché revenu en conflit n'est plus dit « sans modification » ; « Abandonner » est un
    bouton comme « Réessayer » (I10).
  - A m2 : un fichier déjà « apparu » qui passe en conflit garde sa marque. A m5 : la lecture du
    worktree dans `info()` passe aussi par `--no-optional-locks`, avec un essai sur l'index.
  - Laissé : A m3 (le bandeau compte le dossier d'origine même quand la base n'y est pas extraite :
    la phrase parle du dossier, pas de la fusion, donc elle reste vraie) ; A m4 (une `git status` de
    plus par lecture, en lecture seule) ; B m3 (l'infobulle remplace le nom du réglage, qui reste
    affiché sur la puce).
