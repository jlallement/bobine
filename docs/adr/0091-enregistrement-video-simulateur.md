# ADR-0091 — Enregistrement vidéo du simulateur iOS par l'aide native

- **Statut** : accepté (2026-12-09) — point « AXe refuse » caduc, ADR-0093
- **Date** : 2026-12-09
- **Précise** : ADR-0087 (bac à sable de l'aide native)

## Contexte

Jérôme a accordé pour la 1.5 un enregistrement vidéo du simulateur (fiche 342) : un bouton dans
le panneau, un outil pour l'agent. Le moteur natif (ADR-0087, 0089) lit déjà l'image de l'écran
dans la mémoire du simulateur, image par image présentée. L'aide tourne sous `sandbox-exec` : pas
de réseau, aucun service Mach hors de CoreSimulator, écriture dans son seul dossier temporaire.

## Décision

1. **L'aide encode** : `AVAssetWriter`, H.264 dans un MP4 **fragmenté** (un fragment par
   seconde), pleine résolution arrondie au pair, cadence fixe de 30 images/s (l'écran copié s'il
   a changé, sinon l'image précédente répétée : un MP4 fragmenté refuse des durées d'image
   inégales, AVFoundation -11800 / -16341, mesuré le 2026-12-09),
   0,08 bit par pixel et par image à 30 images/s, plafonné à 10 Mbit/s. Pas d'encodage dans le
   main : il faudrait y faire passer les images brutes (≈ 90 Mo/s) ou ré-encoder des JPEG.
2. **L'aide écrit le fichier à sa place finale** (`~/Movies/Bobine/`), jamais dans un dossier
   temporaire d'où il faudrait le déplacer : un fichier interrompu reste où on le cherche.
3. **Bac à sable élargi au strict nécessaire**, mesuré : écriture dans le dossier des vidéos
   (paramètre `REC`), `mach-lookup` de `com.apple.coremedia.videoencoder` et
   `com.apple.trustd.agent` (sans l'un ou l'autre, l'encodeur est introuvable). Le réseau reste
   refusé ; aucun autre service.
4. **Fin propre** à la limite de durée (5 min), à l'arrêt demandé, à la fermeture de stdin, à
   SIGTERM et à l'arrêt du simulateur ; un plantage laisse un fichier lisible jusqu'au dernier
   fragment, que le main vérifie (structure MP4) avant de le dire gardé.
5. **AXe n'enregistre pas** : refus qui propose le moteur natif ; pas de repli `simctl io
   recordVideo` pour l'instant.
6. **Outil de l'agent démarrer / arrêter** (`ios_record`), borné par `max_seconds` ; un seul
   enregistrement par appareil, partagé avec le bouton du panneau.

## Conséquences

- Protocole de l'aide : version 3 (`recordStart`, `recordStop`, message `recordEnded`) ; une aide
  plus ancienne est « trop ancienne » (vérifié à la publication).
- L'aide peut parler au service d'encodage de macOS et à `trustd` : deux services système d'Apple,
  sans réseau pour l'aide elle-même. Cet élargissement vaut **toujours**, que l'utilisateur
  enregistre ou non : le profil est fixé au lancement de l'aide, et la relancer sous un autre
  profil au premier ⏺ coûterait le flux et l'état du toucher. Accepté : deux noms de services, ni
  fichier ni réseau en plus. Le seul dossier en écriture ajouté (`REC`) est `~/Movies/Bobine` ;
  `BOBINE_RECORDINGS_DIR` ne le remplace que hors app installée, et jamais par `/` ni un dossier de
  premier niveau.
- Pas de vidéo sans Xcode 27 (moteur natif indisponible) : suite possible par `simctl`.

## Alternatives écartées

- Encodage dans le main (images brutes par tube, ou JPEG ré-encodés) : coût, qualité.
- `simctl io recordVideo` pour tout : second processus par enregistrement, sans lien avec l'image
  déjà lue par l'aide ; gardé comme repli possible pour AXe.
- Écriture dans le dossier temporaire puis déplacement : fichier perdu si l'app ou l'aide tombe.
- Enregistrement autour d'actions (comme `ios_filmstrip`) : borné à un appel d'outil.
