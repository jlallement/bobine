# 321 — Accessibilité, fin de la liste de la fiche 304

- **Statut** : en cours
- **Dépend de** : 134, 226, 304, 311
- **Agents** : les deux (aucun code propre à un agent ; ADR-0011)

## Pourquoi

La fiche 304 a corrigé les pièges d'accessibilité les plus visibles de la chasse 1.3 et laissé une
liste « plus tard » : champs en erreur muets pour un lecteur d'écran, fin de tour jamais annoncée,
erreurs du navigateur et des appareils non annoncées, menus « / » et « @ » que le lecteur d'écran
ne suit pas, anneau de focus pâle, et le réglage « Augmenter le contraste » du système ignoré hors
d'Aurore. Feuille de route 1.4, élément 7 (Ac1 à Ac4). Pas de nouvel écran ni de refonte : des
attributs, des jetons de thème et des essais.

## Critères d'acceptation

- [ ] **Ac1** — Chaque champ qui affiche un message d'erreur porte `aria-invalid` et
      `aria-describedby` vers ce message (clé d'API, élicitation, tâche planifiée, agent
      personnalisé, mémoire, fournisseurs, clé demandée par la saisie, commandes).
- [ ] **Ac2** — Une région polie, hors de la vue, annonce « Réponse terminée » à la fin d'un tour
      (passage de occupé à prêt dans la même conversation), une fois, sans dépendre des animations.
- [ ] **Ac3** — `role="alert"` sur les erreurs affichées après une action dans le navigateur, le
      simulateur iOS, l'émulateur Android et les autres conteneurs relevés ; balayage d'essai
      étendu.
- [ ] **Ac4** — `prefers-contrast: more` pose des jetons renforcés sur tous les thèmes (textes,
      bordures, anneau de focus), vérifiés par les essais de contraste ; captures clair et sombre.
- [ ] Anneau de focus : un jeton `--focus-ring` à 3:1 au moins sur chaque fond, à la place de
      l'accent à 60 % d'opacité.
- [ ] Boutons icônes : nom accessible pour ceux qui n'avaient que des chiffres (tâches du plan,
      modifications) ; la saisie a un nom.
- [ ] Barre latérale repliée : jamais atteignable au clavier, et le focus ne se perd pas quand on la
      replie depuis l'intérieur.
- [ ] Menus « / » et « @ » : la saisie désigne la liste ouverte (`aria-autocomplete`,
      `aria-controls`, `aria-activedescendant`), les listes ont un nom, les options un `id`, et le
      nombre de propositions est annoncé.
- [ ] Testé en composants (`getByRole`, `getByLabelText`) ; une suite e2e parcourt l'app à la
      recherche des boutons sans nom (arbre d'accessibilité de Chromium) et prend les captures en
      contraste élevé.

## Plan

1. Fiche, puis jetons : `src/shared/themes.ts` (`focusRing`, `highContrastVariables`),
   `scripts/themes-css.mts` (bloc `prefers-contrast: more` par palette et accent), essais de
   contraste ; `--focus-ring` dans les règles `:focus-visible`.
2. Ac1 : `ApiKeys`, `ElicitationCard`, `TaskForm`, `CustomAgentForm`, `MemoryEntryRow`,
   `ProvidersSettings`, `BlockerPanel`, `CommandsSettings`.
3. Ac3 : `BrowserTab`, `SimulatorTab`, `AndroidTab` et les autres erreurs d'action ;
   `a11y-alerts.test.ts`.
4. Ac2 : région dans `TurnFooter` (hook `useTurnDone`).
5. Menus : `Composer`, `CommandMenu`, `FileMenu`, `RoleMenu` (attributs seulement).
6. Noms : `App` (`panel-toggle`), `ChangesToggle` ; barre latérale : focus rendu au bouton
   « Afficher la barre latérale ».
7. e2e : suite `accessibilite` (boutons sans nom, barre repliée, contraste élevé).

Chantiers parallèles (312, 313, 314, 319) : dans leurs fichiers, attributs ARIA seulement.
Aucune nouvelle dépendance.

## Journal

### 2026-12-01

- Fiche ouverte. Relevé des écarts (formulaires, erreurs, boutons, menus, fin de tour, barre
  latérale) fait sur la 1.3.0.
- **Jetons** : `focusRing` dans `ThemeTokens` (l'accent plein ; vérifié à 3:1 sur `bg`, `sidebar`,
  `surface`, `surface2` pour chaque palette et chaque accent) ; les 22 règles `:focus…` qui
  traçaient l'accent (brut, ou à 60 % d'opacité) prennent `--focus-ring`, gardé par
  `focus-ring-css.test.ts`. Contraste élevé : `src/shared/theme-contrast.ts` pousse vers le texte,
  au plus petit pas qui atteint le seuil, `--text-2` (9:1), `--muted` (7:1), `--border-strong`
  (4,5:1), `--border` (2:1, filets visibles sans que le texte posé dessus tombe sous 4,5:1) ;
  anneau au texte. Les essais de contraste AA (sortis dans `theme-pairs.ts`) passent aussi sur ces
  jetons. Le CSS généré pose le jeu complet par palette et par accent (une règle d'accent ordinaire,
  plus spécifique, reprendrait sinon son anneau) ; Clair et Sombre avant les variantes.
  Accent, couleurs d'état, fonds : inchangés (la palette reste reconnaissable). Le terminal et
  Mermaid, qui lisent `themeTokens()` en JS, ne suivent pas le contraste élevé (hors lot).
- **Ac1** : `aria-invalid` et `aria-describedby` vers un message en alerte : clé d'API (Réglages ›
  Agents, fournisseurs, clé demandée par la saisie), formulaire de l'agent (élicitation : chaque
  champ, cases comprises), date passée d'une tâche planifiée, agent personnalisé (le lien manquait),
  mémoire (description, texte), nom de commande (format, déjà pris). Les champs de clé d'API sans
  libellé ont un nom (« Clé d'API de … »).
- **Ac2** : `TurnDoneAnnounce` dans `TurnFooter` : région polie toujours montée, « Réponse
  terminée » au passage occupé → prêt dans la même conversation, vidée quand un tour repart ;
  indépendante de « Réduire les animations » (la bobine qui se pose, elle, en dépend). Rien pour une
  erreur, un arrêt ou une action demandée : leur bandeau ou leur carte le dit déjà.
- **Ac3** : `role="alert"` sur les erreurs du navigateur, du simulateur iOS, de l'émulateur
  Android, des tâches filles, du nettoyage de worktree, de la fusion d'un groupe, du suivi de PR,
  des diffs (Modifications, relecture), des fournisseurs et serveurs MCP (fichier, test), de la
  mémoire, d'une réponse de travail, des fichiers, de la saisie bloquée ; 24 entrées de plus au
  balayage `a11y-alerts.test.ts`. Laissés : rendu Mermaid, chargement de Mon activité, avis de
  confirmation (pas des erreurs d'action), état « n'a pas pu démarrer » de la saisie (un état, pas
  une action : une alerte à chaque ouverture de la conversation serait du bruit).
- **Menus « / » et « @ »** : sortis de `Composer` dans `ComposerMenus` (la fonction `Composer`
  était à 300 lignes, le plafond). Écart au plan : la saisie garde son rôle de zone de texte
  (`textbox` multiligne) ; `combobox` n'est pas permis sur un `textarea` (ARIA in HTML), donc ni
  `role` ni `aria-expanded` ; `aria-autocomplete="list"`, `aria-controls` et
  `aria-activedescendant` (pris en charge par `textbox`). La saisie a un nom stable (« Message à
  l'agent ») : l'invite change avec l'état. Le nombre de propositions est annoncé poliment.
- **Noms** : le relevé des 708 boutons du renderer n'a trouvé aucun bouton icône sans `aria-label`
  ni `title` ; deux n'avaient que des chiffres pour nom (« 2 / 5 », « 2 +6 −1 ») : « Tâches de
  l'agent : 2 sur 5 », « Modifications de l'agent : 2 fichiers, +6 −1 ».
- **Barre latérale** : déjà `inert` repliée (fiche 304). Manquait : la repliant depuis elle-même
  (bouton ou raccourci), le focus tombait sur la page ; il va au bouton « Afficher la barre
  latérale », et rouverte, à « Masquer la barre latérale ». Un focus ailleurs ne bouge pas.
- **Essais** : composants (`getByRole`, `getByLabelText`) : `forms.a11y`, `ElicitationCard.a11y`,
  `menus.a11y`, `ChangesToggle.a11y`, `CollapsedSidebarButtons`, `TurnDoneAnnounce` ; contraste
  (`theme-contrast.test.ts`, `themes-css.test.ts`). e2e : nouvelle suite `accessibilite` (aucun
  outil existant ne cherchait les boutons sans nom) : arbre d'accessibilité complet de Chromium
  (`Accessibility.getFullAXTree`) à chaque écran parcouru (accueil, conversation, menus, barre
  repliée, chaque section des Réglages), annonce de fin de tour, menus, barre repliée (40 Tab),
  contraste élevé émulé et captures `ac1`, `ac2`, `ac3`.

### 2026-12-01 (suite, après la revue du tech lead)

- **1.4 rattrapée** (Electron 45.5.0, fiche 315) : conflits des deux CHANGELOG (ligne rangée sous
  « Amélioré » / « Improved ») et de l'index des fiches, rien d'autre.
- **Images animées** : `systemPreferences.getAnimationSettings().prefersAnimatedImagesStartPaused`
  (« Lire automatiquement les images animées » de macOS 14 et suivants ; toujours faux ailleurs),
  lu par le main (`main/animated-images.ts`, canal `app:animatedImagesPaused`) et suivi en direct
  par la notification locale que documente Electron (`app:animatedImagesChanged`). Réglage coupé :
  une image du fil qui peut être animée (GIF, WebP, APNG) montre en vignette sa première image
  figée (canevas, `first-frame.ts`), avec un repère « ▶ » ; le bouton dit « Voir en grand et lire
  l'animation » ; en grand, l'animation joue (choix de l'utilisateur). Les écrans d'appareils
  (simulateur, émulateur) ne sont pas concernés : ce sont des écrans en direct, pas des images
  animées. Essais : `main/animated-images.test.ts`, `animated-images.test.tsx` (figée, originale,
  image fixe, changement en direct).
- **Terminal et Mermaid** : `currentTokens()` (`theme.ts`) rend les jetons renforcés sous
  `prefers-contrast: more`, et `subscribeTheme` / `themeKey` suivent ce réglage : le terminal se
  recolore, Mermaid se redessine. Essai : `theme.test.ts`.
- **Erreurs** : Mon activité (statistiques, grille) relue à chaque choix de période, d'agent ou de
  plage : `role="alert"`, au balayage. Rendu Mermaid laissé sans alerte : c'est le contenu de
  l'agent qui ne se dessine pas, pas la suite d'une action de l'utilisateur.
- **Captures** : `ac3-aurore-contraste-eleve` ajoutée à la suite ; captures avant / après (1.4 sans
  ce lot, puis ce lot) de la conversation, des Réglages et d'Aurore en contraste élevé.

### 2026-12-01 (revue indépendante, `revue-321.md`)

- **Contraste élevé des contrôles** : `--border` reste à 2:1 (le texte posé dessus garde 4,5:1),
  mais les contrôles dont le bord est la seule limite (champs des Réglages, saisie, recherches,
  adresse du navigateur, éditeurs de notes, champs du worktree, taille d'appareil, règles, chemin
  de dossier) passent à `--border-strong` (4,5:1) sous `prefers-contrast: more` (`a11y.css`).
  Essai : `scripts/focus-ring-css.test.ts` balaie toutes les feuilles (lues sur le disque : dans
  les essais de composants, la plupart des feuilles sont vides) ; un contrôle bordé de `--border`
  oublié le fait tomber. Le haut du fil n'est plus estompé en contraste élevé.
- **Focus par bordure** : recherche des Réglages, `.model-search`, `.acp-search`, adresse du
  navigateur, champs de recherche, `.field-input` (et celui de la relecture), taille d'appareil,
  édition d'un message, formulaire MCP, ligne de fichier, « Tout voir », cartes de question et de
  plan : un anneau `--focus-ring` (sur le cadre des champs logés dans un cadre, par
  `:has(:focus-visible)`). L'essai étend le balayage aux `border-color`, `box-shadow` et
  `outline: none` des règles de focus ; exceptions nommées avec leur raison (liseré de la saisie,
  surbrillance des listes à option active, focus à la souris seulement).
- **États qui durent** : travail en échec (`WorkAnswer`), suivi de PR en erreur (`PrCard`),
  connexion refusée (`BlockerPanel`) passent de `role="alert"` à `role="status"` : une alerte
  repartait à chaque ouverture. Gardé par `a11y-alerts.test.ts`.
- **Ac1** : essais par formulaire pour les fournisseurs, la tâche planifiée, l'agent personnalisé,
  la mémoire (description puis texte) et la clé demandée par la saisie : champ invalide et décrit
  par son message (`a11y-test-utils.ts` : `isInvalid`, `accessibleDescription`, l'équivalent de
  `toBeInvalid()` et `toHaveAccessibleDescription()` de jest-dom, sans la dépendance).
- **Identifiants** : `useId()` partout (tâche planifiée, commandes, agent personnalisé,
  élicitation). Les identifiants des champs d'élicitation (`f-<clé>`) restent : l'e2e `bob` les
  vise.
- **Menus** : `role="listbox"` sur `.command-list` ; le titre de « / » et le pied de « @ » (« Nouveau
  rôle… », « Gérer ») sont hors de la liste ; l'invitation aux rôles en sort aussi ; les sections de
  « @ » sont des `group` nommés par leur titre (`.command-group`, même pas que la liste).
- **Images animées** : `StillImage` pour les vignettes des pièces jointes, l'aperçu d'un fichier
  (l'animation joue en taille réelle) et les documents d'une Discussion ; tant que l'image figée se
  prépare, sa place est gardée sans rien montrer (`opacity: 0` : l'image garde son nom pour le
  lecteur d'écran). Une image qui ne se fige pas (canevas refusé) montre l'original.
- **Modifications** : nom stable, état par `aria-expanded`.
- **Défauts antérieurs** : onglets Code | Discussion au motif d'onglets (un arrêt de Tab, flèches,
  Début, Fin) ; la saisie de l'accueil prend le focus dès qu'elle n'est plus grisée si le focus
  était sur la page ; la région de l'indicateur au travail ne contient plus que l'activité (les
  durées sont hors d'elle ; un essai de caractérisation suit ce changement voulu).
- e2e : la suite `accessibilite` vérifie que les listes des menus ne contiennent que des options
  et des groupes ; lancée par le tech lead sur GitHub.

### 2026-12-01 (seconde revue)

- **Onglets Code | Discussion** : activation manuelle (APG, changement lourd) ; les flèches,
  Début et Fin ne déplacent que le focus, Entrée ou Espace choisit. Choisir aussitôt ouvrait
  l'espace, dont la saisie prenait le focus : une flèche jetait le focus dans la saisie. Essais :
  composant, avec un espace à saisie en focus automatique (l'app entière n'est pas montée en
  jsdom) ; e2e `accessibilite` : Tab jusqu'aux onglets, Flèche droite, focus sur un onglet.
- **Première étape de l'accueil** (« Bienvenue dans Bobine ») : le titre de l'étape prend le focus
  (`tabIndex` -1, sans anneau : ce n'est pas un contrôle) quand il est sur la page ; un choix en
  focus automatique le garde.
- **Recherche des Réglages ouverte à la souris** : son cadre montre l'anneau. Le focus n'y vient
  pas d'un clic dans le champ : c'est l'app qui le lui donne à l'ouverture des Réglages
  (`searchInput.focus()`), même ouverts d'un clic sur la roue dentée. Laissé tel quel : Chromium
  tient le focus d'un champ de texte pour visible (`:focus-visible`) quelle que soit la façon d'y
  arriver ; c'est conforme au WCAG et au comportement des navigateurs.
- **Haut du fil en contraste élevé** : un fond plein sous la barre de titre, fermé par un filet
  `--border-strong`, à la place du fondu. Remplacé ensuite (revue UI ci-dessous).

### 2026-12-01 (revue UI en direct, `revue-ui-321-v2.md`)

- **Régression corrigée** : la bande pleine de 28 px sous la barre de titre (`.main-header::after`
  opaque) couvrait, sur toutes les pages, ce qui se trouve juste sous la barre : l'indicateur
  d'étapes de l'accueil et « Passer l'accueil » (avec son anneau). En contraste élevé, c'est
  maintenant la barre elle-même qui prend le fond plein et le filet `--border-strong`, et
  `::after` n'est plus dessiné (`display: none`) : rien ne déborde sous la barre. Son filet est à
  52 px, aligné sur celui du panneau latéral, qui passe aussi à `--border-strong`. Le fil défile
  sous la barre et s'arrête net au filet : une limite franche plutôt qu'un fondu. Plus de bande
  sur une conversation vide ni sur Mon activité.
- **Bas du fil** : plus de fondu au-dessus de la saisie en contraste élevé non plus
  (`.thread-dock::before`, `opacity: 0`).
- **Onglets du panneau latéral** (Session, Documents…) : même motif que Code | Discussion, avec un
  seul arrêt de Tab, l'onglet choisi ; flèches, Début, Fin pour les autres, Entrée choisit
  (`tab-keys.ts`, essai `SidePanelTabs.roving.test.tsx`). Le ✕ de chaque onglet reste un arrêt de
  Tab à part, pour le fermer au clavier.
- Essais : l'essai CSS vérifie que `::after` n'est pas dessiné en contraste élevé, que le filet est
  sur la barre et que la barre et la tête du panneau ont la même hauteur ; l'e2e `accessibilite`
  ouvre l'accueil du premier lancement en contraste élevé, vérifie que les étapes et « Passer
  l'accueil » se voient (point au centre), et le capture (`ac4-accueil-contraste-eleve`).

### 2026-12-01 (revue UI v3)

- **Anneau coupé** : l'onglet du panneau (`.side-panel-tab-main`) est dans `.side-panel-tab`, qui
  coupe ce qui dépasse (`overflow: hidden`) : de son anneau, il ne restait qu'un trait de 2 px,
  invisible en passant d'un onglet à l'autre aux flèches. L'anneau est maintenant tracé dedans
  (`outline-offset: -2px`, coins arrondis de l'onglet). Balayage au clavier de l'app (accueil,
  conversation, panneau, chaque section des Réglages) à la recherche d'autres anneaux coupés : les
  boutons − et + des compteurs (`.stepper`, Réglages › Apparence et Conversation), même
  correctif ; le cadre du compteur passe aussi à `--border-strong` en contraste élevé. Essai :
  `scripts/focus-ring-css.test.ts` relève tout bouton, champ ou lien qu'une règle place dans un
  parent qui coupe, et exige son anneau tracé dedans.

