# 312 — Vue Modifications : le pupitre, le message de commit, « Pousser » et « Publier »

- **Statut** : en cours
- **Dépend de** : 110, 123, 244, 246, 287, 300
- **Agents** : aucun. Tout passe par git ; seule la vérification du message rédigé par l'agent
  (fiche 246) vaut pour les deux agents (ADR-0011).
- **Décision** : ADR-0081 (pousser et publier depuis Bobine, sobrement).

## Pourquoi

À la recette de la 1.3, un testeur a commité des fichiers qu'il n'avait jamais vus : la vue Git
cochait tout d'office, `.env.local` compris, et un fichier écrit par l'agent pendant la relecture
partait avec le reste. Le message proposé reprenait un titre de conversation en français, coupé.
Une fois le commit fait, il fallait un terminal pour pousser.

La 1.4 refait la vue (V1, « le pupitre ») : rien n'est coché, les fichiers sont rangés par état,
le message est proposé par Bobine d'après les fichiers cochés, et le cas simple de la poussée se
fait d'un clic. Dès que ça se complique, Bobine passe la main à l'éditeur ou au terminal.

Références : maquettes `docs/maquettes/1.4-git/` (`index.html`, `note-fiche.md`), revue UX
(`revue-ux-vue-git-1.4.md`, décisions D1 à D10, S1 à S8), feuille de route 1.4 (P3).

## Critères d'acceptation

### Socle (E1 à E4)

- [ ] **E1** : pendant un tour qui écrit dans le dossier, « Committer » et « Pousser » sont grisés,
      avec la raison dessous ; le main refuse aussi (`changes:commit`, `worktree:commit`,
      `changes:push`).
- [ ] **E2** : « secret ? » (`looksSecret`) sur la ligne ; coché, un avertissement au-dessus du
      bouton, qui ne bloque pas.
- [ ] **E3** : un fichier apparu après l'ouverture n'est jamais coché ; il porte « apparu depuis »
      jusqu'au commit, et l'en-tête le dit une fois.
- [ ] **E4** : au-delà de 500 fichiers, « 500 premiers fichiers sur T : committez le reste depuis
      un terminal » ; plus aucun « tout » (case de section, « cocher les N », ⌘A).

### La vue (V1)

- [ ] Rien n'est coché à l'ouverture ; sections Modifiés, Nouveaux, Supprimés (une section vide
      n'est pas montrée), sans lettre M/U/D ; une section de plus de 20 lignes est repliée d'office.
- [ ] Chevron sur la ligne, et clic sur le nom : le diff se déplie sur place, chemin complet et
      `+a −d` en tête ; pas d'aperçu au survol.
- [ ] « cocher les N » et la case de section seulement sur une section dépliée (grisés sinon,
      infobulle « Dépliez pour cocher ») ; ⌘A ne coche que les lignes affichées.
- [ ] Dossier gris coupé au milieu d'après la largeur **mesurée** (« packages/…/src/ »), entier au
      survol ; un chemin qui tient s'affiche en entier.
- [ ] Barre de taille (5 cases, échelle log) ; `+a −d` au survol de la barre, et sur chaque ligne à
      partir de 440 px de panneau (requête de conteneur).
- [ ] Bascule « État | Dossier », non mémorisée : la vue s'ouvre toujours sur « État ». Mode
      Dossier : titres plats (« (racine) » d'abord), mot d'état (« nouveau », « supprimé » barré,
      « renommé »), « dont n nouveaux » dans l'en-tête.
- [ ] Pupitre vide : une seule phrase. Légende du clavier à la première ouverture seulement (croix),
      ensuite dans Réglages › Raccourcis clavier.
- [ ] En-tête sur une rangée : vues, branche, icône de l'éditeur (infobulle « Ouvrir dans
      <éditeur> » ; terminal sans éditeur), « Faire relire », « Actualiser ».
- [ ] « Committer d'abord » (`CommitChooser`) suit la même règle : rien de coché, rangé par état.

### Le message (P3)

- [ ] Réglages › Général › Message de commit : « Conventional Commits » (activé), « Gitmoji »
      (désactivé), aperçu en direct, « Rédigé par l'agent » (activé). Pour toute l'app.
- [ ] `proposeCommitMessage(files, style)` : le sujet seul, en anglais, d'après les fichiers cochés
      (`add` / `update` / `remove`, trois noms au plus puis « and N more ») ; type `feat` s'il y a un
      nouveau fichier de code, `docs` ou `test` si tous le sont, `chore` sinon ; portée = dossier
      commun net ; gitmoji après le type.
- [ ] La réponse de l'agent remplace le sujet tant que l'utilisateur n'y a pas touché ; remise au
      format (type, gitmoji), jamais rejetée. Le champ reste modifiable pendant la rédaction.
- [ ] Pastille du format par l'exemple (`type:`, `✨`, `Aa`) qui mène au réglage.

### « Pousser » et « Publier la branche »

- [ ] « Pousser » seulement avec une branche suivie et `ahead > 0`, hors worktree.
- [ ] « Publier » seulement sans branche suivie et avec **un seul** distant ; plusieurs distants :
      la commande à copier ; aucun : rien. `refs/remotes/<distant>/<branche>` lu sans `fetch` :
      « Suivre <distant>/<branche> et pousser » si elle existe, sinon « Publier sur <distant> »
      (jamais « Crée ») ; confirmation en place pour `main`, `master`, `develop`.
- [ ] `git push --porcelain`, `LANGUAGE=C`, `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, 180 s, dans la file
      git du dépôt ; jamais de forçage, `pull`, `fetch`, `--no-verify`.
- [ ] Succès en vert, « Défaire » disparaît ; tout refus : une phrase, « Ouvrir dans <éditeur> »
      avant la sortie, `git pull` à copier pour « fetch first », la sortie de git entière
      (`pre`, fondu à droite, `redact`), « Pousser » en contour.
- [ ] Retard au dernier `fetch` : une phrase de prudence seulement.

### Essais

- [ ] Unitaires : classement par état et par dossier, E3, E4, coupe au milieu, message proposé
      (toutes les combinaisons), remise au format de la réponse de l'agent, E1 côté main.
- [ ] « Pousser » et « Publier » contre un `origin` nu local : succès, refus `fetch first`, crochet
      `pre-push` qui échoue, deux distants (pas de bouton), référence distante existante.
- [ ] e2e `commit-choisi`, `worktree-cycle`, `git` revus (ils supposaient « tout coché ») ; une
      étape dans le parcours concerné.
- [ ] Scénarios d'agent factice pour chaque état de la vue.

## Plan

Fichiers neufs (aucune dépendance ajoutée) :

- `src/shared/commit-message.ts` (+ test) : `CommitStyle`, `proposeCommitMessage(files, style)`,
  `conformCommitMessage(message, files, style)` (remise au format de la réponse de l'agent),
  `formatSample(style)`, gitmoji par type.
- `src/shared/git-sections.ts` (+ test) : `sectionsByState`, `sectionsByFolder`, `middleCut`,
  `sizeBar`, `appearedSince` (E3), constantes `FOLD_FROM = 20`, `MAX_FILES = 500`.
- `src/shared/git-push.ts` (+ test) : `PushState` (ce que la vue sait de la branche : suivie,
  avance, retard, distants, référence distante), `PushOutcome`, `pushRefusal(stderr)` (le genre de
  refus d'après la sortie `--porcelain`), branches principales.
- `src/main/changes/folder-push.ts` (+ test sur dépôts jetables et `origin` nu) : `pushState`,
  `push`, `publish` ; `git` avec l'environnement fixé, dans la `RepoQueue` du dépôt.
- `src/renderer/src/components/panel/git/` : `GitView.tsx` (zones 2 et 3), `GitSection.tsx`,
  `GitRow.tsx`, `CommitDock.tsx` (zone 4 : sujet, pastille, « secret ? », Committer), `PushRow.tsx`
  (Pousser, Publier, refus), `useGitSelection.ts` (cases, E3, E4, ⌘A), `git-view.css`.

Fichiers modifiés :

- `src/main/changes/worktree-ipc.ts` : E1 (`assertFolderIdle` pour `changes:commit` et
  `worktree:commit`), canaux `changes:pushState`, `changes:push`.
- `src/main/changes/git.ts` : total réel au-delà de 500 (`total`).
- `src/shared/changes.ts`, `src/shared/ipc.ts`, `src/preload/api.ts`.
- `src/shared/preferences.ts` : `commitConventional` (vrai), `commitGitmoji` (faux).
- `src/shared/commit-draft.ts`, `src/main/conversations/commit-draft.ts` : consigne au format
  choisi, repli = `proposeCommitMessage`.
- `CommitForm.tsx`, `useCommitDraft.ts` : proposition de Bobine tout de suite, réponse de l'agent
  qui la remplace tant que le champ n'est pas touché.
- `ChangesTab.tsx`, `ChangesBars.tsx` (icône de l'éditeur), `FolderCommitBar.tsx` (remplacé par le
  pupitre), `CommitChooser.tsx` (rien de coché, rangé par état).
- `GeneralSettings.tsx`, raccourcis clavier, `fr.json`, `en.json`.
- Agent factice : scénarios `git-etats`, `git-apparu`, `git-500`, `git-tour-long`.
- e2e : `commit-choisi`, `worktree-cycle`, `git` ; captures.

Étapes (un commit chacune, `verify` vert) : 1. message proposé et réglages ; 2. classement et
sélection (shared) ; 3. E1 côté main ; 4. pousser et publier côté main ; 5. la vue ; 6. le
pupitre et la poussée dans la vue ; 7. `CommitChooser` ; 8. scénarios, e2e, captures ; 9. fiche,
ADR, CHANGELOG.

## Journal

- 2026-12-01 : fiche et plan écrits d'après les maquettes validées (`1.4-maquettes-git`).
