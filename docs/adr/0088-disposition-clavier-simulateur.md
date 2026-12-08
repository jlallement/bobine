# ADR-0088 — Saisie touche par touche selon la disposition du clavier du simulateur

- **Statut** : proposé (2026-12-08)
- **Date** : 2026-12-08

## Contexte

`ios_type` avec `keystrokes: true` envoyait des usages HID d'un clavier américain (AXe 2.0.4 et
moteur natif). iOS lit ces touches selon la disposition **matérielle** de l'appareil : un simulateur
neuf sur un Mac français est en AZERTY (« a » arrive « q »). AXe ≥ 2.1 traite ce cas mais est sous
GPL-3.0 : ni code ni binaire (ADR-0087). Fiche 338.

Relevé sur iOS 27.2 (fiche 338) : la disposition est celle du mode de saisie en cours
(`KeyboardLastUsed` du domaine `com.apple.Preferences` de l'appareil, `hw=` explicite ou disposition
par défaut du mode), sinon celle de la première langue ; les noms de disposition d'iOS sont ceux
de macOS.

## Décision

1. **Lire la disposition sur l'appareil à chaque saisie touche par touche**, par `xcrun simctl
   spawn <udid> defaults read` (commande publique, lecture seule, valeurs vues par `cfprefsd` de
   l'appareil, donc à jour) : `com.apple.Preferences KeyboardLastUsed` et `-g AppleLanguages`.
   Aucune lecture directe des fichiers du dossier de l'appareil, aucune écriture.
2. **Table « caractère → frappes » calculée par l'aide native** (`bobine-sim-helper --keymap
   <identifiant>`, ADR-0087), avec les seules API publiques de macOS (`TISCreateInputSourceList`,
   `kTISPropertyUnicodeKeyLayoutData`, `UCKeyTranslate`), sous le même bac à sable ; gardée en
   mémoire par disposition. Elle sert **aux deux moteurs** : la traduction se fait dans le main, les
   moteurs reçoivent des frappes (`typeStrokes`, ajouté au contrat `SimulatorDriver`).
3. **AXe 2.0.4** tape ces frappes par `key-sequence` (suites sans modificateur) et `key-combo`
   (Maj / Option), commandes MIT déjà livrées.
4. **Rien de silencieux** : un caractère que la disposition ne sait pas taper est refusé par son nom
   (l'agent peut coller) ; disposition inconnue ou aide absente → table américaine, et la réponse
   d'`ios_type` le dit.

## Alternatives écartées

- **Lire `.GlobalPreferences.plist` dans le dossier de l'appareil** — plus rapide (≈ 0,3 s gagnée),
  mais l'appareil écrit ses réglages en différé (`cfprefsd`) : valeur périmée possible, et un format
  binaire à lire.
- **Tables figées dans le code** (AZERTY, QWERTZ…) — à tenir à la main, partielles ; les tables de
  macOS couvrent toutes les dispositions d'iOS.
- **AXe ≥ 2.1** — GPL-3.0 (ADR-0087).
- **Changer la disposition de l'appareil en US avant de taper** — modifierait un réglage de
  l'utilisateur et demande un redémarrage de l'appareil.

## Conséquences

- ≈ 0,3 s de plus par saisie touche par touche (deux `simctl spawn` en parallèle) ; le collage, mode
  par défaut, n'est pas touché.
- Sans aide native (Linux, Windows : pas de simulateur ; Mac sans chaîne Swift), seule la table
  américaine sert, et l'agent le sait.
- Le choix de disposition par défaut d'un mode (`hw=Automatic`) est une table relevée dans iOS 27.2 :
  à revoir si une version d'iOS en change ; un mode absent de la table → US, dit à l'agent.
