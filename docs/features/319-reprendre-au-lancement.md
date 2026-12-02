# 319 — Reprendre où j'en étais au lancement

- **Statut** : fait, en relecture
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
  fenêtre a la même taille, dès la première image (aucun saut). Loin dans un long fil, seule une
  tranche autour de ce message est rendue (fiche 193), la suite se rend en descendant. La flèche
  « Aller en bas » dit que la suite est plus bas, avec une **pastille** si le fil a reçu des
  éléments depuis (avis de la relance, compte rendu, suite) ;
- tant que son fil n'est pas arrivé, une **zone neutre**, jamais l'accueil d'une nouvelle
  conversation sous son titre ;
- si elle était **en bas** (suivi du bas), elle s'ouvre en bas et le suit, comme avant ;
- retrouve **le panneau tel qu'on l'a laissé** : ouvert sur son onglet à sa largeur, onglets dans
  le même ordre, ou fermé (pas d'ouverture d'office pour elle à ce lancement). L'ordre retenu vaut
  pour elle jusqu'au premier ✕ dans le panneau ; ensuite, l'ordre d'arrivée de la fiche 154 (un
  onglet qui revient se range à droite). Pendant la zone neutre, la barre d'onglets attend le fil
  (cachée) au lieu de basculer de « Session » en toutes lettres aux icônes.

Ce qui ne change pas :

- La reprise ne vaut **qu'au lancement**, pour la conversation rouverte. Toute conversation choisie
  ensuite s'ouvre en bas (fiche 050), y compris celle-ci quand on y revient.
- La position est celle de la fenêtre principale ; une conversation à côté (fiche 036) n'en a pas.
- Un message envoyé ramène en bas (fiche 127) ; le suivi du bas reprend dès qu'on y revient.

Replis, sans erreur :

- **Conversation supprimée ou archivée** : nouvelle conversation (l'accueil), comme dans la fiche
  243 ; la position retenue d'une autre conversation ne sert pas.
- **Dossier de la conversation disparu** (supprimé, déplacé, worktree nettoyé, disque pas encore
  monté) : nouvelle conversation, avec l'avis « “Titre” n'a pas été rouverte : son dossier … est
  introuvable. Elle reste dans l'historique. » (un seul avis, même si le dossier de la nouvelle
  conversation est le même). **Écart à la fiche 243** (qui la rouvrait avec l'avis « Dossier de
  travail introuvable »), demandé par le tech lead dans la commande de la fiche. Elle reste
  retenue, et sa position aussi, tant qu'on n'affiche pas une autre conversation enregistrée : le
  disque monté, le lancement suivant la rouvre. La choisir montre l'avis de la fiche 243. Une discussion (fiche 224) recrée son dossier à l'envoi
  (fiche 272) : elle est rouverte.
- **Élément retenu introuvable** (fil modifié ailleurs) : le fil s'ouvre en bas.
- **Fil qui n'arrive pas** : la zone neutre cède la place à l'accueil au bout de 5 s ; la reprise
  cesse d'attendre au bout de 10 s, rien ne bouge.
- **Le bas demandé** après une reprise (message envoyé, « Aller en bas », élément qui arrive
  pendant qu'on suit le bas) : la dernière page seulement, tout de suite ; les pages au-dessus se
  rendent en remontant, comme pour tout long fil (fiche 193). La flèche reste tant que le bas du
  fil n'est pas rendu. Le sommaire ou la recherche vers un message plus bas : une tranche autour
  de lui.
- **Premier geste** (molette, clavier, appui) pendant que la position se pose : il gagne.
- **Fin, ⌘↓, Ctrl+Fin** (le fil a le clavier) font comme « Aller en bas » ; arrivé au bas de la
  tranche à la main (barre de défilement), le fil n'est pas recollé en bas : la suite se rend sous
  ce qu'on lit, rien ne défile seul.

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

Captures dans `~/Dev/bobine-oss-wt/319-captures/` (hors dépôt), clair et sombre, faites par la
suite e2e `reprise-lancement` : sur un build de la branche `1.4` (avant) et de cette branche
(après).

- `1-en-quittant-*` : le long fil lu sur « Question 60 », panneau « Tâches » élargi — c'est
  l'attendu à la relance.
- `2-avant-relance-aujourdhui-*` : la 1.4 actuelle, relancée : le panneau est retrouvé, mais le fil
  est en bas (« Question 299 », carte « Où en était-on ? »).
- `3-apres-relance-*` : avec la fiche, la même vue qu'en quittant.
- `319-3` à `319-6` (clair) : agent qui ne démarre pas, `bobine <dossier>`, dossier disparu,
  conversation supprimée.

Écart de méthode : le code a été écrit en même temps que la maquette (pas après sa relecture) ;
rien de visuel n'est ajouté (aucun texte, aucun élément nouveau), seule la position change.

## Critères d'acceptation

- [x] Relance après avoir lu le milieu d'un long fil (900 entrées, message hors du premier rendu) :
      la même conversation, le même message à la même place (±2 px), la flèche « Aller en bas ».
- [x] La position tient après la relance (agent repris, fil mis en page) ; une autre conversation
      puis retour : en bas ; message envoyé : en bas, suivi du bas.
- [x] Panneau : onglet et largeur tirée retrouvés ; fermé en quittant, fermé à la relance.
- [x] Relance en bas : en bas.
- [x] Conversation supprimée, dossier disparu : l'accueil, sans erreur.
- [x] `bobine <dossier>`, agent qui ne démarre pas, profil neuf : rien ne gêne.
- [x] Relecture (2026-12-01), chaque point avec un essai rouge puis vert :
      1. 5 000 éléments repris près du haut : une tranche rendue (152 entrées), message à sa place
         en moins de 5 s ; jamais l'accueil avant le fil (film du relecteur : 0 image) ;
      2. dossier disparu : avis qui nomme la conversation et le dossier ; position et conversation
         retenues gardées pendant le brouillon du lancement ;
      3. pastille sur « Aller en bas » quand le fil a reçu des éléments depuis ;
      4. repère à sa place avant la première image (film : 0 image décalée, à 51, −40 et 140 px) ;
      5. panneau : `atLaunch` oublié dès qu'une autre conversation s'affiche ;
      6. changement de conversation : retenu « en bas » directement ;
      7. décalage relu borné (`MAX_OFFSET`), position posée juste avant de quitter retrouvée ;
      8. agent qui ne démarre pas avec une position au milieu, fenêtre redimensionnée, sommaire
         puis retour (e2e) ;
      9. ordre des onglets retrouvé.
- [x] Tests unitaires (règle, crochet, panneau, fenêtre de rendu, accueil, flèche, gestionnaire) ;
      e2e `reprise-lancement` (clair, sombre) contre l'agent factice.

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
- 2026-12-01 — Fait comme prévu (commits de la branche `1.4-319`).
  - Constaté en codant : la reprise passe par l'« aller à » de `useThreadScroll`, qui garde sa
    demande par conversation ; revenir plus tard sur la conversation la rejouait (le fil remonté).
    Déjà vrai du sommaire (fiche 173) ; corrigé sans toucher `useThreadScroll` (fiche 313 y
    travaille) : `useReadingPosition` ne passe au fil que la demande de la visite en cours.
  - Panneau : son état était déjà retrouvé (fiches 029, 226) ; seul manquait de ne pas l'ouvrir
    d'office (fiche 166) quand on l'avait fermé.
  - Preuves : unitaires `reading-position.test.ts`, `useReadingPosition.test.ts` (6), `usePanel`
    (2 nouveaux, dont un qui échoue sans le correctif), `shown-at-launch.test.ts`, `manager.test.ts`
    (dossier disparu, essai de la fiche 243 réécrit : il attendait la conversation rouverte) ;
    e2e `reprise-lancement` (clair, sombre) : sur le build de `1.4`, échec attendu à la relance
    (« Question 60 » non rendue, fil en bas).
  - `./scripts/verify` vert ; `pnpm build && pnpm e2e --changed` (toutes les suites : `App.tsx`
    est global) : 256/256 vertes, 12 min 50 s, sous le verrou partagé.
- 2026-12-01 — Relecture indépendante (`~/Dev/bobine-oss-wt/revue-319.md`), reprise sur `1.4` à
  jour (fusion de la 315) :
  - **Longs fils** : la reprise passait par l'« aller à » (`reveal.go`), qui rend tout jusqu'à la
    fin : la fiche 193 défaite. Désormais le fil s'ouvre sur une tranche autour du repère
    (`useEntryWindow`, option `around` : 40 entrées au-dessus, une page en dessous), et un second
    repère invisible, en bas, fait rendre la suite page par page. L'alignement se fait dans un effet
    de mise en page placé après ceux de `useThreadScroll` (inchangé) : avant la première image.
    Conversation enregistrée pas encore arrivée : zone neutre (`Welcome`, `loading`), plus
    l'accueil.
  - **Dossier disparu** : avis `conversations.notice.reopenFolderGone` (fr, en) ; `keepShown`
    (`manager.ts`) garde la conversation retenue pendant le brouillon du lancement ; le renderer
    n'écrit plus de position pour un brouillon. Fiche 243 annotée.
  - **Pastille** sur « Aller en bas » (`lastItemId` retenu avec la position ; clé
    `app.scrollDownSinceLast`).
  - Trouvé au film du relecteur, corrigé : la position rendue était réécrite « en bas » au moment
    où la reprise se terminait (effet du changement de conversation) ; essai unitaire.
  - **Ordre des onglets** : retenu avec le panneau (`order`), remis par `orderedLike` pour la
    conversation rouverte, oublié au premier ✕.
  - Preuves : unitaires rouges sur l'état d'avant (`useReadingPosition` 8, `usePanel` 2,
    `manager` 1, `useEntryWindow` par construction) ; e2e `reprise-lancement` rouge sur le build
    d'avant (ordre des onglets, pastille, avis du dossier) puis vert ; film du relecteur
    (`revue-film.mjs`, décalages 51, −40 et 140 px) : 0 image d'accueil, 0 image décalée, au
    lancement et au rechargement.
- 2026-12-01 (nuit) — Seconde relecture (section « Seconde revue » de `revue-319.md`) :
  - **A, majeur** : après une reprise sur un fil de 5 000 éléments, un message envoyé mettait 8,5 s
    à s'afficher et « Aller en bas » 10,7 s (pages rendues une à une jusqu'à la fin, fil qui défile
    seul) : régression de la fiche 127. Désormais, le bas demandé (`toEnd`, compteur passé au fil
    par `useThreadReading`, qui enveloppe `scrollToBottom` et `followSent` sans toucher
    `useThreadScroll`) remplace une tranche bornée par la dernière page ; idem pour un élément qui
    arrive pendant qu'on suit le bas. `bounded` (repère du bas présent, suivi par un
    `MutationObserver` des enfants du fil) garde la flèche tant que le bas du fil n'est pas rendu.
  - **B** : sommaire ou recherche vers un message sous la tranche : une tranche autour de lui.
  - **C** : le maintien de la position s'arrête au premier geste (molette, clavier, appui).
  - **D** : `.welcome-loading` rangée après `.welcome` ; zone neutre bornée à 5 s
    (`useThreadLoading`) ; ordre des onglets jusqu'au premier ✕ écrit ci-dessus ; barre d'onglets
    cachée pendant la zone neutre (`SidePanel`, `loading`).
- 2026-12-02 — Troisième relecture (`revue-319-v2.md`) :
  1. **Bloquant** : après une reprise, sommaire vers un message sous la tranche, puis « Aller en
     bas » ou envoi : le fil restait à 216 000 px du bas, tâche de 1,2 s, bulle jamais visible. La
     demande du sommaire restait posée et, la dernière page demandée, `useEntryWindow` rendait du
     message visé jusqu'à la fin. Elle est maintenant ponctuelle (appliquée quand elle change),
     comme `toEnd`. Essai unitaire (rouge avant) et étapes e2e « sommaire puis envoi » et
     « sommaire puis Aller en bas ».
  2. **Majeur** : au bas exact de la tranche, le fil défilait seul (152 → 3 753 entrées). Deux
     causes : le suivi du bas s'armait (`gap < 60`, y compris à `scrollend`), et Chromium prenait
     le repère du bas comme ancre de défilement (la page rendue juste avant lui le gardait à
     l'écran). Le suivi est relâché par `leave` dès qu'il s'arme au bas d'une tranche bornée
     (défilement et `scrollend`, `useThreadScroll` inchangé), et `.thread-newer` a
     `overflow-anchor: none`. Étape e2e : un saut au bas de la tranche, 2 s plus tard rien n'a
     défilé (rouge avant : 2 192 entrées, 43 752 → 247 077 px).
  3. **Essais** : chronomètre lancé dans la page au premier `pointerdown` ou `keydown` ; bas de la
     tranche atteint après un vrai geste (molette), le maintien de la reprise étant lâché.
  4. **Fin et ⌘↓** : comme « Aller en bas » quand la tranche est bornée (étape e2e Fin, 25 ms).
  5. **`bounded`** remonte du fil (`Transcript`, `onBounded`, remis à faux au démontage : page
     Activité, Tâches planifiées) ; plus de `MutationObserver`.
  6. **`ui.send`** (e2e) attend la bulle elle-même (un `data-item-id` plus récent), plus une hausse
     du nombre de bulles rendues.
  7. **Commit e71c8925** (« plain text reply for the send-after-resume step ») : avec `echo`, la
     relance ouvre une nouvelle session (« Agent factice a perdu sa session précédente »), l'app y
     joint l'historique de 5 000 éléments, et `echo` le rediffuse pendant plus de 20 s : le
     `ui.ready()` qui suit dépassait son délai. Artefact du scénario, pas un défaut de la 319 ;
     `streaming-texte` répond court, sans carte d'autorisation (`demo` en demande une).
- 2026-12-02 (nuit) — Contre-revue (`revue-319-v2.md`, « Contre-revue ») :
  - **A3** : sommaire vers un message, « Aller en bas », puis le même message de nouveau : rien ne
    se passait (la demande ponctuelle était comparée par son identifiant). La demande devient un
    jeton `{ id, seq }` (`RevealRequest`), numéroté par `useReadingPosition` à chaque « aller à »,
    comparé par `seq` dans `useEntryWindow` et dans l'effet qui amène l'élément à l'écran
    (`useSliceSignals`). Un élément hors de ce qui est rendu, au-dessus comme en dessous, rend une
    tranche autour de lui (au-dessus, c'était tout le fil depuis lui jusqu'à la fin, fiche 193).
    Essais unitaires (`useEntryWindow`, `useReadingPosition`) et étape e2e « le même message de
    nouveau dans le sommaire ».
  - `useBottomRequests` simplifié : `useEffectEvent` (React 19) au lieu des références recopiées
    par des effets.

