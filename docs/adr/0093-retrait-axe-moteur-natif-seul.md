# ADR-0093 — Retrait d'AXe : le moteur natif, seul moteur du simulateur iOS

- **Statut** : accepté (décision de Jérôme, 2026-12-09)
- **Date** : 2026-12-09
- **Remplace** : l'ADR-0089 (« Automatique » et repli sur AXe) ; les parties AXe de l'ADR-0087
  (AXe moteur par défaut ou de repli, réglage pour revenir à AXe) et de l'ADR-0090 (point 6, repli
  de la lecture de l'écran sur AXe). Remplace aussi les ADR-0009 (AXe pour le simulateur) et
  ADR-0010 (archive d'AXe versionnée), dont l'objet disparaît.

## Contexte

AXe 2.0.4 (MIT, livré avec l'app, ADR-0009 et ADR-0010) pilotait le simulateur iOS. Le moteur natif
(aide Swift persistante, ADR-0087) l'a remplacé par défaut avec Xcode 27 (ADR-0089), puis a pris la
lecture de l'écran (ADR-0090), la vidéo (ADR-0091), la rotation et l'iPhone Duo (ADR-0092). AXe ne
servait plus que de repli sans Xcode 27, ou quand l'aide ne démarrait pas. Ce repli coûte : un
binaire tiers signé et livré, un téléchargement en développement, un avis de licence, un réglage à
trois choix, des refus « AXe ne sait pas » dans chaque fonction récente, et deux moteurs à essayer
avant chaque version. AXe ≥ 2.1 est sous GPL et ne peut pas être mis à jour : la version livrée ne
suivra plus Xcode.

## Décision

1. **Un seul moteur, le natif.** AXe est retiré du code, des outils, de la livraison et des avis
   de licence. Le réglage « Moteur du simulateur iOS » disparaît.
2. **Pas de repli.** Sans Xcode 27, sans aide (build sans elle), ou si l'aide ne démarre pas, le
   panneau le dit dans la langue de l'interface, l'agent reçoit l'erreur en anglais, et les deux
   disent quoi faire (installer Xcode 27 et l'ouvrir une fois, relancer Bobine, la réinstaller). Les
   captures, l'ouverture d'une adresse et le lancement d'une app (`simctl`) restent possibles.
3. **Disponibilité relue.** Un moteur indisponible au démarrage de Bobine sert dès que Xcode 27 est
   installé et ouvert une fois, ou que l'aide apparaît, sans relancer l'app (relecture au plus
   toutes les 10 s).
4. **Migration.** Une valeur `simulatorDriver` déjà enregistrée (`auto`, `axe`, `native`) est
   ignorée, puis effacée de `settings.json` à la prochaine écriture. Aucun message : il n'y a plus
   rien à choisir.

## Alternatives écartées

- **Garder AXe en repli sans réglage** — garde tout le coût (binaire, licence, deux moteurs à
  essayer) pour des Mac sans Xcode 27, que la 1.5 ne cible plus ; et AXe 2.0.4 ne suivra pas Xcode.
- **Garder le réglage avec le seul choix « Natif »** — un menu sans choix n'apprend rien.
- **Réécrire `settings.json` au démarrage** — une écriture de plus pour rien : la valeur est
  ignorée, et disparaît avec la prochaine écriture ordinaire.

## Conséquences

- Le simulateur iOS demande Xcode 27. Sans lui, Bobine reste utilisable (autres panneaux, et
  `simctl` pour le simulateur), avec un message clair.
- Plus de binaire tiers dans le simulateur : moins de signature, de quarantaine et de licence.
- `pnpm simulator-smoke` n'a plus qu'une passe, native, à lancer à chaque mise à jour d'Xcode.
- Une panne de l'aide n'a plus de secours : elle se voit, se dit, et se corrige dans l'aide.
