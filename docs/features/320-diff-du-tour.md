# 320 — Diff du tour : « Toute la conversation | Ce tour »

- **Statut** : maquette reprise, seconde relecture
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
- C'est un outil de relecture : il ne coche rien et ne sert pas à choisir les fic## Décisions (tech lead, 2026-12-01, après la revue UI `revue-ui-320.md`)

- Ordre « Toute la conversation | Ce tour », défaut à gauche, toujours « Toute la conversation ».
- Un tour : les éléments du fil après le dernier message envoyé à l'agent (le vôtre ou une
  consigne de Bobine), la **même borne que `eachTurn`** (réutilisée, pas de nouvelle fonction) ;
  un essai garantit que le résumé de « Ce tour » égale le pied du dernier tour dans le fil.
- **« Annuler » porte sur ce qui est affiché** : sous « Ce tour », le fichier revient à son état
  d'avant ce tour (`fileChangesSince` depuis le début du tour) ; sous « Toute la conversation »,
  rien ne change. Bloquant : un essai avec un fichier modifié par deux tours vérifie que le
  travail du tour précédent reste.
- Les commandes : une ligne grise (comme les alertes de la 312), seulement s'il y en a eu :
  « Ce qu'une commande a écrit n'apparaît pas ici. » / « Ce que N commandes ont écrit n'apparaît
  pas ici. », puis « Voir la vue Git » (lien de la couleur du texte, souligné, 4,5:1 au moins dans
  les trois thèmes). Dossier sans git : la phrase, sans lien.
- Tour en cours sans édition : « L'agent n'a encore modifié aucun fichier dans ce tour. » (pas un
  bilan), indicateur animé coupé par « Réduire les animations ». Tour fini sans édition : « Ce tour
  n'a modifié aucun fichier par un outil d'édition. ». État vide de l'app (`side-panel-empty`),
  avec « Voir toute la conversation ».
- File d'attente : quand la file envoie le message suivant, « Ce tour » passe au nouveau tour,
  vide au début, avec « Voir toute la conversation » (e2e). Plus tard : le pied d'un tour dans le
  fil ouvrira Modifications sur ce tour-là.
- Sous-agent en arrière-plan : ses éditions comptent dans le tour qui l'a lancé (rangées sous sa
  carte) ; écrites après le message suivant, elles n'apparaissent que sous « Toute la
  conversation ».
- Heure, à droite du choix : « depuis 20:02 » ; « en cours, 20:21 » ; « hier 18:40 » ou la date
  pour un autre jour ; « consigne de Bobine, … » pour une consigne de l'app ; sans heure connue,
  « depuis le dernier message ». Trop long pour la rangée : sous le choix.
- Écritures sans diff (fiche 272) : montrées « sans totaux ».
- Remarques sur le diff déposées sur un tour précédent : absentes sous « Ce tour », jamais
  perdues (elles reviennent sous « Toute la conversation »).
- La pastille du panneau ne change pas.

## Critères d'acceptation

- [ ] Choix « Toute la conversation | Ce tour » sous les vues, en vue Conversation seulement.
- [ ] Les règles ci-dessus, chacune couverte par un essai (unitaire, composant ou e2e).
- [ ] i18n fr et en ; e2e avec captures en clair, sombre et Aurore.

## Plan

- `TurnSummary.tsx` : extraire `eachTurn` dans `shared/` (même borne pour le pied et la vue).
- `shared/changes.ts` : `conversationChanges` sur les éléments du dernier tour ; compte des
  commandes du tour (outils `execute`).
- `main/conversations/branching.ts` : `revertChange` avec un début optionnel (début du tour),
  vérifié côté main ; IPC `changes:revert` étendu.
- `ChangesTab.tsx` : état `scope`, rangée du choix et heure, ligne des commandes, états vides.
- Agent factice : un scénario qui modifie le même fichier sur deux tours et lance une commande.

e Conversation).

## Journal

- 2026-12-01 : fiche et maquette (avant : capture de l'e2e `parcours-matinee` ; après : cinq états
  en clair, sombre et Aurore). En attente de relecture avant de coder.
