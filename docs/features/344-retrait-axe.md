# 344 — Retrait d'AXe : le moteur natif, seul moteur du simulateur iOS

- **Statut** : en cours
- **Dépend de** : 336, 337, 339, 340, 341, 342, 343 ; ADR-0093 (remplace l'ADR-0089 et les parties
  AXe des ADR 0087 et 0090)
- **Agents** : les deux (le simulateur est un outil de l'app, rien de propre à un agent)

## Pourquoi

Depuis la 1.5.0-beta.7, le moteur natif (aide Swift persistante, fiches 337 à 343) fait tout ce que
faisait AXe, plus vite, et des choses qu'AXe ne sait pas faire (vidéo, rotation, iPhone Duo). AXe ne
servait plus que de repli pour les Xcode antérieurs à la 27, au prix d'un binaire tiers livré, d'un
téléchargement en développement, d'un réglage à trois choix et de branches de code « AXe refuse ».
Jérôme a décidé le 2026-12-09, pour la rc.1 de la 1.5, de retirer AXe complètement.

## Critères d'acceptation

- [ ] Le moteur natif est le seul moteur. Plus de réglage « Moteur du simulateur iOS », plus de
      canal `simulator:drivers` ni `simulator:driversChanged`.
- [ ] Sans Xcode 27, sans aide, ou si l'aide ne démarre pas : un message clair et traduit dans le
      panneau, et un message en anglais pour l'agent, qui disent quoi faire (choisir Xcode 27,
      réinstaller Bobine, relancer). Aucun repli silencieux, aucune erreur avalée.
- [ ] Un `simulatorDriver` déjà enregistré (`auto`, `axe`, `native`, ou une valeur inconnue) est
      ignoré sans plantage, puis effacé de `settings.json` à la prochaine écriture. Testé.
- [ ] Lecture, toucher par libellé, clavier, doigt en direct, vidéo, rotation et Duo inchangés. Les
      branches « AXe refuse » et le repli de lecture par AXe (fiche 340) sont supprimés.
- [ ] Le binaire d'AXe n'est plus livré ni téléchargé : `scripts/fetch-axe`, l'archive de
      `vendor/archives/`, `extraResources` d'`electron-builder.yml`, `predev`/`prepreview`,
      `pnpm package` ; `pnpm package --dry-run` le montre. Avis de licence régénérés.
- [ ] Diagnostic : la ligne « AXe » devient « Moteur du simulateur » (aide présente, Xcode 27).
- [ ] Essais : unitaires sans AXe ni faux AXe ; e2e `simulateur` et `simulateur-rotation` sur la
      fausse aide native ; e2e de l'app packagée sans AXe ; `pnpm simulator-smoke` sur le seul
      moteur natif. Captures avant/après relues (Réglages, panneau sans Xcode 27).
- [ ] Docs : README, installation, guide (fr, en), `architecture.md`, `acp.md`, `mock-agent.md`,
      `traduction.md`, AGENTS.md ; CHANGELOG fr et en.

## Inventaire (2026-12-09)

Tout ce qui touchait AXe, et ce qu'il devient.

| Domaine | Fichiers | Sort |
|---|---|---|
| Moteur AXe | `main/simulator/axe.ts`, `axe-driver.ts`, `axe-live.ts` (doigt et `hid-broker`), `bgra-frames.ts`, `mjpeg.ts` et leurs essais | supprimés ; `formatScreen` (générique) passe dans `screen-format.ts` |
| Registre et choix | `drivers.ts`, `driver-choice.ts`, `simulator-engines.ts` et leurs essais (`drivers.test.ts`, `simulator-manager.auto.test.ts`) | remplacés par `engine.ts` (un moteur, disponibilité relue) |
| Gestionnaire | `simulator-manager.ts` (repli d'« Automatique », `DriverStartError` rejoué, `driversView`, `driverChanged`, `axeBinary`, `axeInstallHint`) | un seul moteur, erreurs dites telles quelles |
| Moteur natif | `native/native-driver.ts` (`accessibilityFallback`, `readByAxe`, textes « choose AXe »), `native-entry.ts` | repli de lecture retiré ; messages sans AXe |
| Refus | `recording.ts` (`ENGINE_CANNOT_RECORD`), `simulator-orientation.ts` (`needsNative`, `nativeFailed`, `nativeFellBack`) | refus « moteur indisponible » seulement |
| Partagé | `shared/simulator.ts` (`SIMULATOR_DRIVERS`, choix, raisons, vues, champ `axe`, `driver`), `shared/preferences.ts`, `shared/ipc.ts` | champ `engine` ; plus de choix |
| Réglages | `settings.ts`, `settings-store.ts`, `ipc.ts`, `device-ipc.ts` ; `SimulatorDriverRow.tsx`, `GeneralSettings.tsx`, `settings-search.ts` | réglage retiré, valeur enregistrée effacée |
| Panneau | `SimulatorBarStatus.tsx`, `SimulatorTab.tsx`, `SimulatorOrientationControls.tsx` | textes sans AXe |
| Diagnostic | `diagnostics.ts` (AXe et sa quarantaine) | ligne « Moteur du simulateur » |
| App | `index.ts` (`findAxe`, `BOBINE_AXE`), `process-registry.ts` (commentaire `hid-broker`) | retirés |
| i18n | `fr.json`, `en.json` (`simulator.axe*`, `noAxe`, `simulatorDriver.*`, `diagnostics.check.axe*`) | retirés ou réécrits |
| Outils | `scripts/fetch-axe`, `package.json` (`fetch-axe`, `predev`, `prepreview`), `scripts/package`, `package-win.mts`, `build-sim-helper` | retirés ou sans AXe |
| Livraison | `electron-builder.yml`, `build/entitlements.mac.plist`, `vendor/archives/AXe-*`, `.gitignore`, `docker/e2e-linux/entrypoint.sh`, `.github/workflows/release.yml` | retirés |
| Licences | `scripts/third-party/notices.mts`, `render.mts`, `THIRD-PARTY-NOTICES.md` | section AXe/idb retirée (l'aide native garde la sienne) |
| Essais réels | `simulator-smoke.mts` (AXe puis natif), `simulator-describe-smoke.mts`, `simulator-keyboard-smoke.mts` (comparaisons avec AXe) | natif seul |
| e2e | `e2e/lib.mjs` (`BOBINE_AXE`), `suites/simulator.mjs`, `simulator-rotation.mjs` (faux AXe), `packaged.mjs`, `catalog.mjs` | fausse aide native seulement |
| Docs | README, `installation.md`, guide fr/en, `architecture.md`, `acp.md`, `mock-agent.md`, `traduction.md`, `AGENTS.md`, ADR | à jour ; ADR anciens : statut seulement |

Non concernés : Android ; les fiches et recettes passées (historique) ; `vendor/office-skills`
(« axes » de graphiques) ; l'aide Swift (mentions d'AXe dans des commentaires de comparaison,
revues une à une).

## Plan

1. Fiche, ADR-0093, statuts des ADR 0087, 0089, 0090 (« remplacé en partie / par ADR-0093 »).
2. `shared/` : retirer moteurs, choix, raisons et vues ; `SimulatorState.axe` → `engine`, `driver`
   retiré. Préférence `simulatorDriver` retirée ; `settings.ts` efface le champ retiré (essai).
3. `main/simulator/engine.ts` : le moteur natif créé une fois, recréé si son aide ou Xcode change
   pendant que l'app tourne (disponibilité relue au plus toutes les 10 s, comme le registre).
4. `SimulatorManager` : un moteur ; retrait du repli, des vues et événements de moteurs. Les
   essais qui passaient par un faux AXe passent par `FakeDriver`.
5. `NativeDriver` : retrait du repli de lecture ; textes pour l'agent et le panneau qui disent quoi
   faire. Refus d'enregistrement et de rotation réduits au moteur indisponible.
6. Renderer : `SimulatorDriverRow` supprimé ; barre d'état et onglet sans AXe ; i18n.
7. Diagnostic : ligne « Moteur du simulateur ».
8. Outils, livraison, licences, CI, e2e, essais réels, docs.
9. `./scripts/verify`, `pnpm build && pnpm e2e --changed` (clair et sombre, sous verrou), captures
   avant/après relues, `pnpm package --dry-run`, essai réel sur un simulateur déjà démarré.

## Journal

- 2026-12-09 : fiche et inventaire.
