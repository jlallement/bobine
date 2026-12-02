# 323 — Chasse 1.4 : trois défauts liés à OpenCode (F1, F4, F5)

- **Statut** : fait, en relecture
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

## Auto-relecture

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

## Spec v5 (avant le code, à relire)

Écrite le 2026-12-02 après la revue v4 (`revue-323-ui.md`). Rien n'est codé avant son retour.

### Placement de la liste ouverte depuis la carte

- **Sous le bouton** « Choisir un autre modèle » / « Changer de modèle » si **au moins 4 lignes de
  modèle** y tiennent (place entre le bas du bouton + 8 px et le bas de la fenêtre − 12 px).
- **Sinon, au-dessus de la carte** : bord bas de la liste collé au bord haut de la carte (8 px
  d'écart), elle couvre le fil, **jamais la carte** (titre, sous-titre, boutons visibles).
- Dans les deux cas : 12 px au moins de chaque bord de la fenêtre ; hauteur bornée à la place
  restante (au plus 440 px).
- **Défilement visible** quand toutes les lignes ne tiennent pas : un fondu de 24 px en bas de la
  liste (et en haut une fois défilée), plus la barre de défilement ; la barre a sa propre gouttière
  (`scrollbar-gutter: stable`) et ne recouvre jamais une pastille (« indisponible », fournisseur).
- Le modèle surligné (premier disponible) est visible à l'ouverture.

### États de la carte (exemple : Factice rapide refusé, quota épuisé)

Texte de la saisie = son texte d'attente (`placeholder`). « [x] » = bouton, **plein** en gras.

| État | Titre | Sous-titre | Corps | Boutons | Saisie | Focus |
|---|---|---|---|---|---|---|
| 1. Avant le choix | fr « Le modèle Factice rapide n’a pas répondu » — en “The Factice rapide model didn’t answer” | quota : fr « Son quota gratuit est épuisé : choisissez un autre modèle, ou connectez un fournisseur. » — en “Its free quota is used up: choose another model, or connect a provider.” ; indisponible : fr « L’agent dit que ce modèle n’est pas disponible. » — en “The agent says this model isn’t available.” | fr « Après avoir changé de modèle ou de connexion, « Réessayer » renvoie votre dernier message, une seule fois. » — en “After changing the model or the connection, “Try again” resends your last message, once.” (plus de phrase sur les outils, dans aucun état) | **[Choisir un autre modèle]** / **[Choose another model]**, [Utiliser une clé d’API] / [Use an API key], [Réessayer] / [Try again] | fr « Choisissez un autre modèle ou ajoutez une clé d’API » — en “Choose another model or add an API key” | rien de forcé ; premier Tab sur « Choisir un autre modèle » |
| 2. Liste ouverte | inchangé, visible | inchangé, visible | inchangé (la liste peut le couvrir si elle est sous le bouton) | inchangés | inchangé | la liste ; surlignage sur le premier modèle disponible ; le refusé grisé avec « quota épuisé » / “quota used up” (ou « indisponible » / “unavailable”), jamais surligné ; Échap rend le focus au bouton |
| 3. Modèle choisi, sans outils (quota) | fr « Modèle choisi : Factice précis » — en “Model chosen: Mock precise” (le titre devient le modèle choisi : c'est le relief) | fr « Factice rapide n’a pas répondu. Réessayez pour renvoyer votre message avec ce modèle. » — en “Factice rapide didn’t answer. Try again to resend your message with this model.” | aucun | **[Réessayer]** / **[Try again]**, [Changer de modèle] / [Change model], [Utiliser une clé d’API] / [Use an API key] | fr « Réessayez pour renvoyer votre message » — en “Try again to resend your message” | « Réessayer » ; anneau visible si le choix a été fait au clavier (`:focus-visible`) |
| 4. Modèle choisi, avec outils | comme 3 | comme 3 | aucun | comme 3 | comme 3 | comme 3 |
| 5. Après « Réessayer », avec outils | comme 3 | comme 3 | aucun | pied : fr « Des outils ont déjà tourné pour ce message ; les relancer ? » [Annuler] **[Relancer]** — en “Tools already ran for this message; run them again?” [Cancel] **[Run again]** ; les boutons du haut restent, en contour | comme 3 | « Relancer », anneau visible (venu d'Entrée ou de Tab) |
| 6. Après « Réessayer » (sans outils) ou « Relancer » | carte partie | — | — | — | texte normal de la saisie | la saisie (juste après un vrai envoi) ; le message part avec le modèle choisi, la réponse arrive dans le fil |
| 7. Exception : indisponible, sans outils, modèle choisi | carte partie aussitôt | — | — | — | texte normal | la saisie ; le fil dit fr « Modèle changé : Factice précis. Message renvoyé. » — en “Model changed: Mock precise. Message resent.” |

Règles transverses : une fois le modèle choisi, plus aucun « choisissez un autre modèle » (titre,
sous-titre, saisie) ; un seul bouton plein par état ; pas de phrase qui redit la question sur les
outils ; l'icône reste celle du modèle.

### Focus

- L'anneau n'est exigé qu'après un geste au **clavier** (`:focus-visible`) : Entrée dans la liste,
  Tab, Entrée sur « Réessayer ».
- Preuve : captures zoomées de l'anneau après Entrée dans la liste (état 3, sur « Réessayer ») et
  après Entrée sur « Réessayer » (état 5, sur « Relancer »), dans les quatre thèmes ;
  `document.activeElement` relevé à chaque état.
