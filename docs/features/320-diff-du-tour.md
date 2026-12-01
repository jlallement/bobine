# 320 — Diff du tour : « Ce tour | Toute la conversation »

- **Statut** : maquette à relire
- **Dépend de** : 021, 078, 272, 312
- **Agents** : les deux. Seuls les diffs des outils d'édition annoncés par ACP servent ; aucun
  champ propre à un agent (ADR-0011).

## Pourquoi

La vue « Conversation » de Modifications cumule tout ce que l'agent a écrit depuis le début. Après
un long échange, on ne sait plus ce que le dernier tour vient de changer. P4 de la feuille de route
1.4 (retenu le 30 novembre).

Maquette : `docs/maquettes/1.4-diff-tour/index.html` (captures « avant » dans `avant/`).

## Règles (décidées le 2026-12-01)

- Le diff du tour vient de ce que Bobine sait de façon fiable : les diffs des outils d'édition de
  ce tour dans le fil (même source que la vue Conversation, `conversationChanges`, bornée au tour).
- Ce qu'une commande shell a écrit n'y figure pas, et la vue le dit honnêtement, avec le chemin
  vers la vue Git.
- C'est un outil de relecture : il ne coche rien et ne sert pas à choisir les fichiers du commit.

## Critères d'acceptation

- [ ] Un choix « Ce tour | Toute la conversation » sous les vues, en vue Conversation seulement.
- [ ] « Ce tour » : les outils d'édition aboutis depuis le dernier message envoyé à l'agent, tour
      en cours compris ; « Depuis votre message de HH:MM ».
- [ ] Une ligne quand le tour a lancé au moins une commande : « n commandes de ce tour ont pu
      écrire d'autres fichiers : elles n'apparaissent pas ici. Voir la vue Git ».
- [ ] Rien d'édité : « Ce tour n'a modifié aucun fichier par un outil d'édition. »
- [ ] Remarques sur le diff, annulation, ouverture : identiques dans les deux choix.
- [ ] Essais unitaires (bornes du tour, sous-agents, commandes), composant, e2e, i18n fr et en.

## Questions soumises (maquette)

1. Choix par défaut : « Toute la conversation » (inchangé), tenu tant que la conversation reste
   ouverte (proposé).
2. Un tour commence au dernier message envoyé à l'agent (le vôtre ou une consigne de Bobine)
   (proposé).
3. La ligne des commandes n'apparaît que s'il y en a eu (proposé).
4. La pastille du panneau reste celle de toute la conversation (proposé).

## Plan

- `shared/changes.ts` : `turnItems(items)` (depuis le dernier élément `user`), `turnCommands`
  (outils `execute` aboutis ou en cours du tour) ; `conversationChanges` appelé sur la tranche.
- `ChangesTab.tsx` : état `scope` (non mémorisé au-delà de la conversation), choix segmenté,
  ligne « Depuis… », note des commandes (lien vers la vue Git), état vide.
- i18n fr, en ; CSS ; essais ; e2e (suite de la vue Conversation).

## Journal

- 2026-12-01 : fiche et maquette (avant : capture de l'e2e `parcours-matinee` ; après : cinq états
  en clair, sombre et Aurore). En attente de relecture avant de coder.
