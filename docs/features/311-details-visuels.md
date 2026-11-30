# 311 — Détails visuels

- **Statut** : fait, en relecture
- **Dépend de** : 185 (mouvements), 226 (Aurore), 306 (petits détails), 308 (saisie sur le fil), 310 (fondu du haut par page)
- **Agents** : les deux (interface seule, rien de propre à un agent)

## Pourquoi

Jérôme trouve que l'app manque de petits détails visuels qui claquent : du soin, pas de
fonctionnalité. Quatorze propositions relevées sur la 1.3.0-rc.1 avec le pilote (profil
temporaire, agent factice), maquettées avant / après en clair, sombre et Aurore
(`docs/maquettes/details-visuels/index.html`), **validées telles quelles** le 2026-11-30.

## Critères d'acceptation

- [x] 1. Haut des pages : Mon activité et Tâches planifiées commencent 32 px sous la barre, comme le fil.
- [x] 2. Aurore : plus de couture sous la barre de titre quand une page défile.
- [x] 3. Réglages et dialogues : voile en fondu, fenêtre qui monte de 6 px et passe de 0,98 à 1.
- [x] 4. Saisie au focus : liseré à l'accent et halo, contraste du liseré ≥ 3:1.
- [x] 5. Changement de page en fondu (4 px, 140 ms), sans fondu croisé.
- [x] 6. Message envoyé qui se pose, début de réponse en fondu : seulement les éléments montés sous les yeux, jamais au chargement d'une conversation ni en remontant l'historique, sans toucher au suivi du bas (`useThreadScroll`, fiche 250).
- [x] 7. La coche d'une étape du plan se trace ; la barre de progression du panneau Tâches glisse.
- [x] 8. États vides unifiés (pictogramme en pastille, titre, phrase) : Navigateur, Tâches, Tâches planifiées.
- [x] 9. Diff pleine largeur dans les blocs ```diff des réponses.
- [x] 10. Listes déroulantes habillées (chevron, 30 px), liste du système inchangée.
- [x] 11. Sélecteurs segmentés à pastille qui glisse ; interrupteur plus doux.
- [x] 12. Carte de groupe : « Tout lancer » seul bouton plein.
- [x] 13. Changement de thème, d'accent ou de densité en fondu enchaîné (View Transitions).
- [x] 14. Suggestions de l'accueil en 2 × 2 quand la rangée ne tient pas.
- [x] Tout mouvement est coupé par « Réduire les animations » (réglage d'accessibilité de macOS, `prefers-reduced-motion` : l'app n'a pas de réglage à elle), et testé.
- [x] Un test par proposition ; aucun test existant supprimé ni affaibli.

## Plan

Un commit par proposition, dans l'ordre, `./scripts/verify` vert avant chacun.

1. `usage-board.css` : `.activity` (et ses deux variantes étroites) à 32 px en haut. Essai `page-top-css.test.ts`.
2. Fondu du haut de la 310 gardé tel quel ; sa couleur devient un jeton `--fade-top` (`var(--bg)` partout, le haut du lavis en Aurore et Aurore nuit), écrit par `theme-aurora.ts` / `themes.ts`, `themes.generated.css` regénéré. Essai dans `top-fade-css.test.ts` et `theme-aurora.test.ts`.
3. `motion.css` : `.dialog-overlay`, `.dialog` (fondu, montée, échelle) à l'ouverture. Essai CSS.
4. `themes.ts` : `--touch-ring-border` et `--touch-ring-glow` par défaut à l'accent ; contraste mesuré par essai.
5. `motion.css` : arrivée des pages (`.main > .page-scroll`, accueil) ; essai CSS.
6. `motion.css` + `Transcript` : classe sur les éléments montés après le premier rendu de la conversation ; essai de composant.
7. `PlanList` : coche traçable ; barre du panneau ; essai.
8. `components/common/EmptyState.tsx`, deux clés fr/en ; essais de composant.
9. `syntax.css` sous `code.language-diff` ; essai CSS.
10. `styles.css` : `select.settings-input` ; essai CSS.
11. `useSegmentPill` + `.segmented` ; essai du crochet et CSS.
12. `WorkGroupRow` / CSS ; essai de composant.
13. `appearance.ts` : `document.startViewTransition` autour du changement ; essai.
14. `.suggestions` en grille de deux colonnes sous une largeur de conteneur ; essai CSS.

Pas de nouvelle dépendance.

## Journal

- 2026-11-30 — Fiche ouverte, plan écrit. Base : `origin/1.3-lot-308` (fiches 308, 309, 310).
- 2026-11-30 — Fait, un commit par proposition, `./scripts/verify` vert avant chacun (sous le
  verrou partagé). Base reprise sur `origin/1.3-lot-308` après `707d6dc8` (fondus par
  `useTopFade` / `data-page-fades`) et la version rc.2 : les propositions 1 et 2 partent de ce
  mécanisme sans le refaire (1 : seulement la marge haute de `.activity` ; 2 : seulement la couleur
  du fondu du haut, un jeton `--touch-fade`).
  - **1** `da1d9f35` — `usage-board.css` : 32 px en haut aux trois largeurs. `page-top-css.test.ts`.
  - **2** `60a0a7ee` — `--touch-fade` (`theme-aurora.ts`, `washAt`, `FADE_MIDDLE`) : `var(--bg)`
    hors Aurore et dans son repli, la couleur du lavis à 66 px en Aurore (#f8f8fe) et Aurore nuit
    (#171824) ; `.main-header::after` la prend. `theme-aurora.test.ts`, `top-fade-css.test.ts`.
  - **3** `c09de006` — `motion.css` : voile (160 ms) et fenêtre (180 ms, `translate` et `scale`,
    sans toucher au `transform` de centrage), seulement sur `data-state='open'`.
    `dialog-motion-css.test.ts`, et `motion-test-utils.ts` (lecture de la cascade pour les essais).
  - **4** `996d2efe` — `--touch-ring-border` / `--touch-ring-glow` par défaut : accent à 80 % mêlé
    à la bordure, halo de 3 px à 12 %. Contraste ≥ 3:1 sur la saisie et le fond essayé pour chaque
    thème hors Aurore et chaque accent (pire cas : clair, vert, 3,44:1).
  - **5** `39ce64a3` — `motion.css` : Mon activité / Tâches planifiées en fondu + 4 px ; le fil et
    l'accueil en fondu seul. `page-motion-css.test.ts`.
  - **6** `11d86dc7` — `useArrivals.ts` (pur : `baselineOf`, `arrivalsOf`) et classe `arrive` sur
    la bulle envoyée et le premier bloc de la réponse du tour ; aucun code de défilement touché.
    `useArrivals.test.ts` (chargement, tour en cours rouvert, conversation neuve, fil chargé
    d'un coup, remontée de l'historique, réveil, consigne de l'app, compaction, heure future,
    rejeu, fin de réponse).
  - **7** `b34f155d` — `PlanList` : `useJustDone` / `nextDone` (état ajusté au rendu, sans ref),
    classe `just-done`, coche tracée ; barre de progression en `--ease-out`. `PlanList.test.tsx`.
  - **8** `1e9d7d9b` — pastille commune (`.side-panel-empty > svg:first-child`, `.empty-state-icon`),
    titres `browser.emptyTitle` (« Aucune page ouverte » / « No page open ») et
    `sidePanel.noTasksTitle` (« Pas encore de tâches » / « No to-dos yet », glossaire : to-dos).
    `empty-states.test.tsx`.
  - **9** `7bd3c66e` — `syntax.css` sous `code.language-diff` (`inline-block`, pleine largeur,
    liseré). `diff-lines-css.test.ts` ; `syntax.css` ajoutée aux feuilles lisibles par `?raw`.
  - **10** `ff35d687` — `select.settings-input:not([multiple])` : `appearance: none`, 30 px,
    chevron dessiné en dégradés `--muted`. `select-css.test.ts`.
  - **11** `10581a53` — `SegmentPills` (monté une fois dans `main.tsx`) : `placePill`,
    `touchedSegments` ; pastille `::before` derrière les boutons ; interrupteur plus doux.
    `SegmentPills.test.tsx`.
  - **12** `b95d3b52` — `WorkGroup` : classe `start-all` dès deux lignes à lancer ; CSS dans
    `work-card.css`. Essais dans `WorkGroup.test.tsx` ; `work-card.css` lisible par `?raw`.
  - **13** `8cd87234` — `appearance.ts` : `lookOf`, `crossFades`, `document.startViewTransition`,
    attente du mode de macOS bornée (`MODE_SWITCH_WAIT_MS`, 200 ms). `appearance-fade.test.ts`.
  - **14** `94536809` — `.welcome` conteneur `welcome`, grille 2 × 2 sous 680 px pour quatre
    suggestions exactement ; appui à 0,97. `suggestions-css.test.ts`.
  - **« Réduire les animations »** : l'app n'a pas de réglage à elle ; c'est celui de macOS
    (`prefers-reduced-motion`). Chaque animation et transition ajoutée a sa règle d'arrêt, relue par
    un essai ; le fondu de thème n'est même pas lancé (essai).
  - **Écarts aux maquettes** : 3, la fermeture reste immédiate (un fondu de sortie retarderait le
    démontage par Radix et le retour du focus) ; 4, accent à 80 % (70 % donnait 2,98:1 en clair
    avec l'accent vert) ; 5 et 6, le fil et l'accueil en fondu seul, sans montée (aucune mesure de
    position faussée pendant le geste, fiches 250 et 270) ; 8, toutes les pastilles du panneau à
    l'accent, et seulement deux titres ajoutés ; 10, chevron en dégradés CSS (couleur du thème) au
    lieu du SVG Lucide ; 12, pas de fond de ligne au survol (décision de la revue UX de la fiche 264 :
    « fond de ligne seulement au clavier ») ; 14, grille seulement pour quatre suggestions (cinq au
    premier lancement restent en 3 + 2, une grille les mettrait sur trois lignes).
  - **Essais** : 85 de plus environ (8 651 → 8 737 sur l'ensemble, dont ceux de la base reprise),
    aucun supprimé ni affaibli. E2e non lancées (méthode « marché ») : `pnpm e2e --changed
    --dry-run` retient toutes les suites (feuilles de style et thèmes touchés), à jouer sur
    GitHub. Aucune attente d'e2e à changer : aucune ne lit les textes, marges, couleurs ou classes
    modifiés (relu : `certificats`, `panel`, `fun`, `parcours-premier-lancement`, `travaux-groupe`,
    `filles*`, `annotate`, `degrade-haut`).
  - **Captures après** (pilote isolé, profil temporaire, agent factice) :
    `docs/maquettes/details-visuels/apres-reel/`, mêmes noms que les « avant », plus
    `aurora-fil-{light,dark}.png` (fil défilé, sans couture). Vérifié dans l'instance : une
    conversation rouverte n'a aucune bulle `arrive`, le message envoyé ensuite l'a, ainsi que le
    premier bloc de la réponse ; les sélecteurs de Mon activité ont leur pastille posée (`ready`).

### 2026-11-30 — revue UI indépendante (`/Users/jerome/Dev/bobine-oss-wt/revue-ui-311.md`)

Base reprise sur `origin/1.3` (tag `v1.3.0-rc.2` en `8be63f2b`). Un commit par point, un essai
par correctif, `./scripts/verify` vert sur chaque commit (dans un worktree à part, sous le verrou).

- **Bloquant 1, coche tronquée (7)** `912291b8` — le pointillé (9) était plus court que la coche
  (11,31) : sa petite branche restait coupée, et le geste partait du haut à droite. Coche
  redessinée de gauche à droite (`PLAN_TICK`, `PlanCheck` par `createLucideIcon`) avec
  `pathLength="1"`, `stroke-dasharray: 1`, geste de 1 à 0. Essais : longueur ramenée à 1 et
  ≤ pointillé, preuve de l'ancienne longueur (11,31 > 9), tracé qui part du point le plus à gauche.
- **Bloquant 2, fondu de thème invisible (13)** `311af78f` — chaque changement arrivait deux fois
  (réglage posé, puis son écho par l'IPC) : la seconde transition interrompait la première et
  fondait du nouveau vers le nouveau. L'allure visée est retenue pendant que le fondu se prépare ;
  la même allure ne fait que mettre à jour la demande appliquée par le rappel. Essais : réglage et
  écho, une seule transition et la dernière demande appliquée ; autre allure pendant le fondu, une
  transition de plus ; écho après le fondu, rien.
- **Bloquant 3, pied de la carte du plan (rc.2)** `d5e34e5e` — en colonne étroite, le texte d'aide
  était écrasé à côté de 260 px de boutons et coupé au milieu des mots. La barre passe à la ligne
  (`flex-wrap`), le texte garde une base de 16ch : le passage à la ligne ne dépend que de la
  largeur de la barre, jamais du texte ; les boutons ne bougent pas avec ou sans remarque
  (acquis de `707d6dc8`). Essais dans `plan-actions-css.test.ts` ; l'essai existant de
  `PlanDocument.test.tsx` qui fixait `min-width: 0` au texte d'aide est adapté (changement de
  comportement voulu : le texte garde 16ch, la barre passe à la ligne).
- **Visible 4-5, listes déroulantes (10)** `7c958030` — le triangle plein en dégradés est
  remplacé par le `chevron-down` de Lucide en trait, un jeton par thème (`--select-chevron`,
  `selectChevron` dans `themes.ts`, couleur `--muted`) ; 32 px et bordure forte comme `.btn`, fond
  au survol comme lui ; 12 px à côté de « Exporter… » (`.btn.small`). Essais : chevron de chaque
  thème, URL CSS valide, famille du bouton.
- **Visible 6, diff (9)** `61f83b09` — les bandes ne couvraient que la largeur visible. Le code
  d'un bloc diff prend la largeur de sa plus longue ligne (`width: max-content; min-width: 100%`),
  c'est le cadre qui défile, chaque bande s'étend sur tout le bloc.
- **Visible 7, invite coupée (rc.2)** `d9e95534` — la hauteur de la saisie ne suivait que le texte
  et la largeur ; l'invite qui s'allonge seule (« Répondez dans la carte ci-dessus… ») était
  coupée à mi-hauteur. `useTextareaLayout` suit aussi l'attribut `placeholder`, zone vide.
- **Visible 8, carte de groupe (12)** `23382a6f` — « Lancer » en `--border` au repos,
  `--border-strong` au survol, transition coupée quand on réduit les animations.
- **Visible 9, grille 2 × 2 (14)** `bdc4b35a` — plus de seuil en pixels : `useSuggestionGrid`
  regarde en rangée si la quatrième suggestion passe à la ligne (largeur et textes suivis) ;
  vaut pour l'anglais et toutes les tailles. Le test d'origine est gardé et adapté.
- **Visible 10-11, états vides (8)** `bbf6ec44` — l'état vide du navigateur se pose par rapport au
  corps du panneau, comme celui des Tâches (même place d'un onglet à l'autre) ; textes en
  `text-wrap: balance`, aides des réglages en `text-wrap: pretty`.
- **Fin 12, pastille des segments (11)** `7d6789c6` — mesurée sur les boîtes affichées, ramenée à
  la mise en page (fractions gardées, insensible à l'échelle d'une fenêtre qui s'ouvre), rayon
  concentrique (`calc(var(--radius-sm) - 2px)`).
- **Fin 13, coupe du fondu en Aurore** `b4d687ad` — fondu plein sur son premier tiers (35 %) ;
  couleur du lavis prise au haut du fondu (`FADE_TOP`, 52 px).
- **Fin 14, lignes sous la saisie (rc.2)** `11c1f79b` — « Mode Plan : … » et la ligne du dossier
  commencent sur le texte de la saisie (`--composer-text-inset`, bord + marge intérieure).
- **Fin 15, saisie sur des demi-pixels** `328117fb` — `usePixelSnap` : haut arrondi au pixel
  d'écran (`translate`, sans effet sur la mise en page), hauteur complétée au pixel suivant.
- **Fin 16, fermeture des dialogues (3)** : **gardée immédiate, par décision**. Radix ne démonte
  un dialogue qu'à la fin de son animation de sortie : un fondu retarderait le retour du focus à
  l'élément qui l'a ouvert, et laisserait le voile intercepter les clics pendant ce temps (essais
  e2e qui cliquent juste après une fermeture, fenêtre du navigateur intégré masquée tant qu'un voile
  est là, `BrowserTab`). L'ouverture seule s'anime.
- **Hors périmètre (17)**, non traités : titre d'un travail sans pictogramme de rôle décalé dans la
  carte de groupe, Markdown brut visible pendant le fondu du premier bloc en streaming (déjà
  présents avant la fiche).
- **Vérifications** : `./scripts/verify` vert sur chacun des 14 commits de la revue (un worktree à
  part, sous le verrou ; `reset.test.ts` rouge une fois puis vert au second passage, sans lien,
  sensible à la charge). E2e en local sous le verrou : `plan`, `degrade-haut`, `filles` vertes,
  puis `pnpm e2e --changed` : 254 tâches vertes (clair et sombre, 11 min 49 s).
- **Captures après** refaites (`docs/maquettes/details-visuels/apres-reel/`, pilote isolé, profil
  temporaire, agent factice) : les cadrages d'avant en clair et sombre, plus Aurore et Aurore nuit
  (`aurora-*`, `aurora-fil-*`, `aurora-fenetre-*`), colonne étroite de 760 px (`*-etroit-*`),
  anglais (`en-*`), texte agrandi (`grand-*`), saisie avec une carte en attente
  (`saisie-attente-*`) et diff dont une ligne dépasse, défilé à droite (`diff-long-*` : bandes de
  925 px pour un cadre de 580, la ligne « − » couverte jusqu'au bord). `index.html` les montre.

### 2026-11-30 — seconde revue UI (section « Seconde revue » du même rapport)

Un commit et un essai par point, `./scripts/verify` vert sur chacun.

- **S6** `3099e101` — `PlanDocument.test.tsx` : l'assertion négative devient stricte. jsdom ne sait
  pas convertir `ch` (il rend 100 px) : la feuille est relue (`min-width: 16ch`, `flex: 1 1 16ch`)
  et les deux valeurs calculées doivent être égales.
- **S4** `56d8a8ba` — `text-wrap: pretty` sur `.composer-plan-hint` et `.plan-document-hint`.
- **S3** `d445f81b` — `usePixelSnap` écoute `matchMedia('(resolution: Ndppx)')`, réarmée sur la
  nouvelle densité à chaque changement (essai : ×2 → ×1 à taille égale, recalage de 0,5 px).
- **S1** `dd687d4c` — `holdTransitions` pose `appearance-switching` sur `<html>`
  (`transition: none !important` sur tout) pendant un changement d'allure : à chaque `applyNow`,
  et jusqu'au passage de macOS quand le mode change (puis deux images) ; aussi quand macOS change
  seul de mode. Les listes et le texte des segments ne rejouent plus leur transition de couleur
  après le fondu. Essais : classe posée puis retirée après deux images ; gardée jusqu'au passage
  clair → sombre ; posée au changement venu de macOS. Vérifié au film (captures `bascule-*`).
- **S2** `f1c8e684` — **règle des champs, pour toute l'app** : champ texte et liste forment une
  famille (30 px, bordure `--border`, fond des champs `--bg`), comme dans une carte de réglages où
  ils se suivent ; **dans une rangée où ils côtoient un bouton** (`.btn`, 32 px), ils prennent la
  famille du bouton (32 px, bordure forte, `--surface`) : barre de Mon activité, ajout d'une règle
  d'accord. Choix : un réglage ne côtoie pas de bouton, ses champs doivent se ressembler entre
  eux ; une barre d'outils, elle, aligne liste et bouton. Passer tous les champs à 32 px et à la
  bordure forte aurait alourdi toutes les cartes de réglages. Le survol d'une liste prend la bordure
  forte (elle s'ouvre au clic, un champ texte non).
- **S7, carte de groupe** `394fcec7` — un travail sans rôle garde la place de l'avatar (22 px,
  décorative) : titre et méta sur la même verticale, comme les lignes avec rôle (méta à 44 px =
  chevron 14 + 4 + 22 + 4, vérifié par essai). `roles.css` lisible par `?raw` dans les essais.
- **S7, Markdown brut pendant l'écriture** `6ba1c80d` — **cause** : un gras, un barré ou un code en
  ligne ouvert mais pas encore fermé (`**en`) s'affiche tel quel jusqu'au morceau qui le ferme.
  Ce n'est **pas** le fondu du premier bloc (proposition 6) : `Markdown.tsx` est identique sur
  `8be63f2b` (`git diff 8be63f2b` vide sur ce fichier), et l'essai qui rend `Voici **en` en
  écriture y montre les astérisques. Correctif : `closeOpenInline`, pendant l'écriture
  seulement, referme la fin du dernier paragraphe (ou retire un marqueur ouvrant sans rien
  derrière) ; blocs de code et codes en ligne intacts. 21 essais.
- **S7, infobulle en Aurore nuit** `f7baef31` — les infobulles sont inversées (fond `--text`) dans
  tous les thèmes ; en Aurore nuit, cet aplat presque blanc éblouissait. Jetons `--tooltip-bg`,
  `--tooltip-fg`, `--tooltip-border` : Aurore nuit prend une surface relevée (`#2c3140`), son
  texte (contraste ≥ 7:1) et un liseré (ombre intérieure, la taille ne change pas).
- **S5** : capture `en-plan-etroit-*` refaite avec la carte du plan (scénario `plan-fichier` en mode
  Plan).
- **Vérifications (seconde revue)** : `./scripts/verify` vert sur chacun des 9 commits ;
  `pnpm e2e --changed` en local sous le verrou, toutes les tâches vertes (11 min 32 s).
- **Captures** (`apres-reel/`, pilote isolé) : `reglages-general-*`, `infobulle-equipe-*`,
  `group-*`, `plan-large-*`, `plan-etroit-*`, `en-plan-etroit-*` et `en-plan-large-*` (S5, la
  carte du plan), et `aurora-nuit-*` (Réglages › Général, infobulle, carte de groupe, carte du plan
  large et étroite, Mon activité). Film du passage Sombre → Clair et Clair → Sombre
  (`bascule-*`, images d'écran successives de la zone Thème / Densité / Police) : la dernière image
  sombre (109 ms) est suivie d'une image entièrement claire (148 ms), segments et liste compris,
  sans étape intermédiaire ; de même dans l'autre sens. Le Markdown pendant l'écriture n'a pas de
  capture (trop bref pour une image fiable) : 21 essais le couvrent.

### 2026-11-30 — troisième revue UI (section « Troisième revue » du même rapport)

Décision du chef d'équipe pour T3 : **étendre la règle unique** aux formulaires à `.field-input`.
Un commit et un essai par point, `./scripts/verify` vert sur chacun.

- **T1** `49ef0bfd` — `closeOpenInline` ferme aussi l'italique simple (`*…*`, `_…_`) : un ouvrant
  suit un début de ligne, une espace ou une ponctuation et précède autre chose qu'une espace ;
  jamais une puce (`* `, `- `), jamais un `_` dans un mot (`snake_case`, `__init__`), ni `2*3*4`,
  ni le texte d'un code. Un marqueur seul en toute fin, après une espace, est retiré. 22 essais
  de plus. Vérifié dans l'app : scénario `mise-en-forme` observé dans le DOM pendant l'écriture
  (450 relevés en 8 s) : aucun marqueur à nu.
- **T2** `0a5630e6` — `.approvals-edit` rejoint la règle « à côté d'un bouton » (`select-css.test.ts`
  vérifie la liste exacte des rangées). Pas de vérification en direct : la page des approbations de
  Bob lit et écrit la configuration partagée avec Bob (`~/.bob`), que ce travail ne touche pas.
- **T3** `4d31a8ba` — formulaires à `.field-input` : champs d'une ligne et listes à 32 px (comme les
  boutons de leurs dialogues), listes avec le chevron de thème ; zones de texte et cases exclues.
  Le commentaire de la règle les nomme. Mesures dans l'app (`getBoundingClientRect`), clair, sombre
  et Aurore nuit identiques :
  - Nouvelle tâche planifiée : Nom 32,00 ; Agent (liste) et « Changer… » 437,00 → 469,00 ;
    Fréquence (liste) et Heure 500,50 → 532,50 ; plafonds 643,40 → 675,40 ; boutons 32,00 ;
  - Lancer en parallèle (travail confié) : deux listes 490,15 → 522,15 ;
  - Faire relire : deux listes 466,25 → 498,25 ;
  - Nouveau rôle : Nom et Identifiant 142,50 → 174,50 ;
  - Question de l'agent (`bob-elicitation`) : liste et champs à 32,00, `appearance: none` ;
  - Passage de relais (agent factice B) : aucun champ avec un seul modèle, boutons à 32,00.
- **Nom accessible** `11e5a0ec` — « Réglages de la session » sur le bouton icône (clé existante
  `sessionSettings.label`, fr « Réglages de la session », en « Session settings »).
- **Pied de la barre latérale** `6373028a` — à 700 px, le nom de l'agent sur une ligne avec une
  ellipse (« Agent facti… », 15,5 px de haut), le nom entier en infobulle (`title`).
- **Champs jamais vus** : préparés dans le profil temporaire avec l'agent factice.
  - Plafond de coût (`cout-qui-monte`, puis la jauge de la conversation) : les puces « Par
    défaut » / « Aucun » faisaient 22,5 px à côté du champ de 30 ; à la même hauteur depuis
    `df3b759f` (625,28 → 655,28 tous les trois).
  - Édition d'un souvenir (`memoire-retient`, accepté, puis Réglages › Mémoire › Modifier) : champs
    et listes à 30,00 (famille des Réglages), boutons à 32,00 sur leurs propres lignes : conforme,
    rien à changer.
- **Captures** (`apres-reel/`) : `dialogue-{tache-planifiee,travail-confie,relecture,relais,role,question-agent}-{light,dark}`
  et `aurora-nuit-dialogue-*`, `plafond-cout-*`, `memoire-edition-*`, `pied-700-*` (et leurs
  versions `aurora-nuit-*`).

### 2026-12-01 — quatrième revue UI

- **Q1** `53f3fc11` — régression de T1 : tout `*` ou `_` non apparié était fermé, et `glob *.ts`,
  `/usr/*/bin`, une ligne de tableau passaient en italique pendant l'écriture (`2**10` en gras
  depuis la deuxième revue). Un ouvrant, simple ou double, demande maintenant une **lettre**
  après lui et ni lettre ni chiffre avant (« left-flanking » de CommonMark, resserré) ; une ligne
  de tableau n'est jamais touchée. 22 essais de plus (globs, chemins, `**/*.test.ts`, `a*b*c`,
  `a**b**c`, `2**10`, tableau, codes, URL à `_`, `*/`, chemins Windows). Nouveau scénario de
  l'agent factice `ecriture-litterale` (littéraux, tableau et vraie emphase). Vérifié en direct :
  514 relevés en 9 s, aucune emphase « de passage » — toute emphase vue pendant l'écriture est le
  début d'une emphase du rendu final. (Le rendu final de la première phrase du scénario met
  `.ts et **/` en italique : c'est la lecture CommonMark du texte, identique avant cette fiche.)
- **Q2** `8e19e636` — écart du pied de la barre latérale 10 → 8 px : 6 px de plus pour le nom. Mesuré :
  « Agent factice » entier à 700 px (87/87), 760 (127), 960 et 1 280 (167). Capture
  `pied-700-*` refaite (clair, sombre, Aurore nuit).


### 2026-12-01 — cinquième revue UI (finitions)

- **F1** `bb8a63f8` — un marqueur échappé, simple ou double (`\*`, `\**`, `\_`, `\~~`, `` \` ``),
  n'ouvre ni ne ferme plus rien pendant l'écriture ; un `\\` est un antislash échappé, et
  `\\*vrai` ouvre bien. `***gras-ita` se ferme par `***` (gras et italique ensemble), `___` de
  même ; `***` seul en fin est retiré le temps que la suite arrive. `***a** b*` reste tel quel,
  `**gras *ita` donne toujours `**gras *ita***`. 21 essais de plus, dont un rendu.
- **F2** `14b82c5e` — scénario `ecriture-litterale` : les motifs de la première phrase sont en
  code ; une ligne garde des astérisques littéraux à nu (`2**10`, `3 * 4`). `a*b*c` est retiré :
  CommonMark le rend `a<em>b</em>c`. Un essai rend le texte final avec react-markdown et GFM et
  vérifie qu'il n'y a que les trois emphases voulues. Rejoué en direct (profil temporaire, agent
  factice) : 512 relevés en 9 s, aucune emphase « de passage », rendu final avec trois emphases
  seulement, motifs en `<code>`, `2**10 = 1 024 et 3 * 4 = 12` droits. `pnpm e2e --changed` : 254/254.
