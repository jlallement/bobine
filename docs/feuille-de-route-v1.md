# Bobine — feuille de route vers la V1 (6 novembre 2026)

But fixé par l'utilisateur le 2026-11-06 : **une jolie V1 qu'on peut distribuer à d'autres**,
« sans 1000 bugs ». Trois axes, dans cet ordre de priorité quand ils se disputent le temps :
1. **Robustesse et compatibilité** : rien de perdu, rien de bloqué, des erreurs compréhensibles,
   sur les Mac et avec les versions d'outils que les gens ont vraiment.
2. **Beauté et finition** : chaque écran au niveau d'une app Mac soignée.
3. **Fonctions** : peu de nouvelles, bien finies.

## Étapes

| Version | Contenu | Fiches |
|---|---|---|
| **0.9.1** — finitions | Audit de l'interface : défauts classés du plus visible au moins visible, idées « pour faire plaisir » choisies par l'utilisateur ; défauts mineurs de la recette 0.9 (D7 à D11) | 185, 183 |
| **0.10** — prise en main | Aide intégrée (guide fr/en, recherche, liens « ? ») ; premier lancement soigné ; mémoire commune aux agents | 186, 188, 182 |
| **0.11** — solidité | GitLab auto-hébergé : ouvrir une MR (fiche 189) ; lots tirés de l'audit de robustesse : écritures sûres du profil, reprise après plantage, compatibilité, performances des longues sessions, essais d'endurance | 189, 187 (puis ses lots) |
| **1.0.0-beta.1** — bêta publique (10 novembre 2026) | Dépôt public, Release préversion ; ouvre le point 16 de la barre V1 (bêta de deux semaines, au moins cinq utilisateurs) | 220 |
| **1.0** | Barre de qualité de la V1 atteinte (définie par la fiche 187), recette complète par un rôle QA, second passage de l'audit d'interface | — |
| **1.0.x** — ligne close | Publiée depuis `main` : 1.0.0 puis 1.0.1, la dernière de cette ligne (close, ADR-0080) | — |
| **1.1** — versions candidates | Onglet Fichiers, montées de version ; préversions publiées depuis la branche `1.1` (ADR-0068), gardée en archive. Jamais sortie en finale : son contenu est dans la 1.2 ; ligne close (ADR-0080) | 271, 273 |
| **1.2.x** — ligne close | 1.2.0 publiée le 2026-11-28 : Tour de table (`/roundtable`) et tout ce qu'apportait la 1.1 ; préversions puis finale depuis la branche `1.2` (ADR-0073, branche gardée en archive), puis sur `main` jusqu'à la 1.3.0 (ADR-0080) ; ligne close à la 1.3.0 | 285 |
| **1.3.x** — ligne close | 1.3.0 publiée le 2026-12-01, contenu de la 1.3.0-rc.3 : navigateur à la taille d'un appareil, Figma en un clic avec OpenCode, skills Office dans une Discussion, astuce du jour, fichiers, fusions et commandes plus sûrs, détails visuels ; préversions depuis la branche `1.3`, fusionnée dans `main` pour la finale, puis sur `main` jusqu'à la 1.4.0 (ADR-0080) ; ligne close à la 1.4.0 | 293, 295, 296 |
| **1.4.x** — ligne close | 1.4.0 publiée le 2026-12-06, contenu de la 1.4.0-rc.3 : vue Modifications refaite, git simplifié (voir, committer, worktrees des tâches filles, « Demander à l'agent de fusionner »), message de commit rédigé au clic, simulateur ou émulateur démarré depuis le panneau, couleurs lisibles en protanopie, reprise au lancement, règles « refusé partout » sans enveloppe, Electron 45.6.1 ; préversions depuis la branche `1.4`, fusionnée dans `main` pour la finale, puis sur `main` jusqu'à la 1.5.0 (ADR-0080) ; ligne close à la 1.5.0 | 312, 313, 318, 319, 320, 324, 327, 328, 329 |
| **1.5.x** — ligne stable | 1.5.0 publiée le 2026-12-10, marquée « Latest » sur la page des versions, contenu de la 1.5.0-rc.1 : simulateur iOS bien plus rapide avec le moteur natif de Bobine (AXe retiré, Xcode 27), vidéo, rotation et iPhone Duo, gestes visibles, saisie selon la disposition du clavier, longues réponses plus fluides, Diagnostic lisible sans les couleurs, sorties d'outils bornées ; préversions depuis la branche `1.5`, fusionnée dans `main` pour la finale ; les correctifs 1.5.x partent de `main` (ADR-0080) | 333–347 |
| **1.6** — en préparation | Préversions depuis une branche `1.6`, ouverte depuis `main` ; contenu à arrêter | — |

État au 2026-12-10, à la publication de la 1.5.0 (lignes d'après la page des versions de GitHub ;
aucune date annoncée).

Branches (ADR-0080) : `main` porte la dernière version stable ; une branche par version en
préparation, qui reçoit `main` ; la finale d'une ligne se fusionne dans `main`, qui porte
toujours la dernière stable.

Chaque version passe par le même chemin que la 0.9 :
1. relecture de chaque fiche par la session mère (tech lead) ;
2. recette QA distincte, avec un vrai agent borné (OpenCode ; IBM Bob seulement sur décision de
   l'utilisateur) ;
3. corrections ;
4. suite complète ;
5. publication et recette du DMG.

## Décidé

- Aide : une seule source Markdown, embarquée et lisible sur GitHub (fiche 186). Présentation
  (fenêtre à part comme les Réglages, préférée par l'utilisateur, ou autre) proposée par l'audit
  d'interface.
- Premier lancement soigné retenu pour la V1 (fiche 188).

## Proposé, non retenu pour l'instant (2026-11-06)

- **Remonter le temps** : instantané git à chaque tour, revenir avant un tour. ADR-0029 est
  réservé.
- **Signature Apple, notarisation et « nouvelle version disponible »** : non choisis comme
  fonctions. L'audit de robustesse (fiche 187) dira s'ils font partie de la barre de qualité
  d'une V1 distribuée, et l'utilisateur tranchera.
  Depuis : l'avis de nouvelle version est fait (fiche 274, ADR-0066) ; il ne télécharge ni
  n'installe rien.
- **L'arène** : même consigne à deux agents, fusion du gagnant.
- Le reste de la réserve de la feuille de route du 28 octobre.
