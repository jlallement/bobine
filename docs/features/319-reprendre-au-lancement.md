# 319 — Reprendre où j'en étais au lancement

- **Statut** : en cours
- **Dépend de** : 243 (conversation rouverte au lancement), 029, 166, 226 (panneau de droite),
  050, 124, 250 (suivi du bas), 193 (fenêtre de rendu des longs fils), 158 (`bobine <dossier>`),
  148 (profil temporaire, réinitialisation)
- **Agents** : les deux (position de lecture et panneau gardés par Bobine, indépendants de l'agent)
- **Origine** : feuille de route 1.4, entrée X1 (« Reprendre où j'en étais au lancement », retenue
  le 30 novembre)

## Pourquoi

Chaque matin, on relance Bobine et on retrouve bien la conversation de la veille (fiche 243), mais
**tout en bas** de son fil : si on lisait une réponse plus haut, il faut la rechercher en remontant
un long fil. Et le panneau de droite s'ouvre de lui-même sur « Session » (fiche 166) même si on
l'avait fermé. X1 : rouvrir la dernière conversation **à sa position de lecture**, avec le panneau
tel qu'on l'avait laissé.

## Ce qui existe déjà (relevé du 2026-12-01)

- **Fenêtre** : taille et place retenues (`src/main/window-state.ts`).
- **Dernière conversation** : rouverte au lancement (fiche 243, `shownConversation` dans les
  réglages, `shown-at-launch.ts`) ; nouvelle conversation si elle est supprimée, archivée, si c'était
  un brouillon, ou si un agent ou un dossier est imposé.
- **Panneau de droite** : ouvert ou fermé, onglet, largeur tirée à la main retenus dans
  `bobine.panel` (stockage local, `usePanel.ts`, fiches 029 et 226) ; l'aperçu d'un document ne
  survit pas (fiche 052), l'agrandissement non plus (fiche 082). Mais l'ouverture d'office sur
  « Session » (fiche 166) rouvre au lancement un panneau qu'on avait fermé.
- **Position de lecture** : rien. Toute conversation s'ouvre en bas de son fil (`useThreadScroll`).

## Comportement retenu

Au lancement, la conversation rouverte par la fiche 243 :

- revient à **sa position de lecture** : le message (de l'utilisateur, ou une carte) le plus près
  du haut de la zone visible quand on l'a quittée, à la même distance du haut, au pixel près si la
  fenêtre a la même taille. Loin dans un long fil, ce message est rendu d'abord (fiche 193). La
  flèche « Aller en bas » dit que la suite est plus bas ;
- si elle était **en bas** (suivi du bas), elle s'ouvre en bas et le suit, comme avant ;
- retrouve **le panneau tel qu'on l'a laissé** : ouvert sur son onglet à sa largeur, ou fermé (pas
  d'ouverture d'office pour elle à ce lancement).

Ce qui ne change pas :

- La reprise ne vaut **qu'au lancement**, pour la conversation rouverte. Toute conversation choisie
  ensuite s'ouvre en bas (fiche 050), y compris celle-ci quand on y revient.
- La position est celle de la fenêtre principale ; une conversation à côté (fiche 036) n'en a pas.
- Un message envoyé ramène en bas (fiche 127) ; le suivi du bas reprend dès qu'on y revient.

Replis, sans erreur :

- **Conversation supprimée ou archivée** : nouvelle conversation (l'accueil), comme dans la fiche
  243 ; la position retenue d'une autre conversation ne sert pas.
- **Dossier de la conversation disparu** (supprimé, déplacé, worktree nettoyé) : nouvelle
  conversation (l'accueil) au lieu de la conversation avec l'avis « Dossier de travail
  introuvable ». **Écart à la fiche 243**, voulu par X1. La conversation reste dans l'historique ;
  la choisir montre l'avis, comme avant. Une discussion (fiche 224) recrée son dossier à l'envoi
  (fiche 272) : elle est rouverte.
- **Élément retenu introuvable** (fil modifié ailleurs) : le fil s'ouvre en bas.
- **Fil qui n'arrive pas** dans les 10 s : on n'attend plus, rien ne bouge.

Rien ne gêne :

- `bobine <dossier>` (fiche 158) : la conversation demandée s'ouvre par-dessus la rouverte ;
  aucune reprise ne s'applique à elle, et la rouverte, choisie ensuite, s'ouvre en bas.
- `--profil-temporaire`, `--reinitialiser`, « Recommencer à neuf » (fiche 148) : profil vide, rien
  de retenu (la position est dans le stockage local du profil, effacé par la réinitialisation comme
  `bobine.panel`).
- Premier lancement, accueil : rien de retenu, rien ne change.
- Agent absent ou qui ne démarre pas : la conversation rouverte s'affiche à sa position (lecture
  seule ou refus expliqué, comme fiche 243).

## Maquette

Avant de coder : captures de l'app actuelle (build de la branche `1.4`) avec la nouvelle suite
e2e, et ce qui est attendu.

- « Au moment de quitter » (= l'attendu après la relance) : `e2e/captures/…319-1-avant-de-quitter`.
- « Après la relance, aujourd'hui » : le long fil en bas, le panneau sur ce qu'il était.

(Liens et captures dans le journal.)

## Critères d'acceptation

- [ ] Relance après avoir lu le milieu d'un long fil (900 entrées, message hors du premier rendu) :
      la même conversation, le même message à la même place (±2 px), la flèche « Aller en bas ».
- [ ] La position tient après la relance (agent repris, fil mis en page) ; une autre conversation
      puis retour : en bas ; message envoyé : en bas, suivi du bas.
- [ ] Panneau : onglet et largeur tirée retrouvés ; fermé en quittant, fermé à la relance.
- [ ] Relance en bas : en bas.
- [ ] Conversation supprimée, dossier disparu : l'accueil, sans erreur.
- [ ] `bobine <dossier>`, agent qui ne démarre pas, profil neuf : rien ne gêne.
- [ ] Tests unitaires (règle, crochet, panneau, gestionnaire) ; e2e `reprise-lancement` (clair,
      sombre) contre l'agent factice.

## Plan

1. `src/renderer/src/reading-position.ts` : règle pure — forme retenue (`bobine.reading` : la
   conversation, en bas ou l'élément repère et son décalage), lecture et écriture prudentes, repère
   pris dans la zone qui défile, décision au lancement (attendre, rendre, rien).
2. `src/renderer/src/useReadingPosition.ts` : au lancement, la conversation rouverte revient à sa
   position par l'« aller à un message » de `useThreadScroll` (`reveal.go`, qui lâche le suivi du
   bas et fait rendre l'élément d'un long fil, fiche 193), puis le repère est amené au pixel ;
   ensuite, la position est écrite au défilement calmé, au changement de conversation et à
   `pagehide`. `useThreadScroll` n'est pas modifié (fiche 313 y travaille) : `useThreadReading`
   l'enveloppe.
   « Aller à » limité à la visite en cours : `useThreadScroll` garde la demande par conversation ;
   en revenant sur elle, le fil remonté la rejouait (constaté en lisant le code : déjà vrai du
   sommaire, rendu fréquent par la reprise). Le fil ne reçoit la demande que dans la visite où elle
   a été faite.
3. `App.tsx` : `useThreadReading` à la place de `useThreadScroll` (une ligne ; `App.tsx` est au
   plafond de 800 lignes).
4. `usePanel.ts` : `bobine.panel` retient aussi la conversation affichée ; au lancement, pas
   d'ouverture d'office (fiche 166) pour elle.
5. `src/main/conversations/shown-at-launch.ts` : dossier disparu → pas de réouverture
   (`folderGone`), sauf discussion.
6. Tests : unitaires (`reading-position`, `useReadingPosition`, `usePanel`, `shown-at-launch`,
   `manager` relance) ; e2e `reprise-lancement` (lancements enchaînés sur un profil jetable avec un
   long fil semé, `perf-fixtures.mjs`).
7. Fiche, index, CHANGELOG fr et en. Pas de texte d'interface nouveau (aucune clé i18n).

Aucune dépendance nouvelle. Pas d'ADR : stockage local comme `bobine.panel`, décision réversible.

## Journal

- 2026-12-01 — Fiche ouverte, existant relevé (ci-dessus), plan écrit.
