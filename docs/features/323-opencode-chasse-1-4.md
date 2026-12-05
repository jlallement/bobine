# 323 — Chasse 1.4 : trois défauts liés à OpenCode (F1, F4, F5)

- **Statut** : fait, en relecture — en partie remplacée par la fiche 329 (git light)
- **Dépend de** : 122, 232, 255, 303 (sous-agents en arrière-plan), 210, 259, 267 (modèle refusé
  au message), 287 (tour en cours dans un dossier)
- **Agents** : OpenCode pour ce qui est lu de lui (`session_move`, « Upstream request failed:
  Model is unavailable. ») ; le garde-fou des relectures, la carte et la puce sont génériques
  (ADR-0011). Rien de supposé de Bob : il n'a ni sous-agent en arrière-plan ni `modelRefusedAtTurn`.

## Pourquoi

Chasse « journées types » de la 1.4 (2026-12-02, `chasse-1-4-dev.md`, vrais modèles gratuits) :

- **F1 (majeur)** : un sous-agent d'OpenCode qui déplace sa session dans un worktree
  (`session_move`) reste « en cours » pour toujours, la conversation « Travaille encore… », et
  Bobine relance deux `opencode acp` toutes les 30 s, sans fin (111 lancements en 18 min) :
  `session/load` avec le dossier de la conversation est refusé `-32602` « does not belong to cwd ».
- **F4 (majeur)** : OpenCode 2.3.0 répond aussi « Upstream request failed: Model is unavailable. »
  pour un modèle retiré ; Bobine montrait l'erreur brute, sans « Choisir un autre modèle ».
- **F5 (mineur)** : carte « quota épuisé » : la question « les relancer ? » deux fois (deux paires
  de boutons), puce de modèle grisée, Modifications › Git « OpenCode écrit encore » alors que rien
  ne tourne.

## Critères d'acceptation

- [x] F1, cause : la session d'un sous-agent déplacé est relue dans le dossier annoncé par le
      déplacement (suivi en arrière-plan et « Voir son travail »).
- [x] F1, garde-fou générique : jamais plus de `FOLLOW_FAILURES` (5) relectures refusées de suite,
      attente croissante (que la parole hors tour ne raccourcit plus), puis carte « en échec »
      avec la raison et « Voir son travail » ; la conversation n'est plus « en cours ».
- [x] F1 : un essai prouve qu'il n'y a jamais plus de N relances (tracker : 120 relances
      provoquées en 20 min → ≤ 5 ; hôte contre l'agent factice : exactement 5).
- [x] F4 : les deux formes reconnues (« Model unavailable: <id> », « Upstream request failed:
      Model is unavailable. »), carte « Choisir un autre modèle », message renvoyé avec l'autre.
- [x] F5 : une seule question « les relancer ? » à la fois ; puce de modèle utilisable sur la
      carte d'un modèle refusé (même question si des outils avaient tourné) ; plus d'« écrit
      encore » quand le tour a fini sur un refus de modèle.
- [x] Testé contre l'agent factice (scénarios `sous-agent-deplace`,
      `sous-agent-deplace-sans-annonce`, `modele-indisponible-amont`, `quota-gratuit`).

## Plan

1. Trace réelle d'abord (règle du projet) : l'extrait de la chasse ne montrait que le refus de
   `session/load`, pas l'annonce du déplacement (profil temporaire effacé). Essai réel isolé
   (ci-dessous) pour relever le contrat, puis scénarios factices fidèles, essais rouges, correctifs.
2. F1 : `opencode-contract.ts` (`movedSessionDirectory`, profil `subagentStream.movedTo`),
   `subagent-tracker.ts` (dossier par session, borne des refus), `host-options.ts`, `manager.ts`
   et `helpers.ts` (`subagentFolder` : dossier existant, absolu, sinon celui de la conversation),
   `shared/subagent.ts` (`cwd`, `followFailed`), `SubagentsCard.tsx` (raison). Agent factice :
   `child-session.cwd`, `session.loadInOwnCwd`, `{cwd}` aussi dans le texte et `rawOutput`.
3. F4 : `MODEL_UNAVAILABLE.unnamed`, `turn-auth.ts`, scénario `modele-indisponible-amont`.
4. F5 : `BlockerPanel.tsx` (une question, au pied), `useRefusedModelPick.ts` + `Composer.tsx` /
   `ComposerBar.tsx` (puce), `folder-turn.ts` (`inTurn` : un message refusé a fini son tour).

Aucune dépendance nouvelle.

## Journal

### 2026-12-02

- **Essai réel isolé** (un seul `opencode acp` à la fois, arrêté par son PID ; `HOME` et `XDG_*`
  jetables, rien de l'utilisateur lu ; OpenCode 2.3.0). MiMo-V2.6-Flash : quota gratuit épuisé
  (`-32603` « Free usage limit reached… », `data.errorName: provider.free-limit`) ; Flint 40B : le
  parcours complet. Relevé : `session_move` passe par `execute`, l'appel relayé finit avec
  `rawOutput.metadata.toolCalls[{ tool: "opencode.session_move", status: "completed", input:
  { directory } }]` ; `session/list` liste la session du sous-agent au nouveau dossier ;
  `session/load` avec le dossier du parent → `-32602` « does not belong to cwd » (`data:
  { sessionId, cwd }`), avec le nouveau dossier → rejeu complet. Tidepool Alpha Free : `-32603`
  « Internal error: Upstream request failed: Model is unavailable. » (`data: { service: "session",
  errorName: "provider.invalid-request" }`) — le code, absent de l'extrait de la chasse, est donc
  relevé, pas supposé. Écrit dans `docs/acp.md` (section OpenCode).
- **Rouges avant correctif** : tracker 360 relectures en 20 min pour 120 relances provoquées
  (borne attendue : 5) ; hôte contre l'agent factice : carte jamais finie (délai dépassé) dans les
  deux scénarios ; F4 : carte absente, l'hôte en « error » ; F5 : deux questions dans la carte,
  puce désactivée, `inTurn` vrai pour un refus de modèle. Tous verts après.
- **Écart** : un refus de relecture n'attend plus 15 min (borne de la fiche 303) mais 5
  tentatives : l'essai « relecture toujours en échec » de la fiche 303 dit maintenant « en échec »
  au lieu de « fini sans rapport ». Une relecture réussie remet le compte à zéro (essai).
- **Écart** : la question « les relancer ? » d'un autre modèle est passée de la ligne du bouton au
  pied de la carte, à la place de « Réessayer » tant qu'elle est ouverte (une seule paire de
  boutons, un seul bouton principal) ; testids `model-confirm`, `model-cancel`, `model-rerun`
  gardés.
- **Écart** : `inTurn` (fiche 287) ne compte plus une conversation dont le message a été refusé
  (quota, modèle indisponible) : la fusion, « Pousser » et « Committer puis fusionner » ne
  l'attendent plus non plus. Une demande d'accord pendant un tour compte toujours.
- **Captures avant/après**, clair et sombre (suite e2e `chasse-opencode`, rejouée aussi sur la base
  204e8958 avec les mêmes scénarios factices) : `~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/
  323-avant-apres/`. Avant : carte « 1 en cours » et « Travaille encore… » au bout de 40 s et de
  90 s ; carte du quota avec deux questions et la puce grisée. Après : « 1 fini » avec la réponse
  et le bilan du tour, « Prêt » ; « 1 en échec » avec « Suivi impossible… » et « Voir son
  travail » ; une seule question au pied de la carte, puce utilisable.
- Relu sur les captures : le bilan du tour dit « < 1 s » alors que le sous-agent a travaillé
  13 s (comportement de la fiche 255, inchangé ici) ; Session › En cours dit « Finis : 1 » pour un
  suivi en échec. À trancher hors de cette fiche.
- Non fait (alors) : la puce de modèle de l'onglet Session ; fait dans la suite ci-dessous. Un essai réel de bout en bout dans Bobine (pilote) n'a pas été fait : le contrat
  a été relevé hors de l'app, puis rejoué par l'agent factice.
- **Vérifications** : `./scripts/verify` vert (877 fichiers, 9 964 essais). `pnpm build && pnpm e2e
  --changed` (toute la suite, clair et sombre, 266 tâches, fichiers partagés touchés) : 248 vertes,
  18 rouges dans 7 suites — `perf` (« streaming : aucune tâche > 400 ms », machine chargée),
  `relecture-commits`, `pr-ci`, `pr-ci-sans-ci`, `gitlab`, `filles-fusion`, `filles-retouches`.
  Les mêmes 7 suites, rejouées sur la base 204e8958 (même build, mêmes scénarios factices), échouent
  aux mêmes contrôles : rien n'est dû à cette fiche. Seul écart : `filles-retouches` en sombre a
  échoué ici un pas plus tôt (délai « 3 travaux ont répondu », charge de 36 à 50) ; non rejoué.
  La nouvelle suite `chasse-opencode` est verte en clair et en sombre.

### 2026-12-02 (suite, demandée après la relecture)

- **Puce de modèle de l'onglet Session** : utilisable sur la carte d'un modèle refusé, comme celle
  de la saisie. Le modèle en attente de « Relancer » est partagé par conversation
  (`useRefusedModelPick`, magasin externe) : la puce de la saisie, celle de l'onglet et la carte
  posent la même et unique question, au pied de la carte. La puce du mode reste grisée.
- **Bilan du tour** : un sous-agent en arrière-plan fini après la réponse prolonge le tour jusqu'à
  sa fin vue par le suivi (`turn-duration.ts`) ; « < 1 s » devenait « 13 s » sur le parcours de la
  capture. Un suivi en échec ou perdu ne prolonge rien (son heure n'est pas celle de sa fin).
- **Session › En cours** : un suivi en échec est rangé « En échec : N » (« Finis : N » pour les
  autres), sa ligne dit « en échec » au lieu d'une durée.
- Rouges avant, verts après : `SessionTab.test.tsx` (puce grisée ; question partagée),
  `turn-duration.test.ts` (500 ms au lieu de 13 s ; tour suivant), `session-running.test.ts` et
  `SessionTab.test.tsx` (« Finis : 2 »). Suite e2e `chasse-opencode` étendue (bilan, « En échec »,
  puce de l'onglet), captures avant/après dans `chasse-1-4-dev-captures/323-avant-apres/suite-*`.

### 2026-12-02 (revue UI de 722f9178, `revue-323-ui.md`)

1. **Suivi perdu, statut neutre** : plus « en échec » ni croix rouge. Carte « 1 suivi perdu »,
   icône point d'interrogation en gris (`data-status="lost"`, outil `cancelled` dessous) ;
   Session › En cours « Suivi perdu : N », ligne « suivi perdu ».
2. **Bilan du tour** : un suivi perdu compte le temps connu jusqu'à la perte (son `endedAt`).
3. **Carte du quota** : un seul bouton plein, « Choisir un autre modèle » ; « Réessayer » en
   contour quand un autre modèle est proposé.
4. **Texte de la carte** : pour un modèle refusé, « Après avoir changé de modèle ou de connexion,
   « Réessayer » renvoie votre dernier message, une seule fois. » (« Une fois connecté » reste pour
   la connexion expirée). Question ouverte : plus de phrase sur « Réessayer » ni de redite des
   outils.
5. **Liste ouverte depuis la carte** : le modèle refusé y est marqué « quota épuisé » ou
   « indisponible », grisé et plus coché ; elle s'ouvre vers le bas (et y reste, défilante), sans couvrir le
   titre de sa carte.
6. **Icône** : l'icône du modèle pour « quota épuisé » et « modèle indisponible » ; la clé reste à
   la connexion.
7. **Puce de l'onglet Session pendant la question** : déjà active depuis 722f9178 (la capture
   relevée datait d'avant) ; essai ajouté, vert d'emblée, pas de rouge à montrer.
8. **« Réponse ⌄ » sans réponse** : « Détails ».

Rouges avant, verts après (sauf 7) : `subagent-background.test.ts`, `turn-duration.test.ts`,
`session-running.test.ts`, `SessionTab.test.tsx`, `SubagentsCard.test.tsx`,
`BlockerPanel.test.tsx` (3, 4, 5, 6). Captures refaites (`323-apres-v2/`) : clair, sombre, Aurore,
Aurore nuit, anglais, panneau à 340 px (72 captures, relues). e2e via `avec-verrou-e2e.sh` :
`chasse-opencode` et les suites touchées (29 suites, clair et sombre), `chasse-opencode` en
anglais : tout vert.

### 2026-12-02 (deuxième revue UI, 9d65b44e)

1. **Placement de la liste ouverte depuis la carte** : vers le bas si elle y tient, sinon vers le
   haut (`avoidCollisions`, `collisionPadding` 12 px), hauteur bornée à la place restante,
   défilante. Prouvé en e2e avec 8 modèles (`MOCK_MODELS`), carte tout en bas de la fenêtre :
   liste entière, à 12 px au moins des deux bords.
2. **Focus** : à l'ouverture, sur le premier modèle disponible ; le modèle refusé est
   `aria-disabled`, jamais surligné (pointeur ni flèches), et ne se choisit pas ; Entrée choisit le
   modèle surligné.
3. **Durée** : la ligne du sous-agent prend le formateur du pied du tour (`turnDuration`, traduit,
   arrondi) : « 32s » en anglais. Les deux valeurs ne mesurent pas tout à fait la même chose (le
   pied compte depuis l'envoi, la ligne depuis le lancement du sous-agent) : elles peuvent différer
   d'une seconde ; le format, lui, est le même.

Rouges avant, verts après : `BlockerPanel.test.tsx` (focus et Entrée), `SubagentsCard.test.tsx`
(« 31 s » au lieu de « 32 s », format anglais). Le placement n'a pas de rendu dans jsdom : il est
prouvé par `chasse-opencode` (mesures dans la fenêtre réelle). Captures `323-apres-v3/`.
- Auto-relecture (`outils-tl/liste-avant-relecture.md`) : le modèle refusé dit pourquoi il est
  grisé (`aria-description` et infobulle) ; `chasse-opencode` affirme désormais les largeurs 640,
  760 et 820 px, les contrastes des textes nouveaux dans les quatre thèmes, l'alignement carte /
  saisie et le focus (liste, « Relancer »). Relevé, non tranché : après un choix depuis la carte,
  la saisie reprend le focus (`useFocusWhenFree`, fiche 321).

### 2026-12-02 (troisième revue UI, 1ca8577e)

1. **Choisir un modèle ne vaut pas accord** (priorité haute, consentement). Le choix part en
   `choiceOnly` (carte, puce de la saisie, puce de Session ; `SetControlOptions`, IPC
   `agent:setControl`). Le main (`TurnAuth.resendsOnChoice`) ne renvoie d'office que pour un modèle
   **indisponible sans aucun outil** : le fil dit « Modèle changé : … Message renvoyé. », le focus
   va dans la saisie. Sinon la carte reste : « Modèle choisi : … », « Réessayer » plein et
   focalisé ; avec des outils, « Réessayer » pose « les relancer ? ». « Réessayer » renvoie alors
   dans la même session, sans relancer l'agent (`TurnAuth.modelChanged`). La question « les
   relancer ? » au choix d'un modèle est retirée (plus de `model-confirm`). Cartes de travaux et
   essai de l'accueil inchangés (sans `choiceOnly`).
2. **La liste ouverte depuis la carte ne couvre plus son titre** : toujours sous son bouton, jamais
   retournée ; hauteur bornée à la place restante moins 12 px, défilante ; le modèle surligné
   reste visible quand elle rétrécit. Le focus ne retourne plus au bouton ni à la saisie après un
   choix : la carte le donne à « Réessayer ».
- Rouges avant, verts après : `turn-model-unavailable.test.ts` (« busy » au lieu de
  « needs-action » ; pas d'avis « Modèle changé »), `ipc.test.ts` (option filtrée),
  `BlockerPanel.test.tsx` (choix seul, « Modèle choisi », « Réessayer » focalisé), `Composer` et
  `SessionTab` (`choiceOnly`). Le placement, le défilement et le retour du focus après fermeture
  ne se rendent pas dans jsdom : prouvés par `chasse-opencode` (mesures dans la vraie fenêtre).

### 2026-12-02 (spec v5, mise en œuvre)

Les 10 changements de la spec v5 (tableau plus bas), codés après validation.
- Placement : `cardListPlacement` (`card-list-placement.ts`, essai unitaire des trois cas) choisit
  à l'ouverture « sous le bouton » ou « au-dessus de la carte » (ancre virtuelle `Popover.Anchor`
  au haut de la carte, 8 px), sans retournement automatique ; hauteur bornée à la place moins
  12 px. **Écart constaté** : dans la mise en page réelle, la carte et la saisie restent collées
  au bas de la fenêtre, la place sous le bouton (≈ 270 px) ne dépend donc pas de la hauteur de la
  fenêtre et 4 lignes y tiennent toujours : la branche « au-dessus » ne s'atteint qu'en e2e par
  une condition simulée et dite (cadre de saisie masqué par un style d'essai).
- Fondus : `useScrollFades` (`scroll-fades.ts`, essai unitaire) pose `data-fade-top` une fois
  défilée et `data-fade-bottom` tant qu'il reste des lignes ; gouttière stable de 8 px.
- États 1 à 7 : « Réessayer » actif dès l'état 1 (contour, dernier dans l'ordre de Tab) ; état 3/4
  titre « Modèle choisi : Y », sous-titre sans « choisissez », « Changer de modèle », pas de
  corps, saisie active avec « Réessayez, ou écrivez un nouveau message » ; un nouveau message
  ferme la carte (`closeChosenModelCard`, avis neutre « Modèle changé : Y. ») ; état 5,
  « Réessayer » grisé avec la raison, Échap ou « Annuler » rendent le focus à « Réessayer » ;
  état 6 « Modèle changé : Y. » sans « Message renvoyé » ; état 7 « … Message renvoyé. ».
- Annonces polies : région `role=status` hors de la carte (« Modèle choisi : Y »), avis du fil
  « Modèle changé » en `role=status`.
- Origines : carte, puce de la saisie, puce de Session, un essai e2e chacune ; reprendre le
  modèle refusé ramène à l'état 1.
- Anglais : « Mock fast » / « Mock precise » partout.
- Rouges avant, verts après : `turn-model-unavailable.test.ts` (avis sans « Message renvoyé »,
  nouveau message qui ferme la carte), `BlockerPanel.test.tsx` (états 1, 3, 5),
  `Composer.test.tsx` (saisie des états 3/4), `notice-model-changed.test.tsx`,
  `card-list-placement.test.ts`, `scroll-fades.test.ts`.

### 2026-12-02 (revue UI de la v5, a5e4a75f)

1. **État 5** : « Réessayer » quitte le pied pendant la question (il avait l'air actif, sa raison
   ne se voyait pas, même icône que « Relancer ») ; Échap ou « Annuler » le rendent, focalisé.
   Clé `blocker.auth.answerFirst` retirée. Rouge avant, vert après : `BlockerPanel.test.tsx`
   (« état 5 »).
2. **Fondu commun à tout `ModelPopover`** (repris par la 314 après fusion) : un seul réglage,
   `--model-list-fade` (24 px) et `--model-list-fade-end` sur `.menu.model-menu` ;
   `useHalfRowCut` (`scroll-fades.ts`) coupe la liste qui ne tient pas pour qu'une demi-ligne
   dépasse sous le dernier modèle entier (menu à recherche : coupé une fois à l'ouverture, le menu
   suit) ; le dégradé s'arrête à 70 % du fond pour que la demi-ligne reste lisible ; barre et
   gouttière de 8 px inchangées. Rouge avant, vert après : `scroll-fades.test.ts`
   (« hauteur coupée à mi-ligne »).
3. **Marge comptée deux fois** : la liste de la carte finissait à 23 px du bas ; Radix retire déjà
   les 12 px de `collisionPadding` de la place donnée : la règle `- 12px` est retirée (12 px).
4. **Preuve de l'écart** : e2e à la plus petite fenêtre prise en charge, 800 × 500 (`minWidth` /
   `minHeight`), **vraie fenêtre** redimensionnée par le main (`setContentSize`, suite lancée avec
   `--inspect`) : côté `bottom`, 4 lignes entières et une demie (part visible 0,4 à 0,6), 12 px du
   bas ; capture `323-v5-liste-fenetre-min-*` et zoom `323-v5-liste-demi-ligne-*`.

### 2026-12-02 (preuves demandées avant fusion, revue v5-revue)

1. État 5 après Échap : capture `323-v5-etat-5-echap-*` et zoom `323-v5-etat-5-echap-focus-*`
   (focus sur « Réessayer », clair et sombre).
2. Fondu hors de la carte, puce de la saisie (e2e en valeurs de mise en page, animation
   d'ouverture finie) :
   - liste sans recherche qui défile (dix modèles) : `323-v5-puce-saisie-liste-defile-*`, zoom
     `323-v5-puce-saisie-demi-ligne-*` ; part visible de la ligne coupée 0,52 ;
   - liste avec recherche (quatorze modèles, `fixedMenu`) : `323-v5-puce-recherche-*` et
     `-recherche-frappe-*` ; hauteur du menu relevée à chaque lettre : 394 → 394 → 394 → 394 px.
   - **Défaut trouvé par cette preuve** : dans le menu avec recherche, la coupe à mi-ligne ne
     tenait pas (part visible 0,36) : calculée au premier rendu, avant que Radix place le menu,
     puis jamais refaite. Corrigé dans `useHalfRowCut` : la coupe d'un menu fixe se calcule sur les
     lignes de la liste entière (relevées à l'ouverture) et la place du menu, refaite à l'image
     suivante et à chaque changement de place ; la frappe n'y change rien (part visible 0,48).
     Rouge avant, vert après : l'e2e ci-dessus.
   Captures : `~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/323-apres-v5-preuves/` (204) ; verify
   vert, `chasse-opencode` fr et en, `modele-absent`, clair et sombre, verts (verrou
   « 1.4-opencode-fix · pid 10757 · 14:03:09 · ab83765e4462 »).
3. Commentaire orphelin de `styles.css` (règle `- 12px` retirée) supprimé, et le commentaire
   correspondant de `ModelMenu.tsx` remis juste.

## Auto-relecture

### Sur la v5, ligne par ligne contre le tableau

Captures : `~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/323-apres-v5/` (`323-v5-*`, fr et `en-`,
clair, sombre, Aurore, Aurore nuit ; zooms `-focus`) ; après la revue de la v5 :
`~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/323-apres-v5-revue/` (164). Mesures :
`chasse-opencode` en `--verbose`, fr et `--lang en`, clair et sombre, puis `modele-absent`,
`travail-recette`, `session`, `base`, `cout-connexion`, `handover`, `aurore` (suites de
`ModelMenu.tsx`), sur le build final, toutes vertes (verrou « 1.4-opencode-fix · pid 18105 ·
13:19:51 · 312760ca9104 »). `activeElement` relevé à chaque
état (`{id, ring}`, `ring` = `:focus-visible`).

- [x] Placement, cas 1 (`323-v5-liste-8-dessous-*`) : 8 modèles, sous le bouton, 4 lignes de
  modèle entières et une demie, 13 px sous le bouton, 12 px du bas de la fenêtre.
- [x] Plus petite fenêtre (`323-v5-liste-fenetre-min-*`, vraie fenêtre 800 × 500) : côté
  `bottom` affirmé, 4 lignes entières et une demie, 12 px du bas.
- [x] Placement, cas 2 (`323-v5-liste-8-dessus-*`) : condition simulée (cadre de saisie
  masqué) : au-dessus de la carte, bord bas 8 px au-dessus du haut de la carte
  (`aboveCard` 7,9), les 8 lignes visibles, 171 px du haut. Cas 3 (aucun côté ne tient 4
  lignes) : essai unitaire seulement.
- [x] Fondus (`323-v5-liste-8-dessous-*`, `-dessous-defilee-*`, zoom `323-v5-liste-demi-ligne-*`) :
  non défilée → une demi-ligne dépasse (part visible affirmée entre 0,4 et 0,6) sous un dégradé
  de 24 px, fondu du bas seulement ; défilée au bout → fondu du haut seulement ; toutes visibles
  (dessus) → aucun fondu ; gouttière 8 px, la barre ne touche pas la pastille.
- [x] Refusé grisé « indisponible » / « quota épuisé », jamais surligné ; premier disponible
  surligné à l'ouverture (`323-v5-etat-2-focus-*`).
- [x] État 1 (`323-v5-etat-1-*`) : titre, sous-titre, corps du tableau ; un seul plein
  (« Choisir un autre modèle ») ; « Réessayer » actif, contour ; Tab : Choisir, Clé d’API,
  Réessayer (ordre du DOM sans `tabIndex`, essai `BlockerPanel` « état 1 ») ; saisie grisée « Choisissez un autre modèle ou ajoutez une clé d’API » ;
  rien de focalisé d'office.
- [x] État 2 : focus dans la liste (zoom `323-v5-etat-2-focus-*`) ; Échap rend le focus à
  « Choisir un autre modèle » avec anneau (zoom `323-v5-echap-focus-*`, `{"id":"auth-choose-model","ring":true}`).
- [x] État 3 (`323-v5-etat-3-*`) : « Modèle choisi : Factice précis », sous-titre sans
  « choisissez », pas de corps ; « Réessayer » seul plein, « Changer de modèle », « Utiliser une
  clé d’API » ; saisie active « Réessayez, ou écrivez un nouveau message » ; focus « Réessayer »
  avec anneau (zoom `323-v5-etat-3-focus-*`) ; annonce polie « Modèle choisi : … » (région
  `role=status` hors de la carte, affirmée).
- [x] État 4 : même rendu que 3 (scène avec outils, `323-v5-etat-3-*` est déjà avec outils :
  « Lecture de README.md »).
- [x] État 5 (`323-v5-etat-5-*`) : question dans le pied, « Annuler » et « Relancer » seuls
  (« Réessayer » retiré, affirmé absent), « Relancer » plein et focalisé (zoom
  `323-v5-etat-5-focus-*`) ; Échap rend le focus à « Réessayer » (`{"id":"retry","ring":true}`).
  (Corrigé : la v5 le cochait « grisé avec sa raison », ce que la capture ne montrait pas.)
- [x] État 6 (`323-v5-etat-6-*`) : carte partie, « Modèle changé : Factice précis. » sans
  « Message renvoyé », `role=status`, focus dans la saisie (juste après un vrai envoi).
- [x] État 7 (`323-v5-etat-7-*`) : renvoi d'office, « Modèle changé : … Message renvoyé. »
  annoncé, focus dans la saisie.
- [x] Nouveau message aux états 3/4 (`323-v5-nouveau-message-*`) : part avec Y, ferme la carte,
  « Modèle changé » dans le fil.
- [x] Origines : puce de la saisie (`323-v5-puce-saisie-etat-3-*`) et puce de Session
  (`323-v5-puce-session-etat-3-*`) mènent à l'état 3 ; reprendre le refusé ramène à l'état 1.
- [x] Anglais : `en-323-v5-*`, « Mock fast » / « Mock precise », textes du tableau.
- [x] Règles transverses : plus aucun « choisissez » une fois Y choisi (titre, sous-titre,
  saisie : affirmé) ; un seul plein par état ; plus de phrase sur les outils ; icône du modèle.
- [ ] I2 Largeurs : **non coché, défaut de la base, en cours dans chasse-fix2** (puce de modèle
  de la saisie coupée à 640 px) ; la carte elle-même ne coupe rien à 640, 760, 820 (affirmé).

### Sur la v4 (historique)

Liste `~/Dev/bobine-oss-wt/outils-tl/liste-avant-relecture.md`, sur la v4. Captures :
`~/Dev/bobine-oss-wt/chasse-1-4-dev-captures/323-apres-v4/` (168, fr et `en-`, panneau à 340 px).
Mesures : `chasse-opencode` en `--verbose`, sur le build final (fr : `--jobs 3`, clair et sombre ;
en : clair et sombre), toutes vertes.

Interface
- [x] I1 Thèmes : chaque scène en `-light`, `-dark`, `-aurora-light`, `-auroraNight-dark`.
  Contrastes affirmés (≥ 4,5:1) : « suivi perdu » 5,24 / 5,33 / 6,03 / 6,6 ; « Détails » 7,51 /
  7,7 / 8,77 / 9,96 ; raison du suivi impossible 5,24 / 5,33 / 6,03 / 6,6 ; « Voir son travail »
  4,58 / 4,81 / 5,06 / 6,79 ; « indisponible » 5,24 / 5,33 / 6 / 6,57 ; sous-titre de la carte
  5,24 / 5,33 / 6,03 / 6,6 ; texte de la carte 8,66 / 8,72 / 9,92 / 11 ; Session › En cours 7,51
  à 11,97 (clair / sombre / Aurore / Aurore nuit). « Modèle choisi » est un paragraphe du même
  corps de carte (`.blocker-body p`, 8,66 à 11) : pas mesuré à part. Pas de vert ni de rouge sur
  un état sûr (suivi perdu : gris, « ? »).
- [ ] I2 Largeurs : `-640`, `-760`, `-820` pour le sous-agent fini, le suivi perdu et la carte du
  quota : rien ne défile de côté, rien n'est coupé sans infobulle (affirmé). **Non coché, défaut de
  la base, en cours dans chasse-fix2** : à 640 px, la puce de modèle de la saisie se coupe
  (« Factice rapi… ») avant l'agent.
- [ ] I3 Listes (décoché, revue v4 : carte en bas, 1,5 modèle visible, barre sur la pastille, défilement non signalé) : `323-modele-indisponible-liste-*` et `323-quota-liste-*`, 8 modèles, carte en
  bas de fenêtre : la liste part sous son bouton, à 45 px sous le titre de la carte (titre et
  sous-titre visibles), à 21–22 px du bas de la fenêtre, hauteur bornée et défilante, le modèle
  surligné visible (affirmé).
- [x] I4 Anglais : `en-323-*` ; « 32s » dans la ligne et dans le pied ; « Model chosen: … »,
  « Model changed: … Message resent. ».
- [ ] I5 Focus (décoché, revue v4 : pas d'anneau visible sur « Réessayer », pas de zoom) : à l'ouverture de la liste, la liste (`listbox`), surlignage sur le premier modèle
  disponible ; après un choix sur la carte du quota : « Réessayer » (`retry`) ; après
  « Réessayer » avec des outils : « Relancer » (`retry-confirm`) ; après le renvoi d'office
  (indisponible sans outil) : la saisie, juste après un vrai envoi (exception de la règle I5).
  Pas de zoom de l'anneau de focus.
- [x] I6 Grisé : modèle refusé dans la liste → `aria-disabled`, `aria-description` et infobulle
  « indisponible » / « quota épuisé » (essai et sonde). La puce de mode grisée pendant la carte
  ne dit pas pourquoi : comportement de la base, inchangé ici.
- [x] I7 État après : `323-f1-pendant` → `323-f1-suivi-perdu` ; `323-quota-carte` →
  `-quota-liste` → `-quota-modele-choisi` → `-f5-une-question` → `-quota-apres` ;
  `323-modele-indisponible` → `-liste` → `-apres` (carte partie, « Modèle changé » dans le fil).
  « Actualiser » et l'aller-retour Git : sans objet (ces scènes ne passent pas par Modifications).
- [ ] I8 Texte vrai (décoché, revue v4 : « choisissez un autre modèle » reste une fois le modèle choisi) : « suivi perdu » → `followFailed` (fin inconnue) ; « Modèle choisi : X » →
  le modèle de la session diffère du modèle refusé ; « Modèle changé : X. Message renvoyé. » →
  émis seulement au renvoi d'office ; « Après avoir changé de modèle ou de connexion » → carte d'un
  modèle refusé ; « Une fois connecté » → connexion expirée seulement.
- [ ] I9 Pas de redite (décoché, revue v4 : la phrase sur les outils annonce la question) : `323-f5-une-question-*` : une seule question, sans phrase sur
  « Réessayer ».
- [x] I10 Un seul bouton plein : `323-quota-carte-*` (« Choisir un autre modèle ») et
  `323-quota-modele-choisi-*` (« Réessayer »), affirmés.
- [x] I11 Alignement : carte et saisie au même x (323 / 323), affirmé.
- [x] I12 Mêmes noms : durée « 32 s » / « 32s » identique ligne et pied (affirmé) ; puces de la
  saisie et de Session au même état (actives, affirmé) ; icône du modèle pour quota et
  indisponible, la clé pour la connexion.
- [x] I13 Typographie : diff de `fr.json` / `en.json` relu ; espaces insécables posées par
  `typography.ts` (règle du projet).

Git
- [x] G1 : `git diff origin/1.4 -- src/main | grep prune|gc|expire|clear` : une ligne,
  `this.moved.clear()` (une Map du suivi, pas git).
- G2, G3, G5, G6, G7 : sans objet, aucune écriture git dans cette branche.
- [ ] G4 : pas de tableau par chemin. `inTurn` (fiche 287) ne compte plus un message refusé :
  poussée, publication, « Committer puis fusionner », fusion des filles, « Ce tour » ; un seul
  essai (`folder-turn.test.ts`, cas F5).

Essais
- [x] E1 Rouge puis vert : `turn-model-unavailable.test.ts` (« busy » au lieu de
  « needs-action » ; pas d'avis « Modèle changé »), `ipc.test.ts`, `BlockerPanel.test.tsx`,
  `Composer.test.tsx`, `SessionTab.test.tsx`. Le placement de la liste et le retour du focus à la
  fermeture ne se rendent pas dans jsdom : prouvés en e2e seulement.
- [x] E2 Sans la charge : `chasse-opencode` vert en fr avec `--jobs 3` et en en ; attentes par
  `ui.waitFor`.
- [x] E3 Suites liées : `pnpm vitest related …` pendant le travail ; `pnpm e2e chasse-opencode
  modele-absent travail-recette --themes both --jobs 3` et `chasse-opencode --lang en` verts sur
  le build final ; `verify` sur la tête finale.
- [x] E4 Verrou : jeton « 1.4-opencode-fix · pid 42682 · 11:50:10 · 46c9b95e9956 » ; pas de pilote.

## Spec v5 (validée le 2026-12-02 : 3 choix du relecteur, 10 changements, arbitrages)

Les noms de modèles en anglais sont ceux de l'agent factice en anglais : « Mock fast »,
« Mock precise » (un seul nom par modèle, partout). Ci-dessous, « X » = modèle refusé (Factice
rapide / Mock fast), « Y » = modèle choisi (Factice précis / Mock precise).

### Placement de la liste ouverte depuis la carte

- **Sous le bouton** si au moins **4 lignes** de modèle y tiennent (du bas du bouton + 8 px au bas
  de la fenêtre − 12 px).
- Sinon **au-dessus de la carte**, si 4 lignes y tiennent : bord bas de la liste 8 px au-dessus du
  haut de la carte ; elle couvre le fil, **jamais la carte**.
- Si aucun des deux côtés ne tient 4 lignes : **le côté le plus grand** (au moins 3 lignes
  visibles quand c'est possible ; en dessous de 3 lignes possibles, le côté le plus grand quand
  même, avec défilement).
- Toujours 12 px au moins de chaque bord de la fenêtre ; hauteur bornée à la place restante (au
  plus 440 px).
- **Défilement visible** (révisé à la revue v5, réglage commun à tout `ModelPopover`, repris par
  la 314) : la liste qui ne tient pas est coupée pour qu'une **demi-ligne** dépasse sous le
  dernier modèle entier, sous un **dégradé de 24 px** vers le fond du menu (`--model-list-fade`) ;
  fondu en haut **seulement une fois défilée**, fondu en bas **seulement
  s'il reste des lignes** ; barre de défilement toujours visible, dans sa propre gouttière, qui ne
  recouvre jamais une pastille.
- À l'ouverture, le premier modèle disponible est surligné et visible ; le refusé est grisé avec
  « quota épuisé » / “quota used up” (ou « indisponible » / “unavailable”), jamais surligné.

### États de la carte

« [x] » = bouton, **plein** en gras. Saisie = texte d'attente de la zone de saisie.

| État | Titre | Sous-titre | Corps | Boutons (ordre de Tab) | Saisie | Focus |
|---|---|---|---|---|---|---|
| 1. Avant le choix | « Le modèle X n’a pas répondu » / “The X model didn’t answer” | quota : « Son quota gratuit est épuisé : choisissez un autre modèle, ou connectez un fournisseur. » / “Its free quota is used up: choose another model, or connect a provider.” ; indisponible : « L’agent dit que ce modèle n’est pas disponible. » / “The agent says this model isn’t available.” | « Après avoir changé de modèle ou de connexion, « Réessayer » renvoie votre dernier message, une seule fois. » / “After changing the model or the connection, “Try again” resends your last message, once.” | **[Choisir un autre modèle]** / **[Choose another model]**, [Utiliser une clé d’API] / [Use an API key], [Réessayer] / [Try again] (actif : renvoie au même modèle, un quota ou une panne peuvent être passagers) | « Choisissez un autre modèle ou ajoutez une clé d’API » / “Choose another model or add an API key” (saisie grisée) | rien de forcé ; Tab : Choisir, Clé d’API, Réessayer |
| 2. Liste ouverte | inchangé, visible | inchangé, visible | — | inchangés | inchangé | la liste, sur le premier modèle disponible ; Échap rend le focus à « Choisir un autre modèle » |
| 3. Y choisi, sans outils (quota) | « Modèle choisi : Y » / “Model chosen: Y” | « X n’a pas répondu. Réessayez pour renvoyer votre message avec ce modèle. » / “X didn’t answer. Try again to resend your message with this model.” | aucun | **[Réessayer]** / **[Try again]**, [Changer de modèle] / [Change model], [Utiliser une clé d’API] / [Use an API key] | « Réessayez, ou écrivez un nouveau message » / “Try again, or write a new message” (saisie active : un nouveau message part avec Y et ferme la carte) | « Réessayer » (anneau visible après un geste au clavier) ; annonce polie « Modèle choisi : Y » / “Model chosen: Y” |
| 4. Y choisi, avec outils | comme 3 | comme 3 | aucun | comme 3 | comme 3 | comme 3 |
| 5. Après « Réessayer », avec outils | comme 3 | comme 3 | aucun | pied : « Des outils ont déjà tourné pour ce message ; les relancer ? » / “Tools already ran for this message; run them again?”, [Annuler] / [Cancel], **[Relancer]** / **[Run again]** | comme 3 | « Relancer » ; Échap ou « Annuler » rend le focus à « Réessayer » |
| 6. Après « Réessayer » (sans outils), « Relancer », ou un nouveau message | carte partie | — | — | — | texte normal | la saisie (après un vrai envoi) ; ligne neutre dans le fil « Modèle changé : Y. » / “Model changed: Y.” |
| 7. Indisponible sans outils, Y choisi | carte partie aussitôt | — | — | — | texte normal | la saisie ; ligne du fil « Modèle changé : Y. Message renvoyé. » / “Model changed: Y. Message resent.”, annoncée poliment |

Règles transverses :
- une fois Y choisi, plus aucun « choisissez un autre modèle » (titre, sous-titre, saisie) ;
- un seul bouton plein par état ; aucune phrase sur les outils (la question la porte) ; l'icône
  reste celle du modèle ;
- les états 3 à 7 valent aussi quand Y est choisi par **la puce de la saisie** ou **la puce de
  l'onglet Session** (un essai par origine) ;
- choisir de nouveau X (le refusé) ramène à l'état 1.

Révision de la revue v5 : à l'état 5, « Réessayer » **quitte le pied** le temps de la question
(il revient, focalisé, après Échap ou « Annuler ») ; le grisé n'était ni visible ni expliqué.

### Focus

- L'anneau n'est exigé qu'après un geste au **clavier** (`:focus-visible`) ; les preuves se font
  après Tab ou Entrée.
- Preuves : captures zoomées de l'état 2 (focus dans la liste), d'Échap (focus rendu au bouton),
  de l'état 3 (« Réessayer » après Entrée dans la liste) et de l'état 5 (« Relancer ») ;
  `document.activeElement` relevé à chaque état.
