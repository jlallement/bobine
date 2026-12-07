# 335 — Finitions 1.5

- **Statut** : en cours
- **Dépend de** : 272 (totaux des modifications), 126 (typographie du français), 185 (onglets du
  panneau), 263 et 265 (travaux délégués, relecture par rôle), 278 et 198 (sonde d'OpenCode)
- **Agents** : les deux — textes et mise en page génériques ; la sonde ne touche que la référence
  d'OpenCode, sans code propre à l'agent.

## Pourquoi

Petites finitions relevées en relisant les images du README et l'app : des textes maladroits
(« 1 sans compte de lignes », « Modification de E-mail… », deux formes de titre pour les travaux
délégués), un onglet du navigateur nommé en anglais et réduit à son icône en français, une ligne
coupée en haut des images de tête françaises, et une sonde d'OpenCode rouge pour trois commandes
nouvelles.

## Critères d'acceptation

- [ ] Un fichier écrit sans diff connu ne dit plus « sans compte de lignes » : seul, rien de plus
      que le nombre de fichiers (« 1 fichier ») ; à côté de totaux connus, une mention courte et
      naturelle.
- [ ] « de » et « que » s'élident devant un nom inséré qui commence par une voyelle, minuscule
      comprise (« Modification d’E-mail au torréfacteur.md », « Lecture d’index.html »), aussi sur
      la ligne d'outil (morceaux du libellé) ; `e2e/lib.mjs` suit.
- [ ] Une seule forme de titre pour les travaux délégués : « Rôle · sujet », relecture comprise.
- [ ] Onglet du navigateur : libellé affiché en français comme en anglais quand la place le
      permet (même règle, un cran de plus avant l'icône seule).
- [ ] Images de tête françaises du README sans ligne coupée en haut du fil : invite française de
      la saisie sur une ligne ; captures fr et en régénérées et relues (aucune ligne coupée, aucun
      chemin de la machine).
- [ ] `pnpm opencode-probe --offline` vert sur OpenCode 2.4.5 ; référence et `docs/acp.md` à jour.
- [ ] `./scripts/verify` ; e2e touchées (`--changed`, fr et en).

## Plan

1. **Sonde** : vérifier que `browser`, `opencode`, `report` passent par `mergeCommands` (aucun nom
   en commun avec les commandes de l'app) ; `pnpm opencode-probe --offline --accept` ;
   `testedVersions` (`profiles.ts`) ; `docs/acp.md` (suivi des versions), `docs/agents.md`.
2. **Totaux** (`LineTotals.tsx`) : tous les fichiers sans diff connu → rien (le nombre de fichiers
   suffit, jamais « +0 −0 ») ; mélangés → « · 1 non compté » / « · 1 not counted » ; clés
   `changes.noTotals` retirées, `changes.someNoTotals` reformulées ; glossaire
   (`docs/traduction.md`) ; essais `LineTotals.test.tsx`, `TurnSummary.test.tsx`.
3. **Élision** (`typography.ts`, `e2e/lib.mjs`) : voyelles minuscules aussi (pas `h` ni `y`
   minuscules : h aspiré, « yaml ») ; `tool-label.ts` (`fileLabel`) : les morceaux du libellé
   calculés avec la première lettre de la cible, pour que l'élision s'y applique ; essais
   `typography.test.ts`, `tool-label.test.ts`.
4. **Titres des travaux** : `roleWorkTitle(label, sujet)` partagé (`src/shared/roles.ts`), utilisé
   par `roles/invoke.ts` et `children-review.ts` (clé `review.title` retirée) ; essais.
5. **Onglets** (`compact-tabs.ts`, `styles.css`) : cran `snug` entre `compact` et `tight` —
   espacements et boutons de l'en-tête resserrés, l'actif garde son libellé ; `tight` seulement
   s'il ne tient toujours pas.
6. **Invite de la saisie** (`composer.placeholder.waiting`, fr) : « Répondez dans la carte (⇧⇥) ou
   ajoutez une suite… », sur une ligne dans les images de tête ; captures `pnpm vitrine` fr et en.
7. Fiche, index, CHANGELOG fr et en.

## Journal

- 2026-12-07 — Fiche créée, plan écrit. Sonde : OpenCode 2.4.5 annonce `browser`, `opencode`,
  `report` en plus ; contrat 12/12.
