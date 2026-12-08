# 338 — Saisie touche par touche selon la disposition du clavier du simulateur

- **Statut** : fait (relecture du tech lead) — ADR-0088 proposé
- **Dépend de** : 336 (contrat `SimulatorDriver`), 337 (moteur natif, aide `bobine-sim-helper`)
- **Agents** : tous (rien de propre à un agent : outil `ios_type`)

## Pourquoi

`ios_type` colle le texte par défaut, mais avec `keystrokes: true` il tape touche par touche, et
les deux moteurs envoyaient les positions d'un **clavier américain**. Un simulateur dont le clavier
matériel est réglé en AZERTY (cas d'un simulateur neuf sur un Mac français) recevait « q » pour
« a » et des symboles pour les chiffres (constaté à l'essai réel de la 337). AXe ≥ 2.1 corrige cela
mais est sous GPL-3.0 : on n'en prend ni code ni binaire.

## Critères d'acceptation

- [x] Avec `keystrokes: true`, le texte arrive tel qu'écrit quelle que soit la disposition du
      clavier matériel du simulateur : au moins US, français AZERTY, allemand QWERTZ, britannique,
      accents, chiffres, `@`, `#`, `€`, touches mortes (`ê`, `ü`…) quand la disposition en a.
- [x] Disposition lue sur l'appareil à chaque saisie touche par touche ; illisible, indéterminable
      ou sans table → **refus** qui propose le collage (revue : plus de repli US à l'aveugle).
- [x] Un caractère impossible à taper avec cette disposition est **refusé avec son nom**, jamais
      remplacé en silence (l'agent peut coller à la place).
- [x] Moteur natif : branché. AXe 2.0.4 : branché par `key-sequence` / `key-combo` (MIT).
- [x] Contrat `SimulatorDriver` changé par ajout seulement ; description d'`ios_type` à jour.
- [x] Essais unitaires de la table (AZERTY `a`→touche Q, `1`→Maj+&, `@`, `é`, `ê`…) et du contrat
      des deux moteurs ; outil `ios_type` avec `keystrokes` essayé avec un faux AXe et un faux
      `xcrun` (`simulator-tools.test.ts`). Pas de scénario d'agent factice : aucune suite e2e ne
      pilote les outils `ios_*` (vrai simulateur requis).
- [x] Essai réel sur un simulateur dédié en US puis en AZERTY : « Zoé a 12 € @home #1 » tapé touche
      par touche arrive identique (captures).

## Salle blanche (licence)

Lu pour cette fiche : la documentation publique d'Apple (Text Input Sources
`TISCreateInputSourceList`,
`kTISPropertyUnicodeKeyLayoutData`, `UCKeyTranslate`, `KBGetLayoutType`, constantes `kVK_*` de
`Events.h`), les tables d'usages USB HID (page clavier 0x07), l'aide en ligne d'AXe 2.0.4 (`axe
key-sequence --help`, `axe key-combo --help`, MIT), le code de Bobine (`HelperCore/Keyboard.swift`,
dont la table américaine). Observé, pas lu dans un code : les réglages de l'appareil (`simctl spawn
… defaults read` puis `defaults export`) et les fichiers de données des modes de saisie du runtime
iOS
(`TextInput_*.bundle/InputMode_*.plist`, disposition matérielle par défaut de chaque mode). **Rien
d'AXe ≥ 2.1** (ni code ni notes de version : non nécessaires).

## Constats (simulateur dédié iPhone 17, iOS 27.2, Xcode 27, 2026-12-08)

- Simulateur neuf sur ce Mac : `AppleLanguages = (fr-FR)`, **aucun** `AppleKeyboards` ni réglage de
  clavier ; touches US « aqzwm;1[2 » → « qawz,m&^é » : AZERTY de macOS (`[` → `^` mort).
- La disposition matérielle suit une règle relevée cas par cas (redémarrage après chaque
  réglage) : tant que `AppleKeyboardsExpanded` ≠ 1 (liste des claviers jamais réglée), iOS
  **ignore** `AppleKeyboards` et `KeyboardLastUsed` et prend la disposition de la **première
  langue** (`en_US` noté sur un appareil en `fr-FR` → AZERTY). Liste réglée : le **mode de saisie
  en cours** (`KeyboardLastUsed`, domaine `com.apple.keyboard.preferences` — corrigé à la
  contre-relecture, voir le journal), sinon le **premier** de
  `AppleKeyboards` (`de_DE`, `en_US` → QWERTZ). `hw=U.S.` explicite : touches américaines sous un
  clavier logiciel AZERTY ; `hw=Automatic` : la disposition par défaut du mode (données du runtime :
  `fr_FR` → `French`, `de_DE` → `German`, `en_GB` → `British`…).
- Touches ISO : iOS lit l'usage 0x35 comme `kVK_ANSI_Grave` (`` ` `` en US, `<` en français) et 0x64
  comme `kVK_ISO_Section` (`§` en US, `@` en français), sans l'inversion des claviers ISO de macOS.
  0x31 et 0x32 donnent la touche de `kVK_ANSI_Backslash` (`\` en US, `` ` `` mort / `£` en
  français, `#` en allemand) ; seule exception vue : `hw=U.S.` sous un clavier logiciel AZERTY, où
  elles ne donnent rien.
- Les noms `hw=` d'iOS sont ceux des dispositions de macOS : identifiant
  `com.apple.keylayout.<nom sans points ni espaces, « - » gardé>` (`U.S.` → `US`, `Spanish - ISO`
  → `Spanish-ISO`, `Swiss French` → `SwissFrench`).
- TIS et `UCKeyTranslate` marchent sous le bac à sable de l'aide (`sandbox.sb`, rien à ouvrir).
- `simctl spawn … defaults read` : ≈ 0,3 s (quatre lectures en parallèle) ; `defaults export
  <domaine> -` : plist XML du domaine entier, une clé absente n'y est pas, un domaine absent rend
  `<dict/>` (code 0) ; `simctl bootstatus` sur un appareil prêt : ≈ 0,13 s.
- Appareil neuf, jamais réglé (export réel, `fixtures/prefs-new-device-*.xml`) : `-g` sans
  `AppleKeyboards` ni `AppleKeyboardsExpanded`, `AppleLanguages = (fr-FR)` ;
  `com.apple.Preferences` sans aucune clé de clavier ; `com.apple.keyboard.preferences` vide
  (`<dict/>`, `fixtures/prefs-new-device-keyboard.xml`).

## Plan

1. **Aide Swift** (`native/sim-helper`) :
   - `HelperCore/KeyLayout.swift` : table « caractère → touches » d'une disposition, à partir de ses
     données `uchr` (`UCKeyTranslate`) : 48 touches de la zone alphanumérique (`kVK_*` → usage HID),
     modificateurs aucun / Maj / Option / Maj+Option, puis touches mortes (une touche morte suivie
     d'une touche) ; la séquence la plus courte gagne, à longueur égale le moins de modificateurs.
     Chargement par TIS (`TISCreateInputSourceList` avec l'identifiant, sources installées).
   - `bobine-sim-helper --keymap <identifiant>` : écrit la table en JSON et sort (sans simulateur).
   - Op `typeKeys` : nouvel argument `keys` (frappes déjà traduites, `usage:modificateurs` séparés
     par des espaces) ; `text` reste pour le clavier américain.
   - Essais `swift test` : AZERTY, QWERTZ, britannique, US (sur les dispositions de la machine).
2. **Main** (`src/main/simulator/keyboard-layout.ts`) :
   - lecture de la disposition (revue : `simctl bootstatus`, puis `simctl spawn <udid> defaults
     export` de `-g` et de `com.apple.keyboard.preferences`, en parallèle) ; règle des constats ;
     `hw=`
     explicite, sinon défaut du mode (table relevée du runtime) ; indéterminable → refus ;
   - tables par l'aide (`--keymap`, sous `sandbox-exec`, gardées en mémoire par disposition) ;
     aide absente → table US intégrée pour la seule disposition US, refus sinon ;
   - traduction texte → frappes, caractères manquants listés.
3. **Contrat** : `typeStrokes(udid, strokes)` ajouté à `SimulatorDriver` (AXe : `key-sequence` par
   suites sans modificateur, `key-combo` sinon ; natif : `typeKeys` avec `keys` ; factice : noté).
   `SimulatorManager.type` traduit puis appelle `typeStrokes`, et rend la note pour l'agent ;
   `ios_type` la renvoie et sa description dit la règle.
4. Essais : table (TS, avec une table AZERTY figée tirée de l'aide), lecture de la disposition
   (exécutions simulées), contrat des deux moteurs, outil ; essai réel US puis AZERTY.
5. ADR-0088 « proposé » : lecture des réglages de l'appareil par `simctl spawn defaults` et table
   par l'aide native, pour les deux moteurs.

## Journal

- **2026-12-08** — Fiche ouverte ; constats ci-dessus sur le simulateur dédié `bobine-338`.
- **2026-12-08 — Fait.**
  - Aide : `HelperCore/KeyLayout.swift` (table par `UCKeyTranslate`, 48 touches × 4 états de
    modificateurs, puis touches mortes ; une frappe gagne sur deux), `--keymap <id>` (JSON, sans
    simulateur, sous le bac à sable : rien à y ouvrir), `typeKeys` avec `keys` (Option gauche
    ajoutée à Maj) ; `KeyLayoutTests` (AZERTY, QWERTZ, britannique, US, jetons), `swift test` 18/18.
  - Main : `keyboard-layout.ts` (lecture, résolution, tables gardées par disposition — un échec se
    retente —, table US intégrée, traduction par graphèmes après NFC, `\r\n` → Retour, refus
    nommé) ; contrat `typeStrokes` ajouté (`typeKeys` gardé, plus appelé par le gestionnaire) ;
    AXe : `key-sequence --delay 0.05` par suites sans modificateur (≤ 100), `key-combo` 225/226
    sinon ; natif : morceaux de 200 frappes ; `SimulatorManager.type` rend la note, `ios_type` la
    renvoie (« Text entered. Typed for the simulator's French keyboard layout. ») ; branché dans
    `simulator-setup.ts` (`keyboardLayouts`, aide trouvée par `helperLocator`, comme le moteur
    natif).
  - Essais : `keyboard-layout.test.ts` (table AZERTY figée tirée de l'aide, `fixtures/
    keymap-french.json` ; résolution ; lecture simulée ; repli ; refus), contrat commun des moteurs
    (frappes dans l'ordre, modificateurs : faux moteur, AXe, natif), `simulator-tools.test.ts`.
  - **Essai réel** `node scripts/simulator-keyboard-smoke.mts` (nouveau, jamais en CI : simulateur
    créé puis
    supprimé, mode de saisie réglé, page servie localement dont le champ renvoie sa valeur) :
    « Zoé a 12 € @home #1 » identique en `en_US`, `fr_FR`, `de_DE`, `en_GB`, moteur natif **et**
    AXe (8/8) ; « Ça être sûr ü ñ ^ » (touches mortes) identique en `fr_FR` et `de_DE`, deux moteurs
    (4/4). Captures (hors dépôt) dans le dossier de notes des sessions, `338-captures/`.
  - Vérifications : `./scripts/verify` vert ; `swift test` 18/18 ; `pnpm e2e --changed --base
    origin/1.5 --themes both` 8/8 (simulator, outils-projet, demarrer-appareil,
    demarrer-appareil-onglets ; interface inchangée). Alias `pnpm` du script d'essai écarté :
    toucher `package.json` aurait déclenché toute la suite e2e.
  - **Écarts au plan** : règle de disposition corrigée par l'essai réel (`AppleKeyboardsExpanded`,
    premier de la liste) ; correspondance des touches ISO relevée sur l'appareil (pas d'inversion).
  - **Défauts de l'essai, pas du produit** : page pas encore chargée après redémarrage (le toucher
    tombait à vide : le script attend désormais « chargée » et « au point » signalés par la page) ;
    relevé de la valeur perdu par deux envois arrivés dans le désordre (numérotés).
  - **Reste / à suivre** : (1) Intermittent, une fois sur ≈ 30 passes : la première lecture des
    réglages juste après un redémarrage a rendu la disposition de la langue (« French ») au lieu
    du mode noté (`en_US`), texte tapé faux ; pas reproduit ensuite (trois lectures justes sur un
    appareil neuf redémarré). Durci : une lecture en échec (autre que « clé absente ») rend la
    disposition inconnue, dite à l'agent, au lieu de passer pour une liste jamais réglée. (2) AXe,
    une fois sur ≈ 30 : la dernière touche d'une `key-sequence` (`§`) n'est pas arrivée ; rejoué
    juste après : bonne. Pas vu avec l'aide native. (3) Une frappe envoyée pendant l'apparition du
    clavier (juste après le toucher qui met le champ au point) peut se perdre, quel que soit le
    moteur : l'essai attend 1,5 s ; l'agent, lui, tape dans un appel d'outil distinct. (4)
    Disposition par défaut d'un mode hors table (ex. `pt_BR`, `es_MX`) : US, dit à l'agent.
  - Constat corrigé en cours de route : `\` et `|` passent bien en `en_US` (AXe et natif) ; le
    « rien » de 0x31/0x32 ne se voit qu'avec `hw=U.S.` sous un clavier logiciel AZERTY.
- **2026-12-08 — Relecture du tech lead (« à corriger ») : corrections** (nouveaux commits).
  - **M1, lecture des réglages.** Le « does not exist » intermittent n'a **pas** été reproduit :
    46 relevés réels horodatés (scripts du bloc-notes de la session) — 6 redémarrages de mode
    (`race1`, `race2`) et 2 appareils neufs (`race3`), lectures commencées 0,9 à 3 s après `simctl
    boot`, avant même la fin de `bootstatus` : `AppleKeyboardsExpanded` toujours lu `1`, code 0 ;
    puis 40 tours de quatre lectures en parallèle (`race4`) : 0 échec. Corrigé à la cause quand
    même : (1) `simctl bootstatus` avant toute lecture (≈ 0,13 s sur un appareil prêt) ; (2) une
    lecture cohérente par domaine, `defaults export <domaine> -` (plist XML entier ; clé absente =
    absente du plist, domaine absent = `<dict/>` code 0), au lieu de quatre `defaults read` dont un
    échec passait pour « clé absente » ; (3) une liste ou un mode notés **sans**
    `AppleKeyboardsExpanded` ne sont plus lus comme « liste jamais réglée » : disposition
    indéterminable, refus. Sorties réelles gardées en fixtures (`prefs-new-device-global.xml`,
    `prefs-new-device-preferences.xml` — remplacée depuis par `prefs-new-device-keyboard.xml`,
    voir plus bas —, `prefs-set-list-global.xml`) et rejouées par les tests.
  - **Mineur 1.** Plus de repli US à l'aveugle : réglages illisibles (cause dans le journal,
    `log.warn`), disposition indéterminable, disposition sans table (aide absente ou en échec) →
    refus qui propose le collage ; table intégrée pour la seule disposition US.
  - **Mineur 2.** `SimulatorManager.type` calcule le plan **avant** `gesture` : un refus ne touche
    pas l'appareil, ne l'oublie pas, ne date pas de geste, ne prévient pas l'onglet (test dans
    `simulator-manager.booted.test.ts`).
  - **Mineur 3.** Région inconnue (`fr_LU`) ou absente : disposition de la langue ; `de_AT` et les
    modes à une seule disposition possible d'iOS (`MatchedModes`) : la leur ; modes à plusieurs
    dispositions possibles (`es_MX`, `hr_HR`, `en_IN`…) : refus, plutôt qu'un choix ; `emoji@…` et
    dictée en cours : le clavier suivant de la liste, sinon la langue.
  - **Mineur 5.** Tests ajoutés : `strokeGroups` (paquets de 100, alternance, vide), morceaux de
    200 frappes du natif, majuscules accentuées (`É` = ⌥⇧& puis ⇧E, `Ê`, `Ö`, `À`), touche morte
    avec modificateurs à la frontière d'un paquet (AXe) et d'un morceau (natif) : ordre et
    modificateurs gardés ; l'état « touche morte » vit dans iOS, pas dans le moteur.
  - **Mineur 6 (constats).** *Coût de `key-combo`* : un processus AXe par frappe avec Maj ou
    Option (mesure : voir l'essai réel ci-dessous) ; un texte riche en capitales est donc lent avec
    AXe, pas avec le moteur natif (une requête par morceau de 200). *`--delay 0.05` et la dernière
    touche perdue* : voir l'expérience ci-dessous ; aucun délai ajouté. *Texte partiel* : si un
    moteur échoue en cours de saisie (processus AXe en erreur, aide en échec), les frappes déjà
    envoyées restent dans le champ ; l'agent reçoit l'erreur, et doit relire l'écran avant de
    retaper (pas d'annulation automatique : effacer serait deviner).
  - **M2, essai réel** : script étendu (appareil neuf jamais réglé ; bascule ⌃Espace entre deux
    claviers sans redémarrage). Condition attendue avant le premier geste : `bootstatus -b` puis
    **une** lecture d'écran par AXe ; si elle échoue, l'essai s'arrête rouge (aucune relance).
  - **Défaut connu, hors fiche 338** : sur un appareil **neuf**, le premier geste d'AXe peut
    échouer (« Timed out creating the simulator remote automation session », déjà vu par
    `simulator-smoke`) ; vu deux fois ici, machine saturée (charge 85 à 208). Pas corrigé ni
    contourné ici.
- **2026-12-08 — Contre-relecture : corrections.**
  - **MA1** : `type` avec `keystrokes` vérifie le moteur d'abord, puis **relit** l'état de
    l'appareil (un `simctl list`) avant le plan : un appareil mémorisé mais arrêté dit tout de
    suite d'appeler `ios_boot`, sans lire les réglages. `bootstatus` borné à 15 s. Réglages
    illisibles (`KeyboardSettingsUnreadable`) : l'appareil est oublié et relu, comme après un geste
    raté (arrêté entre-temps : l'erreur dit de le démarrer). Tests dans
    `simulator-manager.booted.test.ts` (mémorisé puis arrêté ; illisible puis arrêté ; relu puis
    tapé) et `keyboard-layout.test.ts` (`bootstatus` sans réponse).
  - **MA2** : `screenReady` du script d'essai fait une seule lecture d'écran ; un échec reste rouge.
  - Émojis ou dictée en cours avec **plusieurs** claviers matériels dans la liste : refus (le
    clavier d'avant n'est pas noté) ; un seul : celui-là ; aucun : la langue.
  - Refus « disposition indéterminable » et « sans table » journalisés (`log.warn`), comme les
    réglages illisibles.
  - **Noté, pas changé** : un mode `en_*` de région inconnue (`en_IE`, `en_PH`…) prend la
    disposition US (règle « langue seule » : `en` → `en_US`), alors qu'iOS pourrait lui donner la
    britannique ; à revoir avec un relevé sur l'appareil si un utilisateur en a besoin.
- **2026-12-08 — Essai réel M2 : défaut trouvé et corrigé (bascule à chaud).**
  - Premier essai complet (après la contre-relecture) : appareil neuf jamais réglé, langue
    `fr-FR` → « French » lu, « Zoé a 12 € @home #1 » juste avec les **deux** moteurs ; `fr_FR`,
    `de_DE`, `en_GB`, `en_US` justes avec AXe (le moteur natif n'a pas tourné : `openurl` en échec
    juste après le redémarrage, défaut de l'essai, voir plus bas). **Bascule** `fr_FR` → `en_US`
    par ⌃Espace : iOS est passé en US, mais Bobine a lu « French » et tapé
    « Wo2 q !@ ‘ §ho;e ±! » (deux moteurs) : la relecture ne suivait pas.
  - **Cause, relevée sur un simulateur dédié** (`bobine-338e`, supprimé) : après ⌃Espace, iOS
    écrit `KeyboardLastUsed`, `KeyboardsCurrentAndNext` et `KeyboardLastUsedForLanguage` dans
    **`com.apple.keyboard.preferences`** (en 0,5 s), rien dans `com.apple.Preferences`. Au
    démarrage, iOS suit ce domaine-là et **ignore** le `KeyboardLastUsed` de
    `com.apple.Preferences` (trois cas, touches 0x14 et 0x1C tapées puis lues : `keyboard` = en,
    `Preferences` = fr → US ; `keyboard` = fr, `Preferences` = en → AZERTY ; `keyboard` absent,
    `Preferences` = en, liste [fr, en] → AZERTY, le premier de la liste). Les essais d'avant
    passaient parce que leurs listes n'avaient qu'un clavier.
  - **Correctif** : `KeyboardLastUsed` lu dans `com.apple.keyboard.preferences`
    (`KEYBOARD_DOMAIN`) ; fixtures réelles `prefs-new-device-keyboard.xml` (appareil neuf :
    `<dict/>`) et `prefs-set-list-keyboard.xml` ; le script d'essai règle ce domaine-là.
  - **Défaut de l'essai, pas du produit** : `simctl openurl` juste après un démarrage échoue
    (« Operation timed out ») tant que Safari n'est pas lancé ; le script lance Safari
    (`simctl launch`, qui rend la main une fois l'app lancée) avant d'ouvrir la page, sans relance.
- **2026-12-08 — Relecture de b1f55b02 et essai réel final (sous le verrou, un simulateur
  dédié, supprimé ; tête 3cd636af).** Captures et exports réels dans le dossier de notes des
  sessions, `338-captures/final/`.
  - **Appareil neuf** (jamais réglé, `fr-FR`) : « French » lu, texte juste avec le moteur natif
    **et** AXe. Exports juste après le démarrage et après le premier clavier : iOS ne note **pas**
    `KeyboardLastUsed` de lui-même ; il note seulement `KeyboardsCurrentAndNext =
    fr_FR@sw=AZERTY-French` (fixtures `prefs-new-device-after-keyboard-*.xml`, rejouées de bout en
    bout : `readDevicePrefs` puis `resolveLayout` → « French »). Pas de régression M1 ; la règle
    accepte de toute façon un mode noté de la même disposition que la langue.
  - **Modes** (un seul clavier dans la liste, appareil redémarré) : `de_DE`, `en_GB`, `en_US`
    justes avec les deux moteurs ; `fr_FR` juste avec AXe, moteur natif rouge (champ jamais au
    point, charge 54 à 68 : non concluant). L'essai précédent avait `de_DE` rouge : « délais à
    charge 98, non concluant » ; ici juste.
  - **Bascule à chaud** `fr_FR` → `en_US` par ⌃Espace, réglages d'un utilisateur (liste seule,
    aucun mode écrit par l'essai) : avant, « French » lu, texte juste (deux moteurs) ; après, iOS
    note `KeyboardLastUsed = en_US` puis `KeyboardsCurrentAndNext = [en_US, en_US, fr_FR]`, Bobine
    lit « US »… et **iOS tape en AZERTY** (« Woêe q &é „ 2ho,e 3& », deux moteurs). Avec les
    réglages qu'écrivait l'essai d'avant (`KeyboardLastChosen` = fr), Bobine **refuse** (désaccord
    `KeyboardLastChosen`) : juste. Au premier essai du jour (sans `com.apple.keyboard.preferences`
    écrit), iOS avait au contraire tapé en US après la même bascule. **Ambigu** : la disposition en
    cours après une bascule à chaud ne se lit pas de façon sûre dans les réglages.
  - **Repli appliqué** (consigne du tech lead) : liste réglée avec **plusieurs dispositions
    matérielles** (comparées par identifiant : `hw=U.S.` et le défaut américain sont une seule) →
    refus qui propose le collage. Fixtures réelles du même appareil après la bascule
    (`prefs-switched-*.xml`, remplacent les `prefs-set-list-*.xml` qui venaient de deux appareils
    et se contredisaient), rejouées de bout en bout : refus. Aussi refusés : mode en cours hors
    de `AppleKeyboards` ; `KeyboardsCurrentAndNext[0]` ou `KeyboardLastChosen` qui nomment un
    autre mode.
  - **Pas d'essai réel après ce dernier repli** (règle du lot : un seul essai réel) : le refus
    « plusieurs dispositions » est couvert par les tests sur les exports réels de cet essai.
  - **Mineur 6, non fait** : l'expérience `--delay 0.05` / coût de `key-combo` n'a pas tourné
    (règle d'un seul essai réel par lot).
  - **Constat de l'essai, hors produit** : le script n'écrit plus que la liste (état d'un
    utilisateur) ; ⌃Espace pour la bascule ; Safari lancé avant `openurl`.

