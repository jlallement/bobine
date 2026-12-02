# Worktrees

Un worktree git est un second dossier de travail du même dépôt, sur sa propre branche. Une
conversation dans un worktree travaille à part : l'agent y modifie ce qu'il veut sans toucher à
votre dossier, et vous pouvez en lancer plusieurs en parallèle. Quand le travail est prêt, Bobine
le ramène dans `main` sans passer par un terminal.

Ici, vous pouvez :

- [ouvrir une conversation dans un worktree](#nouveau-worktree) ;
- [préparer chaque nouveau worktree](#preparation) : copier `.env`, lancer `pnpm install` ;
- [committer](#committer), [pousser hors worktree](#pousser), [ouvrir une PR](#pr),
  [fusionner dans `main`](#fusionner) ;
- [nettoyer](#nettoyer) le worktree une fois fusionné ;
- retrouver les [worktrees orphelins](#orphelins) ;
- savoir [ce que Bobine fait avec git, et ce qu'elle ne fera jamais](#git-garanties).

<a id="nouveau-worktree"></a>

## Ouvrir une conversation dans un worktree

1. Sous la zone de saisie, cliquez sur le dossier (menu **Dossier de travail**).
2. Choisissez **Nouvelle conversation dans un worktree**.

Bobine ouvre une nouvelle conversation, avec le même agent et le même dossier, dans un worktree
neuf :

- la branche s'appelle `bobine/<date>-<heure>-<code>` ;
- le dossier est `.worktrees/<nom>` à la racine du dépôt (Bobine l'ajoute à `.git/info/exclude`,
  sans toucher à vos fichiers suivis) ;
- le worktree part du commit en cours du dossier d'origine.

L'entrée n'apparaît que dans un dépôt git qui a au moins un commit.

**La carte de départ.** En tête du fil, une carte dit de quelle branche et de quel commit part le
worktree. Si le dossier d'origine a des modifications non commitées, elle prévient : elles ne sont
pas dans le worktree. **Vue Git** ouvre l'onglet Modifications.

Dans la conversation, le dossier sous la zone de saisie montre la branche du worktree.

**Côte à côte.** Pour suivre deux conversations à la fois : dans le menu d'une conversation de la
barre latérale, **Ouvrir à côté**.

<a id="preparation"></a>

## Préparer chaque nouveau worktree

Un worktree neuf ne contient que les fichiers suivis par git : pas de `.env`, pas de
`node_modules`. Deux fichiers à la racine du dépôt le rendent prêt à l'emploi. Ils servent à toute
conversation dans un worktree, y compris les [travaux délégués](conversations-filles.md) et
les [tâches planifiées](taches-planifiees.md).

<a id="worktreeinclude"></a>

### Copier des fichiers ignorés : `.worktreeinclude`

Listez dans `.worktreeinclude`, avec la syntaxe de `.gitignore`, les fichiers ignorés par git à
recopier depuis le dossier d'origine :

```gitignore
.env
.env.local
config/secrets.json
```

Seuls les fichiers que git ignore vraiment sont copiés. Jamais les liens symboliques, ni ce qui est
hors du dépôt, ni un fichier déjà présent dans le worktree. Au plus 5 000 fichiers et 500 Mo.

Gardez ce fichier pour les petits fichiers de configuration : pour les dépendances, un motif comme
`node_modules/` atteint vite le plafond. Installez-les plutôt avec la commande `setup`.

<a id="worktree-json"></a>

### Lancer des commandes : `.bobine/worktree.json`

```json
{
  "setup": "pnpm install",
  "archive": "docker compose down"
}
```

- `setup` est lancée à la création du worktree, après la copie, à la racine du worktree. Elle a
  15 minutes au plus.
- `archive` est lancée dans le worktree juste avant que Bobine le supprime (« Nettoyer », ou
  suppression de la conversation avec son worktree). Elle a 2 minutes au plus ; un échec
  n'empêche pas la suppression.

Les deux sont facultatives. Chacune est **une** commande du shell, écrite en une chaîne (pour en
enchaîner plusieurs : `pnpm install && pnpm build`). Une liste, une autre clé ou un JSON invalide
sont ignorés sans message.

Les commandes reçoivent ces variables : `BOBINE_WORKTREE_SOURCE` (le dossier d'origine),
`BOBINE_WORKTREE_PATH` (le worktree) et `BOBINE_WORKTREE_BRANCH` (sa branche).

Bobine lit ces deux fichiers dans le dossier d'origine, modifications non commitées comprises.

<a id="accord"></a>

### Donner son accord

Les commandes viennent du dépôt : Bobine ne les lance jamais sans votre accord. La carte
**Préparation du worktree** du fil les montre, **À la création** et **À la suppression** :

- **Autoriser et lancer** : la commande `setup` tourne, avec son état et sa sortie dans la carte.
  L'accord vaut pour ce dépôt et pour ces commandes-là.
- **Continuer sans préparer** : rien n'est lancé dans ce worktree ; l'agent sait que la
  préparation n'a pas eu lieu.

Bobine redemande si une commande change, même entre l'affichage de la carte et votre clic : dans
ce cas, rien n'est lancé et la carte montre les nouvelles commandes.

![La carte « Préparation du worktree » : le fichier copié, les deux commandes et l'accord à donner](../images/fr/worktrees-preparation.png)

Un message envoyé avant l'accord attend : la carte le dit, et il part à la fin de la commande.
Pendant la commande :

- **Arrêter** arrête la commande ; les messages en attente partent ;
- **Continuer sans attendre** (quand un message attend) laisse la commande finir et envoie le
  message tout de suite.

Si la commande échoue, la conversation continue et l'agent le sait ; la sortie est dépliée dans la
carte. La liste des fichiers copiés se déplie aussi.

**Sans vous.** Un travail délégué ou une tâche planifiée n'attend pas l'accord : il part
sans la préparation, et le dit. Une commande déjà autorisée est lancée normalement.

**Retirer un accord** : Réglages › Confidentialité › **Autorisé sans demander**, ligne
« Préparation des worktrees · … », **Révoquer**. Voir [Réglages](reglages.md#autorisations).

<a id="vue-git"></a>

## La vue Git d'un worktree

Ouvrez l'onglet **Modifications** du panneau de droite (⇧⌘D), puis la vue **Git**. En haut : la
branche, son point de départ, et son état (« 2 commits sur la branche », « 3 fichiers à
committer », « Fusionné dans main »…). En dessous, les fichiers modifiés (rien n'est coché d'office)
et les actions.

<a id="committer"></a>

## Committer

La vue Git ne coche rien d'office. Les fichiers sont rangés par état (**Modifiés**, **Nouveaux**,
**Supprimés**) ou par **Dossier** ; un clic sur le nom ou le chevron déplie le diff.

1. Cochez les fichiers à committer. **Tout cocher**, « cocher les N » et ⌘A ne cochent que ce qui
   est affiché. Un fichier apparu pendant votre relecture porte « apparu depuis » et n'est jamais
   coché pour vous.
2. En bas, le pupitre propose le message : un sujet en anglais tiré des fichiers cochés, au format
   de Réglages › Général › **Message de commit** (Conventional Commits activé, gitmoji désactivé,
   avec un aperçu). Avec **Rédigé par l'agent**, la proposition de l'agent la remplace tant que
   vous n'y avez pas touché.
3. **Committer N fichiers** (ou ⌘↩).

« secret ? » signale un fichier qui ressemble à un secret (`.env.local`…) : coché, un
avertissement s'affiche au-dessus du bouton, sans bloquer. Pendant qu'un agent travaille dans le
dossier, **Committer** est grisé, avec la raison. Au-delà de 500 fichiers, la vue montre les 500
premiers : committez le reste depuis un terminal.

Un fichier encore en conflit dans le dépôt refuse le commit. Des marqueurs de conflit (`<<<<<<<`,
`=======`, `>>>>>>>`) dans un fichier coché le font marquer « marqueurs ? », et **Committer**
demande alors **Committer quand même**. La même règle vaut pour **Committer** dans la barre d'un
worktree et pour **Committer d'abord**.

**Défaire** annule le dernier commit, ses modifications redeviennent à committer. Il refuse un
commit déjà présent sur une branche distante, et un commit de fusion.

« Committer » existe aussi hors worktree, dans la vue Git d'une conversation ordinaire.

<a id="pousser"></a>

## Pousser et publier, hors worktree

Dans la vue Git d'une conversation ordinaire, quand rien n'est coché, le pupitre propose :

- **Pousser**, si la branche suit sa branche distante et a des commits à pousser ;
- **Publier sur <distant>**, si la branche n'est suivie nulle part et que le dépôt n'a qu'un
  distant (**Suivre <distant>/<branche> et pousser** si cette branche existe déjà là-bas). Pour
  `main`, `master` ou `develop`, une confirmation est demandée.

Bobine n'envoie que la branche : jamais de forçage, ni de récupération (`fetch`, `pull`), ni de
crochet sauté. Après la poussée, **Défaire** n'est plus possible. Pendant qu'un agent travaille
dans le dossier, **Pousser** est grisé.

Ailleurs (plusieurs distants, branche qui suit une autre branche ou un dépôt réglé à part), pas de
bouton : la commande `git push` est proposée à copier. Un refus du serveur (commits distants que
vous n'avez pas, branche protégée, crochet `pre-push`) est dit en une phrase, avec la réponse de
git en entier et **Ouvrir dans <éditeur>** (le terminal, sans éditeur) ; s'il manque des commits,
récupérez-les (`git pull`, à copier), réglez les conflits, puis poussez à nouveau.

Dans un worktree, la branche se pousse avec sa PR : voir [Ouvrir une pull request](#pr). Ce que
Bobine s'interdit sur un dépôt distant : [Git dans Bobine](#git-garanties).

<a id="pr"></a>

## Ouvrir une pull request

1. Cliquez sur **Ouvrir une PR**.
2. Relisez le **Titre** et la **Description** proposés.
3. Cliquez sur **Pousser et ouvrir la PR**.

Bobine pousse la branche, puis crée la PR avec la commande `gh`. Il faut
[`gh` installé et connecté à GitHub](depannage.md#gh) et un dépôt distant ; sinon, la raison
s'affiche sous les boutons. Ensuite, la vue Git suit la PR et sa CI : voir
[Suivi des PR et de la CI](suivi-pr-ci.md).

<a id="fusionner"></a>

## Fusionner dans `main`

Cliquez sur **Fusionner dans main** (ou le nom de votre branche de base). Le bouton est grisé tant
qu'il reste des modifications non commitées dans le worktree, ou s'il n'y a rien à fusionner ;
le survol, ou le focus au clavier, dit pourquoi.

Bobine met d'abord le worktree à jour avec la base si elle a avancé, puis avance la base.

**Conflits.** Si la mise à jour bute sur des conflits, la vue les liste fichier par fichier :

- **Laisser l'agent résoudre** : l'agent retire les marques de conflit ; sa résolution est
  commitée dans la branche, et rien n'entre dans la base sans vous. La vue le dit (« Conflit
  résolu par l'agent… ») : relisez la résolution (onglet **Conversation**, **Faire relire…**), puis
  **Fusionner dans main**. Dans une conversation en worktree qui n'est pas un travail d'une autre,
  cette note ne revient pas après une relance de Bobine, mais rien n'est fusionné sans ce bouton ;
- **Réessayer**, après les avoir résolus vous-même ;
- **Abandonner** : la branche revient comme avant.

**Le dossier principal a des modifications non commitées.** La fusion pourrait les écraser :
Bobine refuse de partir et liste les fichiers. Deux choix :

- **Committer d'abord** : un message est proposé, puis **Committer puis fusionner** ;
- **Mettre de côté** : seul ce qui gêne la fusion est rangé (`git stash`) le temps de la fusion,
  puis remis ; les fichiers non suivis qu'elle n'écrit pas restent en place. Si les modifications
  ne peuvent pas revenir sans conflit, le dossier reste tel que la fusion l'a laissé, elles restent
  intactes dans `git stash`, et la carte donne la commande qui les reprend
  (`git stash apply <hash>`).

Tant qu'un tour est en cours dans le dossier principal (agent qui répond ou attend votre accord),
**Committer puis fusionner** est refusé avant tout commit, avec la raison : réessayez une fois le
tour fini.

<a id="nettoyer"></a>

## Nettoyer

Une fois la branche fusionnée (ou sa PR fusionnée sur GitHub), **Nettoyer** archive la
conversation, lance la commande `archive` si vous l'avez autorisée, puis supprime le worktree et sa
branche locale. La branche distante reste (GitHub peut la supprimer lui-même, selon le réglage du
dépôt). Ressortie des archives, la conversation continue dans le dossier principal. S'il reste
des fichiers non commités, la question le dit (« 1 fichier non commité serait perdu ») et
**Garder** est le bouton par défaut. Nettoyer un travail délégué ouvert ramène à sa conversation
d'origine.

**Supprimer une conversation qui a un worktree** : la case **Supprimer aussi le worktree et la
branche** est cochée d'office seulement quand rien ne serait perdu ; sinon, Bobine dit ce qui le
serait.

Un worktree où rien n'a été fait disparaît tout seul à la fermeture de Bobine.

<a id="orphelins"></a>

## Worktrees orphelins

Un worktree dont la conversation a été supprimée reste sur le disque. Pour les retrouver :
Réglages › Données › **Worktrees orphelins**. **Nettoyer** supprime le worktree et la branche
que Bobine avait créée (jamais une branche à vous), après confirmation (Bobine dit s'il reste des
fichiers non commités ou des commits non fusionnés). La commande `archive` n'est pas lancée dans
ce cas.

Un gros worktree est mis de côté, puis effacé en arrière-plan. Si l'app est quittée pendant
l'effacement, il reprend au lancement suivant ; ce qui reste se voit dans la même liste, avec
**Reprendre**. Un worktree verrouillé (`git worktree lock`) resté mis de côté y a sa ligne, sans
rien effacer : **Remettre à sa place**, ou **Ouvrir le dossier** si sa place est prise.

<a id="git-garanties"></a>

## Git dans Bobine : ce qu'elle fait et ne fera jamais

**Ce que Bobine fait**, seulement quand vous cliquez : committer les fichiers cochés, défaire le
dernier commit, fusionner une branche de travail, et pousser **une** branche :

- **Pousser** et **Publier** : votre branche, vers la branche distante du même nom ;
- **Ouvrir une PR** : la branche que Bobine a créée pour le worktree.

Chaque poussée nomme sa destination (`refs/heads/<branche>:refs/heads/<branche>`), sans `+`, et
n'envoie ni étiquettes ni options de poussée du dépôt (sur GitLab : fusion d'office, suppression de
la branche). Un réglage du dépôt qui la détournerait (`remote.<distant>.push`, `pushurl`,
`pushInsteadOf`) ou lancerait un programme (`receivepack`, `vcs`) est refusé et nommé.

**Ce que Bobine ne fera jamais sur un dépôt distant** : supprimer une branche, forcer une poussée
(`--force`, `--force-with-lease`, refspec en `+`), pousser en miroir ou élaguer (`--mirror`,
`--prune`), fusionner une PR en supprimant sa branche. Avant de lancer une commande `git`, `gh` ou
`glab`, Bobine la compare à la liste de ce qu'elle lance vraiment : le reste est refusé sans rien
lancer, même écrit autrement (option abrégée ou groupée, alias). **Nettoyer** laisse la branche
distante en place. Localement, `git stash` ne sert que sous les formes de l'app : jamais `clear`
ni `pop`, et elle ne retire que l'entrée qu'elle vient de remettre.

**Sur votre disque**, rien n'est supprimé sans avoir été annoncé, puis recompté au moment de
supprimer : modifications non commitées, commits gardés nulle part ailleurs (tête détachée,
sous-modules, PR fusionnée), éléments ignorés par git. Si quelque chose a changé entre-temps, rien
n'est supprimé et c'est dit.

**Ce que cette barrière ne garde pas** :

- les commandes que **l'agent** lance lui-même, dans son terminal : il peut écrire
  `git push --force`. Avec IBM Bob, refusez-la [partout](conversations.md#regles-bob) ; avec
  OpenCode, réglez `permission` pour qu'il demande ([Agents](agents.md#autorisations)) ;
- les commandes de [préparation d'un worktree](#accord), que vous autorisez ;
- ce que le serveur fait de lui-même : un dépôt GitHub réglé pour supprimer la branche à la fusion
  la supprime quand Bobine fusionne la PR. La carte de la PR le dit avant.

**Pousser vous-même.** Quand Bobine ne propose pas de bouton, ou que la poussée est refusée,
poussez depuis votre terminal ou votre éditeur (**Ouvrir dans <éditeur>**) : la commande `git push`
proposée à copier ; s'il manque des commits distants, `git pull`, puis `git push`. Bobine ne force
jamais à votre place : forcer reste votre décision, dans votre terminal.
