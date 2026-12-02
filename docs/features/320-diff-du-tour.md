# 320 — Diff du tour : « Toute la conversation | Ce tour »

- **Statut** : fait, en relecture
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
- C'est un outil de relecture : il ne coche rien et ne sert pas à choisir les fichiers du commit
  (la vue Git, fiche 312, reste le seul endroit où l'on coche).

## Décisions (tech lead, 2026-12-01, après la revue UI `revue-ui-320.md`)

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
- Heure, à droite du choix (N6) : toujours « depuis … » : « depuis 20:02 », « depuis hier,
  20:02 », la date pour un autre jour ; sans heure connue, « depuis le dernier message ». Tour en
  cours : la roue `LoaderCircle` devant (arrêtée par « Réduire les animations »). L'origine (votre
  message, consigne de Bobine, autre conversation) est dans l'infobulle. Trop long pour la
  rangée : sous le choix.
- Écritures sans diff (fiche 272) : montrées « sans totaux ».
- Remarques sur le diff déposées sur un tour précédent : absentes sous « Ce tour », jamais
  perdues (elles reviennent sous « Toute la conversation »).
- La pastille du panneau ne change pas.

## Seconde revue (feu vert, 2026-12-01)

- **N2. « Remis » propre au choix** : une annulation sous « Ce tour » marque le fichier remis
  dans ce choix seulement (clé : choix et chemin) ; textes propres au tour (« dans son état
  d'avant ce tour »), dans la confirmation, la note du diff et l'avis du fil. Essai : après une
  annulation sous « Ce tour », le fichier n'apparaît pas « remis » sous « Toute la conversation ».
- **N3.** La confirmation reste `changes-confirm` de l'app (même ordre des boutons, ↶ actif, les
  trois actions au survol) ; seul le texte change.
- **N4.** L'heure est poussée à droite par `margin-left: auto` (sans élément de remplissage) ; à
  340 px, « depuis 20:21 » tient dans la rangée (le libellé « en cours » de la maquette a disparu :
  pendant un tour, « Tour en cours » est dit à part). Capture e2e à 340 px en anglais.
- **N5.** Écritures sans diff : les textes de l'app (« modifié » sur la ligne, « · N sans totaux »
  au résumé).
- **N6.** Toujours « depuis … » ; l'origine (votre message, consigne de Bobine) en infobulle ; un
  seul format de date relative (« hier, 20:02 »).
- **N7.** Indicateur `LoaderCircle`, comme dans l'app.

## Critères d'acceptation

- [x] Choix « Toute la conversation | Ce tour » sous les vues, en vue Conversation seulement.
- [x] Les règles ci-dessus, chacune couverte par un essai (unitaire, composant ou e2e).
- [x] i18n fr et en ; e2e avec captures en clair, sombre et Aurore.

## Plan

- `TurnSummary.tsx` : extraire `eachTurn` dans `shared/` (même borne pour le pied et la vue).
- `shared/changes.ts` : `conversationChanges` sur les éléments du dernier tour ; compte des
  commandes du tour (outils `execute`).
- `main/conversations/branching.ts` : `revertChange` avec un début optionnel (début du tour),
  vérifié côté main ; IPC `changes:revert` étendu.
- `ChangesTab.tsx` : état `scope`, rangée du choix et heure, ligne des commandes, états vides.
- Agent factice : un scénario qui modifie le même fichier sur deux tours et lance une commande.


## Journal

- 2026-12-01 : fiche et maquette (avant : capture de l'e2e `parcours-matinee` ; après : cinq états
  en clair, sombre et Aurore). En attente de relecture avant de coder.
- 2026-12-01 : maquette reprise d'après la revue UI (`revue-ui-320.md`) et les décisions du tech
  lead : neuf états, ordre « Toute la conversation | Ce tour », ligne grise des commandes,
  annulation depuis le début du tour.
- 2026-12-01 : seconde revue, feu vert à quatre conditions (N1 à N4) ; fiche réparée et
  complétée avant le premier commit de code.
- 2026-12-01 : fait.
  - `shared/turns.ts` : `eachTurn` sorti de `TurnSummary.tsx` (même borne pour le pied et la vue),
    `lastTurn`, `commandsIn` (outils d'exécution partis, sous-agents compris ; une commande
    échouée compte, dans le doute).
  - Main : `revertChange(…, scope)` ; sous « Ce tour », `fileChangesSince` depuis le début du
    dernier tour, borne relue par le main, jamais reçue du renderer ; avis du fil propres au tour.
    IPC `changes:revert` avec `scope` (toute autre valeur : « toute la conversation »).
  - Vue : `TurnScope.tsx` (choix, « depuis … » à droite, origine en infobulle, ligne grise des
    commandes, états vides de l'app), `useChangeActions.ts` (annuler et ouvrir, « remis » par
    choix), `turn-scope.css`. La confirmation reste `changes-confirm` (N3) ; seul le texte change.
  - Essais : zéro perte sur deux tours (`branching.test.ts`), `TurnScope.test.tsx` (11 essais,
    dont l'égalité avec le pied du tour et le « remis » propre au choix), `ipc.test.ts` ; e2e
    `changes` (captures `320-ce-tour`, `320-annuler-ce-tour`, en français et en anglais, panneau
    par défaut) ; scénario factice `diff-du-tour`.

- **Seconde revue A** (2026-12-01) : le tour montré est désigné par son **rang** (le nombre de
  messages envoyés avant lui) et l'heure de son message (`TurnMark`, `turnMarkArg` côté IPC) ; le
  main le compare à son dernier tour. L'index de début divergeait entre le renderer (avis
  `local`) et le main, et l'annulation était refusée à tort (R7) ; un renderer resté sur le tour
  d'avant ne désigne jamais le suivant (R8). « Annuler » sous « Ce tour » entre dans l'invariant
  de la vue Git (`folder-push-invariant-ipc.test.ts`) : refusé, rien ne bouge ; accepté, seul le
  fichier change.

### Écarts

- **Remarques sur le diff** : sous « Ce tour », on ne pose pas de remarque (les remarques
  ancrent un rang de modification dans toute la conversation) ; celles déjà posées restent et
  reviennent sous « Toute la conversation ».
- **Après une annulation sous « Ce tour »**, une annulation sous « Toute la conversation » du
  même fichier refuse de toucher le fichier (il n'est plus celui que le fil a laissé) : dans le
  doute, rien n'est écrit, et l'avis le dit.
- **Capture à 340 px** : prise à la largeur par défaut du panneau, en français et en anglais ;
  « since 09:42 PM » y tient dans la rangée.

