# 311 — Détails visuels

- **Statut** : en cours
- **Dépend de** : 185 (mouvements), 226 (Aurore), 306 (petits détails), 308 (saisie sur le fil), 310 (fondu du haut par page)
- **Agents** : les deux (interface seule, rien de propre à un agent)

## Pourquoi

Jérôme trouve que l'app manque de petits détails visuels qui claquent : du soin, pas de
fonctionnalité. Quatorze propositions relevées sur la 1.3.0-rc.1 avec le pilote (profil
temporaire, agent factice), maquettées avant / après en clair, sombre et Aurore
(`docs/maquettes/details-visuels/index.html`), **validées telles quelles** le 2026-11-30.

## Critères d'acceptation

- [ ] 1. Haut des pages : Mon activité et Tâches planifiées commencent 32 px sous la barre, comme le fil.
- [ ] 2. Aurore : plus de couture sous la barre de titre quand une page défile.
- [ ] 3. Réglages et dialogues : voile en fondu, fenêtre qui monte de 6 px et passe de 0,98 à 1.
- [ ] 4. Saisie au focus : liseré à l'accent et halo, contraste du liseré ≥ 3:1.
- [ ] 5. Changement de page en fondu (4 px, 140 ms), sans fondu croisé.
- [ ] 6. Message envoyé qui se pose, début de réponse en fondu : seulement les éléments montés sous les yeux, jamais au chargement d'une conversation ni en remontant l'historique, sans toucher au suivi du bas (`useThreadScroll`, fiche 250).
- [ ] 7. La coche d'une étape du plan se trace ; la barre de progression du panneau Tâches glisse.
- [ ] 8. États vides unifiés (pictogramme en pastille, titre, phrase) : Navigateur, Tâches, Tâches planifiées.
- [ ] 9. Diff pleine largeur dans les blocs ```diff des réponses.
- [ ] 10. Listes déroulantes habillées (chevron, 30 px), liste du système inchangée.
- [ ] 11. Sélecteurs segmentés à pastille qui glisse ; interrupteur plus doux.
- [ ] 12. Carte de groupe : « Tout lancer » seul bouton plein.
- [ ] 13. Changement de thème, d'accent ou de densité en fondu enchaîné (View Transitions).
- [ ] 14. Suggestions de l'accueil en 2 × 2 quand la rangée ne tient pas.
- [ ] Tout mouvement est coupé par « Réduire les animations » (réglage d'accessibilité de macOS, `prefers-reduced-motion` : l'app n'a pas de réglage à elle), et testé.
- [ ] Un test par proposition ; aucun test existant supprimé ni affaibli.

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
