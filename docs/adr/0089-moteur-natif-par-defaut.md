# ADR-0089 — Moteur natif du simulateur iOS par défaut (« Automatique »)

- **Statut** : remplacé par ADR-0093 (AXe retiré, 2026-12-09) ; avant : proposé
- **Date** : 2026-12-08
- **Remplace** : la partie « bêta derrière le réglage, AXe reste le moteur par défaut » de l'ADR-0087
  (point 2 de sa décision, sans sa délégation de la lecture de l'écran à AXe), et son alternative
  écartée « repli automatique sur AXe ». Le reste de l'ADR-0087 est inchangé.

## Contexte

L'ADR-0087 a mis le moteur natif du simulateur iOS en bêta, choisi à la main, avec AXe par défaut,
et a écarté le repli automatique sur AXe tant que le moteur était en bêta (il aurait caché ses
pannes). Après son essai de la 1.5.0-beta.2, le propriétaire a demandé, le 2026-12-08, que le natif
devienne le moteur par défaut quand Xcode 27 est là : l'écart de réactivité avec AXe est très net.
Mesures de la fiche 337 : toucher en 0,8 s contre ≈ 1,6 s, flux de 28 images/s contre 12.

## Décision

1. **Un choix « Automatique », nouveau défaut** du réglage « Moteur du simulateur iOS » : le natif
   s'il est disponible (aide livrée ou construite, CoreSimulator d'Xcode 27), sinon AXe, sans erreur
   ni message d'alerte. « AXe » et « Natif » restent choisissables à la main. Le libellé dit le moteur
   qu'« Automatique » emploie : « Automatique (natif) » ou « Automatique (AXe) ».
2. **Migration : aucune réécriture.** Les réglages n'enregistrent que ce que l'utilisateur a changé.
   Un `simulatorDriver` présent dans `settings.json` est donc un choix explicite et reste tel quel :
   `axe` garde AXe, `native` garde le natif. Un réglage absent prend le nouveau défaut, `auto`.
3. **Repli d'« Automatique », une fois** : si le natif disponible ne démarre pas, AXe prend le relais
   pour le reste de la session, avec une ligne au journal (`main.log`, niveau avertissement) et une
   phrase sous le réglage. Les cas couverts : vérification ratée, aide qui refuse ou ne se présente
   pas, aide tombée trois fois en une minute. Le natif n'est plus réessayé avant un changement du
   réglage à la main ou le prochain lancement de Bobine : pas de relance en boucle. Rien n'a atteint
   l'appareil (erreur `DriverStartError` du contrat), donc le geste en cours est refait une fois par
   AXe et le flux du panneau reprend avec lui. Une erreur après envoi n'est pas un échec de
   démarrage : ni repli, ni geste refait. Un geste fait de plusieurs requêtes (la saisie, par
   morceaux de 200 caractères) ne peut être refait que si son **premier** envoi n'a pas démarré ;
   après, une partie est passée : erreur ordinaire, jamais rejouée.
   **Portée : toute l'app.** Le moteur est un seul, partagé par toutes les conversations (comme le
   réglage) : le repli décidé pour une conversation vaut pour toutes. Les gestes natifs déjà en
   cours dans d'autres conversations au moment de la bascule échouent avec leur erreur, sans être
   rejoués (on ne sait pas s'ils ont atteint l'appareil) ; leur geste suivant va à AXe. Les
   Réglages ouverts l'apprennent par un événement (`simulator:driversChanged`).
4. **Un moteur choisi à la main n'est jamais remplacé en silence** : un natif choisi qui ne démarre
   pas dit son erreur à l'onglet et à l'agent, comme avant. Seul un natif indisponible retombe sur
   AXe, comme le fait déjà le registre (fiche 336).
5. **Plus de mention « bêta »** pour le moteur natif : réglage, onglet Simulateur, messages.
6. **Essais isolés** : `BOBINE_SIM_HELPER` vide veut dire « aucune aide » (comme `BOBINE_AXE`),
   pour que les essais de bout en bout restent sur AXe en « Automatique » même sur un Mac où
   `pnpm build` a construit l'aide. Dans l'app installée, la variable est toujours ignorée, sans
   exception : l'environnement ne désigne jamais le programme lancé par l'app d'un utilisateur, qui
   tournerait sinon hors du bac à sable de l'aide livrée.

## Alternatives écartées

- **Basculer tout le monde sur le natif, en réécrivant `axe` en `auto`** : surprendrait qui avait
  choisi AXe exprès. La valeur enregistrée ne dit pas pourquoi elle a été choisie, mais elle n'a pu
  l'être qu'à la main.
- **« Natif » comme défaut, sans « Automatique »** : sans Xcode 27, le réglage afficherait un moteur
  qui ne sert pas. « Automatique » dit ce qui sert vraiment.
- **Repli à chaque échec, avec nouvel essai du natif plus tard** : risque d'osciller entre deux
  moteurs (flux coupé, gestes refaits) et de remplir le journal. Une seule bascule, visible, se
  comprend mieux.
- **Repli aussi pour un natif choisi à la main** : cacherait une panne que l'utilisateur doit voir
  pour choisir AXe en connaissance de cause.

## Conséquences

- Sur un Mac avec Xcode 27, une installation neuve ou mise à jour sans choix explicite passe au natif
  au premier usage du simulateur. Les pannes du natif deviennent visibles par la ligne de journal et
  la phrase du réglage, plus par des erreurs.
- L'entretien face à Xcode (ADR-0087, conséquences) pèse davantage : `pnpm simulator-smoke` passe
  « moteur natif » à chaque mise à jour d'Xcode, avant toute publication.
- Contrat `SimulatorDriver` : `DriverStartError` (rien d'envoyé à l'appareil) et la cause transmise
  à la fin d'un flux (`VideoSink.end(reason, cause)`) ; le canal `simulator:drivers` rend les moteurs
  et celui qu'« Automatique » emploie.
