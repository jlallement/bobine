# 308 — Zone de saisie qui flotte sur le bas du fil

- **Statut** : fait, en relecture
- **Dépend de** : 050 (flèche « Aller en bas »), 250 (hauteur gardée), 261 (`ThreadDock`, repère des travaux), 270 (fondus), 294 (gouttière de la barre)
- **Agents** : les deux (interface seule, rien côté ACP)

## Pourquoi

Retour de l'utilisateur sur la 1.3.0-rc.1 : la barre de défilement du fil s'arrêtait au-dessus de
la zone de saisie, qui était dans le flux sous le fil. Dans Claude Desktop, la saisie flotte sur le
bas du fil, qui défile dessous, et la barre descend jusqu'en bas de la fenêtre.

## Critères d'acceptation

- [x] La zone qui défile va jusqu'en bas du volet ; la zone de saisie (`ThreadDock`) est posée par-dessus, sur un fond plein, même largeur et même centrage que le fil (la barre n'est pas couverte).
- [x] La fin du fil (dernière réponse, carte du plan, autorisation, question) reste entièrement atteignable au-dessus de la saisie : la hauteur réelle de la zone de saisie, mesurée (`ResizeObserver`), est réservée en bas de la colonne du fil (`--thread-dock-height`).
- [x] Cette hauteur suit la saisie (plusieurs lignes, pièces jointes, plan épinglé, aparté, repère) ; fil en bas, il y reste ; fil remonté, rien ne bouge.
- [x] Ce qui amène un élément à l'écran (focus d'une carte, sommaire, recherche, repère) s'arrête au-dessus de la saisie (`scroll-padding-bottom`).
- [x] « Vu » pour le repère des travaux (`isOnScreen`) et « message lu » du sommaire comptent la partie visible, sans le bas caché par la saisie.
- [x] Flèche « Aller en bas », fondu du bas, suivi du bas et hauteur gardée (fiche 250) inchangés.
- [x] Clair, sombre et fenêtre étroite (captures `captures-revue/avant-*`, `apres-*`).

## Plan

- `useThreadDockInset.ts` (nouveau) : mesure de la zone de saisie posée sur le volet ; `threadBottomInset` pour les calculs de visibilité.
- `ThreadDock.tsx` : la mesure, `data-testid="thread-dock"`.
- `styles.css` : `.main > .scroll ~ .thread-dock` en position absolue en bas, fond `--bg` ; marge basse de la colonne ; `scroll-padding-bottom`.
- `work-cue.ts`, `ConversationOutline.tsx` : partie visible sans le bas caché.
- Essais e2e `autorisation-commande` et `repere` : « à l'écran » s'arrête au haut de la saisie.

Aucune nouvelle dépendance.

## Journal

- 2026-11-30 — Fait. La marge basse est une marge intérieure de la colonne (pas un élément
  après elle) : la hauteur gardée de la fiche 250 (`scrollHeight` moins le haut de la colonne)
  reste exacte. La mesure est posée dans un effet de mise en page de `ThreadDock`, qui passe avant
  celui du suivi du bas (dans `App`) : la première image est déjà juste. Essais unitaires :
  `useThreadDockInset.test.tsx` (mesure, suivi, retrait, sans `ResizeObserver`, valeurs illisibles),
  `ThreadDock.test.tsx` (pose sur le volet, place dans le volet, flèche, démontage),
  `thread-dock-css.test.ts` (règles de la cascade), `work-cue.test.ts` (carte sous la saisie),
  `ConversationOutline.test.tsx` (premier tiers de la partie visible), `useThreadScroll.test.ts`
  (saisie qui grandit fil en bas ou remonté, redescente à la main). Les essais existants sont
  inchangés et verts. Vérifié dans une instance pilotée (profil temporaire, agent factice
  `plan-long-opencode` de la branche `1.3-carte-plan`) : la zone qui défile va jusqu'en bas
  (820 px), la saisie de 222 px est réservée, la carte du plan finit au-dessus d'elle. E2e non
  lancées (méthode « marché ») ; suites touchées d'après `pnpm e2e --changed --dry-run`, à faire
  tourner sur GitHub.
- 2026-11-30 — Relecture : avec les barres superposées de macOS (sans gouttière), la saisie
  couvrait le pouce de la barre en fenêtre étroite, là où la colonne remplit le volet (mesuré :
  bord droit de la saisie = bord droit du fil = 960 px, `offsetWidth - clientWidth` = 0). Corrigé :
  `useScrollbarGutter` pose aussi `--thread-overlay-bar` (16 px avec des barres superposées, 0 avec
  des classiques, qui ont leur gouttière) ; le fil et la saisie laissent cette marge de chaque
  côté, et restent alignés (fiche 294). Fenêtre large : rien ne change. Mesures après correctif
  (clair et sombre identiques) : volet de 1 280 px, saisie finie à 1 160 px ; volet de 960 px et de
  760 px, saisie finie 16 px avant le bord, la barre (superposée) libre de 944 à 960 px (744 à
  760 px). Captures fil en bas, pouce affiché : `captures-revue/apres2-barre-*`. Essais :
  `useScrollbarGutter.test.tsx` (place du pouce, changement de réglage, retrait),
  `thread-dock-css.test.ts` (même marge pour le fil et la saisie).
- 2026-11-30 — Suite complète du lot (rc.2), `plan` rouge en fenêtre étroite : la marge de 16 px
  laissée au pouce des barres superposées rend la colonne plus étroite ; le texte d'aide de la
  carte du plan y passe sur une ligne de plus sans remarque qu'avec, la barre grandit, et ses
  boutons, centrés verticalement, montaient de 29 px (14 px avant le lot, sous la moitié d'un
  bouton). Cause dans la barre, pas dans la marge : les boutons sont posés en bas de la barre
  (`align-items: flex-end`), le bas de la carte restant en place quand le fil est en bas ; mesuré :
  577 → 577 px. Essai `plan-actions-css.test.ts` ; message de l'e2e `plan` complété (positions,
  élément sous l'ancien bouton). `filles` (rouge une fois, intermittent) : la précondition « fil
  en bas » était vérifiée après le dépliage, quand le fil est retenu par le pointeur (fiche 124) et
  ne rattrape plus le bas par conception ; la zone de saisie grandit parfois d'une ligne (21 px)
  pendant l'appui, et l'écart passait de 58 à 79 px. Mesuré sur 8 essais. Vérifiée avant l'appui,
  ce qu'elle voulait dire.
- 2026-11-30 — Revue UI indépendante (fiche 311) : trois défauts autour de la saisie flottante.
  **Invite coupée** : quand une carte attend, l'invite s'allonge seule (« Répondez dans la carte
  ci-dessus (⇧⇥), ou ajoutez une suite… ») ; la hauteur ne suivait que le texte et la largeur, la
  seconde ligne était tranchée (31 px pour 52). `useTextareaLayout` suit aussi l'attribut
  `placeholder`, zone vide (`d9e95534`, essais dans `useTextareaLayout.test.tsx`). **Lignes sous
  la saisie** alignées sur son texte (`11c1f79b`). **Cadre sur des pixels entiers** :
  `usePixelSnap` (`328117fb`), son liseré ne bave plus sur un écran ×1.

