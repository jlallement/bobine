# Worktrees

Un worktree git est un second dossier de travail du même dépôt, sur sa propre branche. Une
conversation dans un worktree travaille à part : l'agent y modifie ce qu'il veut sans toucher à
votre dossier, et vous pouvez en lancer plusieurs en parallèle. Bobine crée le worktree, montre ses
modifications et committe ce que vous cochez ; pour ramener le travail dans `main`, elle le demande
à l'agent.

Ici, vous pouvez :

- [ouvrir une conversation dans un worktree](#nouveau-worktree) ;
- [préparer chaque nouveau worktree](#preparation) : copier `.env`, lancer `pnpm install` ;
- [committer](#committer), puis [demander à l'agent de fusionner](#fusionner) ;
- [supprimer une conversation avec son worktree](#supprimer) ;
- retrouver les [worktrees orphelins](#orphelins) ;
- savoir [ce que Bobine fait avec git, et ce qu'elle laisse à l'agent ou au terminal](#git-garanties).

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
- `archive` est lancée dans le worktree juste avant que Bobine le supprime, avec sa
  conversation. Elle a 2 minutes au plus ; un échec n'empêche pas la suppression.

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
committer », « Fusionné dans main. »…). En dessous, les fichiers modifiés (rien n'est coché
d'office) et trois actions : **Committer**, **Demander à l'agent de fusionner** et **Ouvrir le
terminal**.

<a id="committer"></a>

## Committer

La vue Git ne coche rien d'office. Le menu **Ranger** classe les fichiers par **État** (**En
conflit**, **Modifiés**, **Renommés**, **Nouveaux**, **Supprimés**, chaque groupe avec sa case) ou
par **Dossier** ; un clic sur la ligne d'un fichier ouvre son diff.

1. Cochez les fichiers à committer. **Tout cocher**, la case d'un groupe et ⌘A ne cochent que ce
   qui est affiché. Un fichier apparu pendant votre relecture porte un petit point (« nouveau » au
   survol) et n'est jamais coché pour vous.
2. En bas, le pupitre propose le message : un sujet en anglais tiré des fichiers cochés, au format
   de Réglages › Général › **Message de commit** (Conventional Commits activé, gitmoji désactivé,
   avec un aperçu). **✦ Rédiger** demande le message à l'agent, qui l'écrit dans le champ, avec
   **Arrêter** : seulement quand vous cliquez, dans une session à part, qui coûte. Le réglage
   **Rédigé par l'agent**, désactivé, retire ce bouton.
3. **Committer** (ou ⌘↩).

Un fichier en conflit n'a pas de case et ne se coche jamais : ouvrez-le dans votre éditeur depuis
sa ligne (Entrée au clavier).

« secret ? » signale un fichier qui ressemble à un secret (`.env.local`…) : coché, un
avertissement s'affiche au-dessus du bouton, sans bloquer. Pendant qu'un agent travaille dans le
dossier, **Committer** est grisé, avec la raison. Au-delà de 500 fichiers, la vue montre les 500
premiers : committez le reste depuis un terminal.

Un fichier encore en conflit dans le dépôt (non fusionné) refuse le commit : résolvez le conflit
dans votre éditeur, ou demandez-le à l'agent, puis actualisez la vue. Des marqueurs de conflit
(`<<<<<<<`, `=======`, `>>>>>>>`) dans un fichier coché le font marquer « marqueurs ? », et
**Committer** demande alors **Committer quand même**. La même règle vaut pour **Committer** dans la
barre d'un worktree.

Pour défaire un commit, demandez-le à l'agent, ou faites-le dans un terminal.

« Committer » existe aussi hors worktree, dans la vue Git d'une conversation ordinaire.

<a id="fusionner"></a>

## Fusionner, pousser, ouvrir une PR : par l'agent ou le terminal

Bobine ne fusionne rien, ne pousse rien et n'ouvre pas de pull request. Ces gestes passent par
l'agent, qui les fait dans la conversation avec tout son contexte, ou par votre terminal.

**Demander à l'agent de fusionner.** Ce bouton, dans la vue Git d'un worktree et sur la carte des
[travaux délégués](conversations-filles.md), envoie une consigne à l'agent de la conversation
d'origine (à celui de la conversation elle-même si elle n'en a pas) : fusionner la branche
`bobine/…` dans la branche de base, résoudre les conflits, puis dire ce qu'il a fait. Le bouton
devient « Consigne envoyée à l'agent » ; la suite se lit dans le fil de cet agent.

Le bouton est grisé, et dit pourquoi au survol ou au focus clavier, quand :

- le worktree a des modifications non commitées : committez d'abord ;
- il n'y a rien à fusionner : la base a déjà tout ;
- un agent travaille encore dans le worktree : attendez la fin de son tour ;
- la branche de base est introuvable, ou le worktree n'est sur aucune branche.

Si l'agent a changé de branche ou l'a renommée, un avertissement le dit au-dessus des actions :
précisez-lui laquelle fusionner.

**Pousser, ouvrir une PR, résoudre un conflit, défaire un commit.** Demandez-le à l'agent dans la
conversation (« pousse la branche et ouvre une PR »), ou faites-le vous-même : **Ouvrir le
terminal** ouvre le terminal du système dans le worktree, et un fichier s'ouvre dans votre éditeur
depuis la vue Git.

<a id="supprimer"></a>

## Supprimer une conversation avec son worktree

Une conversation qui a un worktree se supprime comme les autres : elle va à la corbeille. La case
**Supprimer aussi le worktree et la branche** est cochée d'office seulement quand rien ne serait
perdu ; sinon, Bobine dit ce qui le serait (fichiers non commités, commits gardés nulle part
ailleurs, éléments ignorés par git).

Cochée, Bobine lance la commande `archive` si vous l'avez autorisée, puis supprime le worktree et
sa branche locale comme git le fait sans forcer :

- un worktree qui a des modifications, ou verrouillé (`git worktree lock`), est gardé ;
- une branche dont les commits ne sont pas fusionnés est gardée.

Ce qui est gardé est dit (« son worktree est gardé : … ») et rejoint la liste des
[worktrees orphelins](#orphelins). Rien n'est supprimé sur un dépôt distant.

Un worktree où rien n'a été fait disparaît tout seul à la fermeture de Bobine.

<a id="orphelins"></a>

## Worktrees orphelins

Un worktree sans conversation, corbeille comprise, reste sur le disque : par exemple quand git a
refusé de le supprimer. Réglages › Données › **Worktrees orphelins** les liste, en lecture seule ;
**Rechercher** relit la liste. Chaque ligne propose **Ouvrir le terminal** dans le worktree, ou
dit « dossier absent » si son dossier n'existe plus.

Bobine n'en supprime aucun : faites-le avec git dans le terminal (`git worktree remove`,
`git branch -d`), ou demandez-le à un agent.

<a id="git-garanties"></a>

## Git dans Bobine : ce qu'elle fait, ce qu'elle laisse

**Ce que Bobine fait**, seulement quand vous le demandez : créer le worktree d'une conversation,
committer les fichiers cochés, et supprimer un worktree avec sa conversation, sans forcer.
**Demander à l'agent de fusionner** n'écrit rien dans le dépôt : c'est l'agent qui fusionne.

**Ce qu'elle ne fait pas** : fusionner, résoudre un conflit, défaire un commit, mettre de côté
(`git stash`), pousser, ouvrir une PR ou une MR, suivre la CI. Demandez-le à l'agent, ou faites-le
dans votre terminal ou votre éditeur. Avant de lancer une commande `git`, Bobine la compare à la
liste de ce qu'elle lance vraiment : le reste (`push`, `fetch`, `stash`, `merge`, `gh`, `glab`…)
est refusé sans rien lancer, même écrit autrement (option abrégée ou groupée, alias). Bobine
n'envoie donc jamais rien vers un dépôt distant.

**Sur votre disque**, rien n'est supprimé sans avoir été annoncé, puis recompté au moment de
supprimer : modifications non commitées, commits gardés nulle part ailleurs (tête détachée,
sous-modules), éléments ignorés par git. Si quelque chose a changé entre-temps, rien n'est
supprimé et c'est dit.

**Ce que cette barrière ne garde pas** :

- les commandes que **l'agent** lance lui-même, dans son terminal, y compris les fusions et les
  poussées que vous lui demandez : il peut écrire `git push --force`. Avec IBM Bob, refusez-la
  [partout](conversations.md#regles-bob) ; avec OpenCode, réglez `permission` pour qu'il demande
  ([Agents](agents.md#autorisations)) ;
- les commandes de [préparation d'un worktree](#accord), que vous autorisez ;
- ce que vous lancez dans votre terminal.
