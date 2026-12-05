# ADR-0081 — Pousser et publier depuis la vue Git, sobrement ; rien de coché d'office

- **Statut** : accepté (décisions D1 à D10 et S2 de l'utilisateur, 2026-12-01) — remplacé par ADR-0085 (git light, fiche 329 : plus de « Pousser » ni de « Publier » ; D1 et D6 repris)
- **Date** : 2026-12-01
- **Fiches** : [312](../features/312-vue-modifications.md) ; complète
  [110](../features/110-cycle-worktrees.md), [123](../features/123-fusion-explicite-committer.md),
  [244](../features/244-committer-d-abord-fichiers-choisis.md) ; ADR-0056 inchangé (rédaction par l'agent)

## Contexte

Jusqu'à la 1.3, Bobine committait, mais ne poussait que pour ouvrir une PR depuis un worktree
(fiche 110). Hors worktree, il fallait un terminal. La vue Git cochait aussi tous les fichiers
d'office : à la recette 1.3, un testeur a commité un `.env.local` et un fichier écrit par l'agent
pendant sa relecture, sans les avoir vus. Le message proposé reprenait un titre de conversation en
français, coupé.

Les maquettes `1.4-git` (V1, « le pupitre ») et la revue UX ont fixé le cas simple. Reste à
décider ce que Bobine s'autorise à faire avec un dépôt distant, qui n'est pas qu'à l'utilisateur.

## Décision

1. **Rien n'est coché d'office** dans la vue Git ni dans « Committer d'abord ». Cocher toute une
   section ne se fait que sur une section dépliée ; ⌘A ne coche que ce qui est affiché ; au-delà de
   500 fichiers, plus aucun « tout ». Un fichier apparu pendant la relecture n'est jamais coché.
2. **Pousser** : seulement avec une branche suivie et des commits en avance, dans une conversation
   ordinaire (un worktree pousse déjà pour sa PR). `git push --porcelain <distant>
   refs/heads/<b>:<branche suivie>`, sans réseau avant (jamais de `fetch` ni de `pull`).
3. **Publier la branche** : seulement sans branche suivie et avec **un seul** dépôt distant
   (`git push -u <distant> <branche>`). Plusieurs distants : la commande à copier, Bobine ne
   choisit pas. `main`, `master`, `develop` : une confirmation, exigée aussi par le main.
4. **Jamais** de forçage, de `pull`, de `fetch`, de `--no-verify`, d'identifiants saisis
   (`GIT_TERMINAL_PROMPT=0`), d'option SSH posée, de « Committer et pousser », de raccourci clavier.
   Sortie en anglais (`LANGUAGE=C`, `LC_ALL=C`) pour lire le genre de refus ; délai de 180 s ; dans
   la file git du dépôt.
5. **Tout refus est montré tel que git l'écrit**, en entier (secrets masqués), avec « Ouvrir dans
   <éditeur> » (ou le terminal) avant la sortie. Bobine ne récupère et ne règle rien elle-même : dès
   que ça se complique, elle passe la main.
6. **Pendant un tour** qui écrit dans le dossier, commit et poussée sont refusés, dans
   l'interface et par le main.

## Alternatives écartées

- **Tout cocher, comme avant** — c'est ce qui a fait commiter l'invisible.
- **« Committer et pousser » en un clic** — un refus après un commit réussi mélange deux issues ;
  et la poussée sort du dossier de l'utilisateur, elle mérite son propre geste.
- **`fetch` avant d'afficher « Pousser »**, ou `pull --rebase` sur un refus — du réseau à chaque
  ouverture, des conflits réglés à la place de l'utilisateur : c'est le travail de son éditeur.
- **Choisir le distant quand il y en a plusieurs** (`origin` d'office) — Bobine ne sait pas lequel
  est le bon ; une erreur publie une branche au mauvais endroit.
- **Promettre « Crée origin/branche »** — la branche a pu apparaître depuis le dernier `fetch` ;
  la vue lit `refs/remotes/<distant>/<branche>` et dit « Suivre … et pousser » si elle existe.

## Conséquences

- Un clic de plus pour qui committait tout d'un coup : c'est voulu.
- Pas de récupération ni de résolution dans Bobine : une poussée refusée renvoie toujours à
  l'éditeur ou au terminal.
- Les essais de poussée tournent contre un `origin` nu local, jamais contre un vrai distant.
- À surveiller : les textes de refus de git ou des forges peuvent changer ; le genre deviné ne
  sert qu'à la phrase, la sortie brute est toujours montrée.
