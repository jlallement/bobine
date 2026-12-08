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
- [x] Disposition lue sur l'appareil à chaque saisie touche par touche ; inconnue → repli US, **dit
      à l'agent**.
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

Lu pour cette fiche : la documentation publique d'Apple (Text Input Sources `TISCreateInputSourceList`,
`kTISPropertyUnicodeKeyLayoutData`, `UCKeyTranslate`, `KBGetLayoutType`, constantes `kVK_*` de
`Events.h`), les tables d'usages USB HID (page clavier 0x07), l'aide en ligne d'AXe 2.0.4 (`axe
key-sequence --help`, `axe key-combo --help`, MIT), le code de Bobine (`HelperCore/Keyboard.swift`,
dont la table américaine). Observé, pas lu dans un code : les réglages de l'appareil (`simctl spawn
… defaults read`) et les fichiers de données des modes de saisie du runtime iOS
(`TextInput_*.bundle/InputMode_*.plist`, disposition matérielle par défaut de chaque mode). **Rien
d'AXe ≥ 2.1** (ni code ni notes de version : non nécessaires).

## Constats (simulateur dédié iPhone 17, iOS 27.2, Xcode 27, 2026-12-08)

- Simulateur neuf sur ce Mac : `AppleLanguages = (fr-FR)`, **aucun** `AppleKeyboards` ni réglage de
  clavier ; touches US « aqzwm;1[2 » → « qawz,m&^é » : AZERTY de macOS (`[` → `^` mort).
- La disposition matérielle suit une règle relevée cas par cas (redémarrage après chaque
  réglage) : tant que `AppleKeyboardsExpanded` ≠ 1 (liste des claviers jamais réglée), iOS
  **ignore** `AppleKeyboards` et `KeyboardLastUsed` et prend la disposition de la **première
  langue** (`en_US` noté sur un appareil en `fr-FR` → AZERTY). Liste réglée : le **mode de saisie
  en cours** (`KeyboardLastUsed`, domaine `com.apple.Preferences`), sinon le **premier** de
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
- `simctl spawn … defaults read` : ≈ 0,3 s (quatre lectures en parallèle).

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
   - lecture de la disposition : `simctl spawn <udid> defaults read` de `-g
     AppleKeyboardsExpanded`, `com.apple.Preferences KeyboardLastUsed`, `-g AppleKeyboards`, `-g
     AppleLanguages`, en parallèle ; règle des constats ; `hw=` explicite, sinon défaut du mode
     (table relevée du runtime) ; inconnue → US et le dire ;
   - tables par l'aide (`--keymap`, sous `sandbox-exec`, gardées en mémoire par disposition) ;
     aide absente → table US intégrée et le dire ;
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
    `simulator-setup.ts` (`keyboardLayouts`, aide trouvée par `helperLocator`, comme le moteur natif).
  - Essais : `keyboard-layout.test.ts` (table AZERTY figée tirée de l'aide, `fixtures/
    keymap-french.json` ; résolution ; lecture simulée ; repli ; refus), contrat commun des moteurs
    (frappes dans l'ordre, modificateurs : faux moteur, AXe, natif), `simulator-tools.test.ts`.
  - **Essai réel** `node scripts/simulator-keyboard-smoke.mts` (nouveau, jamais en CI : simulateur créé puis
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
