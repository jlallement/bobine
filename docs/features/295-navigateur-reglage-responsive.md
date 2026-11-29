# 295 — Navigateur intégré : taille d'écran et thème réglés par l'utilisateur

- **Statut** : fait (1.3), en relecture — maquette validée et ADR-0078 accepté par Jérôme le
  2026-11-28 ; lots 0 (sonde), 1 (moteur), 2 (interface) et 3 (e2e, docs) faits ; second passage
  de la revue adverse corrigé
- **Dépend de** : 007 (navigateur intégré), 031 (`browser_resize`, CDP, ADR-0006), 129 (page
  réduite pour tenir, fin de tour, ADR-0026), 072 et 249 (autorisations du navigateur), 132 et 146
  (Annoter), 269 (avertissement de certificat)
- **Agents** : tous. Rien ne dépend de l'agent : c'est un réglage de l'interface, appliqué par le
  main au navigateur intégré par le CDP (ADR-0011 : rien dans les profils, aucune ligne de
  `docs/agents.md`).
- **Maquette** : [`docs/maquettes/295-navigateur-responsive.html`](../maquettes/295-navigateur-responsive.html),
  captures dans `docs/maquettes/295/` (`NN-…-clair.png`, et `-sombre.png` pour les planches 2, 3,
  4 et 5 ; `avant-…-clair` et `avant-…-sombre` : l'app réelle, 1.2, suite e2e `browser-view`).
- **ADR** : [ADR-0078](../adr/0078-taille-d-ecran-reglee-par-l-utilisateur.md) (accepté le 2026-11-28,
  « Oui, accepté ») ; statut de l'ADR-0026 : « remplacé en partie par ADR-0078 ».

## Pourquoi

Le développeur front qui a ouvert sa page dans le navigateur intégré veut la voir telle qu'un
téléphone, une tablette ou un thème sombre la rendent, **sans demander à l'agent** ni ouvrir un
autre navigateur. Aujourd'hui seul l'agent peut changer la taille d'écran ou le thème, et seulement
le temps de son tour. Jérôme (2026-11-28), capture d'une autre app à l'appui : « je ne sais pas si
Bobine a la possibilité de régler le responsive », puis « Oui, fiche et maquette ».

**Décision antérieure à remplacer.** L'ADR-0026 (accepté, 23/10) dit « Pas de menu de tailles pour
l'utilisateur (décision de Jérôme, 23/10) », écarté alors parce que « la page suit la largeur du
panneau, comme dans Claude Code ». La page continuera de suivre le panneau par défaut (« Adaptatif ») ;
l'**ADR-0078** (proposé, à valider par Jérôme, qui revient ainsi sur sa décision d'octobre)
remplace cette ligne seulement. Le texte de l'ADR-0026 n'est pas touché ; son statut ne passera à
« en partie remplacé par ADR-0078 » qu'une fois l'ADR-0078 accepté.

## Ce qui existe (relevé dans le code, tête `34f9f5be`)

| Quoi | Où | Comportement réel |
|---|---|---|
| Outil `browser_resize` de l'agent | `src/main/browser/browser-tools.ts` (`PRESETS`, l. 119-123 ; outil l. 517-538 ; description l. 710-722) | Préréglages `mobile` 375 × 812 et `tablet` 768 × 1024 (tous deux `mobile: true`), `desktop` = plus d'émulation (taille du panneau) ; ou `width` / `height` libres bornés à **200-4 000** (`num(…, 200, 4000)`), `mobile` faux par défaut ; `color_scheme` `light` / `dark` / `auto`. |
| Émulation par le CDP | `src/main/browser/cdp-tab.ts`, `emulate()` l. 432-447, `setColorScheme()` l. 449-454 | `Emulation.setDeviceMetricsOverride { width, height, deviceScaleFactor: 0, mobile, scale }` puis `Emulation.setTouchEmulationEnabled { enabled: mobile }` ; thème par `Emulation.setEmulatedMedia` (`prefers-color-scheme`). État gardé **par onglet** (`CdpTab.emulation`, `CdpTab.colorScheme`). |
| Mise à l'échelle | `src/main/browser/page-view.ts`, `emulationFrame()` | `scale = min(1, largeur de la zone / largeur émulée, hauteur / hauteur)` ; la vue native est réduite à l'écran émulé × `scale`, **centrée en haut** de la zone. Jamais agrandie au-delà de 100 %. Recalculée quand la zone change (`BrowserManager.frameOf`). |
| Fin de tour | `src/main/index.ts` l. 676-683 → `BrowserManager.endAgentTurn()` | À `turn-end` / `turn-error`, **tous les onglets** de la conversation perdent taille **et** thème imposés. |
| Puce de la taille imposée | `BrowserTab.tsx`, `PageChips` ; clés `browser.emulation.chip` / `.tip` | « 375 × 812 » dans le champ d'adresse, infobulle « … affichée à 90 % pour tenir » ; un clic → `browser:clearEmulation` (largeur du panneau). |
| État vu par l'interface | `src/shared/browser.ts`, `BrowserState.emulation` | Taille et `scale` de l'onglet actif. **Le thème imposé n'y est pas** : un thème sombre forcé par l'agent est aujourd'hui invisible dans l'interface. |
| IPC | `src/shared/browser-ipc.ts`, `src/main/browser/browser-ipc.ts`, `browser-controller.ts`, `src/preload/api.ts` | `browser:clearEmulation` existe ; aucun canal pour **poser** une taille ou un thème depuis l'interface. Canal classé sûr en lecture seule (`read-only-guard.ts`). |
| Navigateur par conversation | `browser-manager.ts` | Un `Browser` par conversation, plusieurs onglets ; rien n'est gardé au redémarrage de l'app (onglets en mémoire). |
| Identité du navigateur | `browser-manager.ts` l. 846-853 | User-Agent de la **session** (Chrome de bureau, sans « Electron ») ; **aucune** émulation ne le change. |

**Ce que fait vraiment `mobile: true`** (d'après le code, et la documentation du domaine
`Emulation` du CDP) :

- `setDeviceMetricsOverride` avec `mobile: true` : Chromium se comporte en « appareil mobile » pour
  la mise en page — la balise `<meta name="viewport">` est prise en compte (une page sans elle est
  mise en page sur 980 px puis réduite, ADR-0026 « Conséquences »), barres de défilement
  superposées, ajustement automatique du texte ;
- `setTouchEmulationEnabled { enabled: true }` : la page voit un écran tactile (évènements tactiles
  disponibles) ; **la souris de l'utilisateur reste une souris** (`Emulation.setEmitTouchEventsForMouse`
  n'est appelé nulle part) ;
- **densité de pixels inchangée** : `deviceScaleFactor: 0` = celle de l'écran du Mac (souvent 2) ;
- **identité inchangée** : pas de `setUserAgentOverride`, la page voit toujours Chrome de bureau
  sur macOS — un site qui choisit sa version mobile d'après l'identité du navigateur ne la
  servira pas ;
- **non vérifié** : l'effet exact sur les requêtes média `(pointer: coarse)` et `(hover: none)`.
  À relever par une sonde au lot 1 avant d'en dire quoi que ce soit à l'utilisateur.

**Ce qui manque** : un réglage pour l'utilisateur (aucun bouton, aucun menu) ; un état distinct
« réglage de l'utilisateur » / « essai de l'agent » (aujourd'hui une seule émulation par onglet,
que la fin de tour efface) ; le thème dans `BrowserState`.

## Sonde du lot 0 (contrat réel, 2026-11-28)

Electron du dépôt (**45.4.1**, Chromium 156), macOS 27 (écran Retina, thème du système sombre),
script jetable hors du dépôt : une `WebContentsView` de 600 × 700 dans une fenêtre, débogueur
attaché comme `cdp-tab.ts`, pages servies par la sonde sur `127.0.0.1` et `localhost` (jamais le
réseau), avec et sans `<meta name="viewport">`. Mêmes commandes que `CdpTab.emulate` et
`setColorScheme`. Ce qui ne relève pas du CDP (zoom de l'interface, Annoter, clics de l'agent par
l'app) est relevé par l'e2e `browser-device` (lot 1), pas par la sonde.

| # | Question | Relevé |
|---|---|---|
| S1 | Sans émulation (vue 600 × 700) | `innerWidth` 600, `(pointer: coarse)` faux, `(pointer: fine)` vrai, `(hover: none)` faux, `maxTouchPoints` 0, `'ontouchstart' in window` faux, `typeof TouchEvent` défini (toujours, même sans émulation), `devicePixelRatio` 2, identité « Chrome/156 … » sans « Mobile ». |
| S2 | `setDeviceMetricsOverride { 375 × 667, mobile: true, scale: 1 }` + `setTouchEmulationEnabled { enabled: true }`, **sans recharger** | `innerWidth` × `innerHeight` = 375 × 667, `screen` = 375 × 667, `(pointer: coarse)` **vrai**, `(hover: none)` **vrai**, `(any-pointer: coarse)` vrai, `maxTouchPoints` **1** : tout de suite. Mais `'ontouchstart' in window` reste **faux** jusqu'au rechargement. `devicePixelRatio` reste 2, identité inchangée (pas de « Mobile »). |
| S3 | Même chose, page rechargée | Comme S2, et `'ontouchstart' in window` vrai. |
| S4 | Page **sans** `meta viewport`, `mobile: true` | Mise en page sur **980** px (`innerWidth` 980, `visualViewport.scale` 0,38), comme le dit l'ADR-0026. |
| S5 | Retour à « Adaptatif » (`clearDeviceMetricsOverride` + tactile coupé), sans recharger | Taille, `pointer`, `hover`, `maxTouchPoints` reviennent **tout de suite** ; `'ontouchstart' in window` reste **vrai** jusqu'au rechargement (S6 : faux après). |
| S7 | `mobile: false`, 1280 × 800, `scale` 0,47 (Portable) | 1280 × 800, `pointer: fine`, pas de tactile, `devicePixelRatio` 2 inchangé (la réduction n'y touche pas). |
| S8 | Thème : `setEmulatedMedia` `dark`, `light`, puis `''` | `light` forcé l'emporte sur le système sombre ; `''` rend celui du système. Gardé au rechargement. Indépendant de la taille : poser puis effacer une taille ne touche pas au thème forcé. |
| S9 | Deux `setDeviceMetricsOverride` envoyés sans attendre | Réponses dans l'ordre d'envoi ; la page finit sur le **dernier envoyé**. Taille puis `clear` sans attendre : finit effacée. **Mais** juste après la réponse, `innerWidth` peut encore valoir l'ancienne taille (375 lu, puis 600 deux images plus tard) : la réponse du CDP ne veut pas dire « page remise en page ». Un essai attend un fait, jamais la réponse seule. |
| S10 | Vue masquée (`setVisible(false)`, onglet en arrière-plan) | L'émulation s'applique et s'efface aussi (`innerWidth` 412 puis 600). |
| S11 | Navigation même site, autre site (127.0.0.1 → localhost : **autre processus**), dans la page (`pushState`), `reload()` | Taille, tactile et thème **gardés** dans tous les cas : l'émulation tient à la cible du débogueur, pas au document ni au processus. |
| S12 | Page qui plante (`forcefullyCrashRenderer`) | Débogueur toujours attaché ; une commande envoyée pendant le plantage **répond** (`{}`) et s'applique au rechargement ; taille et thème gardés après rechargement. |
| S13 | Onglet fermé pendant un changement (`close()` avec une commande en vol) | La commande en vol est **rejetée** (« target closed while handling command ») : pas de promesse pendante. Après fermeture, `sendCommand` lève « Object has been destroyed », et **`view.webContents` vaut `undefined`** (à ne plus lire après `close`). |
| S14 | Autre vue (nouvel onglet) | Rien n'est hérité : l'émulation est **par onglet** (`innerWidth` 600 dans l'autre). Le main doit la poser à chaque nouvel onglet. |
| S15 | Page réduite (`scale` 0,5, vue 188 × 334) | Clic CDP aux coordonnées CSS × `scale` : touche le bouton ; aux coordonnées CSS brutes : à côté (règle de l'ADR-0026 confirmée). Clic natif (`sendInputEvent`, pixels de la vue) : touche le bouton, et **ne produit pas** d'évènement tactile sous `setTouchEmulationEnabled` (la souris reste une souris). `DOM.getNodeForLocation` prend des pixels **CSS** (non réduits). Molette native : jusqu'en bas (`scrollY` = max). `Page.captureScreenshot` : taille émulée × densité (750 × 1334), non réduite ; `capturePage` : la vue × densité. |
| S16 | Avertissement de certificat (HTTPS auto-signé local) | Refus : `ERR_CERT_AUTHORITY_INVALID`, débogueur attaché ; accepté puis chargé : taille, tactile et thème **toujours appliqués** ; page suivante après un refus : appliqués. |
| S17 | Zoom de l'interface à 80 et 150 % avec une taille réglée | Non relevé par la sonde (pas de CDP en jeu) : essai e2e `browser-device`. |
| S18 | Annoter sur une page réduite | Non relevé par la sonde : `page-layer.ts` lit `cdp.emulation`, quelle qu'en soit la source ; essai e2e (capture figée : fenêtre = taille émulée). |
| S19 | Débogueur détaché (`debugger.detach()`, revue du lot 1) | Évènement `detach` (« target closed ») ; Chromium efface tactile et thème **tout de suite**, et la taille (la page reprend la largeur de la vue à sa prochaine mise en page, au plus tard au rechargement) ; rien n'est reposé au rattachement. |
| S20 | `scale` 0 ou négatif, largeur décimale | Refusés par Chromium (« scale must be positive, not greater than 10 », « Invalid parameters »). Une zone de 0 px n'en donne jamais : `windowBounds` la borne à 1 px, donc `scale` > 0. |
| S21 | Boîte de la page ouverte (`alert`), commandes d'émulation envoyées | Taille, tactile et thème restent **en attente** tant que la boîte est ouverte, puis sont pris à sa fermeture. `page-dialogs.ts` rejette la commande tout de suite (pas d'outil figé) ; une commande déjà partie quand la boîte s'ouvre est donc prise plus tard. |
| S22 | Boîte de la page ouverte, débogueur détaché puis rattaché (revue du second passage, sonde jetable) | La boîte reste affichée ; Chromium ne la redit pas au rattachement (pas de `javascriptDialogOpening`, `Page.handleJavaScriptDialog` répond « No dialog is showing ») ; `Page.enable` et les commandes d'émulation attendent sa fermeture ; à la fermeture, `Page.javascriptDialogClosed` arrive bien sur la session rattachée, puis tout répond. |
| S23 | Page plantée, boîte ouverte ou non (sonde jetable, revue du second passage) | `setDeviceMetricsOverride` répond tout de suite ; `setTouchEmulationEnabled`, `setEmulatedMedia` et `Runtime.evaluate` attendent le rechargement puis échouent (« Target crashed ») : la reprise unique du moteur les pose sur le nouveau document. Un réglage changé pendant le plantage n'aboutit donc qu'au rechargement (l'interface n'attend pas l'appel). |
| S24 | Taille changée sans que les bornes de la vue changent (même rapport, autre réduction : 390 × 844 puis 375 × 812 dans une zone limitée par la hauteur ; revue du troisième passage, puis sonde jetable du 2026-11-28 sur une `WebContentsView` seule) | La page se lit juste (`innerWidth` 375, `visualViewport.scale` 1, `Page.getLayoutMetrics`), mais l'image reste à l'ancienne échelle : une barre `position: fixed; width: 100%` ne couvre que 0,851 de la vue, encore 5 s après ; un clic de l'utilisateur sur ce qu'il voit tombe à côté. Sans effet : `setBounds` aux mêmes bornes, `webContents.invalidate()`, `Emulation.resetPageScaleFactor`, effacer la taille avant de la poser, passer par une réduction de 1, `Emulation.setVisibleSize`, les paramètres `screenWidth` / `viewport` de `setDeviceMetricsOverride`. Réparent : des bornes différentes ; `setVisible(false)` puis `true` (mais la page se voit cachée) ; `setBounds(+1 px)` puis `setBounds` dans la même tâche (retenu, `view-pose.ts`). |
| S25 | Suite adverse `browser-device-revue-4` sur le Mac de GitHub (2026-11-28, runs 46167265647 avec la secousse liée à la clé de taille, 46167260023 sans) | Mêmes résultats avec et sans : page dessinée à ≈ la réduction de sa vue après une navigation vers un autre site (127.0.0.1 → localhost, autre processus : 0,818 pour une réduction de 0,8187) et après plantage puis rechargement (0,818) ; type d'écran seul (mobile → non mobile) : 0,816 pour 0,851 ; onglet de fond et panneau élargi pendant l'essai de l'agent : 1. Le 0,816 de l'étape 1 (établi par le testeur, cinquième passage) : 0,851 × 0,96, c'est-à-dire **le défaut** (type d'écran seul, que la clé de taille d'alors oubliait) **plus** une barre de défilement classique de 15 px CSS que la barre rouge `width: 100%` ne couvre pas. Mon explication d'alors (« la barre de défilement seule ») était fausse. Les essais rapportent depuis le remplissage à la largeur utile. |

**Ce que la sonde change au plan** (rien ne contredit la maquette ni les décisions) :

- le moteur pose le réglage **à chaque nouvel onglet** (S14) et n'a **rien à reposer** après une
  navigation, un rechargement ou un plantage (S11, S12) ;
- les changements d'un onglet sont **mis en file** et chaque passage recalcule ce qui doit
  s'appliquer : l'ordre des réponses est sûr (S9), mais c'est l'état noté qui doit suivre la
  dernière commande posée, pas la dernière demandée ;
- `CdpTab.emulate` note la taille **dès que `setDeviceMetricsOverride` a répondu**, avant le tactile :
  si le tactile échoue ensuite, l'état dit la taille vraiment posée (clics justes) au lieu de
  l'ancienne ;
- **à trancher (lot 2)** : `'ontouchstart' in window` ne suit le choix d'un téléphone (ou le retour
  à Adaptatif) qu'**après rechargement** (S2, S5) ; `pointer`, `hover` et `maxTouchPoints` suivent
  tout de suite. Le moteur ne recharge pas la page d'office (perdrait la saisie en cours) ; la ligne
  « en tactile » du menu reste vraie pour les requêtes média. Proposé : le dire dans l'infobulle
  ou ne rien faire.

## Périmètre

**Dedans** : une barre « Appareil », repliée par défaut, ouverte par un bouton de la barre
d'adresse : menu d'appareils, largeur × hauteur, rotation, thème Auto / Clair / Sombre, échelle
affichée quand la page est réduite. Générique, aucun agent concerné.

**Dehors, explicitement** : émulation du réseau (lent, hors ligne), de la géolocalisation, des
capteurs ; densité de pixels réglable ; identité du navigateur (User-Agent) ; capture d'un
appareil avec son cadre ; liste d'appareils éditable ou enregistrée ; zoom d'affichage choisi
(« 100 % et défiler » au lieu de « réduite pour tenir ») ; règles de points de rupture ; tout ce qui
ressemble aux outils de développement complets de Chrome. Popups de l'utilisateur (fenêtres à part,
fiche 072) : non concernées.

## Parcours et états

Les numéros renvoient aux planches de la maquette.

| # | État | Ce que voit l'utilisateur |
|---|---|---|
| 0 | Aujourd'hui | Barre d'adresse : précédent, suivant, recharger, adresse, Annoter, Joindre. Rien pour la taille. |
| 1 | Barre repliée (défaut) | Un bouton « Appareil » (icône écran + téléphone, `MonitorSmartphone`) entre l'adresse et Annoter. Infobulle « Taille d'écran et thème ». Page à la largeur du panneau. |
| 2 | Barre ouverte, « Adaptatif » | Bouton enfoncé ; sous l'adresse, une barre de 36 px : `[Adaptatif ▾] [612] × [740] [rotation] ······ [Auto · Clair · Sombre]`. Les champs montrent la taille réelle de la zone, en gris (rotation grisée). La page est inchangée. |
| 3 | Menu d'appareils déroulé | Menu habituel de l'app (`.menu`) : Adaptatif, séparateur, huit appareils nommés avec leur taille en gris, coche sur le choix, ligne de bas de menu sur ce qui est imité. **Pendant que le menu est ouvert, la page se masque** (règle existante de la fiche 129 : un menu de l'app passe sur la page, la vue native le couvrirait) ; elle revient à la fermeture. |
| 4 | Appareil choisi | Ex. iPhone SE 375 × 667 : la page est rendue à 375 px de large, à 100 % si elle tient, centrée en haut, sur un fond gris (`--surface-2`, **nouveau** : aujourd'hui la page réduite par l'agent se perd sur le fond blanc de la zone, capture e2e `28z`) ; elle défile dans son cadre. Pas d'échelle affichée à 100 %. |
| 5 | Appareil plus grand que le panneau | Ex. iPad Pro 1032 × 1376 dans une zone de 558 × 689 : page réduite pour tenir, centrée ; « 50 % » en gris dans la barre (infobulle « Affichée à 50 % pour tenir dans le panneau »). Jamais coupée, jamais agrandie au-delà de 100 %. |
| 6 | Taille libre | Dès qu'un champ est modifié, le libellé passe du nom de l'appareil à « Taille libre » (ce n'est plus l'appareil nommé). Entrée ou sortie du champ appliquent. Saisie invalide : bord rouge, ligne « Entre 200 et 4 000 px. » sous la barre, la page garde la dernière taille valable. Dans le menu, « Taille libre » apparaît cochée sous la liste, avec sa taille ; choisir un appareil la remplace (planche 6c). |
| 7 | Rotation | Largeur et hauteur échangées (844 × 390) ; le libellé devient « iPhone 14, paysage » ; une taille libre se tourne de même. |
| 8 | Thème forcé | « Sombre » choisi : `prefers-color-scheme: dark` pour la page. Seule une page qui suit ce réglage change (dit dans l'infobulle du choix) ; l'interface de Bobine ne change pas. |
| 9 | Panneau étroit (≤ 420 px de barre) | Le thème passe en un bouton à icône qui ouvre un petit menu ; le nom de l'appareil se réduit à une icône avec chevron ; l'échelle passe dans l'infobulle des champs. À 280 px (minimum du panneau), tout tient sur une ligne, sans texte tronqué. |
| 10 | L'agent redimensionne pendant un réglage | Voir « Qui a la main ». La barre montre l'essai de l'agent en lecture seule (menu « Essai de l'agent » grisé, champs grisés à ses valeurs) et une ligne « L'agent essaie … · Reprendre la main » ; la puce existante reste dans l'adresse. |
| 11 | Panneau agrandi (⤢) | Même barre, plus de place : la page réduite reprend jusqu'à 100 % (l'échelle disparaît quand elle vaut 100 %). Ex. iPad mini, paysage, 1024 × 768. |
| — | Plusieurs onglets du navigateur | Le réglage vaut pour **tous les onglets de la conversation**, y compris ceux ouverts ensuite (lien « nouvel onglet », `browser_tabs new`). Une seule barre, sous le bandeau d'onglets. |
| — | Retour à « Adaptatif » | Choisir Adaptatif dans le menu, ou **refermer la barre** : la page reprend la largeur du panneau et le thème Auto. Rouvrir la barre rend le dernier réglage de la conversation. |

## Règles difficiles, tranchées

### Ouvrir, fermer : un interrupteur, pas d'état caché

La barre **est** le réglage : barre ouverte = réglage appliqué ; barre fermée = page à la largeur
du panneau et thème Auto (comme la barre d'appareil de Chrome). Ainsi aucune taille ni aucun thème
forcé n'est en vigueur sans être visible. Le bouton reste enfoncé tant que la barre est ouverte.

### Qui a la main (tranché, question 3)

Deux couches par onglet, calculées dans le main : **réglage de l'utilisateur** (pour la
conversation) et **essai de l'agent** (par onglet, comme aujourd'hui). Ce qui s'applique : l'essai
de l'agent s'il y en a un, sinon le réglage de l'utilisateur, sinon la largeur du panneau.

- **L'agent appelle `browser_resize` pendant que l'utilisateur a un réglage** : l'essai de l'agent
  s'applique (il doit pouvoir vérifier « en mobile » ce qu'on lui demande). La barre, si elle est
  ouverte, grise ses champs et montre les valeurs de l'agent avec une ligne « L'agent essaie
  768 × 1024 jusqu'à la fin de son tour · Reprendre la main » ; la puce de l'adresse reste
  (« 768 × 1024 », et « · sombre » quand il force le thème, nouveau). `desktop` de l'agent = essai
  « largeur du panneau », qui passe aussi devant le réglage.
- **À la fin du tour** : l'essai de l'agent s'efface (règle de la fiche 129 inchangée) et **le
  réglage de l'utilisateur revient tel quel**. Rien ne l'efface en dehors de l'utilisateur.
- **L'utilisateur touche la barre (ou clique la puce, ou « Reprendre la main ») pendant le tour** :
  l'essai de l'agent s'efface pour l'onglet, le réglage de l'utilisateur s'applique. L'utilisateur
  a toujours le dernier mot. L'agent n'en est pas prévenu sur le moment ; ses outils suivants
  lisent la taille réelle (`viewport()` relu à chaque appel), donc captures et clics restent justes.
- **L'agent ne voit pas la barre** et n'a pas d'outil pour la régler. `browser_resize` dit dans son
  résultat la taille appliquée (déjà le cas), et, si l'utilisateur avait un réglage, qu'il
  reviendra à la fin du tour (une phrase ajoutée au résultat, en anglais, non traduite : ADR-0014).

Variante écartée : le réglage de l'utilisateur prime et `browser_resize` est refusé tant que la
barre est ouverte. Raison : l'agent ne pourrait plus vérifier « en mobile » ce qu'on lui demande.

### Mémoire (tranché, question 4)

**Par conversation, en mémoire**, comme les onglets du navigateur eux-mêmes : changer de
conversation montre le réglage de celle-ci ; une branche (fiche 094, `inherit`) ne le reprend pas
(elle reprend la page, pas le réglage) ; **rien au redémarrage** de l'app (les pages ne sont pas
rouvertes non plus). Seule préférence gardée : aucune. Pas de nouvelle clé de réglages, pas
d'écriture sur le disque, donc rien à classer pour le profil en lecture seule hormis le canal IPC.

Écartés : par onglet (un lien « nouvel onglet » repartirait en largeur du panneau, surprenant) ;
global (une conversation sur une app de bureau hériterait du téléphone d'une autre) ; gardé au
redémarrage (état caché qui survit, ce que la fiche 129 a déjà retiré pour l'agent).

### Champs, bornes, clavier

- **Bornes** : entiers de **200 à 4 000** px, les mêmes que `browser_resize` (une constante
  partagée dans `src/shared/`, utilisée par l'outil et par l'IPC).
- **Saisie invalide** (vide, non numérique, hors bornes) : bord rouge, ligne d'erreur sous la barre
  (`role="alert"`), rien n'est envoyé ; la page garde la dernière taille valable. Décimales
  arrondies. Le main revérifie tout (l'IPC ne fait pas confiance au renderer).
- **Valeur collée** : « 390x844 », « 390 × 844 », « 390,844 » ou « 390 844 » collés dans l'un ou
  l'autre champ remplissent les deux ; tout autre texte collé suit la règle de saisie invalide.
- **Clavier** : Entrée applique ; Échap rend la dernière valeur appliquée et quitte le champ ;
  ↑ / ↓ ±1 et Maj+↑ / ↓ ±10, appliqués aussitôt ; Tab passe de la largeur à la hauteur. Sortie du
  champ : applique si valable, sinon rend la dernière valeur. Le menu et le choix du thème suivent
  le clavier des menus et des groupes de boutons de l'app.
- **Rotation** : échange largeur et hauteur, pour un appareil comme pour une taille libre ; grisée
  en Adaptatif.
- **Adaptatif** : les champs montrent la taille réelle de la zone (pixels CSS de la page), en gris,
  et suivent le panneau. Taper une valeur dans l'un passe en « Taille libre » : l'autre champ garde
  la taille de la zone à ce moment.
- **Type d'écran** (`mobile`) : vrai pour les téléphones et tablettes, faux pour portable et
  bureau ; une taille saisie ou tournée **garde le type de l'appareil d'où elle part**
  (taille libre partie d'Adaptatif : faux). Pas de choix « tactile » à part.

### Liste d'appareils (tranché, question 2 : noms d'appareils)

Choix de Jérôme, contre la recommandation de libellés génériques : la liste de sa capture, avec la
taille toujours affichée à côté du nom.

**Règle des valeurs (une seule source).** Chaque entrée reprend la taille, en **pixels CSS**, de
**l'entrée de même nom** de la liste d'appareils des outils de développement de Chrome
(`front_end/models/emulation/EmulatedDevices.ts`, dépôt ChromeDevTools/devtools-frontend, branche
`main`, lue le 2026-11-28). C'est la liste que les développeurs connaissent et contre laquelle ils
compareront. **Ces tailles sont celles de la liste de Chrome, pas celles du dernier modèle vendu
sous ce nom** (ex. l'entrée « iPad Mini » est la taille des iPad mini de 2019 et avant).

| Libellé (fr / en) | CSS (l × h) | `mobile` (tactile, `meta viewport`) | Densité (pour information, non appliquée) | Entrée DevTools exacte |
|---|---|---|---|---|
| iPhone SE | 375 × 667 | oui | 2 | `iPhone SE` |
| iPhone 14 | 390 × 844 | oui | 3 | `iPhone 14` |
| iPhone 14 Pro Max | 430 × 932 | oui | 3 | `iPhone 14 Pro Max` |
| Pixel 7 | 412 × 915 | oui | 2,625 | `Pixel 7` |
| iPad mini | 768 × 1024 | oui | 2 | `iPad Mini` |
| iPad Pro | 1032 × 1376 | oui | 2 | `iPad Pro 13` : la liste n'a **aucune** entrée nommée exactement « iPad Pro » (vérifié le 2026-11-28). C'est la seule entrée iPad Pro, donc la plus proche du nom. |
| Portable / Laptop | 1280 × 800 | non | 1 | `Laptop with MDPI screen` (donnée en 800 × 1280, sens portrait de la liste ; un portable s'affiche en paysage). Aucune entrée nommée « Laptop » seule. |
| Bureau / Desktop | 1920 × 1080 | non | 1 | Aucune entrée : valeur **conventionnelle** (Full HD). L'entrée la plus proche, `Laptop with HiDPI screen` (1440 × 900), est un portable : la prendre ferait de « Bureau » un second portable. |

Plus « Adaptatif » (en tête) et « Taille libre » (sous la liste, seulement quand une taille libre
est en vigueur). Le préréglage `tablet` de l'agent (768 × 1024) reste celui de l'agent : il n'est
pas dans le menu et n'est pas renommé.

**Ce qui se traduit** : les noms d'appareils, non (« iPhone 14 » en français comme en anglais).
« Portable » / « Laptop », « Bureau » / « Desktop », « Adaptatif » / « Responsive » et « Taille
libre » / « Custom size » sont des clés i18n.

**Règle d'entretien** (risque accepté par Jérôme : liste à tenir à jour, promesse d'un appareil
que Bobine n'émule pas vraiment) :

- **on suit l'entrée de même nom de la liste d'appareils de Chrome DevTools, relue à chaque
  version majeure** de Bobine ;
- la liste est une **donnée**, dans `src/shared/browser-devices.ts` : identifiant, nom, largeur,
  hauteur, `mobile`, et le nom exact de l'entrée DevTools suivie (`devtools`, absent pour
  « Bureau », marqué conventionnel). Aucun code ne dépend d'un appareil particulier ;
- elle reste **courte** (huit entrées au plus) ;
- **aucun appareil n'est ajouté sans son entrée DevTools**. Un essai unitaire vérifie que chaque
  entrée nomme son entrée (sauf « Bureau ») et reste dans les bornes (200 à 4 000 px) ;
- la ligne de bas de menu dit toujours la limite.

**Noms de produits de tiers.** Ils servent seulement à désigner un appareil : pas de logo, pas
d'icône de marque (l'icône générique `Smartphone` de Lucide), pas d'« officiel ». Proposition pour
la mention de marque, **à trancher par Jérôme** : `THIRD-PARTY-NOTICES.md` est généré
(`pnpm third-party-notices`, fiche 217) à partir des composants livrés et de leurs licences ; ce
n'est pas sa place, et un ajout à la main y serait écrasé. Le dépôt a déjà une section « Marques et
absence d'affiliation » dans `README.md` et `README.fr.md`. Proposé : y ajouter une phrase, en
anglais et en français (« iPhone, iPad and iPad mini are trademarks of Apple Inc.; Pixel is a
trademark of Google LLC. These names are used only to name the screen sizes the built-in browser
can imitate. »). Option en plus, non recommandée pour la 1.3 : la même mention dans Réglages ›
À propos (une clé i18n de plus).

### Ce que la fiche promet à l'utilisateur, sans survendre

La ligne en bas du menu d'appareils (et l'infobulle du bouton) dit : « Seule la taille de l'écran
est imitée, en tactile. Ce n'est pas le vrai appareil : même navigateur, densité de l'écran du
Mac. » Rien sur Safari, iOS ou Android.

## Architecture

- **Seul le main parle à la page.** Le renderer envoie un réglage ; le main le vérifie, le garde par
  conversation, et l'applique à chaque onglet par le CDP (`CdpTab.emulate`, `setColorScheme`,
  inchangés). Aucun nouveau pouvoir au renderer, `contextIsolation`, `sandbox` inchangés.
- **IPC typé** (fiche 114 : émetteur vérifié comme tous les canaux) : un seul nouveau canal
  `browser:setDevice(conversationId, device | null)`, `device = { width, height, mobile,
  colorScheme: 'light' | 'dark' | null, preset?: string }` (`preset` : identifiant de la liste, pour
  l'affichage). Analyse stricte dans `browser-ipc.ts` (entiers bornés, booléen, énumération), refus
  sinon. Classé **sûr** dans `read-only-guard.ts` (n'écrit rien). `browser:clearEmulation` garde
  son sens : efface l'essai de l'agent.
- **État** : `BrowserState` gagne `device?` (réglage de l'utilisateur), `colorScheme?` (thème en
  vigueur) et `agent?: { emulation?, colorScheme? }` (essai de l'agent, pour la barre et la puce),
  `emulation` restant la taille en vigueur avec son `scale`.
- **Moteur réutilisé** : `emulationFrame`, `cssViewport`, `frameOf` (recalcul de `scale` quand la
  zone change), `endAgentTurn` (qui n'efface plus que la couche de l'agent puis réapplique celle de
  l'utilisateur), pilote de l'agent (`browser-driver.ts` : coordonnées × `scale`, déjà juste sous
  émulation). Le choix « quelle couche s'applique » est une fonction pure dans `page-view.ts`,
  testée sans Electron. La liste d'appareils et l'analyse des tailles collées sont dans
  `src/shared/browser-devices.ts` (pur, testé).
- **Autorisations (fiches 072, 249)** : inchangées. Régler la taille ne navigue pas, ne lit pas la
  page, ne donne rien à l'agent ; l'accord par site, le blocage des popups de l'agent, les
  certificats (269) ne sont pas touchés. Sous un avertissement de certificat, la barre reste
  utilisable, l'avertissement s'affiche comme aujourd'hui.
- **Annoter (132, 146)** : marche déjà sous l'émulation de l'agent (`page-layer.ts` lit
  `cdp.emulation`) ; à revérifier avec le réglage de l'utilisateur (épingles à leur place sur une
  page réduite).
- **ADR-0078** (proposé) : remplace la ligne « Pas de menu de tailles pour l'utilisateur » de
  l'ADR-0026 et pose les deux couches (utilisateur, agent), la règle de fin de tour, la mémoire par
  conversation et les noms d'appareils avec leur limite.

## Critères d'acceptation

- [x] Bouton « Appareil » dans la barre d'adresse ; barre repliée par défaut ; ouverte, elle montre
      menu, largeur × hauteur, rotation, thème ; fermée, la page reprend la largeur du panneau et
      le thème Auto.
- [x] Choisir « iPhone 14 » : `innerWidth` de la page = 390, `innerHeight` = 844, la page est
      centrée en haut de la zone ; `matchMedia('(prefers-color-scheme: dark)')` suit le thème choisi.
- [x] iPad Pro dans une zone plus petite : page entière, réduite, échelle affichée et juste (± 1 %) ;
      panneau agrandi : échelle recalculée, 100 % au plus, et elle disparaît à 100 %.
- [x] Bornes : 199, 4 001, vide, « abc » refusés (rouge, message, page inchangée) ; « 390x844 »
      collé remplit les deux champs ; Entrée, Échap, ↑ / ↓, Maj+↑ / ↓ comme décrit.
- [x] Rotation : 390 × 844 → 844 × 390, `innerWidth` = 844.
- [ ] Le réglage vaut pour un onglet ouvert ensuite ; changer de conversation montre le réglage de
      l'autre ; une branche ne le reprend pas ; rien n'en reste après un redémarrage. *(onglet ouvert ensuite, autre conversation : e2e ; branche : unitaire ; redémarrage : par construction, rien n'est écrit, pas d'essai qui relance l'app)*
- [x] Agent pendant un réglage (scénario factice `navigateur-mobile`) : son essai s'applique, la
      barre le montre avec « Reprendre la main », la puce dit la taille (et « sombre » s'il force
      le thème) ; à la fin du tour le réglage de l'utilisateur revient exactement ;
      « Reprendre la main » pendant le tour efface l'essai tout de suite. *(« sombre » : scénario factice `navigateur-sombre`, e2e `browser-device-bar`)*
- [x] Clics de l'agent justes sur une page réduite par le réglage de l'utilisateur (même essai que
      la fiche 129, à 150 % de zoom de la page aussi).
- [x] Panneau à 280 px : la barre tient sur une ligne, aucun texte coupé, le menu ne déborde pas de
      la fenêtre.
- [x] Profil en lecture seule : le réglage marche (canal classé sûr ; `browser-ipc.test.ts`).
- [x] Le main refuse un `browser:setDevice` mal formé (essai unitaire de `browser-ipc.ts` ; et par le
      vrai canal, e2e `browser-device`).
- [x] **Essais** : unitaires (`page-view.test.ts` : couche en vigueur ; `browser-devices.test.ts` :
      liste, bornes, collage ; `browser-ipc` : analyse ; `browser-manager.test.ts` : fin de tour ;
      `BrowserTab` / barre : clavier, erreurs) ; e2e contre une **page locale servie par l'essai**
      (jamais un vrai site) qui affiche `innerWidth`, `innerHeight`, le thème et
      `'ontouchstart' in window` ; agent factice seulement ; **clair et sombre, français et
      anglais** (`--lang en`), captures regardées.
- [x] Textes : aucun en dur, clés fr / en ci-dessous, glossaire respecté ; noms d'appareils identiques dans les deux langues.
- [x] `browser-devices.test.ts` : chaque appareil nomme son entrée DevTools (sauf « Bureau », conventionnel) et reste dans les bornes.
- [x] ADR-0078 accepté, statut de l'ADR-0026 mis à jour ; `docs/architecture.md` (ligne du navigateur), `CHANGELOG.md` et
      `CHANGELOG.en.md` à jour.

## Textes (clés i18n proposées)

| Clé | fr | en |
|---|---|---|
| `browser.device.button` | Taille d'écran et thème | Screen size and theme |
| `browser.device.responsive` | Adaptatif | Responsive |
| `browser.device.responsiveHint` | Largeur du panneau | Panel width |
| `browser.device.custom` | Taille libre | Custom size |
| `browser.device.landscape` | {{name}}, paysage | {{name}}, landscape |
| `browser.device.laptop` | Portable | Laptop |
| `browser.device.desktop` | Bureau | Desktop |
| `browser.device.size` | {{width}} × {{height}} | {{width}} × {{height}} |
| `browser.device.width` | Largeur (px) | Width (px) |
| `browser.device.height` | Hauteur (px) | Height (px) |
| `browser.device.rotate` | Tourner l'écran | Rotate the screen |
| `browser.device.invalid` | Entre {{min}} et {{max}} px. | Between {{min}} and {{max}} px. |
| `browser.device.scale` | {{percent}} % | {{percent}}% |
| `browser.device.scaleTip` | Affichée à {{percent}} % pour tenir dans le panneau | Shown at {{percent}}% to fit the panel |
| `browser.device.theme` | Thème de la page | Page theme |
| `browser.device.themeAuto` | Auto | Auto |
| `browser.device.themeLight` | Clair | Light |
| `browser.device.themeDark` | Sombre | Dark |
| `browser.device.themeTip` | Seules les pages qui suivent le thème du système changent | Only pages that follow the system theme change |
| `browser.device.honest` | Seule la taille de l'écran est imitée, en tactile. Ce n'est pas le vrai appareil : même navigateur, densité de l'écran du Mac. | Only the screen size is imitated, as a touch screen. It is not the real device: same browser, your Mac's pixel density. |
| `browser.device.agent` | L'agent essaie {{size}} jusqu'à la fin de son tour | The agent is trying {{size}} until the end of its turn |
| `browser.device.takeBack` | Reprendre la main | Take over |
| `browser.device.agentLabel` | Essai de l'agent | Agent's test |
| `browser.emulation.chipTheme` | {{width}} × {{height}} · {{theme}} | {{width}} × {{height}} · {{theme}} |

« Adaptatif / Responsive », « Clair / Light », « Sombre / Dark » : glossaire (thème clair, sombre).
« Mac » dans `browser.device.honest` : sous Linux et Windows, variante « de votre écran » (fiche 145,
même règle que les textes du Finder). Les noms d'appareils ne sont pas des clés i18n : ils viennent
de `shared/browser-devices.ts`, identiques dans les deux langues.

## Questions pour Jérôme — tranchées le 2026-11-28

Réponses de Jérôme par questions interactives, après huit planches de la maquette ; aucun retour
sur le reste de la maquette.

1. **Où vit la barre ?** — « Derrière un bouton (Recommandé) ». Écartée : barre toujours visible
   (37 px de page en moins pour tout le monde, interface chargée).
2. **La liste d'appareils ?** — « Noms d'appareils », contre la recommandation. Écartés : libellés
   génériques (« Téléphone 390 × 844 »), plus honnêtes et sans entretien, mais Jérôme veut
   reconnaître ses appareils. Risque accepté et traité plus haut : règle d'entretien, taille
   toujours affichée, ligne de bas de menu.
3. **Qui a la main ?** — « L'agent pendant son tour (Recommandé) ». Écartée : réglage de
   l'utilisateur prioritaire et `browser_resize` refusé (l'agent ne pourrait plus vérifier « en
   mobile »).
4. **Mémoire ?** — « Par conversation, jusqu'à la fermeture (Recommandé) ». Écartée : retenu sur le
   disque (clé d'historique, profil en lecture seule à traiter, page en téléphone au lancement sans
   qu'on s'en souvienne).

Reste à trancher par Jérôme : la **mention de marque** (proposition dans « Liste d'appareils ») et
l'**acceptation de l'ADR-0078**.

## Plan

Maquette et quatre réponses arbitrées le 2026-11-28 ; rien n'est codé avant l'acceptation de l'ADR-0078. Seule la liste d'appareils a changé depuis la première version du plan.

| Lot | Contenu | Fichiers | Taille |
|---|---|---|---|
| 0 | Sonde (Electron du dépôt, page locale) : `pointer` / `hover` sous `setTouchEmulationEnabled`, changement de réglage pendant un `browser_resize`, Annoter sur page réduite ; liste relue contre DevTools. ADR-0078 accepté (statut de l'ADR-0026 mis à jour). | script jetable, `docs/adr/` | ½ jour |
| 1 | Moteur : liste et bornes partagées ; deux couches par onglet, couche en vigueur (pure) ; `endAgentTurn` qui rend le réglage ; nouveaux onglets ; `BrowserState` (`device`, `colorScheme`, `agent`) ; canal `browser:setDevice` (analyse, garde lecture seule, préload) ; phrase du résultat de `browser_resize` | `shared/browser.ts`, `shared/browser-devices.ts` (nouveau : la liste et ses sources), `shared/browser-ipc.ts`, `main/browser/page-view.ts`, `browser-manager.ts`, `browser-controller.ts`, `browser-setup.ts`, `browser-ipc.ts`, `browser-tools.ts`, `cdp-tab.ts` (rien, sauf si la sonde l'exige), `read-only-guard.ts`, `preload/api.ts` + essais | ≈ 350 lignes + 300 d'essais |
| 2 | Interface : bouton, `DeviceBar.tsx` (nouveau ; `BrowserTab.tsx` est à 520 lignes, plafond 800), menu, champs, thème, repli étroit (requêtes de conteneur), ligne de l'agent, puce « · sombre » ; clés fr / en ; styles | `components/panel/DeviceBar.tsx`, `BrowserTab.tsx`, `styles.css`, `locales/fr.json`, `en.json` + essais | ≈ 300 lignes + 150 d'essais |
| 3 | e2e : page locale de mesure, suite `browser-device` (ou extension de `browser-view`), scénario factice existant `navigateur-mobile` réutilisé, clair / sombre, fr / en ; captures regardées. Docs : architecture, CHANGELOG fr / en, `docs/mock-agent.md` si scénario | `e2e/suites/…`, `docs/` | ≈ 250 lignes |

**Taille estimée** : 2 à 3 jours de développement et d'essais (lots 0 à 3), ≈ 650 lignes de code et
≈ 700 d'essais. **Dépendances nouvelles : aucune** (lucide-react a déjà `MonitorSmartphone`,
`RotateCcwSquare`, `Sun`, `Moon`, `Contrast` ; menus Radix déjà dans l'app).

**Risques de régression** (le navigateur en a déjà coûté) :

- **Pose de la vue native** (fiche 129 : page coupée, vue décalée au zoom de l'interface, suivi par
  `ResizeObserver`) : une barre de plus au-dessus de la zone déplace la zone ; ouvrir / fermer la
  barre doit relancer la pose. Essai : vue exacte avant / après, interface à 80 et 150 %.
- **Fin de tour** (fiche 129) : aujourd'hui tout est effacé ; demain seule la couche de l'agent.
  Un oubli laisse un état caché, ou efface le réglage. Essai dédié, plusieurs onglets.
- **Menus sur la page** (fiche 129 et seconde chasse rc.4) : le menu d'appareils masque la page
  pendant qu'il est ouvert ; il doit revenir exactement (suivi de 20 images existant). Les
  infobulles de la barre s'ouvrent **vers le haut** : vers le bas, la vue native les couvrirait
  (elle est posée par-dessus l'interface, ADR-0026).
- **Clics de l'agent sous `scale`** (fiche 129, sonde : le CDP attend des coordonnées × `scale`) :
  inchangé, mais à revérifier quand la réduction vient du réglage de l'utilisateur.
- **Annoter** (fiches 132, 146) et **certificats** (fiche 269 : la vue laisse place à
  l'avertissement) : revérifiés avec une taille réglée.
- **Molette et défilement** (fiche 129, worktree `browser-view-molette`) : la page réduite doit
  défiler jusqu'en bas ; essai existant de `browser-view` repris avec le réglage.

## Lot 1 — le moteur (fait le 2026-11-28, sans interface)

| Module | Rôle |
|---|---|
| `src/shared/browser-devices.ts` (nouveau) | Liste des huit appareils (donnée, source DevTools de chacun), bornes 200-4 000 partagées avec `browser_resize`, `isScreenSize`, `findDevice` (par identifiant, jamais par index d'objet), `deviceScreen` (paysage = échange), `deviceColorScheme`. |
| `src/shared/browser.ts` | `BrowserDeviceRequest` (seul objet envoyé par l'interface), `BrowserAgentTrial`, `EmulatedScreen`, `BrowserColorScheme` ; `BrowserState` gagne `colorScheme` (posé), `device` (couche de l'utilisateur), `agent` (essai de l'onglet actif), `control` (`user` / `agent`) ; `emulation` = taille **posée**, quelle qu'en soit la couche. |
| `src/main/browser/page-view.ts` | `appliedSettings` (pur) : champ par champ, essai de l'agent, sinon réglage, sinon panneau ; `sameEmulation`. |
| `src/main/browser/device-emulation.ts` (nouveau) | Les deux couches et leur pose : une file par onglet (un passage à la fois, demandes en attente regroupées, chaque passage recalcule ce qui doit s'appliquer), rien d'envoyé si c'est déjà posé, onglet « à reposer en entier » après un échec ; l'état relit `CdpTab.emulation` / `colorScheme`. |
| `src/main/browser/browser-manager.ts` | `setDevice(conversation, onglet, réglage)`, essai de l'agent (`emulate`, `agentColorScheme`, lié au tour : `agentTurn`), `endAgentTurn` qui n'efface que les essais (et clôt le tour), `clearEmulation` (puce : tout l'essai de l'agent), nouvel onglet réglé, conversation fermée oubliée, réduction suivie par la file (jamais sous une boîte de la page), reprise à la fermeture d'une boîte et au détachement du débogueur. `emitTab` retiré. |
| `src/main/browser/cdp-tab.ts` | `emulate` note la taille dès que Chromium l'a prise, avant le tactile. |
| `src/main/browser/browser-driver.ts`, `resize-result.ts` (nouveau, sorti de `browser-tools.ts` pour son plafond de lignes), `browser-tools.ts` | Thème de l'agent par le moteur ; `userDevice` ; phrase ajoutée au résultat de `browser_resize` ; bornes partagées. Description de l'outil **inchangée**. |
| `src/shared/browser-ipc.ts`, `src/main/browser/browser-ipc.ts`, `browser-controller.ts`, `browser-setup.ts`, `src/preload/api.ts`, `src/main/read-only-guard.ts` | Canal `browser:setDevice(id, tabId, réglage \| null)` : `parseDeviceRequest` strict, classé sûr en lecture seule. |

**Invariant « aucun état caché »** (`browser-device.test.ts`) : le vrai `BrowserManager` et le vrai
`CdpTab`, sur des vues et un débogueur simulés qui tiennent la « vérité de la page », répondent
après un nombre tiré de tours de boucle et refusent parfois une commande. 250 graines × 45 actions
(utilisateur, agent, fin de tour, puce, onglets ouverts, choisis, fermés, conversations fermées,
panneau déplacé ou masqué, zoom de l'interface, refus du CDP), lancées parfois sans attendre la
précédente, plus 100 graines sans réglage de l'utilisateur. À chaque relevé : l'état (`emulation`,
`colorScheme`) est ce que la page a pris, `device` / `agent` / `control` ceux d'un modèle de
référence écrit d'après la fiche ; au repos : la page a pris ce que la fiche dit, réduit pour tenir,
et la vue native est posée sur l'écran réduit. Mutations des gardes : 50 sur 50 tuées (script
jetable, voir le compte rendu).

**Après la revue adverse** (même jour) : l'essai compare au **dernier état émis** (ce que voit le
renderer), tire aussi des boîtes de la page (le vrai `DialogWatch`, commandes d'émulation tenues
jusqu'à la fermeture comme en S21) et des débogueurs détachés (rattachement parfois refusé une
fois), des zones de 0 px, vérifie le tactile à chaque relevé, n'a plus de passe forcée avant le
repos, et son modèle de référence est écrit d'après la fiche sans rien importer du code. Le faux
débogueur répond dans l'ordre d'envoi (S9) et refuse, comme Chromium, une taille non entière ou
une réduction hors de ]0, 10] (S20).

## Écarts au plan (lot 1)

- **`browser:setDevice(id, tabId, réglage | null)`** au lieu de `(id, réglage)` : « Reprendre la
  main » vise l'onglet que l'utilisateur regarde, même si l'agent vient d'en choisir un autre ; un
  onglet d'une autre conversation, fermé, ou une conversation sans onglet est refusé.
- **Forme du réglage** : `{ kind: 'responsive' | 'preset' | 'custom', … }` au lieu de
  `{ width, height, mobile, colorScheme, preset? }`. Pour un appareil nommé, l'interface n'envoie
  que son identifiant et `landscape` : le main tire la taille de la liste (le renderer ne peut pas
  dire « iPhone 14 » avec une autre taille). Taille libre : entiers bornés et `mobile`.
- **Reprendre la main = renvoyer le réglage** par `browser:setDevice` (tout geste de
  l'utilisateur efface l'essai de l'onglet regardé) : pas de second canal.
- **La puce de l'adresse (`browser:clearEmulation`) efface tout l'essai de l'agent pour l'onglet,
  taille et thème** (décision du tech lead, revue du lot 1). **Changement d'un comportement
  existant** : en 1.2, elle n'effaçait que la taille, et un thème forcé par l'agent restait sans
  rien qui le montre. Au lot 2, la puce ne concerne que l'essai de l'agent (`control.screen` ou
  `control.colorScheme` à `agent`) et dit « · sombre » quand il force le thème.
- **Couches champ par champ** : un thème seul essayé par l'agent laisse la taille de l'utilisateur.
- **`control` par champ** : `{ screen?: 'user' | 'agent', colorScheme?: 'user' | 'agent' }` —
  qui tient la taille, qui tient le thème. L'agent pour ce qu'il essaie, sinon l'utilisateur s'il a
  un réglage (barre ouverte), sinon absent. L'interface ne grise que ce que l'agent tient. `agent`
  vaut `{ screen?: écran | 'panel', colorScheme?: thème | 'auto' }`.
- **`touch`** ajouté à `BrowserState` : le tactile est noté à part de la taille (S2 : ce sont deux
  commandes) ; l'état n'annonce jamais un tactile non pris.
- **`cdp-tab.ts` touché** (le plan disait « rien, sauf si la sonde l'exige ») : taille, tactile et
  thème notés champ par champ dès la réponse de Chromium (`onTaken`), commande prise après la
  fermeture d'une boîte notée à ce moment (S21), tout effacé au détachement du débogueur (S19).
- **Ce qui se passe après un refus du CDP** (revue du lot 1, point 5) : les champs sont posés
  indépendamment (un tactile refusé n'empêche pas le thème) ; l'état dit ce qui a été pris ;
  **une** reprise est programmée au tour suivant de la boucle d'évènements, qui repose tout.
  Si elle échoue aussi, plus rien n'est tenté jusqu'au prochain évènement extérieur (réglage,
  outil de l'agent, fin de tour, panneau, onglet, boîte fermée, débogueur détaché) : l'état reste
  juste (il dit ce qui est pris), la page n'a simplement pas le réglage. Refus par une boîte de la
  page : aucune reprise, l'onglet est « bloqué » et la mise en page n'en redemande plus ; la
  fermeture de la boîte repose tout.
- **Essai de l'agent atomique et lié à son tour** (revue, points 2 et 3) : refusé par le CDP, il
  est retiré (l'essai d'avant revient) et l'outil reçoit l'erreur, comme en 1.2 ; `browser_resize`
  relève le numéro de tour en partant (`agentTurn`), et une pose venue d'un tour fini (terminé, en
  erreur, annulé) est ignorée sans rien poser ni ouvrir d'onglet.
- **`browser_resize`** : un préréglage est une clé **propre** de `PRESETS` (`Object.hasOwn`) ;
  `constructor`, `toString`… sont refusés (revue, point 4). Ses arguments et sa phrase sont dans
  `resize-result.ts`. Une largeur décimale reste acceptée par l'outil, comme en 1.2, et refusée par
  Chromium (S20) : l'agent reçoit l'erreur et rien ne reste de son essai.
- **`ontouchstart`** (revue, point 8) : le moteur ne recharge jamais la page et n'expose rien de
  plus ; l'interface du lot 2 dira par une phrase fixe que certaines pages ne voient le tactile
  qu'après rechargement. Écarté : savoir « le mode mobile a changé depuis le chargement » en notant
  le tactile à chaque nouveau document — la navigation et la pose du tactile se croisent sans ordre
  garanti, et lire la page elle-même est refusé tant qu'une boîte est ouverte : ni simple, ni sûr.
- Collage « 390x844 » : pas dans le moteur, au lot 2 (interface).
- **E2e** : nouvelle suite `browser-device` (et non une extension de `browser-view`, laissé
  intact) : elle appelle le canal comme le fera la barre ; le lot 3 y ajoutera l'interface.

## Second passage de la revue adverse (moteur, 2026-11-28)

Quatre défauts trouvés par le testeur, corrigés à la cause ; ses essais sont gardés dans
`browser-device-revue-2.test.ts` (assertions intactes, adaptations dites en tête du fichier).

1. **`browser_resize` arrivé après la fin du tour** (R1). Le tour était numéroté à sa fin : un
   appel parti après restait jusqu'au tour suivant. Le tour est désormais **numéroté à son début**
   et n'existe que pendant qu'il tourne (`DeviceEmulation.beginTurn` / `endTurn`) ; hors d'un tour,
   ou d'un autre tour que celui relevé au départ, l'essai est **refusé** (`AgentTurnOver`, message en
   anglais rendu à l'outil : « browser_resize arrived after the end of your turn… nothing was
   changed »), rien n'est posé ni ouvert. **Tour en cours** = l'agent de la conversation « répond »
   (statut `busy`, `agent-turns.ts`) : début au premier `busy`, fin à `turn-end` (terminé, annulé),
   `turn-error`, ou au premier statut qui n'est plus `busy` (connexion perdue, connexion à refaire :
   ces chemins n'émettent pas de fin de tour). Les numéros sont uniques dans le main (jamais repris,
   même après `forget`). **Plusieurs agents** : une conversation n'a qu'un agent et un tour à la
   fois ; les sous-agents qu'il lance travaillent dans son tour (leurs appels après la fin sont
   refusés comme les siens) ; une conversation fille (travaux, participants d'un tour de table) a son
   identifiant, son navigateur et ses tours (fiche 097) : la fin du tour de l'une ne touche pas
   l'autre (R6). Hors d'un tour, un `browser_resize` d'un agent qui travaille encore après son tour
   (fiche 255) est refusé de même.
2. **Boîte ouverte puis page plantée** : `DialogWatch.forget()` oublie la boîte, sans réponse
   inventée pour l'agent, au plantage (`render-process-gone`), à la navigation de la frame principale
   (`did-navigate`) et au détachement du débogueur ; la conversation n'attend plus, l'onglet n'est
   plus bloqué et tout est reposé (`DeviceEmulation.dialogGone`). **Le même défaut existait en 1.2
   pour les outils de l'agent** (toute commande refusée « boîte ouverte » pour toujours après un
   plantage) : réparé aussi. Détachement avec une boîte encore affichée (S22) : les commandes
   attendent la réponse de l'utilisateur, comme en 1.2 (le rattachement attendait déjà) ; la
   fermeture arrive sur la session rattachée et tout repart. E2e `browser-device` : boîte, plantage,
   rechargement, réglage pris.
3. **Onglet resté « bloqué » sans boîte** (R4) : `dialogBlocked` est retiré à la fermeture (ou à
   l'oubli) de la boîte, plus seulement après un passage réussi.
4. **Réglage jamais posé sans que rien le dise** (R5) : `BrowserState.unapplied` (onglet actif) dit
   que ce qui doit s'appliquer n'a pas été pris et que le moteur ne réessaiera plus de lui-même
   (la reprise unique a échoué aussi). Dit **une fois**, au changement (l'hôte n'est prévenu qu'à
   l'entrée et à la sortie de cet état : aucune boucle), retiré au premier passage réussi. Refus par
   une boîte : jamais dit (sa fermeture reprend). L'interface redemande la pose en renvoyant le même
   réglage (`browser:setDevice`, « Réessayer »), pas de nouveau canal.
5. **Essais** : la suite tirée au sort tire aussi des refus qui durent (sans grâce), des pages
   plantées boîte ouverte, et les tours (début, fin, annulation, appel tardif) par le vrai outil
   `browser_resize` ; au repos, toute page qui n'a pas pris ce que la fiche dit doit être annoncée
   `unapplied`, puis « Réessayer » la pose. `CdpTab` : l'hôte n'est prévenu que d'un vrai
   changement (essai qui tue la mutation `note-always-onTaken`) ; boîte oubliée dans les trois cas.
   `turns` vidé par `forget`.
6. **Largeur décimale** dans `browser_resize` : contrat de la 1.2 gardé, pas d'arrondi ; Chromium la
   refuse, l'agent reçoit l'erreur et rien ne reste de son essai.

## Lots 2 et 3 — l'interface et ses essais (2026-11-28)

| Module | Rôle |
|---|---|
| `components/panel/DeviceBar.tsx` (nouveau) | Bouton « Appareil » (`aria-pressed`, dernier réglage de la conversation rendu à la réouverture, en mémoire du renderer) et barre : menu d'appareils (Radix, coche, taille à droite, « Taille libre » cochée quand elle est en vigueur, limite et rechargement en bas), champs (Entrée, sortie, Échap, ↑ / ↓ et Maj, collage « 390x844 », saisie invalide en rouge avec `role="alert"`), rotation, échelle, thème (groupe radio au clavier, ou bouton à icône), ligne d'état (réglage non appliqué et « Réessayer ») ; **pendant l'essai de l'agent, la barre n'a qu'une ligne** (`AgentLine` : icône, « L'agent essaie 375 × 812 en sombre · affichée à 85 % », « Reprendre la main ») ; annonce discrète en région `status` (la phrase entière, une fois au début de l'essai ; sinon le réglage) ; focus jamais perdu au changement de forme (sur « Reprendre la main » s'il était sur un élément disparu, sur le bouton « Appareil » à la fin de l'essai). Un geste rapide après un autre part du dernier envoyé (réglage en attente du main), pas de l'ancien. |
| `components/panel/device-bar-model.ts` (nouveau) | Pur : ce que montrent les champs, le thème, le libellé, la puce de l'agent, la phrase de l'agent ; réglage qu'envoie un geste (appareil, taille libre qui garde le type d'écran d'où elle part, rotation, thème). |
| `device-bar.css` (nouveau) | Barre de 37 px, une ligne, `overflow: hidden` ; requêtes de conteneur : ligne de l'agent avec l'échelle au-delà de 460 px, la phrase courte (« 375 × 812 en sombre ») sous 420 px, « Reprendre la main » en icône nommée sous 330 px ; sous 420 px, repli de la planche 9 (« Réessayer » en icône nommée). Fond gris (`--surface-2`) autour de la page réduite. |
| `BrowserTab.tsx` | Bouton, barre sous la barre d'adresse, fond gris ; puce de l'adresse **réservée à l'essai de l'agent** (« 375 × 812 · sombre »), puce « non appliqué » barre fermée ; bandeau d'onglets et bouton recharger sortis (plafonds ESLint). |
| `browser-manager.ts`, `shared/browser.ts` | `BrowserState.areaSize` : taille de la zone en pixels CSS de la page (champs en Adaptatif), émise quand elle change. |
| `shared/browser-devices.ts` | `parsePastedSize`, `parseSizeField` (purs, testés). |
| `locales/fr.json`, `en.json` | Clés `browser.device.*`, `browser.emulation.chipTheme` / `dark` / `light` / `tipTheme` / `unapplied` ; `browser.emulation.tip` réécrit (la puce efface l'essai de l'agent) ; variante hors du Mac de `browser.device.honest` (`systemTexts.withoutFinder`, « densité de votre écran »). |

**La zone de la page ne dépend jamais de l'état.** La barre a une hauteur fixe ; la ligne de
l'agent remplace le contenu de la barre, « non appliqué » prend sa place **dans** la barre (pas une
rangée de plus) ;
seule une saisie invalide, geste de l'utilisateur, ajoute la ligne d'erreur dessous. Essais :
unitaire (`DeviceBar.test.tsx` : les rangées entre la barre d'adresse et la page sont les mêmes
dans cinq états) ; e2e `browser-device-bar` (zone mesurée identique pendant le réglage, l'essai de
l'agent, son essai en sombre, après « Reprendre la main », fins de tour et annulation) ; une minute de repos avec un
réglage : **0** commande d'émulation et **0** vue reposée.

**Contrastes mesurés** (e2e, texte sur son premier fond opaque, clair / sombre) : nom de
l'appareil, valeurs des champs, thème choisi 14,36 / 11,38 ; thème non choisi 7,51 / 7,7 ; champs
en Adaptatif, « × » 5,06 / 6,01 ; tailles et limite du menu 5,33 / 5,24 ; message d'erreur 5,49 /
5,39 ; champ invalide 6,54 / 5,43 ; « Reprendre la main » 4,57 / 5,25 ; puce de l'agent 7,51 /
7,7 ; phrase de l'agent 8,28 / 9,92.

**Phrase de bas de menu** (décision du tech lead) : la phrase validée, plus « Une page qui cherche
le tactile en se chargeant ne le voit qu'une fois rechargée. » (sonde S2) ; hors du Mac, « densité
de votre écran ».

## Écarts à la maquette

- **Planche 10 refaite — décision de Jérôme (2026-11-28)** : pendant l'essai de l'agent, la barre
  « Appareil » ne montre qu'**une** ligne, à la place des champs grisés : l'icône de l'agent, ce
  qu'il essaie (« L'agent essaie 375 × 812 », « … le thème sombre », « … 375 × 812 en sombre »,
  l'échelle si la page est réduite et que la place le permet) et « Reprendre la main ». Même
  hauteur (37 px) : la zone de la page ne bouge pas. Panneau étroit : la phrase se raccourcit
  (« 375 × 812 »), puis « Reprendre la main » devient une icône nommée. Planche et image
  `10-agent-essaie-clair.png` refaites. (Remplace la première forme du lot 2 : menu « Essai de
  l'agent » et champs grisés, phrase en infobulle sous 720 px.)
- **Panneau de 479 px** dans les captures e2e (fenêtre d'essai de 1 280 px : la conversation garde
  sa largeur minimale), au lieu de 558 dans la maquette.
- **Page en sombre sous « Auto » dans les captures claires** : Auto suit le thème du système de la
  machine d'essai (sombre ici), pas celui de l'interface ; voulu (« thème Auto = celui du
  système »).
- **Coche à gauche, taille à droite** : comme la maquette ; la sélection (fond) suit le clavier,
  pas la coche.

## Troisième passage de la revue adverse (2026-11-28)

1. **Bloquant — page dessinée à l'échelle²** (S24). Correction : `view-pose.ts`, appelé par
   `BrowserManager.layout` : quand Chromium a pris une taille neuve (largeur, hauteur ou réduction)
   depuis la dernière pose de la vue et que les bornes sont les mêmes, un aller-retour d'un pixel
   dans la même tâche, puis les bornes. Jamais au repos ni pour un thème seul ; ne prévient pas
   l'hôte, ne relance aucun passage. Chemins couverts : réglage de même rapport, essai de l'agent
   puis « Reprendre la main » et fin de tour (iPhone 14 et `mobile` sont de même rapport), onglet de
   fond changé puis revenu devant (e2e) ; plantage et détachement passent par une largeur du
   panneau (bornes changées) ; rotation d'un carré : rien n'est envoyé. Essai permanent : `framed()`
   de `browser-device-bar` compte aussi les pixels rouges de la page dessinée (`fillRatio`), étapes
   B et D (`sameRatio`), et les suites du testeur sont gardées (`browser-device-revue-scale`,
   `browser-device-revue-ui`). **1.2** : même chemin (`emulate` puis `layout` aux mêmes bornes),
   même Electron 45.4.1 : un agent qui enchaîne deux tailles de même rapport (ex. 390 × 844 puis
   `mobile` 375 × 812) dans un panneau limité par la hauteur doit avoir le défaut ; déduit du code
   de la 1.2 et de la sonde, **pas mesuré** dans l'app 1.2.
2. **Gênant — taille tapée en Adaptatif refusée sans rien dire.** L'autre champ est ramené dans les
   bornes (`customFrom`) ; le dernier réglage est tenu par le main (`BrowserState.lastDevice`, seul
   ce qu'il a accepté) ; tout refus du main (`browser:setDevice`, puce de l'agent, puce « non
   appliqué ») s'affiche dans la ligne d'erreur de l'onglet au lieu d'être avalé.
3. **Mineur — mémoire du renderer jamais vidée.** Elle n'existe plus : `lastDevice` vient du main,
   oublié avec la conversation (supprimée, archivée, évincée : `forget`).
4. **Mineur — tour fantôme.** Un tour ne commence que sur un « répond » qui suit un autre statut
   (ou le premier) ; le « répond » que `runTurn` réémet dans son `finally` après `turn-end`
   (`TurnQuiet.calm`) n'ouvre plus rien. Essai qui rejoue l'ordre relevé dans `agent-host.ts`.
   Essai existant modifié : `agent-turns.test.ts` (« prêt » ajouté après `turn-error`, comme
   `afterTurn`).

## Quatrième passage de la revue adverse (2026-11-28)

- **Pose de la vue liée à l'évènement** (S25 ; remplace la clé « largeur × hauteur @ réduction » du
  troisième passage, qui oubliait des chemins) : `view-pose.ts` redimensionne vraiment la vue
  (aller-retour d'un pixel, même tâche) chaque fois que Chromium prend des dimensions neuves
  (`CdpTab.metricsTaken` : taille, type d'écran, réduction, effacement — donc aussi le débogueur
  rattaché, qui repose tout) aux mêmes bornes que **la dernière pose par nous** (jamais
  `getBounds()`, arrondi autrement sous Windows 125 % ou Linux), et chaque fois qu'un nouveau
  document arrive sous une taille émulée (`did-navigate`, `dom-ready`, `did-finish-load` : autre
  site, rechargement après plantage). Rien au repos, rien pour un thème seul, rien pendant qu'on tire
  le panneau (les bornes changent déjà) ; ne prévient pas l'hôte, ne relance aucun passage.
  **Prouvé sans fenêtre** seulement : essais unitaires et du gestionnaire (évènements simulés) ; la
  suite `browser-device-revue-4` (gardée, permanente) reste à faire passer sur GitHub.
- **1.2** (lecture de `~/Dev/bobine-oss-wt/v1.2`, rien modifié) : `emulate` pose la surcharge puis
  `layout` aux mêmes bornes ; une navigation (`did-navigate`) n'émet que l'état, ne repose rien.
  Avec le même Electron 45.4.1, un essai mobile réduit de l'agent suivi d'une navigation vers un
  autre site ou d'un rechargement après plantage devrait donc montrer le défaut ; non mesuré.
- **Refus dans la barre** (V1, V2) : un geste refusé par le main se dit dans la barre (« Réglage
  refusé : réessayez », clés fr / en, jamais le texte brut du main) ou, barre fermée ou pendant
  l'essai de l'agent, par une puce de l'adresse ; jamais une rangée sous la barre ; effacé au
  geste accepté suivant (ou d'un clic sur la puce).
- **Annonce** (V3) : en Adaptatif, sans la taille de la zone (elle changeait à chaque pixel quand
  on tire le panneau).
- **Saisie abandonnée quand l'agent prend la main** (V4) : décision du tech lead, voulu (l'agent a
  la main) ; l'annonce le dit (« … Votre saisie en cours est abandonnée. »). V4 gardé, adapté à
  cette décision.
- **Tours** : agent changé ou relancé — le nouvel `AgentHost` commence par « démarrage », ce que
  l'ancien émet ensuite n'est plus transmis ; couvert par un essai. `last` vidé à la suppression.
- **Essais d'échelle** : préconditions dites à part (mêmes bornes, réduction < 0,95) dans
  `sameRatio`, `browser-device-revue-scale` B et D ; remplissage rapporté à la largeur utile.
- **E2e anglais rouge sur GitHub** (`browser-device-bar`, après « panneau rouvert ») : `send`
  comptait les messages de l'ancien fil (cinq) juste après « Nouvelle conversation », et attendait
  un sixième qui ne vient pas dans le nouveau fil. L'essai attend maintenant que le fil affiché soit
  vide. Lu dans le code, non rejoué.

## Cinquième passage de la revue adverse (2026-11-28)

- **W1 — onglet peint hors de la fenêtre ramené sur l'interface** : `reshape` secouait la vue à ses
  dernières bornes connues dans la zone, alors que `paintHidden` l'avait posée au coin bas-droit,
  visible. Correction à la cause : toute pose de la vue passe par sa mémoire de pose (`placeView`
  pour la pose initiale et `paintHidden`, aller et retour ; `poseView` pour `layout`) ; `reshape`
  secoue donc **là où la vue est vraiment**. Au retour de la peinture, la vue change de bornes (du
  dehors à sa place), donc vraiment redimensionnée : la page y est entière (essai du gestionnaire ;
  pas vu dans la vraie app). Aucun autre endroit ne pose la vue (annotation, capture, agrandissement
  du panneau, changement d'onglet passent par `layout`).
- **Évènements de `reshape`** : une seule constante, `RESHAPE_EVENTS` (`view-pose.ts`). Lequel
  suffit reste à mesurer : trois variantes à un seul évènement, et la suite permanente
  `browser-device-revue-5` (image servie 6 s après le document ; remplissage après `dom-ready`, avant
  et après `did-finish-load`). Tous trois restent tant que ce n'est pas tranché.
- Essais du testeur gardés : W1 (`browser-device-revue-5.test.ts`, harnais réduit à ce qu'il utilise),
  T1 (`agent-turns-revue-5.test.ts`).

**Non vérifié** à ce jour : W1 dans la vraie app (agent qui agit panneau fermé avec une taille
émulée) ; lecteur d'écran réel ; replis de la barre regardés à l'œil sur toutes les largeurs ;
Windows et Linux, en particulier avec une mise à l'échelle fractionnaire (125 %).

## Journal

- 2026-11-28 : fiche et maquette (BA / UX). Relevé du code à `34f9f5be` ; captures « avant » par la
  suite e2e `browser-view` (agent factice, page locale). Rien de codé ; en attente des réponses de
  Jérôme et de la validation de la maquette.
- 2026-11-28 : réponses de Jérôme aux quatre questions (barre derrière un bouton, noms d'appareils,
  l'agent pendant son tour, par conversation jusqu'à la fermeture). Maquette ramenée à une seule
  forme, sans les variantes écartées ; liste par noms d'appareils, avec sources et règle
  d'entretien ; « Taille libre » dès qu'un champ change (planche 6c) ; ADR-0078 proposé ; captures
  « avant » en sombre ajoutées. Rien de codé.
- 2026-11-28 : relecture du tech lead : une seule source, l'entrée de même nom de la liste de
  Chrome DevTools. iPad mini passe à 768 × 1024 (entrée `iPad Mini`) au lieu de la valeur dérivée
  de la fiche Apple. Pour iPad Pro, la liste n'a pas d'entrée « iPad Pro » : on garde `iPad Pro 13`
  (1032 × 1376), la seule entrée de ce nom. Bureau reste conventionnel. Captures du menu et du
  panneau agrandi refaites.
- 2026-11-28 : Jérôme valide la maquette (« Oui, lance le code ») et accepte l'ADR-0078 (« Oui,
  accepté »). ADR-0078 passé à « accepté » ; statut de l'ADR-0026 : « accepté — « Pas de menu de
  tailles pour l'utilisateur » et l'alternative écartée « Menu de tailles d'écran » remplacés en
  partie par ADR-0078 » (texte inchangé) ; même mention dans le statut de la fiche 129. Fiche en
  cours : lots 0 et 1.
- 2026-11-28 : **lots 0 et 1**. Sonde sur l'Electron du dépôt (tableau « Sonde du lot 0 ») : rien
  ne contredit la fiche ni la maquette ; `'ontouchstart' in window` ne suit qu'au rechargement (à
  trancher au lot 2). Moteur dans le main, sans interface (tableau « Lot 1 ») : deux couches,
  canal `browser:setDevice` revérifié, fin de tour qui rend le réglage, nouvel onglet réglé,
  reprise après une boîte de la page. Essais : unitaires (invariant par suites tirées au sort,
  analyse adverse de l'IPC, liste, couches, file, CDP), mutations 50/50 tuées ; e2e nouvelle suite
  `browser-device` (24 contrôles, vrai Electron, page locale, agent factice) ; `pnpm e2e --changed`
  241/241 (préload touché : toutes les suites, clair et sombre), suites du navigateur en anglais
  10/10, `./scripts/verify` vert. Essais existants du navigateur verts sans modification (deux cas
  **ajoutés** à la fin de `browser-tools.test.ts`). Non vérifié : Linux, Windows (CI) ; la souris
  réelle. À noter pour le lot 2 : la puce existante de l'adresse montre aussi la taille réglée par
  l'utilisateur (`emulation` = taille posée) et son clic n'y efface rien (seule la taille de
  l'agent) : la barre doit la remplacer ou la réserver à l'agent (`control === 'agent'`).
- 2026-11-28 : **revue adverse du lot 1** (testeur indépendant) : « pas prêt pour l'interface ».
  Trouvé et corrigé à la cause :
  1. **bloquant, régression du défaut 1.2** : boîte de la page ouverte + taille posée (par
     l'utilisateur ou l'agent seul) + zone changée → le main se figeait (passe refusée → mise en
     page → nouvelle passe, en micro-tâches, sans fin ; prouvé dans le vrai Electron, « MUET »).
     Corrigé par la structure (en tête de `device-emulation.ts`) : l'hôte n'est prévenu que de ce
     que Chromium a pris (`CdpTab.onTaken`), jamais d'un échec ; un onglet refusé par une boîte est
     « bloqué » et la mise en page ne redemande rien ; une seule reprise, au tour de boucle suivant,
     après un autre refus ; un passage réussi ne se relance que si la zone ou les couches ont changé
     pendant qu'il tournait. E2e `browser-device` : boîte + zoom 80 / 100 %, essai de l'agent seul
     et réglage de l'utilisateur, l'IPC répond cinq fois de suite (et l'essai échoue, « MUET », si
     l'on remet l'ancien enchaînement) ;
  2. `browser_resize` refusé appliqué plus tard → essai atomique ;
  3. essai survivant à la fin du tour → numéro de tour ;
  4. `preset: "constructor"` → `Object.hasOwn` ;
  5. tactile refusé : `mobile` annoncé sans tactile, thème jamais posé → champs notés et posés
     indépendamment, une reprise ;
  6. débogueur détaché (tout effacé par Chromium, S19) → noté et reposé ; zone de 0 px : écarté par
     essai (S20, `scale` > 0) ;
  7. essais renforcés (voir « Lot 1 ») ; essais de la revue copiés dans
     `browser-device-revue.test.ts` ;
  8. `control` par champ, puce qui efface tout l'essai, phrase fixe pour `ontouchstart`.
  Trouvé en plus pendant la correction : une commande partie avant l'ouverture d'une boîte est
  prise par Chromium à sa fermeture (S21) : notée à ce moment ; une zone changée pendant un passage
  alors que le panneau a été masqué entre-temps laissait une réduction périmée : un passage de plus.
- 2026-11-28 : **second passage de la revue adverse** (moteur, voir la section du même nom) :
  commit à part. Essais existants **modifiés** (dits au tech lead) : `device-emulation.test.ts`
  (refus qui dure : l'hôte prévenu une fois ; essai d'un tour fini : refusé au lieu d'ignoré ; un
  tour passé `undefined`), `browser-device.test.ts` (suite tirée au sort : tours par le vrai outil,
  refus qui durent, plantages ; boîte lue dans la page ; essai d'un tour fini refusé),
  `browser-device-revue.test.ts` (H et D ouvrent un tour), `BrowserTab.test.tsx` (la puce ne dit
  plus que l'essai de l'agent). Mutations du testeur : 31 / 31 tuées (7 motifs adaptés au code
  corrigé) ; mutations des corrections : 23 / 24 tuées, la dernière équivalente.
- 2026-11-28 : **lots 2 et 3** (interface, e2e, docs) : voir « Lots 2 et 3 » et « Écarts à la
  maquette ». Trouvé par l'e2e et corrigé : à 480 px, l'essai de l'agent poussait « Reprendre la
  main » hors de la barre (repli dédié) ; un collage suivi aussitôt de ↑ repartait de l'ancienne
  taille (réglage en attente). Mutations de l'interface (renderer, essais unitaires) : 29 / 29
  tuées. Non vérifié : Windows et Linux réels (barres classiques et textes
  hors du Mac seulement simulés, `BOBINE_PLATFORM=linux`) ; lecteur d'écran réel.
- 2026-11-28 : **planche 10, décision de Jérôme** : une seule ligne pendant l'essai de l'agent (voir
  « Écarts à la maquette »). Scénario factice `navigateur-sombre` (`browser_resize` mobile et
  `color_scheme: dark`) : « en sombre » prouvé en e2e (page, ligne, puce). Mutations de cette
  partie : 12 / 12 tuées. Vu sur les captures, non corrigé (en cours de mesure par le testeur) :
  page réduite quand c'est la hauteur qui limite, contenu à ≈ échelle² dans sa vue.
- 2026-11-28 : **troisième passage de la revue adverse** (voir la section du même nom). Relu en plus
  des barres : la page elle-même sur chaque capture (remplissage de sa vue).
- 2026-11-28 : **cinquième passage de la revue adverse** (voir la section du même nom) : W1 corrigé,
  évènements de `reshape` en une constante, relevé S25 corrigé (0,816 = défaut plus barre de
  défilement, établi par le testeur), suite `browser-device-revue-5` et essais W1, T1 gardés.
  Mutations de ce passage : 6 / 6 tuées.
- 2026-11-28 : `browser-device-revue-5` rouge sur le Mac de GitHub (run 46184227147) dans sa mise en
  place, pas dans l'app : `browser:navigate` attend la fin du chargement (`loadWithin` attend
  `loadURL`, résolu à `did-finish-load`), et l'essai l'attendait, donc ne mesurait qu'après les
  trois évènements. Navigation non attendue, et image bloquante rendue par le serveur d'essai
  seulement sur ordre de l'essai : précondition tenue par construction (lu, non rejoué en local).
- 2026-11-28 : **`browser-device-revue-5` jouée seulement par son nom** (décision du tech lead,
  après un second échec de sa mise en place sur le Mac de GitHub, run 46187142285 : « évaluation
  dans le process principal : délai dépassé (30 s) »). C'est une expérience (lequel des évènements
  de `RESHAPE_EVENTS` est nécessaire), pas une vérification du produit : marque `byName` du
  catalogue, lue par `e2e/run.mjs` ; ni `pnpm e2e` sans argument, ni `--changed`, ni les passes de
  `e2e.yml` ne la jouent ; `pnpm e2e browser-device-revue-5` la joue. La question reste ouverte et
  les trois évènements sont gardés. Cause probable, lue, non vérifiée : la mesure lance un
  `executeJavaScript` dans la page pendant qu'elle charge encore (image tenue par l'essai) ; Electron
  semble attendre la fin du chargement pour l'exécuter, qui ne vient qu'à la libération de l'image,
  laquelle n'a lieu qu'après cette mesure. Aucune vérification du produit retirée :
  `browser-device`, `browser-device-bar`, `browser-device-revue-scale`, `browser-device-revue-4`
  restent bloquantes.
