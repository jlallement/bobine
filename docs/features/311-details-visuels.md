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
