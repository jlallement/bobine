# 339 — Moteur natif du simulateur iOS par défaut (« Automatique »)

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 336, 337 ; ADR-0089 (remplace en partie l'ADR-0087)
- **Agents** : les deux (le simulateur est un outil de l'app, rien de propre à un agent)

## Pourquoi

Le moteur natif du simulateur iOS (fiche 337) est nettement plus réactif qu'AXe. Après son essai de
la 1.5.0-beta.2 (« différence énorme de réactivité »), Jérôme a décidé le 2026-12-08 d'en faire le
moteur par défaut quand Xcode 27 est présent, sans gêner ceux qui n'ont pas Xcode 27 ni ceux qui
ont choisi AXe exprès.

## Critères d'acceptation

- [x] Réglage « Moteur du simulateur iOS » : « Automatique » en tête et par défaut. Il emploie le
      natif si Xcode 27 est disponible, sinon AXe, sans erreur. « AXe » et « Natif » restent
      choisissables à la main.
- [x] Un réglage déjà enregistré est respecté (`axe` reste AXe, `native` reste natif). Aucune
      migration écrite : voir « Migration ».
- [x] En « Automatique », un natif qui ne démarre pas bascule sur AXe une fois, avec une ligne au
      journal. Pas de relance en boucle. Le geste en cours est fait par AXe et le flux reprend.
- [x] Le libellé dit le moteur réellement employé : « Automatique (natif) » ou « Automatique (AXe) ».
      Après un repli, une phrase sous la ligne en dit la raison.
- [x] Plus de « bêta » pour le natif (réglage, onglet Simulateur, messages). Textes en fr et en.
- [x] Essais : choix du moteur pour chaque cas (Xcode 27 présent ou non, réglage explicite ou
      Automatique, natif qui ne démarre pas puis bascule). Bout en bout contre une fausse aide et
      contre une aide qui ne démarre pas.

## Migration

Les réglages n'enregistrent que les valeurs changées par l'utilisateur (`setPreferences` fusionne
le changement reçu ; le rendu n'envoie que la clé modifiée). Un `simulatorDriver` présent dans
`settings.json` vient donc forcément d'un choix fait à la main dans le menu. Il est gardé tel quel.
Un réglage absent prend le nouveau défaut, `auto`. C'est la migration la plus simple, puisqu'il n'y
a rien à réécrire, et elle ne surprend personne :

- Qui n'a jamais touché au réglage, c'est-à-dire presque tout le monde, passe au natif avec Xcode 27
  et reste sur AXe sans lui.
- Qui avait choisi AXe garde AXe.
- Qui essayait le natif de la bêta le garde, en choix explicite, sans repli automatique.

## Plan

1. `shared/simulator.ts` : `SimulatorDriverChoice` (`auto` | moteur), défaut `auto`,
   `AUTO_SIMULATOR_DRIVER` (natif). `DEFAULT_SIMULATOR_DRIVER` devient `FALLBACK_SIMULATOR_DRIVER`
   (AXe, toujours inscrit). Vue `SimulatorDriversView` pour le canal `simulator:drivers`. Champ
   `beta` retiré.
2. `shared/preferences.ts` : `simulatorDriver: SimulatorDriverChoice`, défaut `auto`, `auto` accepté.
3. Contrat `driver.ts` : `DriverStartError` (rien n'a atteint l'appareil) ;
   `VideoSink.end(reason, cause?)`.
4. `main/simulator/driver-choice.ts` : moteur voulu, repli d'« Automatique » une fois (ligne
   `log.warn`), remise à zéro quand le réglage change à la main, vue des Réglages.
5. `SimulatorManager` : moteur résolu par `DriverChoice`. Repli sur vérification ratée, sur
   `DriverStartError` d'un geste (refait une fois par AXe), d'un appui du doigt ou d'un flux (repris
   par AXe). Gestionnaires du flux branchés dès sa création : un moteur qui échoue tout de suite
   trouve à qui le dire.
6. `NativeDriver.helper()` : les échecs de lancement deviennent des `DriverStartError` (pas un
   appareil oublié pendant le lancement). La fin d'un flux porte sa cause.
7. `native-entry.ts` : `BOBINE_SIM_HELPER` vide veut dire aucune aide. Les essais e2e le mettent par
   défaut (`e2e/lib.mjs`).
8. Rendu : `SimulatorDriverRow` (« Automatique (moteur) » en tête, phrase de repli, relu à chaque
   choix) ; textes fr/en sans « bêta ».
9. e2e `simulateur` : le natif par « Automatique » sans réglage enregistré, plus un bloc où l'aide ne
   démarre pas (repli, un seul essai, une ligne au journal, « Automatique (AXe) »).
   `e2e/packaged.mjs` : natif livré en « Automatique » sur un Mac avec Xcode 27, puis AXe livré
   choisi à la main.
10. Papiers : ADR-0089, cette fiche, index, `architecture.md`, CHANGELOG fr/en.

## Journal

### 2026-12-08

Fait selon le plan, depuis `origin/1.5` (fa694b62), branche `feat/339-natif-par-defaut`.

Écarts et précisions :

- **Ce qui compte comme « ne démarre pas »** : vérification ratée (`--version` refusé, protocole
  inconnu), et toute erreur de `NativeDriver.helper()`, c'est-à-dire aide absente, Xcode < 27, refus
  ou silence au démarrage, `needs-xcode-27` dit par l'aide, ou aide tombée trois fois en une minute.
  Un appareil oublié pendant le lancement (arrêté, par exemple) n'en est pas un. Une erreur après
  envoi non plus : le geste a pu partir, il n'est donc pas refait.
- **Repli remis à zéro** quand l'utilisateur change le réglage, même pour revenir à
  « Automatique ». C'est une action de l'utilisateur, pas une boucle.
- **Course corrigée en passant** : `startStream` branchait ses gestionnaires après `openStream`, si
  bien qu'une fin de flux immédiate était perdue (onglet sans images ni fin annoncée). Ils sont
  maintenant branchés dès la création du flux. L'essai du repli de flux le montre (la fausse fin
  arrive dans la micro-tâche suivante).
- **`docs/agents.md`** n'est pas concerné : le simulateur ne dépend pas de l'agent.
- **Essai de l'app packagée** (`e2e/packaged.mjs`) adapté : en « Automatique », sur un Mac avec
  Xcode 27, il vérifie l'aide native livrée, puis choisit AXe à la main pour vérifier l'AXe livré.
  Ailleurs (CI macOS 15), il dit qu'« Automatique » emploie AXe.
- **Numéro d'ADR** : 0089, la 338 (pas encore fusionnée) ayant pris l'ADR-0088.

Essais : `./scripts/verify` vert. `pnpm build && pnpm e2e --changed --base origin/1.5 --themes
both` : 257/258. Seul échec, `perf light` (« streaming : aucune tâche > 400 ms », rendu d'un bloc de
code, sans lien avec ce lot), à une charge de 77 ; vert en clair et en sombre à la relance seule.
Suite `simulator` : 20 vérifications nouvelles ou mises à jour, toutes vertes (natif par
« Automatique » sans réglage, repli d'une aide qui ne démarre pas, un seul essai, une ligne au
journal). Captures 28f, 28g, 28h, 28i, en clair et en sombre.

