# 314 — Le modèle courant absent de la liste annoncée par l'agent

- **Statut** : fait, en relecture
- **Dépend de** : 090 (puce du modèle), 108 (modèles retenus), 188 (accueil), 210 (carte
  « Modèle refusé »), 245 (modèle de l'essai, D16), 259 (`modelRefusedAtTurn`), 080 (journal)
- **Agents** : les deux, rien de propre à un agent (ADR-0011). Seul un réglage de catégorie
  `model` est lu : Bob n'en annonce pas, rien ne change pour lui. Vu avec OpenCode.
- **Trouvé par** : un utilisateur au travail, OpenCode sans ses modèles gratuits et avec un seul
  fournisseur interne (2026-11-30). Aucune trace réelle.

## Pourquoi

Le premier message après l'installation est parti vers `gpt-5.6`, un modèle que la passerelle du
fournisseur ne connaît pas. Bobine n'impose aucun modèle : l'agent choisit le sien au
`session/new`. Mais rien ne vérifie que ce modèle figure dans la liste qu'il annonce lui-même
(`options` du réglage). Bobine ne doit jamais laisser partir en silence un message vers un modèle
inconnu.

## Causes (lues dans le code)

- `currentModel` (`session-controls.ts`) rend `undefined` quand `currentValue` n'est pas dans les
  `options`, sans rien signaler ; la puce montre l'identifiant brut comme un modèle ordinaire.
- Le premier message est sans doute l'essai de l'accueil (`agent-readiness.ts`) : `useModel` laisse
  partir le message avec le modèle de la session, même absent des options. Hors du projet, dans un
  dossier jetable : rien ne le dit.
- Le refus au tour n'y est pas reconnu : `turnAuthBlocker` est appelé sans les réglages de la
  session, `modelRefusedAtTurn` (fiche 259) ne peut pas comparer le modèle → échec générique.
- L'agent de courte durée (`short-lived-agent.ts`) n'écrit rien dans `agents.log` ; le journal
  Détaillé ne dit jamais quel modèle une session a pris.

## Critères d'acceptation

- [x] `session/new`, `session/load`, `config_option_update` ou réponse à `set_config_option` :
  un réglage `select` de catégorie `model` dont `currentValue` n'est pas dans ses `options` est
  marqué `currentMissing` ; avis jaune dans le fil (une fois par valeur), puce « Modèle à choisir »
  (style d'alerte), jamais de choix automatique.
- [x] Tant que le modèle est à choisir : Entrée ou le bouton d'envoi n'envoient rien, la liste des
  modèles s'ouvre et le texte reste dans la saisie ; l'hôte refuse aussi (`prompt`) et la file
  attend. Un modèle choisi lève tout.
- [x] Essai de l'accueil : modèle de la session absent des options (et aucun modèle de la
  conversation à lui appliquer) → aucun message envoyé, état `model-missing`, carte qui nomme le
  modèle et propose de choisir un modèle de la conversation, puis relance l'essai.
- [x] Essai de l'accueil : refus du modèle au tour (`modelRefusedAtTurn`) reconnu → carte « Modèle
  refusé » avec « Choisir un autre modèle ».
- [x] Essai de l'accueil : il est dit que l'essai tourne dans un dossier vide, hors du projet.
- [x] Journal Détaillé : `session/new`, `session/load`, `set_config_option` (réponses) et
  `config_option_update` disent le modèle courant et le nombre d'options, « absent » le cas échéant.
- [x] L'agent de courte durée (essai de l'accueil, liste des sessions) écrit ses échanges dans
  `agents.log` (même relevé que les conversations, portée « agent · essai »).
- [x] Testé contre l'agent factice : scénarios `modele-absent` (au `session/new`) et
  `modele-absent-apres-maj` (après un `config_option_update`) ; essai de l'accueil avec modèle par
  défaut refusé, et avec les deux modèles (conversation et session) absents ; e2e qui joue
  `modele-indisponible` dans une conversation ; tests d'`acp-log`.

## Plan

Main :
1. `shared/agent.ts` : `SessionControl.currentMissing?: true`. `session-controls.ts` :
   `buildControls` le pose ; `missingModel(controls)` rend la valeur absente.
2. `agent-host.ts` : après l'ouverture (réglages de départ appliqués) et à chaque nouveau jeu
   d'options, avis `agentHost.modelMissing` une fois par valeur ; `promptTurn` refuse,
   `flushQueue` attend.
3. `onboarding/agent-readiness.ts` : `turnAuthBlocker` avec les réglages de la session d'essai ;
   pas de message si le modèle est absent (`state: 'model-missing'`).
4. `acp-log.ts` : résumé du modèle (`modèle X, N options` / `absent de N options`) sur les
   réponses de `session/new|load|resume|set_config_option` et sur `config_option_update`.
5. `short-lived-agent.ts` : relevé `AcpLog` et sortie d'erreur vers `agents.log`.

Renderer :
6. `ModelChip` : libellé « Modèle à choisir », classe `to-choose`, ouverture demandée par la
   saisie. `composer-view.ts` : `modelToChoose`. `Composer.tsx` : envoi retenu, liste ouverte.
7. Accueil : `Welcome` / `Onboarding` reçoivent le réglage du modèle de la conversation de
   l'accueil et `onSetControl` ; carte `model-missing` ; carte de refus avec choix ; phrase « hors
   du projet ».

Essais : scénarios factices, tests unitaires (session-controls, agent-host, agent-readiness,
acp-log, Composer, Onboarding), e2e `modele-absent` (conversation, avis, puce, envoi retenu, choix)
et `modele-indisponible` dans une conversation ; captures clair et sombre.

## Journal

- 2026-12-01 : fiche et plan.
- 2026-12-01 : fait selon le plan. Écarts :
  - l'avis et le refus vivent dans `model-missing.ts` (`ModelMissingWatch`) : `agent-host.ts` est
    plafonné à 1050 lignes (fiche 089) ;
  - l'avis est vérifié après les réglages de départ (modèle retenu appliqué à l'ouverture), pas sur
    la réponse brute du `session/new` : un modèle aussitôt remplacé n'est pas signalé ;
  - l'essai de l'accueil, au niveau « connecté ? », ne dit rien d'un modèle absent (il n'envoie
    aucun message de toute façon) ; seul l'essai « répond ? » s'arrête ;
  - le choix d'un modèle depuis l'essai se fait sur la conversation de l'accueil (sa puce), puis
    l'essai repart : il prend le modèle de la conversation (fiche 245). Sans réglage connu de la
    conversation, la carte dit de choisir le modèle dans la conversation après l'accueil ;
  - style de la puce dans `model-chip.css` (importé par `ModelMenu.tsx`), pas dans `styles.css` ;
  - `editQueued` et la remise d'un message (`useInbox`) partagent `appendRestored` : `Composer`
    reste sous 300 lignes.
  - Le `--changed` depuis `1.4` désigne toutes les suites (agent-host, i18n, agent factice touchés :
    256 tâches) ; joués en local : voir plus bas.
- 2026-12-01 : revue indépendante (`revue-314.md`), dix points corrigés, chacun avec un essai rouge
  puis vert :
  1. liste de modèles vide : jamais « à choisir » (`session-controls.test`, hôte `modele-liste-vide`) ;
  2. file retenue : repart dès que plus rien n'est à choisir (`applyControl` et `config_option_update`),
     avant tout nouveau message (hôte) ;
  3. commandes de l'app (`/model`, `/clear`…) jamais retenues ; seuls les envois à l'agent (Composer) ;
  4. pendant un tour, Entrée met le message en file, et la file dit attendre un modèle (Composer) ;
  5. accueil : un choix de modèle refusé est dit (`setError`) ; texte « n'a pas pu être pris pour
     l'essai non plus » (le modèle de la conversation peut être dans la liste et refusé) ;
  6. seul le premier réglage `model` est marqué (`session-controls.test`) ;
  7. avis retiré quand le modèle est corrigé (choix ou `config_option_update` hors tour) : nouvel
     évènement générique `notice-withdrawn` (avis à `topic`), scénario `modele-courant-absent-corrige` ;
  8. `recordAgent` (`agent-process.ts`) : relevé commun à `launchAgent` et à l'agent de courte durée
     (essai de journal de l'essai de l'accueil) ;
  9. « Envoyer maintenant » : agent prêt et modèle à choisir, la liste s'ouvre (Composer) ; l'hôte
     refuse aussi (`sendNow`) ;
  10. `modelControl` partagé (`@shared/models`), utilisé par `App.tsx` et `composer-view` ; essais
     `session/load`, agent sans réglage de modèle, au niveau de l'hôte.
- 2026-12-01 : e2e `modele-absent` rouge sur GitHub (macOS, clair) à l'étape Essai de l'accueil :
  vrai défaut. L'avis « modèle à choisir » arrivait dans la conversation de l'accueil, qui n'était
  plus « vide » : l'app remplaçait l'accueil par le fil au milieu de ses étapes. Correctif :
  `welcomeShown` (`welcome-shown.ts`) garde l'accueil tant qu'il est dû et que le fil n'a que des
  avis ; l'avis se voit dans le fil une fois l'accueil fini.
- 2026-12-01 : `modele-absent` vert en local, clair et sombre (captures `314-1` à `314-9`) ; les
  autres suites touchées sont jouées sur GitHub (`e2e.yml`).
- 2026-12-01 : seconde revue, trois points, chacun avec un essai rouge puis vert :
  - A : un avis à `topic` remplace ceux du même sujet (plus de doublon après « Relancer » ou une
    réouverture) ; au premier relevé d'un hôte neuf, l'ancien avis est retiré si le modèle est
    désormais proposé (agent avec réglage de modèle seulement : rien pour Bob) ;
  - B : « Envoyer maintenant » refuse d'emblée quand le modèle est à choisir (`sendNow`), avant
    toute annulation : le tour en cours n'est jamais coupé pour rien ; dans la file, le bouton est
    grisé pendant un tour, avec l'infobulle « Choisissez d'abord un modèle » ;
  - C : le bouton d'envoi prend la teinte d'alerte de la puce et se nomme « Choisir d'abord un
    modèle » ; il ouvre la liste.
  - revue UI : « Le message part dans un dossier vide… », paragraphe à part sous le message d'essai.
- 2026-12-01 : fusion de `1.4` (fiches 315, 317). `agent-host.ts` dépassait alors son plafond de
  1050 lignes : la requête `session/new` sort dans `session-requests.ts` (`newSessionRequest`), et
  les paramètres communs à l'ouverture et à la réouverture dans `sessionParams()`.
- 2026-12-02 : revue finale (`revue-314-final.md`), trois points, chacun avec un essai rouge puis
  vert :
  - réponse tardive à `ask_user` quand le modèle est à choisir : elle était retirée de l'attente
    puis refusée par `promptTurn`, donc perdue ; elle rejoint désormais la file comme sous le
    plafond de coût (`flushLateAnswer`) et part au choix du modèle (scénario
    `modele-absent-question`, essai dans `agent-host-late-answers.test.ts`) ;
  - texte anglais de l'essai : « The test runs in an empty folder… » ;
  - « Envoyer maintenant » grisé pendant un tour : son nom accessible reprend l'infobulle.
- 2026-12-02 : fusion de `origin/1.4` (fiche 318, découpe d'`agent-host.ts` en
  `agent-host-session-requests.ts` et `agent-host-incoming.ts`) : la découpe de 1.4 remplace la
  mienne (`session-requests.ts`, supprimé) ; les lignes de la fiche 314 dans `agent-host.ts`
  (relevés, `assertChosen`, file retenue, réponse tardive) sont reportées telles quelles.
- 2026-12-02 : chasse technique de la 1.4, **M1** : le message refusé au tour faute de connexion
  (D10), renvoyé à la réouverture de la session (`applySession` puis `resendBlocked`), partait sans
  regarder le modèle, alors que `prompt`, `sendNow`, `flushQueue` et `flushLateAnswer` le
  vérifient. Si la session rouverte annonce un modèle absent de ses options, le message est
  désormais retenu (`turnAuth.expect`, `TurnAuth.waiting`) et l'hôte passe à « prêt » : la puce
  « Modèle à choisir » s'ouvre, tout autre message est refusé, et dès qu'un modèle est choisi (par
  l'utilisateur ou par l'agent, `modelChosen`) le message retenu part une fois, avant la file.
  Scénario `modele-absent-apres-connexion` (option `models.afterLogin` de l'agent factice : le
  modèle de la session rouverte après la connexion). Essai
  `agent-host-model-missing-resend.test.ts`, rouge sur `f1d51651` (le message partait pendant la
  réouverture, l'hôte était « occupé ») puis vert ; le cas sans modèle absent repart comme avant.
- 2026-12-02 : contre-revue de la chasse 1.4, réserve de M1 : le message retenu ne vivait que
  dans `turnAuth`. « Relancer » (`Manager.restart`) le passe désormais au nouvel hôte
  (`takeHeldTurn`, `restoreHeldTurn`) : renvoyé à l'ouverture de la session, ou retenu encore si
  le modèle reste à choisir. Le message garde ses blocs d'origine (contexte, pièces jointes) et
  n'apparaît pas deux fois dans le fil, ce qu'une remise en file (`takeQueued`, texte seul)
  n'aurait pas permis. `restartable` (relance automatique, fiche 296) refuse tant qu'il attend.
  Le scénario `modele-absent-apres-connexion` propose après la connexion un seul modèle
  (`afterLoginOptions`) : celui de la conversation n'y est plus, l'app ne peut pas le remettre.
  Essai `agent-host-model-missing-resend.test.ts` (« Relancer »), rouge sur `204e8958` pour
  `restartable` puis pour la perte du message, vert ensuite.
- 2026-12-02 : chasse de la 1.4, deux défauts de l'avis de modèle, corrigés sur `1.4-314-fix` :
  - **texte faux** : l'avis d'un modèle retenu plus proposé (fiche 266) disait « Changez le modèle
    par défaut dans Réglages › Agents », réglage qui n'existe pas (le « défaut » est le dernier
    modèle choisi dans la puce, retenu par profil). Il dit désormais de choisir un autre modèle
    dans la liste des modèles, que les prochaines conversations reprendront ; cet avis et celui du
    modèle absent portent un bouton « Choisir un autre modèle » qui ouvre la liste (action
    `choose-model` de l'avis, `modelPick` des contrôles du tour) ;
  - **décision changée : un avis seul ne remplace plus l'accueil.** Avant cette fiche, tout avis
    faisait passer l'accueil au fil (`items.length === 0`) ; la correction de l'e2e (2026-12-01)
    n'avait gardé l'accueil que pendant celui du premier lancement, et ce journal disait « l'avis
    se voit dans le fil une fois l'accueil fini ». À l'usage (Qwen3 32B choisi, agent relancé sans
    lui, nouvelle discussion), l'accueil disparaissait derrière un avis : plus de suggestions ni
    de zone de dépôt pour une conversation où rien n'a encore été dit. Décision : tant qu'une
    conversation n'a que des avis, l'accueil reste, avis au-dessus de la zone de saisie, partout
    (avis de la 314 compris) ; dès le premier message, le fil, avis à leur place chronologique.
    Les avis sont posés par-dessus la place de la salutation (masquée, elle garde sa place) : la
    saisie ne bouge ni quand un avis arrive ni quand il part ; trop nombreux pour la place, ils
    défilent dans leur zone (`WelcomeNotices`), qui part de son bas : le dernier avis se lit en
    entier au-dessus de la saisie, et le bord derrière lequel il reste à lire s'estompe (revue des
    captures en petite hauteur : sans cela, le dernier avis était coupé au milieu d'une ligne).
    Captures avant / après (clair, sombre, Aurore ; fr, en ; un avis, deux avis, petite hauteur) :
    `314-10` à `314-14` de la suite `modele-absent`. L'avis du fil sort de `Transcript` dans
    `NoticeEntry`, pour servir aux deux.
- 2026-12-02 : revue UI de `22d64386` (`revue-314-fix-ui.md`), huit points corrigés :
  1. le bouton ouvre le sélecteur de modèle de la zone de saisie lui-même (`requestModelMenu`,
     écouté par `Composer`), plus une liste à lui partie en haut à droite de la fenêtre ;
  2. un seul bouton : un nouvel avis à bouton retire celui des avis d'avant (réducteur), qui
     restent en texte seul ; l'avis « plus proposé » sans modèle nommable ne dit plus « utilise le
     modèle par défaut de l'agent », qui contredisait l'avis du modèle absent ;
  3. « Choisir un modèle » quand aucun modèle n'est en cours (`currentMissing`), « Choisir un autre
     modèle » sinon ;
  4. un modèle choisi par l'utilisateur (`setControl`) émet `model-chosen` avant le relevé : l'avis
     à bouton reste comme trace, sans bouton ni sujet (plus jamais retiré), clos par une ligne
     grise « Modèle choisi : … » ;
  5. avis étroit : requête de conteneur sur l'avis, bouton sous le texte et aligné sur lui. Seuil
     600 px plutôt que les « environ 520 px » de la revue : l'avis du fil avec le panneau ouvert,
     cité par la revue, mesure environ 545 px ;
  6. cartes d'avis de l'accueil aux bords du cadre de la saisie (`--composer-overhang`) ;
  7. barre de défilement de la zone d'avis à part (6 px, `scrollbar-gutter: stable`) ;
  8. textes raccourcis, le bouton porte l'action : « … Le modèle choisi sera repris par les
     prochaines conversations. » ; avis du modèle absent : « … aucun message ne part avant le choix
     d'un modèle ».
  Essais : réducteur (2, 4), hôte (4), rendu de l'avis (1, 3, 4), saisie (1), e2e `modele-absent`
  (1 à 7, dont 5 avec le panneau latéral ouvert). Captures : `314-fix-captures/apres-v2/`.
- 2026-12-02 : seconde revue UI (`revue-314-fix-ui.md`, section v2), quatre points :
  1. un avis de modèle réglé devient une trace neutre (fond `surface-2`, texte gris, sans
     triangle), réduite à une phrase exacte au passé : « Le modèle « X » n'était plus proposé.
     Modèle choisi : Y. » ; l'avis remplacé, sans bouton, est réglé aussi, au passé sans « Modèle
     choisi » répété (`modelPending`, `closing`) ;
  2. à l'accueil, un avis réglé disparaît (`welcomeNotices`) ; la salutation revient, la saisie ne
     bouge pas ; dans le fil, la trace reste ;
  3. « Modèle choisi : … » prend le libellé de la puce (`shortModelName`) ;
  4. « Le modèle choisi sera repris par les prochaines conversations » n'est plus dans le texte de
     l'avis : ajouté au rendu, seulement sur l'avis qui porte le bouton.
  Capture `314-17` : fenêtre étroite, panneau ouvert, avis sous 520 px, bouton sous le texte.
  Essais : réducteur (1, 2 via `welcomeNotices`), hôte (3), rendu (1, 4), e2e (1 à 3, 314-17).
  Captures : `314-fix-captures/apres-v3/`.
- 2026-12-02 : auto-relecture avec la liste avant relecture (`outils-tl/liste-avant-relecture.md`) :
  - I6 : le bouton de l'avis est grisé quand l'agent n'est pas prêt (la puce ne s'ouvrirait
    pas), avec sa raison en infobulle et en `aria-description` ;
  - débordement trouvé sur la capture `314-17` : le bouton passé sous le texte prenait toute la
    ligne plus son retrait (barre de défilement horizontale) ; corrigé, essai « rien ne déborde » ;
  - e2e `modele-absent` étendue : largeurs 640, 760, 820 px et panneau à 340 px (I2), liste de
    7 modèles ouverte en bas de fenêtre (I3, `MOCK_MODELS`), clavier et focus (I5), aller-retour
    entre conversations (I7), contraste des traces mesuré dans les quatre thèmes (I1).
- 2026-12-02 : troisième revue UI (section v3), trois points :
  1. liste des modèles de la puce : ouverte du côté où il y a le plus de place (`menuRoom`,
     mesuré à l'ouverture), bornée à cette place, à 12 px au moins du bord ; le bord derrière
     lequel il reste des modèles s'estompe (`scroll-edges.ts`, partagé avec la zone d'avis).
     Le correctif 39d411de (`1.4-opencode-fix`) touche le même `ModelPopover` mais pour la carte
     (`avoidCollisions`) : il ne règle pas la puce, qui laissait déjà Radix retourner la liste vers
     le côté le plus étroit ; la fusion des deux branches demandera de réunir `side` et `anchor` ;
  2. liste ouverte depuis un avis et fermée sans choix : le focus revient au bouton de l'avis,
     anneau visible (`focusVisible`), pas à la puce ; après un choix, la règle de la puce ;
  3. bouton grisé : il se voit inactif (texte atténué), plus seulement `disabled` ; capture
     pendant un tour (pause du scénario `modele-courant-absent-apres-maj`).
- 2026-12-02 : quatrième revue UI (section v4), quatre points :
  1. bouton grisé : sa raison aussi sur une ligne visible sous lui, « Disponible à la fin de la
     réponse en cours » pendant un tour, « Disponible quand l'agent est prêt » sinon ;
  2. fondu de la liste des modèles : retiré de ce lot à la demande de la revue ; la fiche 323
     (`1.4-opencode-fix`) livre un fondu commun à tout `ModelPopover`, repris après sa fusion ;
  3. focus après un choix depuis un avis : tranché par la revue (il va à la saisie, l'avis perd
     son bouton) ; le choix est annoncé aux lecteurs d'écran (`aria-live` polite, « Modèle
     choisi : … »), seulement quand la liste a été ouverte depuis un avis ;
  4. capture du panneau agrandi (`314-18-un-avis-panneau-agrandi`).
- 2026-12-02 : revue UI v5 validée ; deux textes rendus exacts (I8) : le modèle devenu absent en
  plein tour, l'avis dit « le prochain message attendra le choix d'un modèle »
  (`agentHost.modelMissingMidTurn`), puisque le tour en cours finit ; pendant ce tour, l'invite de
  la saisie dit « Ajouter une suite (envoyée une fois le modèle choisi) »
  (`composer.placeholder.busyModelToChoose`), plus « envoyée à la fin de la réponse ».
