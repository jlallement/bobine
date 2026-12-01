# Note pour la fiche : committer et pousser depuis Modifications (1.4)

Maquettes : `docs/maquettes/1.4-git/index.html`. Sources : l'analyse du BA
(`analyse-ba-commit.md`) et la revue UX/UI (`revue-ux-vue-git-1.4.md`). L'utilisateur a pris dix
décisions le 2026-12-01 (D1 à D10) ; la seconde revue en a ajouté deux (chiffres à partir de
440 px, et S2 pour « Publier ») et six finitions (S1, S3 à S8). Le sujet 1 (P3) n'a pas changé.

**Agents** : aucun. Tout passe par git ; seule la vérification du message rédigé par l'agent
(fiche 246) vaut pour les deux agents.

## La vue (D1 : V1, le pupitre)

Quatre zones, sans hauteur ajoutée par rapport à la 1.3.

1. **Vues** — sur une rangée : Conversation, Git, la branche (qui cède la place), l'icône de
   l'éditeur réglé, « Faire relire », « Actualiser ».
   - L'icône de l'éditeur ouvre le dossier par `editorFolderLaunch`, ou le terminal s'il n'y a
     pas d'éditeur.
   - Son infobulle dit « Ouvrir dans <éditeur> » (D6).
2. **État** — la bascule « État | Dossier » et « k sur N cochés » ; dessous, « N changements
   depuis le dernier commit · +a −d ».
   - En mode Dossier, la ligne ajoute « dont n nouveaux ».
   - Les alertes y tiennent en une ligne : E1, E3, E4.
   - La légende du clavier ne s'affiche qu'à la première ouverture, avec une croix ; ensuite,
     elle est dans Réglages › Raccourcis clavier (D9).
3. **Changements** — par état (Modifiés, Nouveaux, Supprimés) ou par dossier.
   - Chaque ligne a une case, un chevron, le nom, le dossier en gris (mode État) et une barre de
     taille.
   - Le dossier gris est coupé **au milieu** (« packages/…/src/ »), comme les titres du mode
     Dossier, et entier au survol (S1). L'app ne coupe que d'après la largeur réellement mesurée
     de la ligne, jamais d'avance : un chemin qui tient s'affiche en entier.
   - Les chiffres `+a −d` sont au survol de la barre et en tête du diff. Ils reviennent sur chaque
     ligne quand le panneau fait au moins 440 px (requête de conteneur).
   - Le chevron ou un clic sur le nom déplie le diff sur place, avec le chemin complet et
     `+a −d` en tête. Il n'y a pas d'aperçu au survol (D2).
4. **Pupitre** — collé en bas. Il contient :
   - le sujet proposé ;
   - une pastille qui montre le format par l'exemple (`type:`, avec ✨ si gitmoji est activé,
     `Aa` pour une phrase simple) et mène au réglage ;
   - l'avertissement « secret ? » ;
   - l'action du moment : « Committer k fichiers » (⌘↵), puis « Pousser » ou « Publier la
     branche ».

   Pupitre vide : une seule phrase, « Cochez les fichiers à committer : Bobine proposera le
   message. » (D9).

## Les cases

- **Rien n'est coché par défaut.** L'état retenu est l'ensemble des fichiers **cochés par
  l'utilisateur**. Un fichier apparu après l'ouverture n'est jamais coché ; il porte « apparu
  depuis » jusqu'au commit (E3).
- « cocher les N » et la case de section ne marchent que sur une section **dépliée** ; ils sont
  grisés quand elle est repliée (infobulle « Dépliez pour cocher »). ⌘A ne coche que les lignes
  affichées (D3).
- Une section de plus de 20 lignes est repliée d'office.
- Au-delà de `MAX_FILES` (500), l'en-tête dit « 500 premiers fichiers sur T : committez le reste
  depuis un terminal ». Il n'y a alors plus aucun « tout » : ni case de section, ni « cocher les
  N », ni ⌘A (E4, D3).
- Repères : « secret ? » (`looksSecret`, E2) et « apparu depuis ». Rien de deviné : pas de
  « brouillon » ni de « temporaire », pas d'origine.

## La bascule « État | Dossier » (D10)

- Mode Dossier : un titre **plat** par dossier, jamais d'arbre.
  - Le titre porte le chemin, réduit à « premier/…/dernier/ » s'il est trop long, entier au
    survol.
  - « (racine) » vient d'abord, puis l'ordre alphabétique.
  - Un dossier a la même case, le même repli et le même « cocher les N » qu'un état.
- Pour que les nouveaux ne se perdent pas, l'état s'écrit en mot sur la ligne : « nouveau »,
  « supprimé » (nom barré), « renommé » ; une ligne sans mot est modifiée. « secret ? » est
  gardé, et l'en-tête dit « dont n nouveaux ».
- En mode État, il n'y a pas de lettre M, U ou D : la section le dit déjà (défaut 15).
- La bascule **n'est pas mémorisée** : la vue s'ouvre toujours sur « État ». Le rangement par
  état est le garde-fou de la refonte. Le choix tient tant que la vue reste ouverte ; il revient
  à « État » quand on change de conversation ou qu'on rouvre le panneau.

## Le message (D4, D5)

- Réglages › Général › « Message de commit » :
  - « Conventional Commits » (activé) ;
  - « Gitmoji » (désactivé) ;
  - l'aperçu en direct ;
  - « Rédigé par l'agent » (activé).
- Le gitmoji se place après le type : `feat(scope): ✨ …`.
- `proposeCommitMessage(files, style)` donne **le sujet seul**, en anglais, d'après les fichiers
  **cochés** uniquement, **sans corps**.
  - Verbes selon l'état : `add` (nouveau), `update` (modifié), `remove` (supprimé).
  - Trois noms au plus, puis « and N more » : par exemple
    `chore(core): add tokens.test.ts, update parser.ts, tokens.ts and 1 more`.
  - Type : `feat` s'il y a un nouveau fichier de code ; `docs` ou `test` si tous les fichiers le
    sont ; `chore` sinon.
  - Portée : le dossier commun, quand il est net.
- La réponse de l'agent remplace ce sujet tant que l'utilisateur n'y a pas touché. Elle est
  remise au format, jamais rejetée.
- **E1** : « Committer » et « Pousser » sont grisés tant qu'un tour écrit dans ce dossier, avec
  la raison dessous. Le main refuse aussi : `assertFolderIdle` avant `changes:commit` et
  `worktree:commit`.

## « Pousser » et « Publier la branche » (D7, D8)

- **Pousser** n'apparaît qu'avec une branche distante suivie et `ahead > 0`.
- **Publier** (`git push -u <distant> <branche>`) n'apparaît que sans branche suivie et avec
  **un seul** dépôt distant.
  - Avec plusieurs distants : la commande à copier.
  - Sans distant : rien.
- Avant d'afficher le bouton, Bobine lit `refs/remotes/<distant>/<branche>`, **sans `fetch`**
  (S2) :
  - si la référence existe, le bouton dit « Suivre origin/recherche et pousser » ;
  - sinon, il dit « Publier sur origin », avec la phrase « Envoie <branche> sur <distant> et la
    suit », sans promettre de « créer » ;
  - pour `main`, `master` et `develop`, une confirmation est demandée en plus, en place, sans
    boîte.
- Un libellé long passe sous la phrase, sans l'écraser.
- Avant le clic, une ligne dit : « Après la poussée (la publication), “Défaire” n'est plus
  possible. »
- La commande passe par `--porcelain`, `LANGUAGE=C`, `GIT_TERMINAL_PROMPT=0`, avec un délai de
  180 s, dans la file git du dépôt.
- Ce qu'elle ne fait jamais : forcer, `pull`, `fetch`, `--no-verify`, saisir des identifiants,
  « Committer et pousser ». Pas de raccourci clavier.
- Un succès s'affiche en **vert**, et « Défaire » disparaît.
- Un retard au dernier `fetch` donne seulement une phrase de prudence.
- **Tout refus** (distant en avance, branche protégée, authentification, clé SSH, crochet
  `pre-push`, règle du serveur) :
  - une phrase simple ;
  - « Ouvrir dans <éditeur> », son nom en clair, **avant** la sortie (S3) ;
  - pour un distant en avance, `git pull` à copier, en lien de la couleur du texte, souligné
    (S5) ;
  - la réponse de git **en entier** (`white-space: pre`, défilement horizontal signalé par un
    fondu à droite, secrets masqués par `redact`) (S4) ;
  - « Pousser » repasse en contour.

  Bobine ne récupère rien elle-même.
- Dans un worktree, la barre du cycle pousse déjà pour la PR ; « Pousser » reste réservé aux
  conversations ordinaires (Q8).

## Ce qui ne change pas

L'onglet « Conversation » de Modifications reste tel quel. Un dossier sans git n'a toujours pas de
vue Git. « Committer d'abord » suit la même règle (rien de coché, rangé par état, Q5).

## Essais à prévoir

- Le classement par état et par dossier, E3 et E4, en essais unitaires.
- E1 côté main, sur un vrai dépôt jetable.
- « Pousser » et « Publier » contre un `origin` nu local :
  - succès ;
  - refus `fetch first` ;
  - crochet `pre-push` qui échoue ;
  - deux distants (pas de bouton).
- Les e2e `commit-choisi`, `worktree-cycle` et `git`, à revoir parce qu'ils supposent « tout
  coché ».
