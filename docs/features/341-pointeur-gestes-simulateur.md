# 341 — Pointeur et trace des gestes sur le téléphone du panneau Simulateur

- **Statut** : fait (relecture du tech lead) — maquette validée le 2026-12-08
- **Dépend de** : 044 (gestes à la souris), 084 (zoom), 336 (doigt en direct), 337/339 (moteurs) ;
  328 (états sans couleur seule)
- **Agents** : les deux. Le dessin est dans le panneau ; les gestes de l'agent viennent des outils
  de l'app `ios_tap`, `ios_swipe` et `ios_filmstrip`, qui ne dépendent d'aucun agent (ADR-0011).
- **Maquette** : [`docs/maquettes/341-pointeur-gestes.html`](../maquettes/341-pointeur-gestes.html)
  (trois variantes, clair et sombre, vues « protanopie simulée » et « luminance seule », téléphone à
  essayer à la souris)

## Pourquoi

Dans l'onglet Simulateur, on touche et on glisse à la souris sur l'écran du téléphone. Mais au
survol, on ne voit qu'une main. Rien ne montre l'endroit exact du toucher, ni le trajet d'un
balayage, ni le moment où un appui devient un appui long. Les gestes de l'agent ne se voient pas
non plus : l'écran change sans qu'on sache où il a touché. Jérôme trouve que l'outil simulateur de
Claude Code montre mieux tout cela. On s'en inspire seulement par ce qu'on en voit, sans rien
copier.

État actuel (captures de la suite e2e `simulator`, clair et sombre, `28-`, `28b-`, `28e-`) :
`.simulator-display.touchable` ne pose que `cursor: pointer`. Les gestes sont reconnus par
`useScreenGestures` (`src/renderer/src/screen-gestures.ts`), partagé avec l'onglet Android :
- en deçà de 6 px de déplacement, c'est un toucher (`TAP_SLOP_PX`) ;
- tenu 500 ms, c'est un appui long (`LONG_PRESS_MS`) ;
- au-delà, c'est un balayage ;
- avec le doigt en direct (fiche 336), le doigt se pose après 300 ms ou dès qu'on glisse
  (`LIVE_HOLD_MS`).

Aucun de ces seuils n'est visible.

## Critères d'acceptation

Cochés le 2026-12-08, avec les écarts notés au journal.

Survol et gestes de l'utilisateur :
- [x] **Point de contact au survol.** Sur l'écran du téléphone, un indicateur suit la souris au
      point exact où partirait le toucher. Son diamètre vaut 40 pt de l'appareil à l'échelle
      affichée, borné entre 20 et 36 px. Il suit le zoom (fiche 084) et le défilement de la vue
      agrandie. Il disparaît quand la souris sort de l'écran, et n'apparaît pas si l'écran n'est pas
      tactile (`state.touch` faux : curseur ordinaire, rien de dessiné).
- [x] **Mesures en px d'écran.** Seules les positions sont en points de l'appareil. Les rayons, les
      épaisseurs de trait (2 à 4 px) et l'étiquette « Agent » sont en px d'écran et ne changent pas
      avec le zoom.
- [x] **État « appuyé ».** Bouton enfoncé, l'indicateur change de forme : il passe d'un grand
      anneau fin avec un point à un petit disque, au cœur sombre et à l'anneau blanc épais, sans
      point. La différence tient sur n'importe quel fond par la taille, l'épaisseur et le point
      central. Le cœur sombre n'est qu'un plus sur les fonds clairs : sur noir, il ne se voit pas.
- [x] **Traînée.** Pendant un glissé (au-delà de 6 px), on voit le point de départ, le trajet et le
      doigt. La trace est un seul tracé continu, estompé vers le départ sans descendre sous 60 %
      d'opacité. Au relâchement, elle passe à 65 % (liseré : 4,0:1 sur blanc), puis s'efface en
      600 ms. Avec « Réduire les animations », elle reste 600 ms, puis disparaît d'un coup. Cela vaut avec le doigt
      en direct comme sans, quand le geste n'est rejoué qu'au relâchement.
- [x] **Appui long.** Tenu sans bouger, un anneau apparaît après 150 ms (un clic dure moins) et se
      complète en `LONG_PRESS_MS` (500 ms). Une fois le seuil passé, il devient un double anneau.
      Il n'est montré que si un appui long est possible :
      - avec le doigt en direct (fiche 336), c'est iOS qui décide de l'appui long, et 500 ms est le
        seuil courant d'iOS ;
      - avec l'option `longPress` (émulateur Android) ;
      - sinon (iOS sans doigt en direct, aujourd'hui toucher seul), aucun anneau.

      Écart assumé : le moment où le doigt se pose (300 ms, `LIVE_HOLD_MS`) n'a pas de forme à lui,
      car pour l'utilisateur le doigt est posé dès l'appui.
- [x] **Molette.** Un balayage à la molette ou au trackpad laisse la même trace courte, avec son
      sens.
- [x] **Curseur du système.** Avec les variantes A et B, il est masqué sur l'écran du téléphone et
      revient partout ailleurs, y compris sur le châssis et le bouton principal. Avec C, il reste
      visible et le dessin s'y ajoute.

Gestes de l'agent :
- [x] **Retour visuel des gestes de l'agent.** Quand l'agent appelle `ios_tap` (point, `ref` ou
      appui long), `ios_swipe`, ou les gestes d'`ios_filmstrip`, l'onglet Simulateur du panneau de droite montre le geste :
      - un toucher ou un appui long à son point ;
      - un balayage avec son trajet et son sens.

      Le dessin a une forme propre à l'agent : un liseré continu coupé de tirets blancs, une flèche
      pour le sens et, pour un appui long, un second anneau. Il porte aussi une étiquette « Agent »,
      placée du côté le moins chargé. Il reste visible 1,5 s, puis s'efface. Il est montré seulement
      si le geste a réussi.
- [x] **Deux calques.** Celui de l'utilisateur et celui de l'agent sont séparés : un geste de
      l'agent n'efface jamais le survol ni la trace de l'utilisateur, et inversement.
- [x] **`ios_tap` par libellé.** Le point est montré s'il est connu (centre de l'élément trouvé).
      Sinon, rien n'est dessiné : on ne devine jamais le point.
- [x] **Événement générique.** C'est l'événement du main `simulator:gesture`, avec
      `{ conversationId, source: 'agent', kind, from, to?, holdMs? }`. Il ne contient rien de
      propre à un agent et n'est émis que pour la conversation qui a fait le geste.

Rendu et accessibilité :
- [x] **Clair et sombre.** Le dessin est blanc, cerné d'un liseré opaque #3a3a3a, sans teinte, et
      ne dépend ni du thème ni de l'accent. Sur chaque fond essayé, le trait blanc ou le liseré
      dépasse 3:1 :
      - blanc : liseré 11,4:1 ;
      - gris moyen : 3,3 et 3,5:1 ;
      - noir : blanc 21:1 ;
      - jaune #e8b500 : liseré 6,0:1 ;
      - orange : blanc 4,2:1 ;
      - bleu : blanc 3,9:1.

      Le cœur du plein (#2b2b2b) fait 14,2:1 sur blanc.

      L'étiquette « Agent » vient de l'i18n (fr et en).
- [x] **Protanopie.** Aucune information n'est portée par la couleur. Les états se distinguent par
      la forme (creux, plein, continu, tirets, anneau qui se complète, étiquette) et par la
      luminosité. C'est vérifié en protanopie simulée (Machado, sévérité 1) et en luminance seule,
      en clair et en sombre.
- [x] **Accessibilité.** Le calque est `aria-hidden` et ne capte aucun événement
      (`pointer-events: none`). Il ne change ni les gestes envoyés ni leurs seuils. Avec « Réduire
      les animations » (fiche 306), rien ne s'anime et les traces disparaissent sans fondu.
- [x] **Couleurs forcées (Windows).** Sans objet : le simulateur iOS n'existe que sur macOS.
      Pour Android, voir la question ouverte 2.

Essais :
- [x] **Unitaires.**
      - Le calcul du dessin : état → formes, échelle, bornes.
      - Les seuils, partagés avec `screen-gestures.ts` et non recopiés.
      - L'effacement, avec un faux minuteur.
      - L'événement `simulator:gesture` : émis après un geste réussi de l'agent, jamais après un
        échec, jamais vers une autre conversation.
- [x] **E2e `simulator`** (faux simulateur, agent factice, clair et sombre), avec captures relues
      par l'expert UI :
      - survol ;
      - appui ;
      - glissé en cours ;
      - appui long ;
      - geste de l'agent, par le scénario `planche-ios` ou un nouveau scénario qui touche puis
        balaie.
- [x] **Essai réel.** Un seul essai réel à la fin du lot, sous le verrou e2e, sur un simulateur
      déjà démarré (iPhone 18 Pro, iOS 27.2, moteur natif). Fait par le pilote (`pnpm pilote`,
      profil temporaire, agent factice) plutôt que par `pnpm simulator-smoke`, qui crée son propre
      simulateur et ne passe pas par le renderer.

## Plan

À écrire en détail après le choix de la variante. Plan prévu :

1. **Calque de dessin.** `src/renderer/src/components/panel/GestureOverlay.tsx`, plus une fonction
   pure dans `gesture-overlay.ts`, testée : état → éléments SVG.
   - Le calque est un `<svg>` posé dans `.simulator-display`, dont le `viewBox` est sa taille en px
     d'écran.
   - Les positions sont converties (points × échelle). Les rayons, traits et étiquette sont en px
     et ne bougent pas au zoom.
   - Deux groupes : utilisateur et agent.
   - Le CSS va dans un fichier à part (`gesture-overlay.css`), pas dans `styles.css`.
2. **États de l'utilisateur.** `useScreenGestures` expose un état de dessin en plus de ses
   gestionnaires :
   - `hover` ;
   - `pressed` ;
   - `trail` ;
   - `holdProgress`.

   Il est mis à jour par une seule boucle `requestAnimationFrame` (annulée avant d'en relancer
   une) et ne change pas les gestes envoyés. Les seuils restent les constantes existantes. La
   molette expose aussi sa trace courte.
3. **Gestes de l'agent.**
   - Le main émet `simulator:gesture` depuis `simulator-tools.ts` après un `manager.tap` ou un
     `manager.swipe` réussi.
   - Le contrat IPC est typé dans `IpcEventContract`, et le preload expose
     `simulator.onGesture`.
   - Pour `tapLabel`, le point est renvoyé par le moteur s'il le connaît. Sinon, rien.
4. **`SimulatorTab.tsx`.** Il est déjà marqué « à découper » (fiche 089). On y branche seulement
   le calque, en extrayant au passage le bloc du châssis si la limite de complexité l'impose.
5. **Textes.** La clé `simulator.gesture.agent` (« Agent ») va dans `fr.json` et `en.json`.
6. **Essais et captures.**
   - Unitaires, e2e `simulator` en clair et en sombre.
   - Captures avant et après relues par l'expert UI. Contrôle en protanopie simulée.
   - `CHANGELOG.md` et `CHANGELOG.en.md`.

Aucune nouvelle dépendance. Pas d'ADR : c'est un calque d'affichage, pas une décision
structurante. L'événement `simulator:gesture` suit le modèle de `simulator:state` et de
`simulator:frame`.

### Décisions de Jérôme (2026-12-08, maquette validée)

- **Variante A, « Pastille ».**
- **Android** : même dessin pour les gestes faits à la souris sur l'émulateur Android. Les gestes de
  l'agent sur Android iront dans une fiche à part.
- **Gestes de l'agent** : toujours montrés, sans réglage.

### Questions posées (tranchées ci-dessus)

1. **Variante.** Le tech lead recommande A, « Pastille », pour trois raisons :
   - c'est la métaphore du bout de doigt ;
   - le survol est creux et l'appui plein ;
   - les états changent de forme, l'agent est en tirets avec son étiquette.

   B, « Réticule », vise plus précisément, mais elle se lit comme un outil et masque un peu la
   cible. C, « Onde », garde le curseur du système et reste la plus discrète, mais elle est trop
   effacée sur une app claire chargée.
2. **Android.** L'émulateur Android utilise le même `useScreenGestures`. Proposition :
   - même dessin pour les gestes de l'utilisateur, sans travail en plus ;
   - gestes de l'agent sur Android dans une fiche à part.
3. **Gestes de l'agent toujours montrés ?** Proposition : oui, sans réglage. Ils sont brefs et
   aident à suivre ce que fait l'agent.

## Journal

- 2026-12-08 — Implémentation (variante A), sur `feat/341-pointeur`.
  - Renderer : `gesture-overlay.ts` (géométrie pure), `GestureOverlay.tsx` et
    `gesture-overlay.css`, branchés dans `SimulatorTab.tsx` (si `state.touch`) et `AndroidTab.tsx`
    (appui long toujours possible).
  - **Écart : fil des gestes.** `useScreenGestures` n'expose pas un état React, il écrit dans un
    `GestureFeed` lu par le calque (`useSyncExternalStore`) : un mouvement de souris ne redessine
    que le calque, jamais l'onglet ni l'image du flux. Traînée bornée à 400 points (un sur deux
    au-delà). La boucle `requestAnimationFrame` ne tourne que pendant un appui, jusqu'au seuil.
  - **Écart : événement.** `simulator:gesture` vaut `{ conversationId, kind: 'tap', at, holdMs? }`
    ou `{ conversationId, kind: 'swipe', from, to }` (pas de champ `source` : l'événement ne
    porte que des gestes de l'agent). Émis par `ios_tap` et `ios_swipe` après un geste réussi, ce
    qui couvre `ios_filmstrip` ; jamais pour un toucher par libellé (point inconnu du moteur
    aujourd'hui : rien n'est dessiné). Le preload expose `simulator.onGesture`, l'onglet filtre
    par conversation.
  - **Moment du dessin de l'agent : après le geste.** `simulator:gesture` part quand `manager.tap`
    ou `manager.swipe` a réussi, donc le dessin arrive à la fin du geste réel : environ 0,1 à 0,3 s
    pour un toucher, la durée tenue pour un appui long (jusqu'à 10 s), la durée du balayage
    (0,3 s par défaut, jusqu'à 5 s). Émettre au début puis confirmer à la fin a été regardé et
    écarté : l'échec d'AXe ou de l'aide native n'est connu qu'à la fin, donc le dessin d'un geste
    qui échoue serait montré pendant toute sa durée, contre le critère « montré seulement si le
    geste a réussi ». Le geste est bref et le dessin reste 1,5 s ensuite : on voit où l'agent a
    touché, juste après.
  - **Survol tenu juste** (relecture) : la vue agrandie qui défile sous une souris immobile
    recalcule le point survolé (écouteur `scroll` en capture, depuis la dernière position du
    pointeur), ou l'efface si l'écran n'est plus sous la souris ; le survol est aussi effacé
    quand la fenêtre perd le focus et quand l'écran devient tactile ou non. Testé
    (`screen-gestures.hook.test.tsx`).
  - **Écart : clé i18n** `simulator.agentGesture` (fr et en), plutôt que `simulator.gesture.agent`.
  - Android : gestes à la souris seulement ; ceux de l'agent iront dans une fiche à part.
  - Curseur masqué par `:is(.simulator-display, .android-display).touchable:has(> .gesture-overlay)`
    (la règle de `styles.css`, chargée après, l'emportait à spécificité égale : trouvé par l'e2e).
  - Mouvement réduit : animations CSS coupées ; le calque retire les traces au même moment.
  - Essais : unitaires (`gesture-overlay`, `GestureOverlay`, crochet, `SimulatorTab`, outils du
    simulateur) ; e2e `simulator` et `android` en clair et en sombre, avec deux scénarios de
    l'agent factice (`geste-ios-balayage`, `geste-ios-appui`, `geste-ios-toucher`) et les captures
    `28j`, `28j2`, `28k`, `28l`, `28m`, `28m2`, `28n`, `28n2`, `28n3`, `28s`, `28t`, `29f`–`29h`,
    prises sur un flux en direct (faux flux tenu ouvert : pas d'avis « flux interrompu »).
  - Relecture des captures par un expert UI indépendant : ni bloquant ni majeur ; corrigés :
    icône de l'étiquette qui chevauchait le texte, bout d'arc visible à l'appui long accompli,
    second anneau de l'appui long de l'agent écarté (R + 8), captures du survol et de l'appui
    long ajoutées sur fond clair (Android). Accepté tel quel : sur fond blanc, le fondu de la
    traînée se voit peu (c'est le liseré qui porte le tracé, comme dans la maquette).
  - Relecture du tech lead (6 mineurs, tous traités) : moment du dessin de l'agent écrit
    ci-dessus ; survol recalculé au défilement et effacé au changement de tactile et à la perte
    du focus ; e2e sans `check(true, …)` ni attente fixe après un geste (on attend l'état réel) ;
    captures ajoutées (appui, appui long en cours, toucher de l'agent, fond clair iOS : `28j2`,
    `28m2`, `28n2`, `28s`, `28t`) ; `28p-simulateur-agent-appui-long` devient `28n3-…` ; captures
    du pointeur sur un flux en direct, sans avis « flux interrompu » (faux AXe et faux `adb`
    tenus ouverts pendant ces captures).
  - Seconde relecture des captures par l'expert UI : ni bloquant ni majeur ; corrigés : second
    anneau de l'appui long accompli épaissi (2 px), recadrage des captures. Gardés, avec raison :
    - sur fond clair, le fondu de la traînée se voit peu : le dégradé s'applique bien au liseré
      aussi, mais son plancher de 60 % est un critère de la maquette validée ; le sens reste
      donné par le point de départ creux et le disque au bout ;
    - trace relâchée qui entre dans l'anneau du survol (`28l`) : c'est l'état réel (la souris
      reste au bout du trajet) ; l'anneau du survol est dessiné au-dessus, la trace disparaît en
      600 ms.
  - Essai réel (2026-12-08, sous le verrou) : survol (point de contact, curseur masqué), glissé
    (traînée), trace relâchée effacée en moins d'une seconde, puis balayage de l'agent par
    `ios_swipe` sur le vrai flux vidéo, avec l'étiquette « Agent ». À noter : dans un dossier sans
    `Package.swift` ni projet Xcode, les outils iOS ne sont pas proposés (fiche 241) ; l'essai a
    posé un `Package.swift` vide dans son dossier jetable.
  - Mesure demandée par le tech lead (même verrou, même simulateur, moteur natif, sans aucun
    geste pendant la mesure) : une vidéo animée doit s'animer dans le panneau. Mire `testsrc2`
    de 20 s, 720×1280 à 30 i/s, générée par `ffmpeg`, ajoutée par `xcrun simctl addmedia`, lue
    dans Photos. Images du canvas réellement différentes sur 5 s, relevées dans le renderer :
    - écran immobile : 1 en 5 s (0,2/s), compteur « 0 fps » ;
    - vidéo en lecture : 142 en 5 s (28,4/s), compteur « 30 fps » à chaque seconde.

    Le flux natif suit donc bien une vidéo. Captures :
    [`agent-balayage.png`](../recettes/2026-12-08-341-essai-reel/agent-balayage.png),
    [`glisse.png`](../recettes/2026-12-08-341-essai-reel/glisse.png),
    [`video-photos-30fps.png`](../recettes/2026-12-08-341-essai-reel/video-photos-30fps.png).
    La vidéo reste dans la photothèque de ce simulateur (`simctl` ne sait pas la retirer).
  - Même mesure pour des animations qui ne sont pas des vidéos, toujours sans toucher l'écran :
    - **animation CSS** (anneau qui tourne, `animation: … infinite`), page servie sur
      `localhost` et ouverte dans Safari par `xcrun simctl openurl` (une adresse `data:` est
      refusée par `openurl`, erreur 115) : 151 images différentes en 5 s (30,2/s), compteur
      « 30 fps » — [`css-anneau-30fps.png`](../recettes/2026-12-08-341-essai-reel/css-anneau-30fps.png) ;
    - **indicateur de chargement de Safari** (page dont le serveur ne répond pas, puis page
      envoyée goutte à goutte) : 1 image en 5 s (0,2/s), « 0 fps ». Ce n'est pas le panneau :
      sur l'appareil, quatre captures `simctl io screenshot` successives sont identiques ; la
      barre de progression de Safari reste immobile pendant l'attente —
      [`safari-chargement-immobile.png`](../recettes/2026-12-08-341-essai-reel/safari-chargement-immobile.png) ;
    - **aiguille des secondes de l'Horloge** : sans objet, l'app Horloge n'est pas installée sur
      ce simulateur (absente de `simctl listapps`).

- 2026-12-08 — Relecture de la maquette par un expert UI indépendant : 3 bloquants, 8 majeurs,
  8 mineurs, tous corrigés.
  - Traînée en un seul tracé (elle était en maillons).
  - Tirets sur le blanc seulement, liseré continu.
  - Appui distinct du survol par la forme, même sur gris moyen.
  - Tailles à la vraie échelle, avec des téléphones à 67 % et à 1:1.
  - Mesures en px d'écran écrites dans la fiche.
  - Opacité minimale de la traînée.
  - Flèche de B à mi-trajet.
  - Plus de double curseur dans C.
  - États ajoutés : molette, appui long de l'agent, agent pendant le survol, fond gris, écran non
    tactile.
  - Téléphone à essayer : une seule boucle d'animation et deux calques.
  - Légendes, étiquette « Agent » et focus clavier corrigés ; six fonds de contrôle.
  - Contre-relecture : les 19 points sont vérifiés, il reste 2 majeurs et 4 mineurs, corrigés.
    - Le curseur du système revient dans le téléphone à essayer de C.
    - La traînée relâchée passe à 65 % (4,0:1 ; il y avait 2,7:1 à 50 %).
    - L'étiquette ne touche plus le second anneau de l'appui long de l'agent.
    - Le téléphone 1:1 ne sort plus de son châssis à 375 px.
    - « Plein » est précisé sur noir (la différence tient par la forme).
    - Avec « Réduire les animations », la trace reste 600 ms.

- 2026-12-08 — Fiche ouverte.
  - Lecture du code : `SimulatorTab.tsx`, `screen-gestures.ts`, `simulator-tools.ts`, CSS
    `.simulator-display`.
  - Captures de l'état actuel par la suite e2e `simulator` (`--themes both`, verte, 21 s).
  - Maquette de trois variantes, vérifiée en protanopie simulée et en luminance seule.
  - Contrastes calculés (rapport WCAG).
  - Relecture par un expert UI indépendant (ci-dessous). Aucun code de production.
