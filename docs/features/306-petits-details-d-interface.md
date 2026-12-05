# 306 — Petits détails d'interface

- **Statut** : fait, en relecture — en partie remplacée par la fiche 329 (git light)
- **Dépend de** : 069 (bobine), 185 (mouvements), 191 (astuces), 024/149 (attentes), 027 (raccourcis), 264 (carte de groupe)
- **Agents** : les deux (rien de propre à un agent : états et réglages déjà connus de l'app)

## Pourquoi

Jérôme : « J'aime bien les petits détails qui font la différence », et les astuces ne sont pas
assez mises en avant (4 astuces contextuelles, derrière des déclencheurs rares). L'expert UX de la
chasse 1.3 a proposé des détails sobres (`trouvailles/ux.md`, « Idée waouh » et « Avis : les
astuces ») : ce lot en prend six, petits, génériques, qui respectent « Réduire les animations ».

## Critères d'acceptation

- [x] **Astuce du jour sur l'accueil** : une ligne calme « Astuce · texte, la touche en `<kbd>` ·
  Essayer » sous les suggestions, tirée parmi les fonctions jamais utilisées (ce que la liste des
  conversations sait déjà : tour de table, relecture, branche d'un message), sinon en rotation ;
  une nouvelle par jour ; « Essayer » fait la chose (ou ouvre la page du guide quand la fonction a
  besoin d'une conversation en cours) ; coupée par « Astuces de Bobine ». Pas de bulle, pas de
  compteur, rien pendant un tour (l'accueil n'existe que sur une conversation vide), rien juste
  après l'accueil du premier lancement (ses deux liens suffisent).
- [x] **« Pendant votre absence »** sur l'accueil : « 2 réponses à lire · 1 conversation vous attend », chaque
  partie est un lien vers la conversation concernée ; rien si rien n'attend. Calculé depuis les
  attentes déjà connues (fiche 024).
- [x] **La bobine se pose** à la fin d'un tour : dernier enroulement qui ralentit (~300 ms), à la
  place de l'indicateur, sans dépasser du bas du fil ; rien du tout avec « Réduire les animations ».
- [x] **Maintenir ⌘** (Ctrl hors macOS) ~600 ms : pastilles de raccourci sur les boutons qui en ont
  un, retirées au relâchement, à toute autre touche, au clic, quand la fenêtre change de taille
  ou perd le focus. Aucune touche avalée, aucun raccourci changé ; les boutons annoncent leur raccourci
  (`aria-keyshortcuts`), les pastilles sont décoratives (`aria-hidden`), sans focus.
- [x] **Copier → coche** : même retour partout (≈ 1,5 s), un seul crochet commun ; petite mise à
  l'échelle de la coche, coupée avec « Réduire les animations ».
- [x] **Fusion qui rentre** : après une fusion réussie de tous les travaux d'une carte de groupe,
  leurs lignes se replient sous « Afficher les N travaux » ; reste le bilan « ✓ … fusionnés dans
  main » et « Nettoyer » (archiver et supprimer les dossiers de travail déjà fusionnés), avec
  l'éclair des diffs (`diff-flash`) à l'instant de la fusion.
- [x] Tests de composants pour chaque détail (apparition, disparition, animations réduites,
  clavier, accessibilité) ; tests de caractérisation d'abord.

## Plan

1. Astuce du jour : `src/renderer/src/home-tips.ts` (catalogue, tirage pur), `components/home/HomeTip.tsx`,
   clés `homeTip.*` fr/en, sujets d'aide `restart`, `annotate`, `devicePreview`
   (`help-topics.ts`), canal `quick:show` (main, preload, garde lecture seule) pour « Essayer » de
   la fenêtre rapide. Branché dans `Welcome` par deux props `away` et `tip` (App reste sous son plafond).
2. « Pendant votre absence » : `components/home/AwayLine.tsx` sur `inboxEntries` (`@shared/inbox`).
3. Bobine qui se pose : `TurnFooter` (fin de tour vue), `SpoolMark` (`motion="settle"`), CSS.
4. Pastilles ⌘ : `Tip` (`data-shortcut-keys`, `aria-keyshortcuts`), `ariaKeyShortcuts` dans
   `@shared/shortcuts`, `components/common/ShortcutBadges.tsx` monté dans `main.tsx`.
5. Copier → coche : `components/common/useCopyFeedback.ts`, `CopyButton`, `CommandBlock`,
   `CappedText`, `AboutWindow`.
6. Fusion qui rentre : `WorkGroup` (repli), `SubtasksMerge` (« Nettoyer » après fusion), CSS.

Pas de nouvelle dépendance.

## Journal

- 2026-11-29 : fiche ouverte, plan écrit.
- 2026-11-29 : fait, en six petits morceaux, tous génériques (aucun code propre à un agent).
  - **Astuce du jour** (`home-tips.ts`, `components/home/`) : catalogue de 7 astuces, chacune
    vérifiée dans le code et le guide — tour de table (`/roundtable`, Code seulement), faire
    relire (onglet Modifications, `⇧⌘D` lu dans `SHORTCUTS`), repartir d'un message (Modifier /
    Réessayer), fenêtre rapide (le raccourci réglé et accepté, lu dans `settings.quickEntry` ;
    absente si « Désactivé » ou refusé), aide (`⌘?`), annoter une page et taille d'écran du
    navigateur (Code seulement). « Déjà utilisée » lu dans la liste des conversations
    (`roundtable`, `reviewOf`, `branchedFrom`) ; les autres tournent. Tirage pur : numéro du jour
    local modulo les astuces possibles. « Essayer » : `/roundtable ` dans la saisie (comme les
    suggestions, sans envoyer), la fenêtre rapide (nouveau canal `quick:show`), l'aide ; pour les
    fonctions qui demandent une conversation en cours, « Voir comment » ouvre la page du guide
    (sujets d'aide `restart`, `annotate`, `devicePreview`). Pas de fermeture ni de compteur : le
    réglage « Astuces de Bobine » la coupe ; rien juste après l'accueil du premier lancement.
  - **« Pendant votre absence »** (`AwayLine`) : sur `inboxEntries` (fiches 024, 149), groupé
    par attente (vous attend, en erreur, réponses à lire), dans l'espace courant, sans brouillon,
    archive, conversation ouverte ni participant de tour de table ; le lien ouvre la plus ancienne.
  - **Bobine qui se pose** (`SpoolSettle`, `motion="settle"`) : seulement au passage `busy` →
    `ready` dans la même conversation ; à la place de l'indicateur, dans le flux, décorative,
    retirée à la fin de son animation ou 600 ms après ; rien avec « Réduire les animations » (ni
    montée, ni CSS), ni pour une erreur, un agent arrêté ou une action demandée.
  - **Pastilles ⌘** (`ShortcutBadges`, monté dans `main.tsx`) : `Tip` porte maintenant
    `aria-keyshortcuts` (`ariaKeyShortcut`, `@shared/shortcuts`) et `data-shortcut-keys` sur les
    boutons qui ont une commande du menu. 600 ms d'appui sur ⌘ seul (Ctrl hors macOS) ; retirées
    au relâchement, à toute autre touche, au clic, au redimensionnement, à la perte du focus.
    Écouteurs passifs en capture : aucune touche empêchée ni arrêtée. Conflits vérifiés : tous
    les accélérateurs du menu ont une touche en plus du modificateur ; seul autre geste sur un
    modificateur seul, Alt du menu ☰ (fiche 145), indépendant.
  - **Copier → coche** (`useCopyFeedback`) : `CopyButton` (1,2 s → 1,5 s), la commande d'une
    carte et « Copier tout » partagent le crochet ; presse-papiers absent : échec dit, pas
    d'exception ; copie finie après démontage : rien. Coche `copy-check` (mise à l'échelle 120 ms).
    « Copier les infos techniques » d'À propos garde ses 2 s (fixées par son essai), coche comprise.
  - **Fusion qui rentre** (`WorkGroupFold`) : la carte de groupe se replie quand ses travaux
    lancés (deux au moins) sont dans la base par la même fusion finie et le sont encore (les
    autres lignes : refusées, faites ici ou expirées) ; les lignes restent dans la page (`hidden`).
    « Nettoyer » passe par le même canal que l'onglet Git (`worktree:cleanup`), seulement pour les
    travaux dont la branche est entièrement dans la base et le dossier sans modification ; un par
    un, un refus arrête la suite et se dit. Éclair `diff-flash` sur le bilan, seulement quand la
    fusion réussit sous les yeux.
  - Écarts au plan : la phrase « ✓ 2 travaux fusionnés » reste celle du bilan existant (au pied,
    même texte, même `data-testid`) plutôt qu'une nouvelle ligne ; « Nettoyer » ne relance pas une
    fusion (elle aurait posé « 0 fusionné, 2 déjà à jour » dans le fil). Les canaux de la fenêtre
    rapide sont sortis dans `quick-ipc.ts` (plafond de 800 lignes d'`ipc.ts`). La configuration
    des essais lit trois feuilles de plus en `?raw` (`vitest.config.ts`) pour vérifier « Réduire
    les animations » dans la cascade.
- 2026-11-30 : deux défauts vus par la suite e2e complète sur GitHub, corrigés à la cause.
  - `tour-de-table` (clair et sombre), « menu ancré au-dessus de la saisie » : l'accueil est centré
    verticalement ; la ligne d'astuce sous les suggestions le remontait d'une demi-ligne, la place
    au-dessus de la saisie (fenêtre de 820 px) passait sous le seuil du menu des participants
    (260 px, `RoundtableLine`), qui s'ouvrait alors dessous, sur les suggestions et l'astuce.
    Correction : l'astuce du jour prend la place de l'astuce du profil (`welcomeHint`, seulement
    l'agent factice), comme le proposait l'expert UX ; même marge. L'accueil garde la hauteur
    déjà validée. Conséquence : avec l'agent factice (essais e2e), pas d'astuce du jour.
  - `browser`, « planche reçue : le fil reste en bas » : la bobine posée en absolu sous un
    conteneur sans hauteur dépassait de 22 px du bas du fil (dernier enfant de la colonne, sans
    marge basse) le temps du geste ; le fil n'était plus « en bas ». Correction : la bobine prend
    la place de l'indicateur dans le flux (mêmes marges), rien ne dépasse.

### 2026-11-30 — revue d'intégration (« Pendant votre absence »)

- **Soupçon prouvé puis corrigé** : `awayGroups` appelait `inboxEntries` sans le détail des
  attentes ; « la plus ancienne » était triée sur `updatedAt` (dernière modification), pas sur le
  début de l'attente comme la liste (fiche 149). Le lien ouvrait donc parfois une conversation qui
  attendait depuis moins longtemps. `awayGroups` reçoit `attentionDetails` (par `useHomeExtras`,
  depuis `App`) ; détail absent ou d'une autre attente : l'heure de modification, comme avant.
- **Essais** (`home.test.tsx`) : preuve rouge (deux groupes, ordres de modification et d'attente
  inversés), détail absent, vide ou périmé (comportement d'avant), crochet qui transmet le
  détail ; les essais existants inchangés.


### 2026-11-30 — sommaire juste après une réponse (e2e `fun`, `degrade-haut` sur GitHub)

- **Constat** : deux passes GitHub sur l'intégration, deux rouges différents du sommaire, chacun
  dans un seul thème : `fun` (clic sur le 1er message : le fil reste en bas, capture à l'appui),
  `degrade-haut` (message 41 à −4968 px : le fil est resté en bas). Les deux cliquent dans le
  sommaire peu après la fin d'un tour.
- **Cause** : le sommaire défile doucement vers le message (`scrollIntoView`). Ses premières
  images restent à moins de 60 px du bas : `onScroll` reprenait alors le suivi du bas
  (`useThreadScroll`), et un fil qui change de taille à ce moment-là le ramenait en bas, ce qui
  arrêtait le défilement. Depuis `c34157b9`, la bobine qui se pose est dans le flux à la place de
  l'indicateur : le bas du fil rétrécit 360 à 600 ms après la fin du tour, en plein dans ce
  moment ; avant, il rétrécissait à la fin du tour. Le défaut existait déjà pour tout changement de
  taille (image chargée, élément rendu) et pour « message à rendre » (fiche 193), qui lâchait le
  suivi mais le voyait repris par la première image.
- **Correctif** (`useThreadScroll.ts`, `ConversationOutline.tsx`, `App.tsx`) : `leave()` lâche le
  suivi du bas jusqu'à la fin du défilement (`scrollend`, ou 300 ms sans image : rien à défiler) ;
  pendant ce temps, ni `onScroll` ni la mesure ne le reprennent. Le sommaire l'appelle avant de
  défiler, « message à rendre » aussi. Un message envoyé, « Aller en bas » ou une autre
  conversation le reprennent tout de suite. La bobine n'a pas changé (sa place dans le flux évite
  le débordement de 22 px corrigé par `c34157b9`).
- **Essais** : `useThreadScroll.test.ts` (7 : preuve rouge par « message à rendre » sur le code
  d'origine — fil ramené à 946 au lieu de 990 —, sommaire, fin près du bas, rien à défiler,
  défilement lent sans `scrollend`, envoi et « Aller en bas » pendant le défilement, deux clics,
  autre conversation, démontage), `ConversationOutline.test.tsx` (2 : `onLeave` avant le
  défilement doux ; message à rendre par `onGo` seul). Le lien avec la bobine reste une
  hypothèse appuyée sur le calendrier (rien ne la mesure hors de l'e2e).
- 2026-12-02 — Chasse « toutes les fonctionnalités » 1.4 (branche `1.4-chasse-fix2`), n° 20 : l'astuce du jour passait à la ligne élément par élément, « · » seuls en bout de ligne. Paragraphe centré, chaque « · » collé à l'étiquette ou à l'action. Essai : `home.test.tsx`.
- 2026-12-02 — Revue UI de la chasse 1.4 (`1.4-chasse-fix2`) : les textes des astuces du jour ne finissent plus par un point : plus de « ⌘?. · Essayer ». Essai : `home.test.tsx`.
- 2026-12-02 — Relecture avant revue de `1.4-chasse-fix2` (liste `liste-avant-relecture.md`). **Corrigée en v3** : la première version cochait I4, I5 et I7 en entier sans les captures qui les prouvent ; une case ne se coche ici qu'avec sa capture. Captures dans `chasse-fix2-captures/` (hors dépôt), build final.
  - I1 quatre thèmes : **fait**. v2 : `apres-v2/v2-{light,dark,aurora,auroraNight}-*` ; scènes v3 : `apres-v4/v4-{light,dark,aurora,auroraNight}-*`.
  - I2 640/760/820 et panneau 340 : **fait**. Captures `-640`, `-760`, `-820`, `apres-v2-preuve/p-*` (panneau à 340 px) ; e2e `composer` (`foldFits` à 820, 760, 640) et `branch` (origine à la place mesurée à 820, 760, 640).
  - I4 anglais : **fait**. v2 : `apres-v2/en-v2-*` ; scènes v3 (silence d'une minute, branche, infobulle, démarrage, aller-retour) : `apres-v4/en-v4-{light,dark}-*`.
  - I5 focus : **fait**. `document.activeElement` relevé après Choisir un autre modèle, Échap, Tab, Réessayer au clavier et Copier vers (`apres-v2-preuve/mesures-*.json`) ; anneau arrondi de « Réessayer » zoomé ×3 : `apres-v4/v4-*-anneau-reessayer-*` (quatre thèmes, fr et en).
  - I7 états après : **fait**. Démarrage réel (pied « Démarrage… », mode et modèle grisés) : `v4-*-demarrage-*`, puis prêt : `v4-*-demarrage-pret-*` ; silence : `v4-*-muet-1min-*` (une seule durée) ; aller-retour : `v4-*-aller-retour-{budget,arret}-*`. Non fait : « Actualiser » et Conversation → Git (sans objet pour ces écrans, rien n'y est rechargé).
  - I8 texte vrai : **fait** (arrêt forcé : « l'agent ne répondait plus à « Stop », Bobine l'a arrêté »).
  - I10 un seul bouton plein : **fait**, aucun bouton plein ajouté.
  - I11 alignement : **fait**, avec l'exception des avis à 17 px (fiche 294).
  - I13 typographie : **fait**, `git diff origin/1.4 -- src/shared/i18n/locales/` relu.
  - I3, I6, I9, I12 : non relevés point par point. G1 à G5 : sans objet (aucun fichier git touché).
- 2026-12-02 — Preuves de clôture de `1.4-chasse-fix2` (relecture UI v4 : I3 et I7 sans objet pour ce lot).
  - **I6, grisé avec sa raison : défaut trouvé, corrigé.** Au démarrage, la place du mode et du modèle (grisée) et le bouton des réglages de la session (`disabled`) ne disaient pas pourquoi. Ils sont maintenant atteignables, `aria-disabled`, avec la raison en infobulle et en `aria-description` : « L’agent démarre : ce réglage se choisit dès qu’il est prêt. » / « The agent is starting: you can change this once it is ready. » (`composer.startingReason`). Le bouton des réglages suit la même condition que les puces (nouvelle conversation en préparation, ou agent qui démarre) : un premier essai ne la prenait que sur `starting` et laissait le bouton muet dans une nouvelle conversation. Essais : `chip-slots.test.tsx`, `Composer.test.tsx` (rouge avant). Captures `apres-v5/v5-fr-demarrage-raison-{modele,reglages}-{light,dark}` et `apres-v5/en-v5-en-demarrage-raison-{modele,reglages}-{light,dark}` ; le bouton grisé garde son aspect au survol (`.icon-button[aria-disabled]`). Non couvert : les puces du mode et du modèle grisées pendant un tour (`disabled`, sans raison), hors de ce lot.
  - **I9, textes changés relus contre le glossaire (`docs/traduction.md`) : deux défauts trouvés, corrigés.**

    | Clé | Français | Anglais | Glossaire |
    |---|---|---|---|
    | `transcript.notice.stoppedUnresponsive` | « … ne répondait plus à « Arrêter », Bobine l’a arrêté. » | “… no longer responded to “Stop”, so Bobine stopped it.” | Le bouton s’appelle « Arrêter » en français : le texte disait « Stop » (**corrigé**, et dans `agentHost.unresponsive`). « arrêté » / « stopped » : conforme. |
    | `transcript.notice.errorQuota` | « … choisissez un autre modèle, puis renvoyez votre message. » | “… choose another model, then send your message again.” | Le bouton dit « Choose another model » : l’anglais disait « pick » (**corrigé**). |
    | `transcript.notice.retry` | Réessayer | Try again | « réessayer » → « try again » : conforme. |
    | `activity.nothingSince` | Rien reçu de l’agent depuis {{elapsed}} | Nothing from the agent for {{elapsed}} | « agent » : conforme ; durée au format du pied du tour (I12). |
    | `activity.silent` | Réponse en cours | Response in progress | « réponse (de l’agent) » → « response » : conforme. |
    | `composer.startingReason` | L’agent démarre : ce réglage se choisit dès qu’il est prêt. | The agent is starting: you can change this once it is ready. | « démarrer » → « start / starting » : conforme. |
    | `conversationTitle.branchMarkTitle` | Branche de « {{title}} » | Branch of “{{title}}” | « branche » → « branch » ; guillemets courbes en anglais : conforme. |
    | `turnGuards.cap.heldQuote`, `heldAppDropped` | « {{text}} » ; Non envoyé : arrêté au plafond. | “{{text}}” ; Not sent: stopped at the cap. | « arrêté : plafond… » → « stopped: … cap » : conforme. |

  - **I12, même format de durée : défaut trouvé en anglais, corrigé.** Le silence s’écrivait « 1 min » en anglais et « 65 min » au-delà d’une heure, alors que le pied du tour écrit « 1m 05s » et « 1h 05m ». Il prend maintenant les unités du pied du tour (`transcript.duration`), à la minute près (le texte est dans une région annoncée) : « 2 min », « 1 h 05 min » ; « 2m », « 1h 05m » (`transcript.duration.minutesOnly`). Essai : `activity.test.ts` (rouge avant : « 65 min », « 2 min » en anglais). Captures à 1 min : `apres-v5/v5-fr-muet-1min-{light,dark}` et `apres-v5/en-v5-en-muet-1min-{light,dark}` (« 1 min », « 1m ») ; 2 min et 1 h par l’essai unitaire.
  - **E1, l’e2e `branch` sait échouer.** Retour à l’état d’avant (seuil fixe de 480 px en CSS, `useOriginFit` sans effet), sortie rouge :

    ```
      ✓ 820 px : origine montrée selon la place (146 px sur 254)
      ✓ 820 px : l’origine de la branche est écrite
      ✗ 760 px : origine cachée selon la place (140 px sur 254)
      ✗ 640 px : origine cachée selon la place (140 px sur 254)
      ✗ délai dépassé : innerWidth === 1280 — {"innerWidth":760,"outerWidth":1280,"screen":1512,"visibility":"visible","natural":1280}
    ✗ 3 échec(s) en 15 s — captures et journaux dans e2e/captures/
    ```

    La première tentative passait au vert à tort : l’essai lisait `data-hidden`, pas ce qui se voit. Il juge maintenant l’affichage réel (`display`) et remet l’origine de force pour la mesurer. Remis au vert : 820 montrée (146 px sur 254), 760 montrée (140 px), 640 cachée (109 px).
