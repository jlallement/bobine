# ADR-0088 — Saisie touche par touche selon la disposition du clavier du simulateur

- **Statut** : accepté (2026-12-09)
- **Date** : 2026-12-08

## Contexte

`ios_type` avec `keystrokes: true` envoyait des usages HID d'un clavier américain (AXe 2.0.4 et
moteur natif). iOS lit ces touches selon la disposition **matérielle** de l'appareil : un simulateur
neuf sur un Mac français est en AZERTY (« a » arrive « q »). AXe ≥ 2.1 traite ce cas mais est sous
GPL-3.0 : ni code ni binaire (ADR-0087). Fiche 338.

Relevé sur iOS 27.2 (fiche 338) : tant que la liste des claviers n'a jamais été réglée
(`AppleKeyboardsExpanded` ≠ 1, cas d'un appareil neuf), la disposition est celle de la première
langue (`AppleLanguages`) ; sinon celle du mode de saisie en cours (`KeyboardLastUsed` du domaine
`com.apple.keyboard.preferences`, écrit par iOS à chaque changement de clavier, même sans
redémarrage ; celui de `com.apple.Preferences` est ignoré), à défaut du premier
d'`AppleKeyboards`, avec son `hw=` explicite ou la disposition par défaut du mode. Les noms de
disposition d'iOS sont ceux de macOS.

## Décision

1. **Lire la disposition sur l'appareil à chaque saisie touche par touche** : `xcrun simctl
   bootstatus <udid>` (appareil prêt, `cfprefsd` compris), puis un instantané de chacun des deux
   domaines, `simctl spawn <udid> defaults export -g -` et `… export
   com.apple.keyboard.preferences -` (commandes publiques, lecture seule, valeurs vues par
   `cfprefsd` de l'appareil, donc à jour ; une clé absente est absente du plist, une lecture en
   échec est une erreur, jamais confondues).
   Aucune lecture directe des fichiers du dossier de l'appareil, aucune écriture.
2. **Table « caractère → frappes » calculée par l'aide native** (`bobine-sim-helper --keymap
   <identifiant>`, ADR-0087), avec les seules API publiques de macOS (`TISCreateInputSourceList`,
   `kTISPropertyUnicodeKeyLayoutData`, `UCKeyTranslate`), sous le même bac à sable ; gardée en
   mémoire par disposition. Elle sert **aux deux moteurs** : la traduction se fait dans le main, les
   moteurs reçoivent des frappes (`typeStrokes`, ajouté au contrat `SimulatorDriver`).
3. **AXe 2.0.4** tape ces frappes par `key-sequence` (suites sans modificateur) et `key-combo`
   (Maj / Option), commandes MIT déjà livrées.
4. **Rien de silencieux, rien de deviné** : la saisie est **refusée**, avec un message qui propose
   le collage, quand les réglages sont illisibles (cause journalisée), quand la disposition est
   indéterminable (liste de claviers à **plusieurs dispositions matérielles** : après une bascule
   à chaud, iOS note le nouveau mode partout mais l'essai réel l'a vu taper avec l'ancienne ;
   liste ou mode notés sans liste réglée et d'une autre disposition que la langue ; mode en cours hors de la liste, ou contredit par `KeyboardsCurrentAndNext` ou
   `KeyboardLastChosen` ; émojis ou dictée en cours avec plusieurs claviers matériels ; mode à
   plusieurs dispositions possibles ; langue inconnue), quand la disposition n'a pas de table (aide absente ou en échec ; seule la
   disposition américaine a une table intégrée) et pour un caractère que la disposition ne sait pas
   taper (nommé). Le plan est calculé avant tout geste : un refus ne touche pas l'appareil.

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

- ≈ 0,5 s de plus par saisie touche par touche (`bootstatus` ≈ 0,1 s, puis deux `simctl spawn` en
  parallèle) ; le collage, mode par défaut, n'est pas touché.
- Sans aide native (Mac sans chaîne Swift), seule la disposition américaine se tape touche par
  touche ; les autres sont refusées, l'agent colle.
- Le choix de disposition par défaut d'un mode (`hw=Automatic`) est une table relevée dans
  iOS 27.2 : à revoir si une version d'iOS en change. Région inconnue (`fr_LU`) : disposition de la langue ;
  mode absent de la table et sans langue connue : refus.
