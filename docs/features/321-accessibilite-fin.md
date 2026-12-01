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
- [ ] Menus « / » et « @ » : la saisie est une `combobox` (`aria-expanded`, `aria-controls`,
      `aria-activedescendant`), les listes ont un nom, les options un `id`, et le nombre de
      résultats est annoncé.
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
