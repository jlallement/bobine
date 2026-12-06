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

- [x] **D1** Le lancement manuel relit la portée du mode d'office (fiche 267) : commits de la
  conversation depuis son début ou depuis la dernière relecture finie, non commité compris ; une
  branche qui n'est pas la principale, contre sa base. Sans le repli « les 5 derniers commits » :
  jamais le commit de quelqu'un d'autre.
- [x] **D1** Le dialogue annonce la portée réelle avant le clic (canal `conversation:reviewScope`) ;
  rien à relire : la phrase « Rien à relire : … » et le bouton désactivé, jamais d'erreur après coup.
- [x] **D4** `.worktrees` en tête d'une racine n'est listé ni dans l'arbre ni dans ⌘P (ni dans les
  mentions `@`) ; filtré par le main. Un dossier de ce nom ailleurs reste montré.
- [x] **D5** `.bobine/launch.json` lu d'abord, puis `.bob/launch.json` et `.claude/launch.json` ;
  consigne et format donnés à l'agent : `.bobine/launch.json`. Rien n'est déplacé.
- [x] **D9** L'avis d'ensemble une seule fois : un paragraphe de la réponse qui le redit (mêmes mots
  à 80 % près, ou tous ses mots avec au plus autant d'autres) n'est pas repris sous « Rien à
  signaler » / les remarques.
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
