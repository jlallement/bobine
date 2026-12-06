# 330 — Correctifs rc.3 (recette rc.2) — lot A

- **Statut** : fait, en relecture
- **Dépend de** : 177, 265, 267 (relecture), 271 (onglet Fichiers), 329 (git light, `.worktrees`),
  030 (lancer l'app), ADR-0013
- **Agents** : les deux — rien de propre à un agent (le fichier de lancement est celui de Bobine,
  quel que soit l'agent)

## Pourquoi

Une recette réelle de la 1.4.0-rc.2 (un jeu construit dans Bobine avec OpenCode) a relevé des
défauts. Le tech lead en retient quatre pour la rc.3, à corriger petits et simples :

- **D1** — « Faire relire… » juste après des commits (sur main, puis fusion en avance rapide d'un
  worktree) annonçait « les modifications non commitées », laissait « Lancer la relecture » actif,
  puis échouait sur « Rien à relire ».
- **D4** — le dossier `.worktrees/` (worktrees des tâches filles, fiche 329) apparaissait dans
  l'onglet Fichiers et dans ⌘P : des copies complètes du dépôt en double.
- **D5** — `preview_start` faisait écrire `.bob/launch.json`, même sous OpenCode ; `.bob` est à
  IBM Bob (ADR-0013).
- **D9** — carte du Code reviewer : son avis d'ensemble apparaissait deux fois, quasi identique, en
  tête puis sous « Rien à signaler », au début de sa réponse repliée.

## Critères d'acceptation

- [x] **D1** Lancement manuel (revu après la relecture du lot A) : le worktree d'une fille, sa
  branche comme avant ; sinon les commits faits depuis le début de la conversation (ou depuis la
  dernière relecture finie) et le non commité — jamais « la branche contre sa base » hors worktree
  de fille, jamais le repli « les 5 derniers commits ». La plage n'est gardée que si **tous** ses
  commits (`base..HEAD`, tous parents) ont l'adresse `user.email` de l'utilisateur et sont
  d'après le début ; un `git pull` qui fusionne le travail d'un collègue, ou `user.email` absent :
  le non commité seul, et le dialogue le dit. Le mode d'office (`@code-reviewer`) est inchangé.
- [x] **D1** Le dialogue annonce la portée réelle avant le clic (canal `conversation:reviewScope`) :
  « N commits faits depuis le début de cette conversation » (ou « depuis la dernière relecture »),
  la branche avec ses commits et fichiers ; rien à relire : la phrase « Rien à relire : … » et le
  bouton désactivé. Il refuse ce que le lancement refuserait (relecteur, brouillon, archivée,
  conversation qui répond, relecture en cours, plafond). « Lancer » renvoie l'empreinte de la
  portée annoncée : si elle a changé, le lancement est refusé, la portée recalculée et montrée.
- [x] **D4** `.worktrees` en tête d'une racine n'est listé ni dans l'arbre ni dans ⌘P (ni dans les
  mentions `@`) ; filtré par le main — **même s'il appartient à l'utilisateur** (un dossier à lui
  de ce nom, à la racine, est caché aussi). Un dossier de ce nom ailleurs reste montré.
- [x] **D5** `.bobine/launch.json` lu d'abord, puis `.bob/launch.json` et `.claude/launch.json` ;
  consigne et format donnés à l'agent : `.bobine/launch.json`. Rien n'est déplacé.
- [x] **D9** L'avis d'ensemble une seule fois : un paragraphe de la réponse qui n'apporte **aucun**
  mot (chiffres compris) absent de l'avis n'est pas repris ; la moindre réserve, un nom ou un
  numéro de ligne le garde visible ; un bloc de code n'est jamais touché.
- [x] Un essai qui échouait avant chaque correctif (voir le journal), agent factice seulement.

## Plan

- D1 : `review-target.ts` (le mode manuel suit `auto`, sans `fallback`), `children-review.ts`
  (`scope`, canal), `shared/review.ts` (`ReviewScopeView`), `shared/ipc.ts`, `preload/api.ts`,
  `read-only-guard.ts` (lecture : sûr), `ReviewDialog.tsx`, textes fr/en ; e2e : attendre la portée
  avant « Lancer » (`relecture`, `travaux-groupe`, `filles`, `parcours-matinee`), étape
  « après un commit » dans `relecture`.
- D4 : `files/file-tree.ts` (`readLevel`), `workspace-files.ts` (`listWorkspaceFiles`).
- D5 : `shared/launch.ts` (`LAUNCH_FILES`, `LAUNCH_FORMAT_HELP`), scénario factice, e2e `launch`
  (`.bobine`), `session` garde `.bob` (ancien emplacement toujours lu), fiche 030.
- D9 : `work-card.ts` (`withoutSummary`), `WorkAnswer.tsx`.

Pas de nouvelle dépendance.

## Journal

- 2026-12-06 : fiche créée au numéro 330 (le lot B, fait en parallèle, prend le suivant).
- 2026-12-06 : **D1**. Fiches 177, 265, 267 relues : aucune raison de fond au comportement ; la 265
  le note en « Limites connues » (« Faire relire (dialogue) garde sa portée : … sinon le non
  commité (rien : refusé) »), sans justification. Remplacé par la décision du tech lead.
  Le repli `fallback` (5 derniers commits, de n'importe qui) reste propre à `@code-reviewer`.
  Essais : `review-target.test.ts` « recette rc.2 (fiche 330) … » (rouge avant : portée
  `uncommitted`, 0 fichier) et « sans `auto` … jamais les derniers commits » ;
  `children-review.test.ts` « « Faire relire… » juste après un commit … » (rouge avant) ;
  `ReviewDialog.test.tsx`, trois essais (rouges avant : portée jamais demandée, bouton actif).
- 2026-12-06 : **D4**. git ne liste pas `.worktrees/` quand l'exclusion de Bobine est posée
  (`.git/info/exclude`), mais un worktree créé autrement (l'agent, un ancien) l'est ; l'arbre, lui,
  montrait tout dossier ignoré. Essais `file-tree.test.ts` et `workspace-files.test.ts` (rouges
  avant).
- 2026-12-06 : **D5**. Essais `dev-servers.test.ts` (ordre `.bobine`, `.bob`, `.claude`) et
  `preview-tools.test.ts` (consigne : `.bobine/launch.json`, jamais `.bob/`), rouges avant. Les
  traces réelles (`__traces__`) et leur instantané gardent l'ancien texte : ce sont des relevés.
- 2026-12-06 : **D9** (ajouté au lot par le tech lead). Le texte réel de la recette n'est pas dans
  le dépôt : la redite est reconnue par paragraphe (mots en commun ≥ 80 %, ou l'avis entier dans un
  paragraphe au plus deux fois plus long — cas de l'agent factice vu sur la capture
  `265-relecture-remarques`), pas à l'intérieur d'un paragraphe plus long. Essais `WorkReview.test.tsx` « recette rc.2 (fiche 330) … » (rouge avant)
  et `work-card.test.ts` (`withoutSummary`).
- 2026-12-06 : **relecture du lot A** (D4, D5 acceptés ; D1, D9 refusés), corrigé :
  - D9 : la règle « 80 % de mots en commun » et « l'avis entier dans un paragraphe deux fois plus
    long » cachait de vraies remarques (« Rien à signaler, sauf test lent. », « retry absent », un
    numéro de ligne). Remplacée par l'inclusion stricte des mots ; blocs de code jamais touchés ;
    le scénario factice `relecture` ne redit plus l'avis avec des mots en plus (c'était lui, pas la
    règle, à corriger). Essais `work-card.test.ts` (contre-exemples, bloc de code), rouges avant.
  - D1 : `currentBranch` n'est plus appelée en manuel (une conversation sur `1.4` relisait toute la
    branche contre main, tous auteurs) ; `allOurs` vérifie chaque commit de la plage (`git log
    base..HEAD`, 500 au plus). Essais `review-target.test.ts` « revue du lot A » (branche, `git
    pull` avec fusion, fusion non-ff d'une fille gardée, sans `user.email`), `children-review.test.ts`
    (portée changée au clic refusée ; dialogue refusé pour un relecteur), `ReviewDialog.test.tsx`
    (commits non relus dits ; empreinte envoyée, portée recalculée après un refus). Rouges avant,
    sauf la fusion non-ff gardée (garde).
