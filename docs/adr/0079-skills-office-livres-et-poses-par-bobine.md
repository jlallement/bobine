# ADR-0079 — Skills Office tiers livrés avec l'app et posés dans chaque discussion ; outils vérifiés, jamais installés

- **Statut** : accepté (2026-11-29 : réponse de Jérôme « Oui, accepté »)
- **Date** : 2026-11-28
- **Fiche** : 296 (skills Office)
- **Précise** : ADR-0048 (espace Discussion), ADR-0011 (générique d'abord)

## Contexte

Les skills `docx`, `xlsx`, `pptx` et `pdf` publiés par Anthropic sous licence Apache 2.0 disent à
un agent comment lire et produire des documents Office propres. L'essai réel du 2026-11-28
(OpenCode 2.3.0, modèle gratuit) montre qu'ils ne servent vraiment qu'avec leurs bibliothèques
(Python, et Node pour créer un Word ou une présentation). Deux choses sont nouvelles pour Bobine :
**livrer du contenu tiers qui oriente l'agent**, et **écrire de son propre chef dans le dossier
d'une conversation** des fichiers que l'utilisateur n'a pas joints. Jérôme a écarté le 2026-11-28
que Bobine télécharge ou installe des programmes (« Bobine vérifie, tu installes »).

## Décision

1. Les quatre skills sont **livrés avec l'app**, au commit figé `e4bb5d9…` du dépôt
   `anthropics/skills`, avec leurs `LICENSE.txt`, et listés dans les avis de licence (fiche 217).
   Une montée de commit est relue comme une montée de dépendance.
2. Quand l'utilisateur les **active** (Réglages › Conversations), Bobine les **recopie dans le
   dossier de chaque discussion**, `.agents/skills/` (emplacement documenté pour Bob et OpenCode),
   au démarrage de chaque session ; un fichier changé est remis ; désactivés, ils sont retirés à
   la session suivante. Jamais dans l'espace Code, jamais dans `~/.agents`, `~/.claude`, `~/.bob`
   ni `~/.config/opencode`.
3. **Bobine n'installe ni ne télécharge aucun outil.** Elle vérifie, sans importer les paquets,
   un environnement Python dédié et des modules Node dans un dossier fixe de ses données
   (`office-tools`), et, s'il en manque, affiche **une commande constante** (aucune valeur de
   l'utilisateur) que l'utilisateur colle lui-même dans un terminal. Elle ne supprime jamais ce
   dossier.
4. L'agent de la Discussion reçoit le chemin des outils trouvés dans sa consigne (et dans le
   `PATH` de son processus si le relevé R5 le permet). La consigne « n'installe rien » reste.

## Alternatives écartées

- **Bobine télécharge et installe les outils** (Python autonome et roues figées, empreintes
  vérifiées) : écartée pour l'instant par Jérôme ; Bobine deviendrait responsable de versions
  tierces et de leurs correctifs.
- **Skills dans `~/.agents/skills`** : Bobine écrirait dans le dossier personnel et changerait le
  comportement d'autres outils de l'utilisateur, y compris hors de Bobine.
- **Dossier de skills passé par une variable d'environnement de l'agent** : propre à un agent
  (OpenCode : `XDG_CONFIG_HOME` déplacerait toute sa configuration ; Bob : rien de documenté).
- **Skills téléchargés au premier usage** : une source réseau de plus à vérifier, pour gagner
  ≈ 3,8 Mo.
- **Electron comme Node** : il faudrait rouvrir le verrou `runAsNode` de l'app packagée.

## Conséquences

- Bobine redistribue des fichiers Apache 2.0 : texte de licence livré ; statut des schémas XSD
  inclus à relire (fiche 296, R12) avant d'accepter cet ADR.
- ≈ 3,8 Mo recopiés par discussion active, effacés avec elle.
- L'agent peut modifier les skills posés (écritures accordées dans le dossier) : remis à chaque
  session. Bobine ne borne pas ce qu'un agent fait sans demander (ADR-0048).
- La qualité dépend d'outils que Bobine ne contrôle pas (versions non figées, choisies par `pip`
  pour le Python de l'utilisateur) : Bobine vérifie leur présence, pas leur comportement.
- Un utilisateur non technique peut ne pas aller au bout de la commande : risque accepté.
- Linux et Windows : rien tant que ce n'est pas relevé (préversion).

## Note du 2026-11-29

Conséquence « statut des schémas XSD à relire » (R12) tranchée par Jérôme : les schémas sont
livrés avec les skills `docx`, `pptx` et `xlsx`, sans en changer la décision. Ceux d'Ecma
(ECMA-376 5e édition, Parties 2 et 4) intacts octet pour octet, sous la Copyright License and
Disclaimer d'Ecma ; ceux de Microsoft et `xml.xsd` (W3C) repris du commit des skills ; huit points
d'entrée écrits pour Bobine. Détail, empreintes et essais : fiche 296 ; avis :
`THIRD-PARTY-NOTICES.md`.
