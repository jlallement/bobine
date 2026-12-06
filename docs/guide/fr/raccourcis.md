# Raccourcis clavier

Les raccourcis de Bobine, menu par menu. Ceux des menus marchent partout dans la fenêtre, même
quand le clavier est dans le terminal ou dans une page du navigateur intégré.

La même liste se trouve dans l'app : Aide › Raccourcis clavier (⌘/), ou Réglages › Raccourcis
clavier.

<a id="menus"></a>

## Raccourcis des menus

<!-- raccourcis:menus -->
| Raccourci | Commande | Menu |
|---|---|---|
| ⌘, | Réglages… | Bobine |
| ⌘N | Nouvelle conversation | Fichier |
| ⌘K | Rechercher une conversation | Fichier |
| ⇧⌘O | Reprendre une session… | Fichier |
| ⌥⌘B | Fenêtre rapide | Fichier |
| ⌘W | Fermer la fenêtre | Fichier |
| ⌘F | Rechercher… | Édition |
| ⌘G | Rechercher le suivant | Édition |
| ⇧⌘G | Rechercher le précédent | Édition |
| ⌘1 | Espace Code | Affichage |
| ⌘2 | Espace Discussion | Affichage |
| ⌘B | Barre latérale | Affichage |
| ⌘J | Panneau de droite | Affichage |
| ⇧⌘J | Agrandir le panneau | Affichage |
| ⌃` | Terminal | Affichage |
| ⇧⌘D | Modifications | Affichage |
| ⌘P | Filtrer les fichiers | Affichage |
| ⇧⌘Y | Voir l’arborescence | Affichage |
| ⌘0 | Taille réelle | Affichage |
| ⌘+ | Zoom avant | Affichage |
| ⌘− | Zoom arrière | Affichage |
| ⌃⌘F | Plein écran | Affichage |
| ⌘L | Aller à la zone de saisie | Conversation |
| ⌘. | Arrêter la réponse | Conversation |
| ⇧⌘A | Aparté… | Conversation |
| ⌥⌘↑ | Conversation précédente | Conversation |
| ⌥⌘↓ | Conversation suivante | Conversation |
| ⇧⌘U | Mon activité | Fenêtre |
| ⌘? | Aide de Bobine | Aide |
| ⌘/ | Raccourcis clavier | Aide |
<!-- /raccourcis:menus -->

<!-- si: finder -->
Les menus Édition et Fenêtre ont aussi les raccourcis habituels de macOS (⌘Z, ⌘C, ⌘V, ⌘A, ⌘M…).
<!-- si: !finder
Le menu ☰ (ou Alt) a aussi les raccourcis habituels d'édition (⌘Z, ⌘C, ⌘V, ⌘A…).
-->
Aide › Diagnostic… et Aide › Afficher le journal n'ont pas de raccourci.

<a id="fenetre-rapide"></a>

## Fenêtre rapide

⌥⌘B ouvre la fenêtre rapide depuis n'importe quelle app, même quand Bobine n'est pas au premier
plan. Pour changer ce raccourci : Réglages › Général › Fenêtre rapide, au choix ⌥⌘B, ⌥Espace,
⇧⌥Espace ou Désactivé. Si une autre app a déjà pris le raccourci, Bobine le dit sous le réglage ;
la fenêtre rapide reste dans le menu Fichier.

<a id="saisie"></a>

## Dans la zone de saisie

<!-- raccourcis:saisie -->
| Touche | Ce qu'elle fait |
|---|---|
| ↩ | Envoyer le message |
| ⇧↩ | Nouvelle ligne |
| ⇧⇥ | Changer de mode (agent, plan…) |
| Échap | Arrêter la réponse, fermer un menu |
| / | Commandes (en début de message) |
| @ | Joindre un fichier du dossier |
| ↑ | Dans une zone vide, reprendre le dernier message en attente |
| 1 à 9 | Choisir une réponse dans une question |
| ↑ ↓ | Vue Git : parcourir les fichiers |
| Espace | Vue Git : cocher le fichier |
| → ← | Vue Git : déplier ou replier le diff |
| ⌘A | Vue Git : cocher les fichiers affichés |
| ⌘↩ | Vue Git : committer les fichiers cochés |
<!-- /raccourcis:saisie -->

Dans la vue Git, ⇧Espace sur un fichier coche (ou décoche) tous les fichiers affichés du même état ;
sur un fichier en conflit, ↩ l'ouvre dans votre éditeur.

Dans les menus `/` et `@` : ↑ et ↓ changent de ligne, ↩ ou ⇥ choisissent (⇥ complète une commande
sans l'envoyer), Échap referme le menu.

<a id="dialogues"></a>

## Dans les dialogues et les remarques

⌘↩ valide sans quitter le clavier : « Lancer en parallèle… », « Faire relire… », une remarque sur
une ligne du diff, une remarque sur une page annotée. Échap ferme le dialogue.

Dans les réglages, ⌘F va au champ de recherche.

<a id="fichiers"></a>

## Dans l'onglet Fichiers

Dans le filtre :

| Raccourci | Ce qu'il fait |
|---|---|
| ↑ et ↓ | Résultat précédent, résultat suivant |
| ↩ | Ouvrir le fichier (à la ligne, avec `chemin:42`) |
| ⌘↩ | L'ouvrir dans votre éditeur |
| ⇧↩ | Le mentionner dans la zone de saisie |
| Échap | Effacer le filtre ; s'il est vide, revenir à la zone de saisie |

Dans un fichier ouvert :

| Raccourci | Ce qu'il fait |
|---|---|
| ⌘F | Chercher dans le fichier (↩ résultat suivant, ⇧↩ précédent, Échap fermer) |
| ⌃G | Aller à une ligne |

Voir aussi : [Panneaux](panneaux.md#fichiers).

<a id="navigateur"></a>

## Dans le navigateur intégré

Quand la page a le focus :

| Raccourci | Ce qu'il fait |
|---|---|
| ⌘+, ⌘−, ⌘0 | Zoomer la page, la dézoomer, la remettre à 100 % |
| ⌘L | Aller à la barre d'adresse |
| ⌘R | Recharger la page |
| ⌘[ et ⌘] | Page précédente, page suivante |
| Échap | Quitter le mode Annoter |

Quand la page n'a pas le focus, ⌘+, ⌘− et ⌘0 zooment toute l'interface de Bobine.

Voir aussi : [Panneaux](panneaux.md#navigateur).
