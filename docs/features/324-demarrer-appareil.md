# 324 — Démarrer un simulateur iOS ou un émulateur Android depuis le panneau

- **Statut** : fait, en relecture — incréments 1 à 4 ; reste l'essai réel (C40, étape 8) sur la machine de Jérôme (1.4.0-beta.2)
- **Dépend de** : 008, 009, 044 (simulateur iOS), 032, 033, 076, 081 (émulateur Android), 241
  (familles d'outils qui suivent le dossier)
- **Agents** : les deux — fonction du panneau, sans agent ; rien n'est propre à Bob ni à OpenCode
  (ADR-0011). Liens avec l'agent : l'appareil démarré devient celui de la conversation (comme après
  `ios_boot` / `android_boot`), et les deux outils passent par la même file de démarrage.

## Pourquoi

Pour voir son app tourner, il faut un appareil démarré. Les onglets « iOS » et « Android »
n'offrent alors qu'une phrase : « Aucun simulateur démarré. L'agent peut en démarrer un, ou
ouvrez-en un dans Xcode » (`simulator.none`) et « … L'agent peut lancer un émulateur
(android_boot) » (`android.none`). Il faut demander à l'agent (un tour et des jetons pour un geste
de deux secondes ; et seulement si ses outils iOS ou Android sont actifs, fiche 241) ou quitter
Bobine pour Xcode / Android Studio. Le panneau doit démarrer l'appareil lui-même : une liste, un
bouton, la progression, l'arrêt, et une sortie claire quand quelque chose manque.

## Ce qui existe (relu dans le code le 2026-12-02, corrigé après la relecture technique)

- **iOS** : `Simctl.devices()` (`simctl list devices available -j`, démarrés d'abord),
  `boot(udid)` (« current state: Booted » toléré), `waitBooted(udid, budget)` (chaque
  `simctl bootstatus` bloque jusqu'à 5 s, puis une pause d'1 s) — `simctl.ts`. `ios_boot`
  appelle `manager.select` **avant** de démarrer (`simulator-tools.ts:196-198`), puis attend au
  plus `SIM_TOOL_BUDGET_MS` (40 s) et répond « still booting » au-delà.
- **Android** : `Adb.devices()` (le nom de l'AVD n'est lu que pour un émulateur prêt, `adb.ts:99`),
  `avds()` (`emulator -list-avds`), `startEmulator(avd)` (détaché, `-no-window -no-audio
  -no-boot-anim`, **`stdio: 'ignore'`** : un émulateur qui meurt au démarrage ne laisse aucune
  trace), `booted(serial)`. `android_boot` ne `select` qu'une fois l'appareil prêt
  (`android-tools.ts:190-191`), pause de 2 s entre deux sondes (ligne 194). Aucun essai unitaire
  d'`android_boot` ; un seul pour `ios_boot` (`simulator-tools.test.ts:123`).
- **Appareil d'une conversation** : celui choisi, **même arrêté** (iOS, `simulator-manager.ts:110`),
  sinon le premier démarré. Android garde une **série** (`emulator-5554`), qui disparaît avec
  l'émulateur. `select` efface les références `ref_N` de la lecture d'écran.
- **Onglets** : `SimulatorTab` et `AndroidTab` (chacun avec une exception ESLint de fonction,
  « à découper si on y retouche ») lisent l'état au montage et à chaque `simulator:state` /
  `android:state` (émis après une action de l'agent ou un toucher du panneau). Rien ne relit l'état
  sinon. L'onglet n'est monté que s'il est actif (`SidePanel.tsx:535`). L'écran s'affiche dès que
  `simctl` dit `Booted`, avant la fin de `bootstatus`. La barre au-dessus de l'écran est écrite dans
  chaque onglet (`.simulator-bar`) ; `DeviceBar` est celle du **navigateur**.
- **`xcrun` sans outils de développement** ouvre la fenêtre d'installation de macOS ; seul le
  diagnostic vérifie `xcode-select -p` d'abord (`diagnostics.ts:177`). `getState` appelle déjà
  `xcrun simctl list` à chaque ouverture de l'onglet.
- **Xcode** : le diagnostic distingue Xcode absent, outils en ligne de commande seuls (et propose
  toujours `/Applications/Xcode.app`, en dur), simulateurs comptés tous systèmes confondus.
- **SDK Android** : `findAndroidSdk(process.env)` au lancement (`index.ts:463`) ; `ANDROID_HOME`
  n'est pas repris du shell (`SHELL_VARIABLES`, `shell-env.ts:29`) et le dossier par défaut sous
  Linux est faux (`~/Library/Android/sdk` au lieu de `~/Android/Sdk`, `sdk.ts:54`).
- **Plafonds** : `shared/ipc.ts` 795/800 lignes, `main/index.ts` 849/850, `preload/api.ts` 776/800.
- **Formateur de durée traduit** : `turnDuration` (`renderer/src/time.ts`) — « 12 s », « 1 min 5 s »
  / « 12s », « 1m 5s ». (`formatDuration` de `shared/subagent.ts` est figé en français.)
- **Ouvertures externes** : `file-openers.ts` (`BOBINE_OPEN_LOG` en essai).
- Panneau : 320 px par défaut (`panel-width.ts:13`), 280 au plus étroit (`panel-tabs.ts:14`).

## Critères d'acceptation

Les textes sont ceux de la maquette (FR et EN dans `build-corps.mjs`). Le tableau « phrase → fait » est
en fin de fiche.

### Choisir et démarrer

- [ ] **C1.** Onglet sans appareil démarré pour la conversation : pastille d'accent, titre, un
      **sélecteur** et **un seul bouton plein, « Démarrer »** (sans icône). Titres : iOS « Aucun
      simulateur démarré » ; Android « Aucun appareil Android prêt » (un téléphone branché compte aussi ; « prêt » reste vrai
      quand un téléphone attend l'accord, C20).
      Phrase « L'agent peut aussi en démarrer un quand il en a besoin. » **seulement si** la famille
      d'outils (iOS ou Android) est active dans la session (celles que l'agent a reçues :
      `AppToolsBridge.givenFamilies`, évènement `app-tools`, fiche 241) ; sinon, pas de phrase.
- [ ] **C2.** Appareil de la conversation arrêté (par l'utilisateur, C11 et C27, ou ailleurs) : titre
      neutre « « iPhone 17 Pro » est arrêté », phrase « L'agent peut aussi le démarrer quand il en a
      besoin. » (même condition que C1), sélecteur sur lui, même bouton (remplace `simulator.shutdown`) — même si un autre appareil
      tourne : la règle de `device()` ne change pas (choisi, même arrêté, sinon le premier démarré),
      donc les outils de l'agent répondent comme aujourd'hui (« … is Shutdown. Call ios_boot
      first. »). Choisir dans le sélecteur un appareil qui tourne déjà en fait celui de la
      conversation sans le redémarrer (C23).
- [ ] **C3.** Sélecteur iOS : simulateurs des runtimes **iOS** seulement, groupés par runtime (le
      plus récent d'abord), dans chacun l'ordre d'Xcode (celui de `simctl`), sans tri par nom
      (décision Q4). Le bouton fermé montre le nom, puis le runtime
      en gris (le runtime passe à la ligne avant que le nom soit coupé). Sélecteur Android : les AVD,
      sous leur nom d'Android Studio (`avd.ini.displayname` de `config.ini`, sinon le nom de l'AVD),
      le nom exact de l'AVD en infobulle.
- [ ] **C4.** Choix proposé d'office : l'appareil de la conversation (même arrêté ; Android :
      l'AVD retenu avec la série), sinon le dernier démarré depuis le panneau (retenu dans le main
      pour ce lancement de Bobine, valable pour toutes les conversations), sinon le premier iPhone du
      runtime le plus récent dans l'ordre d'Xcode (« iPhone 17 » avec Xcode 26 ; aucun nom de
      modèle écrit dans le code, Q4), ou le premier AVD. Aucun réglage enregistré.
- [ ] **C5.** Nom accessible du sélecteur : libellé caché suivi de la valeur (`aria-labelledby`) —
      lu « Simulateur à démarrer : iPhone 17 Pro, iOS 26.5 ».
- [ ] **C6.** « Démarrer » démarre l'appareil **sans fenêtre**, comme l'agent, et en fait l'appareil
      de la conversation **dès la demande** (Android : l'AVD est retenu à la demande, la série à
      l'arrivée). L'écran arrive dans l'onglet quand `bootstatus` / `sys.boot_completed` disent prêt,
      sans autre clic ; `state.boot` prime sur l'état `Booted` de `simctl`.
- [ ] **C7.** Un appareil démarré depuis le panneau reste démarré quand on ferme l'onglet, la
      conversation ou Bobine, comme celui de l'agent. L'aide le dit, et dit comment l'arrêter (C24).

### Pendant le démarrage

- [ ] **C8.** « Démarrage de « iPhone 17 Pro »… » : roue (immobile si les animations sont réduites),
      temps écoulé au formateur `turnDuration` (calculé dans le renderer depuis `startedAt`, caché au
      lecteur d'écran), bouton « Arrêter » (contour). Après 30 s : « Un premier démarrage peut prendre
      plusieurs minutes. »
- [ ] **C9.** Le démarrage vit dans le main : fermer ou changer d'onglet, de conversation, puis
      revenir montre le même état et le même temps. Un démarrage par appareil pour toute l'app ; ses
      **demandeurs** — toute conversation dont le panneau ou l'agent l'a demandé depuis son début,
      qu'il attende encore ou non — sont gardés en ensemble.
- [ ] **C10.** Titre selon l'origine, toujours vrai : panneau de cette conversation → « Démarrage de
      « … »… » ; agent de cette conversation → « L'agent démarre « … »… » ; ailleurs (autre
      conversation, Xcode, Android Studio, simulateur `Booting`, émulateur `offline` depuis moins de
      60 s) → « « … » est en train de démarrer » (au lieu du temps : « En démarrage depuis au
      moins {{durée}}. », compté depuis que Bobine le voit), avec « Choisir un autre appareil » (contour)
      qui revient au choix sans rien arrêter (le renderer retient ce renvoi pour cet appareil tant
      que son état ne change pas, sinon la relecture de C22 le ramènerait) ; au-delà du délai de C12, l'état C12 avec « Attendre encore » (plein) et « Choisir un autre appareil » (contour), sur une ligne, **jamais « Arrêter »** : Bobine n'éteint pas un démarrage qu'elle n'a pas lancé (Q5). Un émulateur
      Android `offline` hors de la file depuis 60 s ou plus : « « … » ne répond pas » — « adb le voit
      sans pouvoir lui parler. Fermez-le, puis relancez-le. » (seuls les émulateurs y arrivent :
      on ne débranche pas un appareil virtuel, revue 324-inc3, M2)
- [ ] **C11.** Pendant le démarrage, « Arrêter » n'est montré que si le seul demandeur est le panneau
      de cette conversation (sinon : pas de bouton, rien de grisé). Une fois le délai dépassé (C12),
      il est montré à toute conversation qui voit cet appareil, quel que soit le demandeur : c'est la
      sortie d'un démarrage lancé par l'agent qui n'aboutit pas. Il arrête
      l'appareil (iOS : `simctl shutdown` ; Android : fin du **groupe** de processus de l'émulateur
      lancé — `taskkill /T /F` sous Windows —, jamais `emu kill` sur une série dont l'AVD n'est pas
      confirmé), et n'arrête jamais un appareil déjà démarré avant le geste. Retour au choix, focus
      sur « Démarrer », annonce « « … » arrêté ». Un `ios_boot` / `android_boot` appelé ensuite
      relance un démarrage. Réponses des outils : inchangées, sauf deux cas nouveaux — un agent qui
      attendait un démarrage arrêté par l'utilisateur reçoit « "…" was stopped before it finished
      booting. », et `android_boot` dit l'échec d'un émulateur sorti avant d'être prêt (« "…" did
      not start: … », erreur) au lieu d'attendre en vain. Pendant l'arrêt réel, le démarrage reste
      connu : un second « Arrêter » est refusé, une nouvelle demande attend la fin puis relance.
- [ ] **C12.** Pas prêt au bout de 5 min (iOS comme Android, Q1) : « « … » n'est toujours pas
      prêt » — « Démarrage en cours depuis {{n}} min. Il peut encore aboutir. » / « It's been
      starting for {{n}} min and may still finish. » (minutes entières, pluriel i18n) ; « Attendre
      encore » (plein, relance le délai) et « Arrêter » (contour, C11) **s'il est réalisable** :
      toujours sous iOS (`simctl shutdown`) ; sous Android, seulement pour un émulateur lancé par ce
      Bobine ou dont l'AVD est confirmé (sinon pas de bouton, C32). Démarrage vu ailleurs, jamais
      lancé par Bobine (C10) : « Choisir un autre appareil » (contour) au lieu d'« Arrêter » (Q5).
      Cet état reste relu (C21) : un appareil qui finit par démarrer remplace l'écran.

### Échecs

- [ ] **C13.** Échec (commande en erreur, émulateur sorti avant d'être prêt) : « « … » n'a pas
      démarré », la raison traduite si elle est reconnue, sinon « Xcode a répondu : » / « L'émulateur
      a répondu : » et sa dernière ligne utile. « Détails » déplie la sortie (chasse fixe,
      sélectionnable, lignes repliées, à la largeur de la colonne, Copier dans son coin, infobulle
      « Copier la sortie »). À l'ouverture, la marge haute de l'état se réduit et le journal est
      amené en vue (`scrollIntoView({ block: 'nearest' })`). Colonne unique de 280 px pour la phrase,
      le sélecteur, la commande et le journal (bords alignés). « Réessayer » (plein) ; choisir un autre appareil dans le sélecteur
      change le bouton en « Démarrer ».
- [ ] **C14.** Raisons reconnues, chacune avec un essai sur une sortie **relevée sur une vraie
      machine** (une raison non relevée n'est pas reconnue, la maquette en montre une à titre
      d'exemple) : iOS — runtime de l'appareil absent ; Android — place disque (« Pas assez de place
      sur le disque : l'émulateur a besoin de 12 Go, il en reste 8,8 Go. Libérez de la place, puis
      réessayez. »), image système absente, AVD déjà ouvert ailleurs (traité comme C23 si l'appareil
      tourne), `/dev/kvm` refusé (Linux).
- [ ] **C15.** Sortie de l'émulateur dans `<données de l'app>/emulator/<avd nettoyé>.log` (dossier
      propre au compte, jamais `/tmp`, partagé sous Linux), tronqué au
      démarrage suivant (jamais effacé pendant qu'il écrit) ; descripteur fermé dans le main après
      le lancement ; émulateur toujours détaché et **hors** du registre des processus (`trackChild`,
      `stopRemainingTrees`) : il survit à Bobine (C7). Sa sortie **après** « prêt » n'est pas un échec
  (l'appareil disparaît simplement de `adb devices`).

### Outils absents ou incomplets (rien n'est installé ni téléchargé par Bobine)

- [ ] **C16.** Ordre des vérifications iOS : `xcode-select -p` d'abord ; **jamais `xcrun` s'il est
      vide** (sinon macOS propose d'installer les outils, en boucle avec C21). Xcode est cherché
      par `xcode-select -p`, dans `/Applications` et `~/Applications`, et par son identifiant
      (`mdfind kMDItemCFBundleIdentifier == com.apple.dt.Xcode`).
- [ ] **C17.** **Xcode absent** : « Xcode n'est pas installé » — « Le simulateur iOS est fourni avec
      Xcode. Une fois Xcode installé et ouvert, cet onglet le verra seul. » ; « Obtenir Xcode (App
      Store) » (page de la boutique ; l'installation reste à l'utilisateur).
- [ ] **C18.** **Xcode présent, pas sélectionné** : « Xcode n'est pas sélectionné » — « macOS utilise
      les outils en ligne de commande au lieu d'Xcode. Choisissez Xcode dans Xcode › Settings ›
      Locations, ou collez cette commande dans le Terminal (mot de passe demandé) : » ; commande avec
      le chemin réel entre guillemets ; « Ouvrir Xcode » (plein) et « Copier la commande » (contour,
      puis « Copié »). Bobine ne lance jamais `sudo`.
- [ ] **C19.** **Xcode à terminer** — seulement sur les sorties **relevées** de licence non acceptée et
      de premier lancement (même règle que C14) :
      « Xcode doit finir de s'installer » — « Ouvrez Xcode une fois : il demandera d'accepter sa
      licence et terminera l'installation. » ; « Ouvrir Xcode » ; « Détails » avec la sortie (C13).
      **Toute autre erreur de `simctl`** : « Les simulateurs ne répondent pas » — « Xcode a
      répondu : … » ; « Détails » ; « Ouvrir Xcode » en contour (il ne répare pas forcément).
      **Plateforme iOS absente** : « Plateforme iOS absente » — « Ajoutez-la dans Xcode › Settings ›
      Components. » **Plateforme là, aucun simulateur** : « Aucun simulateur iOS » — « Créez-en un
      dans Xcode › Window › Devices and Simulators. » Ces deux-là : « Ouvrir Xcode ». (Xcode n'existe
      qu'en anglais : ses menus ne se traduisent pas.)
- [ ] **C20.** Android. **SDK absent** (ou sans `platform-tools`) : « SDK Android introuvable » — « Il
      est installé avec Android Studio. Installé ailleurs ? Indiquez son dossier dans ANDROID_HOME,
      dans le fichier de votre shell, puis relancez Bobine. » (Windows : « … dans les variables
      d'environnement de Windows, puis relancez Bobine. ») ; « Obtenir Android Studio » (page
      web). Pour que ce soit vrai : `ANDROID_HOME` et `ANDROID_SDK_ROOT` repris du shell au lancement,
      `~/Android/Sdk` cherché sous Linux. Le SDK reste cherché au lancement seulement (les outils de
      l'agent et l'arrêt du flux à la sortie sont branchés à ce moment, `index.ts:610`, `:800`). **Émulateur absent** :
      « Émulateur Android absent » — « Ajoutez « Android Emulator » dans Android Studio ›
      SDK Manager › SDK Tools. » **Aucun AVD** : « Aucun appareil virtuel » — « Créez-en un dans
      Android Studio › Device Manager. » Ces deux-là : « Ouvrir Android Studio » s'il est trouvé
      (macOS, Linux `studio.sh`, Windows `studio64.exe`, lancé détaché), sinon aucun bouton.
      **Téléphone non autorisé** : avis au-dessus du choix, « « Pixel 8 » attend votre accord » —
      « Acceptez le débogage USB sur le téléphone. » (remplace `android.notReady`) ; le sélecteur et
      « Démarrer » restent dessous s'il y a des AVD.
- [ ] **C21.** **AXe absent** : rien ne change au démarrage ; ensuite, l'avis existant
      (`simulator.noAxe`). Aucun téléchargement.

### Appareil démarré ailleurs, ou en même temps

- [ ] **C22.** Relecture légère : tant que l'onglet montre le choix, un démarrage, un délai, un échec
      ou un outil absent, qu'il est actif et la fenêtre visible (`document.visibilityState`), il relit
      **l'état de l'appareil** toutes les 3 s (iOS sans outils : seulement `xcode-select -p`). La
      liste des appareils n'est relue qu'à l'ouverture du sélecteur, au retour de la fenêtre et à
      l'ouverture de l'onglet. **Quand aucun appareil n'est choisi** pour la conversation, un appareil
      démarré ailleurs remplace le choix sans clic ; quand un appareil choisi est arrêté, l'onglet
      reste sur C2 — **sous iOS**. Sous Android, `device()` (inchangé) oublie une série disparue et
      rend le premier appareil prêt : C2 n'apparaît que si rien d'autre n'est prêt ; sinon l'onglet
      suit `device()`, comme aujourd'hui (asymétrie assumée pour ne changer aucune réponse d'outil).
- [ ] **C23.** Démarrer un appareil déjà démarré entre-temps : pas d'erreur, il devient celui de la
      conversation tout de suite.
- [ ] **C24.** L'agent démarre un appareil pendant que l'utilisateur choisit (menu ouvert) : le menu se
      ferme, l'onglet passe à « L'agent démarre « … »… » puis à l'écran ; le focus va sur le titre de
      l'état si le menu l'avait, jamais dans la saisie (C30). Panneau et agent sur deux appareils :
      les deux démarrent ; le dernier **demandé** est celui de la conversation (iOS comme aujourd'hui),
      et l'onglet le suit.

### Plusieurs appareils : le nom dans la barre

- [ ] **C25.** Le nom de l'appareil (barre au-dessus de l'écran) devient un bouton-menu : « Démarrés »
      (coche sur celui de la conversation ; en choisir un autre en fait celui de la conversation),
      puis « Démarrer un autre appareil › » (la liste groupée du sélecteur, **sans les appareils déjà
      démarrés**, remplace le menu ; le libellé passe à la ligne plutôt que d'être coupé ; avec
      « ‹ Démarrer un autre appareil » en tête pour revenir : pas de sous-menu en cascade, qui
      recouvrirait le menu dans un panneau de 280 px ; ← et Échap reviennent), puis « Arrêter
      « iPhone 17 Pro » ». Hauteur bornée et défilement, ancré au bouton, à 12 px au moins
      des bords. Dans la barre, le runtime part le premier (il reste dans l'infobulle et le menu), le
      nom est coupé en dernier ; sous 300 px de barre, « en direct » devient un point **neutre**
      (`--muted`, `role="img"`, nom accessible et infobulle « en direct »).
- [ ] **C26.** Démarrer un autre appareil depuis ce menu : l'onglet montre son démarrage (C8). S'il
      est arrêté ou échoue alors que l'ancien tourne encore : retour à l'ancien, que le panneau
      **choisit de nouveau** pour la conversation (il annule son propre changement) (échec : un bandeau
      au-dessus de l'écran, « « … » n'a pas démarré », avec « Détails » et « Masquer », sans rôle
      `alert` : l'annonce passe par la région de C31 ; il disparaît aussi au démarrage suivant ou au
      changement d'appareil).
- [ ] **C27.** « Arrêter « … » » sans confirmation (l'appareil garde ses données ; seule l'app en
      cours se ferme). Ensuite l'onglet montre C2 (« est arrêté » ; sous Android, seulement si rien
      d'autre n'est prêt, C22) : sous iOS, l'appareil choisi reste celui
      de la conversation (`device()` inchangé) ; un autre appareil démarré est en tête du sélecteur, et
      le choisir en fait celui de la conversation sans le redémarrer (C23). Focus sur « Démarrer ».
      Pas d'« Arrêter » pour un téléphone branché (seules les séries `emulator-*` s'arrêtent).
- [ ] **C28.** Changer d'appareil ou l'arrêter pendant un tour de l'agent : permis, et le prochain
      résultat d'outil de cette famille commence par une ligne pour l'agent (« The user switched this
      conversation's simulator to "…". » / « The user stopped "…". ») — Q2, décidé ; c'est le seul
      changement des réponses des outils. Arrêter un
      appareil que montre aussi une autre conversation : permis ; son onglet passe à C2 (C22).

### Clavier, focus, lecteur d'écran

- [ ] **C29.** Tab : sélecteur → bouton principal → « Arrêter » / « Détails » / « Copier » quand ils
      existent. Sélecteur et menus (Radix) : Entrée, Espace, ↓ ouvrent, flèches, Entrée choisit, Échap
      ferme et rend le focus à leur bouton. Anneau entier.
- [ ] **C30.** Focus, **seulement s'il était dans la zone de l'onglet** (un démarrage qui finit
      pendant qu'on écrit ne vole jamais la saisie) : après « Démarrer » → « Arrêter » (ou le titre
      s'il n'y a pas de bouton) ; après « Arrêter » → « Démarrer » ; échec → « Réessayer » ; délai →
      « Attendre encore » ; prêt → bouton du nom (C25).
- [ ] **C31.** Une seule région `aria-live="polite"`, cachée : « Démarrage de … », « … est prêt »,
      « … n'a pas démarré », « … arrêté ». Le temps écoulé n'y est pas.
- [ ] **C32.** Aucun contrôle grisé dans ces états (un bouton impossible n'est pas montré).

### Apparence

- [ ] **C33.** Clair, Sombre, Aurore, Aurore nuit, contraste élevé : textes ≥ 4,5:1 (mesures en fin de
      fiche) ; rouge seulement pour l'échec. La pastille « en direct » existante est verte (`--ok`) :
      hors de cette fiche, signalée (suite à donner). De même, à 280 px, la maquette montre l'en-tête
      du panneau avec la compaction `tight` posée à la main : l'en-tête réel est vérifié à l'essai e2e.
- [ ] **C34.** Panneau à 280, 320, 340 px et agrandi, fenêtre à 640, 760, 820 px (dans l'app, à
      l'essai e2e) : rien ne sort, un nom long (« iPad Pro 13-inch (M5) ») se coupe avec « … »,
      entier en infobulle ; noms de produits et « › » liés par des insécables.
- [ ] **C35.** Anglais : chaque état en `--lang en`, durées au format anglais de `turnDuration`.

### Essais

- [ ] **C36.** Avant toute modification d'`ios_boot` / `android_boot` : essais de caractérisation
      (budget de 40 s, « still booting », « Unknown AVD », moment du `select`), verts avant et après.
- [ ] **C37.** Unitaires (main) : file (prêt, déjà démarré, échec, délai, arrêt permis ou refusé selon
      les demandeurs, agent puis panneau, panneau puis agent), `Run` et `waitBooted` avec signal,
      raisons d'échec (sorties relevées), état des outils iOS (chaque cas de C16-C19, avec
      `BOBINE_XCODE_SELECT` et `BOBINE_XCODE_SEARCH` — liste de dossiers qui remplace
      `/Applications`, `~/Applications` **et** `mdfind`), SDK (Linux `~/Android/Sdk`,
      `ANDROID_HOME` du shell), `emulator` absent, aucun AVD, nom d'AVD lu dans `config.ini`, nom
      d'AVD nettoyé pour le fichier journal, dossier des AVD (`ANDROID_AVD_HOME`, sinon
      `ANDROID_USER_HOME/avd`, sinon `~/.android/avd`, via `<nom>.ini` et `path=`), refus des canaux `simulator:*` hors macOS, `shutdown`
      refusé sur un appareil arrêté ou une série non `emulator-*`.
- [ ] **C38.** Unitaires (renderer) : chaque état, phrase de C1 selon la famille d'outils, focus
      (C30), annonce (C31), aucun texte en dur.
- [ ] **C39.** E2e, faux outils : faux `xcrun` dont `boot` passe un fichier d'état à « Booted » après
      un délai (`(…) >/dev/null 2>&1 &`), `bootstatus` qui l'attend, variantes échec et lente ; faux
      `xcode-select` ; faux `emulator` qui écrit un marqueur lu par le faux `adb` et **s'arrête
      seul** (rien ne survit à la suite ; une sortie **après** « prêt » n'est pas un échec), variante
      qui sort en erreur avant ; outils neutres de `e2e/lib.mjs` complétés : faux `xcode-select`
      (`BOBINE_XCODE_SELECT`) qui écrit `<neutre>/Xcode.app/Contents/Developer`, dossier créé vide
      (`xcode-presence` vérifie que le chemin existe), `BOBINE_XCODE_SEARCH` et `ANDROID_AVD_HOME`
      vers des dossiers vides ; faux `xcrun` neutre qui
      répond à `list runtimes -j` avec un runtime iOS et un simulateur arrêté, pour que les autres
      suites voient le choix C1 et non « Plateforme iOS absente » ; même réponse ajoutée au faux
      `xcrun` de la suite `simulator`, qui répond aujourd'hui aux appareils à tout `list`) ; ouvertures par `BOBINE_OPEN_LOG`.
      Scénario d'agent factice `demarre-appareil` (pause, puis `ios_boot` / `android_boot`), déclaré
      dans `docs/mock-agent.md` : l'essai ouvre le menu pendant la pause (C24) ; essai de C30 (frappe
      pendant le démarrage). Suites `simulator` et `android` étendues, Aurore et Aurore nuit par un
      réglage posé dans la suite ; étape dans `parcours-outils` (iOS sauté par capacité hors macOS).
- [ ] **C40.** Essai réel, hors CI : un simulateur et un AVD créés pour l'occasion, démarrés et arrêtés
      depuis le panneau de l'app buildée, puis supprimés ; relevé des sorties d'échec de C14 (rien
      n'est reconnu avant ce relevé). **Limite** : l'arrêt de l'arbre `qemu` sous Windows
      (`taskkill /T /F`) n'est couvert par aucun essai automatique ; essai réel sous Windows si une
      machine est disponible, sinon limite nommée dans le journal.

## Plan

**Pas de nouvelle dépendance. Pas d'ADR** (mêmes commandes que les outils de l'agent, IPC typé).
Aucun code propre à un agent. **Aucune ligne dans `main/index.ts`** (849/850).

### Partagé

- `shared/device-boot.ts` : `DeviceBoot` — `{ device: { key; name }, origin: 'panel' | 'agent' |
  'outside', mine: boolean, canStop: boolean, startedAt?: number, status: 'booting' | 'timeout' |
  'failed', reason?: { key; values? }, said?: string, detail?: string }` ; `DeviceCatalog` —
  `{ tools: 'ok' | 'no-xcode' | 'xcode-not-selected' | 'xcode-unfinished' | 'no-ios-platform' |
  'no-simulator' | 'no-sdk' | 'no-emulator' | 'no-avd' | 'error', groups, preferred?, xcodePath?,
  studio?: boolean, detail? }`. Clés `ios:<udid>`, `android:<avd>`.
- `shared/device-boot-ipc.ts` : contrat et `DEVICE_BOOT_CHANNELS` (`simulator:catalog`, `:boot`,
  `:stop`, `:select`, `android:` idem, `device:open` à cibles nommées `xcode` | `appStoreXcode` |
  `androidStudio` | `androidStudioPage`), étalés dans `IPC_CHANNELS` comme `...BROWSER_CHANNELS`.
- `SimulatorState.boot?`, `AndroidState.boot?`, `AndroidState.avd?`.

### Main

- `simulator/run.ts` : `signal?: AbortSignal` dans les options de `Run` (passé à `execFile`) ;
  `Simctl.waitBooted(udid, budget, signal)`, `Simctl.shutdown(udid)`.
- `device-boot-queue.ts` (générique, une instance par gestionnaire) : un démarrage par clé, ensemble
  des demandeurs (tous depuis le début), délai, `start`, `join` (agent), `stop` (avant le délai :
  seulement si le seul demandeur est le panneau qui le demande ; après : permis à tous, s'il est
  réalisable, C11, C12),
  remplacement d'un démarrage `failed` / `timeout` à la demande suivante. N'émet rien : le
  gestionnaire appelle `changed(id)` pour chaque demandeur, aux transitions seulement. Horloge
  injectée.
- `simulator/xcode-presence.ts` : `xcode-select -p`, recherche d'Xcode (C16), runtimes iOS ;
  partagé avec `diagnostics.ts` (essais existants gardés ; le diagnostic gagne le vrai chemin).
- `simulator/simulator-boot.ts` : catalogue (sans `xcrun` si C16 l'interdit), `boot`, `stop`,
  `simctlFailure(stderr)`. `SimulatorManager.device` **inchangé** (C2) ; `state()` passe par
  `xcode-presence` avant `xcrun`. `ios_boot` sur la file (`join`), réponses inchangées.
- `android/android-boot.ts` : catalogue (SDK trouvé au lancement, `emulator` revérifié sur le disque, AVD et noms de
  `config.ini`, Android Studio par système), `boot` (`Adb.startEmulator` rend le processus ; sortie
  dans le journal de C15 ; sortie anticipée = échec avec la fin du journal), `stop` (groupe),
  `emulatorFailure(log)`. `AndroidManager` garde `{ serial, avd }`. `android_boot` sur la file.
- `shell-env.ts` : `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `ANDROID_AVD_HOME`, `ANDROID_USER_HOME`
  (passées aussi aux agents et au script de lecture Windows : sans risque, utile à leurs propres
  outils Android) ;
  `sdk.ts` : `~/Android/Sdk` sous Linux ; dossier des AVD.
- `preload/device-boot-api.ts` : sous-objet du preload (≈ 9 méthodes), étalé dans `api.ts`
  (776/800 lignes).
- `device-ipc.ts` : nouveaux canaux, paramètres vérifiés (appareil connu du catalogue, AVD
  nettoyé), `simulator:*` refusés hors macOS côté main. Deux arrêts distincts : **arrêter un
  démarrage** de la file, par sa clé, selon la règle de la file (C11, C12 ; Android : groupe de
  processus, avant même d'avoir une série) ; **arrêter un appareil prêt** (C25, C27) : seulement un
  appareil démarré et, pour Android, une série `emulator-*` dont l'AVD est confirmé. `device:open` par `file-openers.ts`.
- `simulator-setup.ts`, `android-setup.ts` : branchent la file ; sans SDK, le contrôleur Android
  répond au catalogue (`no-sdk`).

### Renderer (`SimulatorTab` et `AndroidTab` découpés comme leur exception le demande)

- `panel/DeviceStarter.tsx` : aiguille vers un sous-composant par état (`StarterChoice`,
  `StarterBooting`, `StarterFailed`, `StarterTools`) ; relecture de C22 ; focus de C30 ; région de
  C31. Sélecteur en `@radix-ui/react-dropdown-menu` (déjà dans l'app).
- `panel/DeviceNameMenu.tsx` : le bouton-menu de C25.
- `panel/SimulatorBar.tsx`, `panel/AndroidBar.tsx` : barres sorties des onglets ; les onglets ne
  gardent que l'écran.
- `device-starter.css` sur les jetons et classes existantes (`side-panel-empty`, `btn`, `menu`,
  `spin`) ; `.simulator-live` ne passe plus à la ligne.
- Textes : clés `deviceStart.*` (fr, en) ; glossaire : « appareil virtuel » / « virtual device ».

### Étapes (une relecture à chaque étape)

1. Essais de caractérisation de C36. 2. `Run` + signal, `shutdown`, file et ses essais.
3. `xcode-presence` (+ diagnostic), catalogue et démarrage iOS, `ios_boot` sur la file.
4. Android : SDK, journal, catalogue, démarrage, arrêt, `android_boot` sur la file.
5. IPC, preload. 6. Renderer : découpage des onglets sans changement visible, puis `DeviceStarter`,
   puis `DeviceNameMenu`. 7. E2e, parcours, captures (quatre thèmes, anglais, largeurs).
8. Essai réel, aide (`docs/README.md`), `CHANGELOG.md` / `CHANGELOG.en.md`.

### Risques

- `xcrun` sans outils de développement (C16), surtout avec la relecture.
- Processus de l'émulateur : tube (SIGPIPE) évité par le fichier ; enfants `qemu` sous Windows
  (`taskkill /T`, à vérifier) ; ne pas tuer un appareil qu'on n'a pas lancé.
- Concurrence : un démarrage par appareil, demandeurs comptés, `select` à la demande.
- Coût des sondes : seulement l'état, seulement onglet actif et fenêtre visible.
- Linux, Windows : seul Android ; dossiers d'Android Studio ; essais par capacité
  (`test-platform.ts`).
- Bob : rien de nouveau côté ACP, `docs/acp.md` inchangé.

## Décisions de Jérôme (2026-12-02, maquette validée)

- **Q1.** 5 min avant « n'est toujours pas prêt », pour iOS comme pour Android.
- **Q2.** Oui : l'agent est prévenu par une ligne quand l'utilisateur change ou arrête l'appareil
  pendant un tour (C28).
- **Q3.** Non : les appareils démarrés depuis le panneau restent ouverts à la fermeture de Bobine,
  sans question (C7).
- **Q4.** (2026-12-04) Appareil proposé d'office : le premier iPhone du runtime le plus récent, dans
  l'ordre d'Xcode (`simctl`, l'ordre d'Apple), soit « iPhone 17 » aujourd'hui ; aucun nom de modèle
  en dur. Le menu suit le même ordre, et non plus l'ordre alphabétique (C3, C4).
- **Q5.** (2026-12-04) Démarrage vu ailleurs, au-delà du délai : « Attendre encore » (plein) et
  « Choisir un autre appareil » (contour), sur une ligne et de même hauteur ; **pas d'« Arrêter »** :
  Bobine n'éteint jamais un démarrage qu'elle n'a pas lancé (C10, C12). Un démarrage d'une autre
  conversation, lancé par Bobine, garde « Arrêter » après le délai (C11).

Découpage de l'implémentation : 1. main (outils, liste, file partagée avec `ios_boot` /
`android_boot`, IPC à part) ; 2. panneau vide, choix, « Démarrer » ; 3. démarrage, échec, outils
absents ; 4. menu de la barre et ligne pour l'agent. Chaque incrément poussé sur
`1.4-demarrer-appareil`, avec sa preuve d'auto-relecture et ses essais rouges puis verts.

## Tableau « phrase → fait » (I8)

| Phrase | Ce qui la rend vraie |
|---|---|
| « L'agent peut aussi en démarrer un… » | montrée seulement si la famille d'outils est active (C1) |
| « … est arrêté » | l'appareil choisi est `Shutdown` et aucun démarrage en cours |
| « En démarrage depuis au moins {{durée}}. » | temps compté depuis que Bobine voit ce démarrage, pas depuis son vrai début |
| « Les simulateurs ne répondent pas » | `simctl` en erreur, sortie non reconnue comme licence ou premier lancement |
| « L'agent démarre « … »… » | le demandeur d'origine est l'agent de cette conversation |
| « « … » est en train de démarrer » | démarrage vu (`Booting` / `offline` / file) sans demandeur ici |
| « Un premier démarrage peut prendre plusieurs minutes. » | affichée après 30 s seulement |
| « Démarrage en cours depuis {{durée}}. Il peut encore aboutir. » | durée réelle depuis `startedAt` ; l'appareil n'est pas en échec |
| « Pas assez de place… il en reste 8,8 Go » | chiffres lus dans la sortie relevée de l'émulateur |
| « Xcode a répondu : » | dernière ligne utile de la sortie de `simctl` |
| « Une fois Xcode installé et ouvert, cet onglet le verra seul. » | relecture de C22 (`xcode-select -p`) |
| « … puis relancez Bobine. » | SDK cherché au lancement, `ANDROID_HOME` repris du shell au lancement |
| « … ne répond pas » | `offline` hors de la file depuis 60 s ou plus |
| « … attend votre accord » | `adb` dit `unauthorized` |

## Contraste mesuré sur la maquette (I1)

Rapport au fond réel (parents empilés), pire élément de chaque sorte, `contraste.cjs` de la maquette. Le bouton plein d'Aurore a un dégradé : mesuré sur sa couleur de fond.

| Texte | light | dark | aurora | auroraNight | light (contraste élevé) | dark (contraste élevé) | aurora (contraste élevé) | auroraNight (contraste élevé) |
|---|---|---|---|---|---|---|---|---|
| titre | 13.64 | 13.05 | 16.03 | 15.72 | 13.64 | 13.05 | 16.03 | 15.72 |
| phrase | 5.06 | 6.01 | 5.87 | 7.18 | 7.89 | 9.14 | 7.74 | 8.42 |
| sélecteur (nom) | 12.37 | 10.13 | 14.55 | 13.09 | 12.37 | 10.13 | 14.55 | 13.09 |
| sélecteur (runtime) | 4.59 | 4.66 | 5.33 | 5.98 | 7.15 | 7.09 | 7.03 | 7.01 |
| temps écoulé | 8.28 | 9.92 | 9.66 | 11.97 | 9.98 | 11.68 | 9.97 | 11.97 |
| citation de l’outil | 8.28 | 9.92 | 9.66 | 11.97 | 9.98 | 11.68 | 9.97 | 11.97 |
| journal | 7.51 | 7.70 | 8.77 | 9.96 | 9.05 | 9.06 | 9.05 | 9.96 |
| commande | 12.37 | 10.13 | 14.55 | 13.09 | 12.37 | 10.13 | 14.55 | 13.09 |
| titre de groupe du menu | 5.33 | 5.24 | 6.00 | 6.57 | 8.31 | 7.97 | 7.95 | 7.75 |
| élément du menu | 12.37 | 10.13 | 14.55 | 13.09 | 12.37 | 10.13 | 14.55 | 13.09 |
| runtime dans le menu | 5.33 | 5.24 | 6.00 | 6.57 | 8.31 | 7.97 | 7.95 | 7.75 |
| bandeau d’échec | 12.08 | 11.30 | 13.92 | 12.54 | 12.08 | 11.30 | 13.92 | 12.54 |
| bouton plein | 4.81 | 6.08 | 5.06 | 7.38 | 4.81 | 6.08 | 5.06 | 7.38 |
| bouton contour | 14.36 | 11.38 | 16.46 | 14.46 | 14.36 | 11.38 | 16.46 | 14.46 |
| Détails | 7.33 | 8.59 | 8.39 | 9.54 | 8.84 | 10.12 | 8.65 | 9.54 |

## Journal

- 2026-12-02 — Fiche ouverte (numéro 324 réservé dans les notes de la session mère). Code relu,
  critères et plan, maquette des états (`~/Dev/bobine-oss-wt/demarrer-appareil-maquette/`).
- 2026-12-02 — Relecture technique (20 points) et UX (29 points), toutes deux « pas prêt » :
  fiche refaite (sélection à la demande, arrêt réservé au seul demandeur, `xcrun` jamais sans
  outils, `ANDROID_HOME` repris du shell, plafonds d'`ipc.ts` et d'`index.ts`, essais jouables,
  textes justes, menus Xcode en anglais, « Arrêter » partout, états d'outils complétés), maquette
  refaite.
- 2026-12-02 — Deuxième et troisième tours : UX « prêt pour Jérôme » (trois broutilles corrigées) ;
  technique : trois contradictions de texte corrigées (C27 renvoie à C2, C22 borné à « aucun
  appareil choisi », « Arrêter » de C12 seulement s'il est réalisable ; plan aligné sur C11 et C20),
  broutilles reprises (faux `xcode-select` neutre, faux `xcrun` de la suite `simulator`, renvoi
  retenu par le renderer, pas d'« Arrêter » pour un téléphone, variables passées aux agents).
- 2026-12-02 — Quatrième tour technique : deux phrases ajoutées (deux arrêts distincts dans
  `device-ipc.ts` ; asymétrie iOS / Android de C2 avec `device()` inchangé). Les deux relecteurs
  n'ont plus de remarque bloquante ; la fiche attend la validation de la maquette par Jérôme.
- 2026-12-02 — Maquette validée par Jérôme : Q1 5 min partout, Q2 ligne pour l'agent, Q3 rien à la fermeture.
- 2026-12-02 — **Incrément 1 (main)** : `device-boot-queue.ts` (un démarrage par appareil, demandeurs,
  délai de 5 min, « Attendre encore », arrêt selon C11/C12, abandon après 30 min) ;
  `simulator/xcode-presence.ts` (`xcode-select -p` d'abord, `/Applications`, `~/Applications`,
  `mdfind` ; `BOBINE_XCODE_SELECT`, `BOBINE_XCODE_SEARCH`) ; `simulator/simulator-boot.ts`
  (catalogue, démarrage, arrêt, choix ; aucun `xcrun` tant qu'Xcode n'est pas choisi, l'état ne relit
  que `xcode-select -p`) ; `android/android-boot.ts` (AVD sous leur nom d'Android Studio, téléphones,
  journal de l'émulateur, arrêt du groupe de processus, Android Studio par système) ; `Run` et
  `simctl` avec signal, `simctl shutdown`, `simctl list runtimes` ; `ios_boot` / `android_boot` sur
  la file ; IPC dans `shared/device-boot-ipc.ts` et `preload/device-boot-api.ts`, `device:open` à
  cibles nommées ; `ANDROID_*` repris du shell ; `~/Android/Sdk` sous Linux. Essais : caractérisation
  d'`ios_boot` / `android_boot` verts avant et après, avec et sans la file.
  - **Relevé réel** (machine de développement) : runtime propre à un appareil
    `iOS-27-2-iPhone19-4` (iPhone Duo), que `runtimeName` ne savait pas nommer — corrigé, essai rouge
    puis vert ; format `<AVD>.ini` → `path=` → `config.ini` (`avd.ini.displayname`) conforme.
  - **Écarts** : journal de l'émulateur dans `<tmp>/bobine-emulator-<pid>/` (le main n'a pas les
    données de l'app sans toucher `index.ts`) ; `diagnostics.ts` garde sa détection d'Xcode (pas
    encore partagée) ; table des raisons d'échec vide en attendant les relevés de C40 (rien n'est
    reconnu sans relevé) ; `android_boot` dit désormais l'échec d'un émulateur sorti avant d'être prêt
    (`"…" did not start: …`, erreur) au lieu d'attendre en vain — seul changement de ses réponses.
- 2026-12-02 — **Revue technique de l'incrément 1** (`revue-324-inc1-tech.md`, 7 moyens, 7 mineurs),
  corrigée : la file rend sa fin (et l'échec) à chaque demandeur, plus d'effacement de l'échec par
  l'outil ; état « arrêt en cours » (second « Arrêter » refusé, nouvelle demande qui attend puis
  relance) ; plus d'abandon à 30 min (« toujours pas prêt » jusqu'à l'arrêt) ; `spawn` en erreur =
  échec immédiat ; journal de l'émulateur sous `userData/emulator` ; commande `sudo` entre guillemets
  simples, `mdfind` limité aux dossiers d'applications et volumes, `/Applications` d'abord ;
  SIGKILL du groupe 5 s après SIGTERM ; `xcode-select` jamais lancé hors macOS ; Android Studio
  lancé détaché sous Linux et Windows ; `android_boot` passe la liste d'AVD déjà lue. Essais ajoutés
  (échec d'`ios_boot` au même message, échec et arrêt d'`android_boot`, catalogue iOS, C16 sans
  `xcrun`, courses de la file), rouges sur une variante cassée ou sur le code de `2afaec1f`
  (preuves dans le rapport 1b). Défaut de plus trouvé par ces essais : l'état de l'appareil était
  lu à la demande ; une demande arrivée pendant un arrêt ne relançait pas `simctl boot` (appareil
  vu « Booted » avant son extinction) — relu au lancement. Journal ouvert sans suivre les liens
  (`O_NOFOLLOW`, mode 600).
- 2026-12-02 — **Incrément 2 (panneau vide, choix, « Démarrer », démarrage et « Arrêter »)** :
  `DeviceStarter.tsx` (choix, démarrage ; relecture de l'état toutes les 3 s fenêtre visible ;
  catalogue relu à l'ouverture du sélecteur et au retour de la fenêtre), `DevicePicker.tsx`
  (Radix, groupes par runtime, nom accessible « libellé : valeur »), `device-starter.ts` (vue,
  groupes, appareil proposé), `device-starter.css` ; branché dans `SimulatorTab` et `AndroidTab`
  (un démarrage prime sur « Booted » / `device`, C6) ; région annoncée gardée par l'onglet, focus
  rendu à la première commande de l'appareil quand il arrive (le bouton du nom vient à
  l'incrément 4). Textes `deviceStart.*` ; anciens `simulator.none`, `simulator.shutdown`,
  `android.none` retirés de l'affichage. E2e `demarrer-appareil` (faux `xcrun` à état, faux
  `xcode-select`, faux SDK et AVD) ; outils neutres complétés (`BOBINE_XCODE_SELECT`,
  `BOBINE_XCODE_SEARCH`, `ANDROID_AVD_HOME`, `BOBINE_ANDROID_STUDIO`, `list runtimes`).
  - **Défauts trouvés par les preuves** : la zone ne prenait pas la largeur du panneau (corps en
    rangée flex : sélecteur à 183 px) ; le menu dépassait de 14 px la place de Radix et passait à
    10 px du bas d'une fenêtre basse (`box-sizing`). Corrigés.
  - **Reste aux incréments suivants** : délai, échec, outils absents (3) ; bouton du nom, bandeau
    d'échec d'un autre appareil, ligne pour l'agent (4). D'ici là, ces états tombent sur le choix.
- 2026-12-04 — **Incrément 2, reprise après la beta.1** : `origin/1.4` (`1b9896f5`) fusionnée
  (un conflit, l'index des fiches : 323 et 324 gardées). Les deux défauts laissés ouverts par la
  contre-revue de l'incrément 1 (`revue-324-inc1-tech.md`, section 1b), corrigés avec leurs essais
  rouges puis verts :
  - **b1** — `plugged` était posé sur tous les AVD, et pas sur les téléphones : le sélecteur
    Android, qui écarte les téléphones branchés, était vide (le bouton fermé montrait encore le
    premier AVD). Posé sur les séries hors `emulator-*` seulement ; le renderer passe par
    `pickableDevices` pour le menu **et** pour l'appareil proposé d'office (un téléphone n'est
    jamais proposé). Essais : catalogue (un AVD, un téléphone, un émulateur d'AVD inconnu),
    `chosenDevice`, e2e « menu Android : l'AVD ».
  - **b2** — un démarrage dont l'appareil est fermé ailleurs était sondé pour toujours, sans
    « Arrêter » possible pour un émulateur lancé hors de Bobine : la file restait prise jusqu'au
    redémarrage de Bobine. Android : la série d'un émulateur lancé ailleurs, absente d'`adb devices`
    pendant 10 s, fait échouer le démarrage ; iOS : l'état est relu entre deux `bootstatus` (5 s),
    « Shutdown » après le `boot` = échec. Raison `deviceStart.reason.closed` (« « … » a été fermé
    avant d'être prêt. ») ; à l'agent : `"…" was closed before it finished booting.` (iOS),
    `"…" did not start: it was closed before it finished booting.` (Android). L'échec libère la
    file : la demande suivante relance. Essais : un par système, plus « série absente un court
    instant : le démarrage continue ».
  - **E2e** : « Arrêter » pendant un démarrage qui n'aboutit pas (faux `xcrun` lent) : retour au
    choix, « « iPhone 17 Pro » est arrêté », focus sur « Démarrer », « arrêté » annoncé,
    `simctl shutdown` lancé ; puis « Démarrer » de nouveau, jusqu'à l'écran.
  - **Écarts** : la phrase de C1 lit les outils de la conversation à l'ouverture de l'onglet
    (`conversation:appTools`), pas à chaque évènement `app-tools` : un changement d'outils en
    cours de session se voit au retour sur l'onglet. L'échec (b2 compris) tombe encore sur le
    choix, sans sa raison : l'état « n'a pas démarré » vient à l'incrément 3.
  - **E2e instable trouvé par la passe complète** (`demarrer-appareil` clair, 3 tâches) : le faux
    émulateur était prêt presque tout de suite, et l'état de démarrage Android pouvait passer avant
    que l'essai voie « Arrêter ». Le faux émulateur attend désormais un fichier posé par l'essai
    après la vérification ; rejoué deux fois à `--jobs 3` et en anglais : vert.
- 2026-12-04 — **Revue indépendante de l'incrément 2** (`revue-324-inc2.md`, OK avec réserves),
  corrigée :
  - **M1** — Android : l'absence d'un émulateur lancé ailleurs se compte depuis la première sonde
    où sa série manque, et il faut 10 s **et** 3 sondes de suite sans elle : une seule liste vide
    après une veille du Mac ou un `adb` relancé ne fait plus échouer. Horloge injectée ; essais
    pilotés par les sondes (M3).
  - **M2** — iOS : un `simctl list` en erreur pendant l'attente veut dire « on ne sait pas » ;
    seule une liste lue avec succès (« Shutdown », ou appareil absent) fait échouer.
  - Série reprise par un autre AVD connu (même `emulator-5554`) : tenue pour disparue.
  - Menu : la liste défile dans le menu et s'efface sur ses 28 derniers pixels tant qu'il reste des
    appareils plus bas (fondu lié au défilement ; rien quand tout tient).
  - **Hauteur du bloc** : la même règle que la maquette, `--empty-top` des vides du panneau
    (`clamp(48px, 14vh, 120px)`, fiche 311) : 115 px dans une fenêtre de 820 px, 120 px dans la
    maquette. Le bloc paraît plus haut dans l'app parce que le panneau y est plus haut ; mesuré à
    l'e2e. Pas de changement.
  - **Appareil proposé d'office** : la fiche (C3 « par nom », C4 « le premier iPhone du runtime le
    plus récent » → « iPhone 16e ») contredit la maquette (ordre d'Apple, « iPhone 17 Pro »
    proposé) : laissé tel quel, à trancher par le tech lead.
  - Captures refaites : sans infobulle, panneau rouvert à 640 px, vrai temps écoulé au démarrage
    (« sans fin », remplace « lent ») et après l'aller-retour (le temps a avancé, vérifié).
- 2026-12-04 — **Décision Q4 appliquée** : le catalogue iOS lit `simctl` dans son ordre
  (`Simctl.devicesInXcodeOrder`, sans le tri par nom de `parseDevices`, gardé pour les outils de
  l'agent) ; runtimes du plus récent au plus ancien, tri stable ; proposé d'office : le premier
  iPhone de cette liste. Essais : catalogue dans l'ordre d'Xcode avec « iPhone 17 » proposé (rouge :
  « iPhone 16e » et l'ordre alphabétique), premier iPhone même derrière un iPad ; e2e : ordre du menu
  vérifié, faux `simctl` dans l'ordre d'Xcode.
- 2026-12-04 — **Incrément 3 (délai, échec, outils absents)**, après la fusion de l'incrément 2
  dans `1.4` (`05ebda7d`, avance rapide) :
  - **Main** : `SimulatorState.toolsMissing` (Xcode pas choisi) : l'onglet relit son catalogue quand
    cela change, la relecture de 3 s ne lance toujours que `xcode-select -p` (C22) ; démarrer un autre
    appareil depuis le panneau oublie l'échec précédent de la conversation (C13, C26) ;
    `BOBINE_BOOT_TIMEOUT_MS` raccourcit le délai pour les e2e seulement ; `simctl` en erreur garde
    toute sa sortie (`SimctlError`) : « Xcode a répondu : » cite la vraie dernière ligne (défaut
    trouvé par l'e2e ; l'ancien essai passait par hasard, « unable to find » contient « fin »).
  - **Renderer** : `StarterBooting.tsx` (démarrage et « toujours pas prêt »), `StarterFailed.tsx`,
    `StarterDetails.tsx`, `StarterTools.tsx` ; `DeviceStarter.tsx` aiguille. « Toujours pas prêt »
    (C12) : minutes entières, « Attendre encore » seul bouton plein, « Arrêter » s'il est permis ;
    échec (C13) : la raison traduite (`closed` compris) ou ce que l'outil a répondu, « Réessayer »
    qui devient « Démarrer » pour un autre appareil, « Détails » (sortie, Copier, marge haute
    réduite) ; outils absents (C16-C20) : une action au plus, aucune sans Android Studio ;
    téléphone non autorisé : avis au-dessus du choix ; catalogue relu au retour sur la fenêtre
    (`focus`), pour que « cet onglet le verra seul » soit vrai.
  - **E2e** : `demarrer-appareil-etats.mjs`, joué par la suite `demarrer-appareil` (faux outils à
    drapeaux : `lent`, `echec`, `simctl-ko`, `developer`).
  - **Écarts** : sous une minute (délai raccourci des essais), la phrase de C12 n'est pas affichée
    plutôt que de dire « 1 min » ; « Xcode doit finir de s'installer » (C19) n'existe pas encore :
    aucune sortie de licence ou de premier lancement n'est relevée (C40), ces cas tombent sur « Les
    simulateurs ne répondent pas » ; le nom d'un téléphone non autorisé est sa série (`adb` ne
    donne pas son modèle avant l'accord) ; la phrase « en démarrage depuis au moins » et
    « Choisir un autre appareil » (C10, démarrage vu ailleurs) ne sont pas faites : hors du périmètre
    donné pour cet incrément.
- 2026-12-04 — **Incrément 3, complété (décision du tech lead : la fiche entière)** :
  - **C10, démarrage vu ailleurs** : `main/device-seen-elsewhere.ts` (`SeenElsewhere`) retient le
    moment où Bobine voit un appareil démarrer sans l'avoir lancé ; l'état de l'onglet le reçoit
    d'après la liste déjà lue (aucune commande de plus). iOS : simulateur `Booting` hors de la file
    (l'appareil choisi, ou, sans appareil choisi ni démarré, le premier qui démarre — C22), ou
    appareil choisi démarré par une autre conversation (la file donne son vrai début). Au-delà du
    délai : état C12 compté depuis le même moment, « Arrêter » par `simctl shutdown`, « Attendre
    encore » relance le délai. Android : émulateur `offline` hors de la file, « … ne répond pas »
    après 60 s, jamais pendant un démarrage de la file (sa série n'est pas encore connue) ; pas
    d'« Arrêter » (AVD non confirmé, C11). Panneau : « « … » est en train de démarrer », « En
    démarrage depuis au moins {{durée}}. » (sans compteur), « Choisir un autre appareil »
    (contour), retenu par le renderer tant que l'état du démarrage ne change pas.
    `BOBINE_UNRESPONSIVE_MS` raccourcit les 60 s pour les e2e.
  - **Captures** ajoutées : Aurore / Aurore nuit, 280 px et panneau agrandi pour l'échec avec
    Détails et « Xcode pas choisi » ; C10 en clair, sombre et anglais ; téléphone non autorisé à
    280 px (série entière, rien de coupé).
  - **Écarts** : « « … » ne répond pas » montre aussi « Choisir un autre appareil » (la fiche ne
    nomme pas de bouton ; sans lui, l'onglet restait sans sortie) ; un émulateur prêt mais pas fini
    de démarrer (`sys.boot_completed` à 0) garde l'avis existant `android.notReady` ; la détection
    s'appuie sur l'état `Booting` de `simctl` et `offline` d'`adb` (valeurs documentées), pas encore
    vue sur une vraie machine (C40).
- 2026-12-04 — **Revue indépendante de l'incrément 3** (`revue-324-inc3.md`, « à reprendre »),
  corrigée : « depuis au moins » caché sous 1 s (B1) ; un simulateur déjà `Booting` est rejoint, jamais
  envoyé à `simctl boot` (« current state: Booting » toléré, B2) ; un émulateur vu prêt qui passe
  `offline` n'est jamais « en train de démarrer » (rien pendant 60 s, puis « ne répond pas », M1) ;
  texte de « ne répond pas » propre à l'émulateur (M2) ; état relu avant `simctl shutdown` d'un
  démarrage vu ailleurs (M3) ; essais Android rouges sur leurs variantes cassées (M4) ; sortie bornée
  à 64 Kio (m1) ; échec oublié pour une seule conversation (m2) ; relectures du catalogue qui se
  croisent (m3) ; « Xcode pas choisi » allégé (m4) ; raison « fermé » sans le nom (m5) ; retour visible
  des deux copies (m7) ; capture « toujours pas prêt » avec sa phrase (délai d'essai de 61 s, m8) ;
  avis du téléphone équilibré, phrase du SDK (m9) ; un appareil plus revu depuis 10 s repart de zéro
  (m11).
  - **Écarts** : le titre d'un émulateur vu ailleurs est sa série (« emulator-5556 ») et non le nom
    de son appareil virtuel comme sur la maquette 09 : `adb` ne donne le nom de l'AVD qu'à un émulateur
    prêt, et aucune autre lecture n'a été relevée (C40). Vu ailleurs au-delà du délai, l'écran C12
    garde « Attendre encore » et « Arrêter », sans « Choisir un autre appareil » (m10, laissé : trois
    boutons alourdiraient l'écran ; à trancher par le tech lead).
- 2026-12-04 — **Décision Q5 appliquée** (m10 de la revue) : plus d'arrêt d'un démarrage vu ailleurs
  (`SeenElsewhere` ne dit jamais `canStop`, `stopBoot` ne passe que par la file, plus de
  `simctl shutdown` ni de relecture M3 pour ce cas) ; au-delà du délai, « Attendre encore » et
  « Choisir un autre appareil » sur une ligne. Essais rouges puis verts (main et panneau), e2e avec un
  délai d'essai de 3 s ; un démarrage d'une autre conversation garde « Arrêter » (essai C11).
- 2026-12-04 — **Incrément 4 (menu du nom, bandeau, ligne pour l'agent, b3 à b5)** :
  - **C25** : `DeviceNameMenu.tsx` : le nom dans la barre est un bouton-menu : « Démarrés » (coche
    sur celui de la conversation ; en choisir un en fait celui de la conversation, sans redémarrer),
    « Démarrer un autre appareil › » (la liste des appareils arrêtés remplace le menu ; ‹, ← et Échap
    reviennent), « Arrêter « … » » (émulateurs seulement sous Android). Le runtime (iOS) ou la série
    (Android) part de la barre pour l'infobulle et le menu ; « en direct » : un point neutre sous
    300 px de barre (requête de conteneur), même nom accessible. Le catalogue Android donne la série
    des appareils en marche (`BootableDevice.serial`).
  - **C26** : `OtherDeviceNotice.tsx` : un autre appareil demandé depuis le menu montre son démarrage ;
    arrêté ou en échec alors que l'ancien tourne, le panneau rechoisit l'ancien ; un échec laisse un
    bandeau « « … » n'a pas démarré » (« Détails », « Masquer », sans rôle `alert`, annoncé par la
    région de l'onglet). Défaut trouvé par l'e2e : arrêté ensuite depuis le menu, l'onglet montrait
    l'ancien échec de l'autre appareil au lieu de « est arrêté » — l'état vide ne montre plus que
    l'échec de l'appareil de la conversation.
  - **C27, C30** : « Arrêter » depuis le menu : « est arrêté », focus sur « Démarrer » ; prêt : focus
    sur le nom.
  - **C28 (Q2)** : `device-agent-notes.ts` : changer d'appareil (menu, sélecteur, démarrage d'un autre)
    ou l'arrêter depuis le panneau laisse une ligne pour l'agent, en tête du prochain résultat d'outil
    de la famille, une fois (« The user switched this conversation's simulator to "…". », « … Android
    device to "…". », « The user stopped "…". »).
  - **C1** : la phrase sur l'agent suit l'évènement `app-tools` en cours de session (l'écart de
    l'incrément 2 est levé).
  - **b3** : un arrêt réel qui ne finit pas ne tient plus la file au-delà de 70 s. **b4** : SIGTERM
    puis SIGKILL du groupe de l'émulateur, et aucun signal une fois le chef sorti, essayés par un
    envoi de signal injecté ; réponses « was stopped before it finished booting. » d'`ios_boot` et
    `android_boot` essayées. **b5** : Android Studio est lancé par l'ouvreur injecté
    (`fileOpeners().launch`), plus de variable d'essai lue dans `device-open.ts`.
  - **Aide** (`docs/README.md`) et `CHANGELOG.md` / `CHANGELOG.en.md` complétés pour toute la fonction.
  - **Écarts** : la ligne pour l'agent n'attend pas « pendant un tour » : elle part au prochain appel
    d'outil de la famille, quel que soit le moment du changement (la phrase reste vraie) ; sous
    Android, le nom de la barre reste celui de l'AVD (`emu avd name`), le menu montre celui d'Android
    Studio ; le point « en direct » n'est pas capturé à l'e2e (pas de flux vidéo sans AXe dans les
    essais), vérifié par sa règle de conteneur et son nom accessible ; essai réel (C40) à faire,
    check-list prête.

- 2026-12-04 — **Revue indépendante de l'incrément 4 (à reprendre) : corrections**
  - **B1** : démarrer un autre appareil depuis le menu fait suivre le focus (`focusInside`) ; s'il
    échoue ou est arrêté, le panneau revient à l'ancien et le focus va à son nom (`focusBar` du
    passage de relais), jamais dans la saisie. L'e2e relève `activeElement` à chaque geste du menu.
  - **B2** : la ligne pour l'agent suit l'appareil qu'il connaît (`AgentNotes.switched` garde
    l'appareil d'avant la ligne en attente) : revenir à l'ancien retire la ligne au lieu d'en écrire
    une fausse. Sous Android, elle n'est posée qu'au succès du démarrage (la série ne change qu'alors).
  - **M1 (b5)** : `BOBINE_OPEN_LOG` est ignorée dans l'app installée (même garde que `pageOpener`) ;
    Android Studio est lancé sans `ELECTRON_RUN_AS_NODE` (les autres variables de Bobine suivent,
    sans gravité pour une JVM).
  - **M2** : un geste du menu qui échoue le dit (« ne répond plus », « ne s'est pas arrêté »,
    « n'a pas démarré », ou l'erreur d'IPC), laisse le focus en place et n'attend plus rien.
  - **M3** : « Arrêter » depuis le menu est annoncé (« « … » arrêté »).
  - **M4 (I12)** : sous Android, un seul nom, celui d'Android Studio (`AndroidState.displayName`) :
    barre, menu, et lignes pour l'agent (« "Pixel E2E API 37" (AVD Pixel_E2E) » : le nom vu et
    l'AVD que l'agent passe à `android_boot`).
  - **M5** : sous 270 px de barre (panneau de 280 px), le niveau de zoom et « 1:1 » partent avant le nom ; capture du
    menu ouvert à 280 px.
  - **M6** : un essai par mutant qui survivait (liste dans le rapport de l'incrément).
  - **Défaut trouvé par l’e2e** : Échap depuis la sous-liste perdait le focus ; il va à l’élément de retour, puis à « Démarrer un autre appareil ».
  - **Mineurs** : bandeau sur le jeton `--err-soft` de chaque thème (lisible en sombre), texte
    équilibré ; « Démarrés » montre l'appareil de la conversation avant le catalogue ; un démarrage
    refusé n'est plus attendu.
  - **Écarts assumés** : arrêter un appareil que montre aussi une autre conversation ne prévient que
    l'agent de la conversation qui l'arrête (l'autre lit « is Shutdown. Call ios_boot first. ») ; deux
    gestes avant un appel d'outil ne laissent que la dernière ligne (« switched » puis « stopped » :
    « stopped ») ; un appareil arrêté puis redémarré par le panneau est annoncé « switched » (son état
    est perdu).
- 2026-12-05 — **Recette de Jérôme : état « en cours de démarrage » d'iOS perdu au changement
  d'onglet** (branche `1.4-324-onglets`, rapport `rapport-324-onglets.md`). Cause : (1) l'onglet iOS
  prenait « état pas encore lu » pour « aucun appareil » et montrait le choix au remontage (l'onglet
  Android attendait déjà l'état) ; (2) pendant la fin d'un démarrage (`simctl` dit « Booted »,
  `bootstatus` pas prêt), `SimulatorManager.state()` mesurait l'écran (AXe puis capture
  `simctl io`, jusqu'à 15 s) : l'état relu tardait d'autant, et « Démarrer » paraissait sans effet.
  Le démarrage, lui, vivait bien dans la file du main. Correctif : l'onglet iOS ne rend rien tant
  que l'état n'est pas lu ; l'écran n'est pas mesuré pendant un démarrage de cet appareil (iOS, et
  Android par symétrie). Essais rouges puis verts : `simulator-boot.test.ts` (état relu sans
  capture), `android-boot.test.ts` (même règle), `DeviceStarter.test.tsx` (onglet remonté), e2e
  `demarrer-appareil-onglets` (iOS → Android → retour iOS, l'inverse, les deux démarrages à la fois),
  clair et sombre ; captures avant / après dans `324-onglets-captures/`.
- 2026-12-05 — **Revue de `6248dc2f` (`revue-324-onglets.md`, à corriger)** : M2, l'onglet iOS restait
  vide 15 s ou plus à chaque retour quand un simulateur démarré ailleurs (Xcode) était « Booted »
  mais pas prêt (`state()` attendait la mesure de l'écran, et un échec n'était pas gardé). Corrigé à
  la cause : `state()` n'attend plus jamais la mesure ; la taille connue, sinon `null`, et une mesure
  en arrière-plan (une à la fois par appareil, retentée après 5 s si elle échoue) qui prévient
  l'onglet par `simulator:state`. L'onglet rouvert montre une attente sobre (roue grise, après
  200 ms, texte pour le lecteur d'écran seulement) au lieu d'un vide, iOS et Android ; un appareil
  sans image encore montre la même attente dans sa zone. M1 : le faux émulateur de l'e2e vit jusqu'à
  un fichier `fin` posé dans le `finally`. m1 : essais qui tuent les mutants élargissants
  (`!!shown`, sans `failed`, sans l'id ; `!!boot`, sans `failed`). m2 : l'e2e attend l'écran
  d'Android. m3 : 1 s de démarrage Android avant de partir. m5 : plus de pause dans l'essai unitaire.
  E2e : nouveau parcours « simulateur démarré ailleurs, pas prêt ».
- 2026-12-05 — **Deuxième revue (`revue-324-onglets-2.md`, à corriger)** : `measureLater` mieux
  prouvé (M-A) — dédoublonnage, délai de nouvelle tentative, échec retenu et deuxième conversation
  prévenue, chacun tué par un essai (7 mutants, sortie dans le rapport) ; l'assertion vide
  `toBeLessThanOrEqual(1)` remplacée. Mesure ratée (m-1) : l'onglet est prévenu, la zone de l'écran
  dit « L'écran ne répond pas encore. » au lieu d'une roue sans fin ; le main retente seul après 5 s,
  trois fois, puis à la relecture suivante (m-3) ; délai mesuré sur une horloge monotone
  (`performance.now`, injectable, m-2). E2e : l'étape « démarré ailleurs » prouve par le mécanisme (la
  capture du faux `simctl` reste bloquée pendant que l'onglet répond, m-5) ; nouvelle étape « mesure
  ratée », puis reprise. Essai unitaire de la zone (m-7). `origin/1.4` (`698a4ea0`) fusionnée (m-6).
  - **Suite à donner (m-4)** : sous Android, `AndroidManager.state()` attend encore `wm size`,
    `wm density` et `dumpsys` (`current`), et `emu avd name` dans `devices()` : un émulateur vu
    « device » avant la fin de son démarrage, lancé hors de la file (Android Studio), peut retenir
    l'état. Même remède qu'iOS (mesure en arrière-plan, taille gardée, échec dit), à faire dans un
    lot à part ; Android prêt sans image n'a pas non plus de roue de zone.
- 2026-12-05 — **Troisième revue (`revue-324-onglets-3.md`, à corriger)** : borne des nouvelles
  tentatives prouvée (M-B) — 1 mesure et 3 tentatives du main, puis plus aucune, en minuteries
  simulées sur 60 s ; la tentative programmée contourne la garde des 5 s (`due`), car un minuteur de
  Node part parfois quelques dixièmes de ms avant l'échéance (m-8, essai à 4999,5 ms) ; l'échec
  retenu est oublié quand l'appareil n'est plus « Booted », pour qu'un redémarrage reparte de la roue
  et de zéro tentative (m-9). L'étape 7 de l'e2e ne prouve pas la nouvelle tentative du main (l'image
  vient de la capture que l'onglet relance chaque seconde) : commentaire corrigé, seul l'essai
  unitaire la prouve (m-10).
- 2026-12-05 — **Essai M-B instable en CI** (macOS, `1.4` `618a1ae2`, `expected 4 to be 1`) : il
  comptait toutes les minuteries factices du processus (`vi.getTimerCount()`), dont celles d'autres
  chemins encore en cours, selon l'ordre. Nouvelle option `scheduleRetry` du gestionnaire (par défaut
  `setTimeout` sans retenir le processus) : l'essai déclenche lui-même les seules nouvelles
  tentatives de la mesure, sans minuteries factices. Sonde : 3 minuteries étrangères font rougir
  l'ancien essai (`expected 4 to be 1`), pas le nouveau ; 50 passages du fichier, 5 en parallèle,
  verts ; mutants « tentatives sans fin » (N1, N4) et « une seule » (N2) toujours rouges.
