# ADR-0079 — Outils Office téléchargés par Bobine, figés et vérifiés, pour l'espace Discussion

- **Statut** : proposé
- **Date** : 2026-11-28
- **Fiche** : 296 (skills Office)
- **Précise** : ADR-0048 (espace Discussion), ADR-0011 (générique d'abord)

## Contexte

Les skills `docx` et `xlsx` publiés par Anthropic sous licence Apache 2.0 ne servent vraiment
qu'avec leurs bibliothèques (Python : openpyxl, lxml, defusedxml, pandas… ; Node pour créer un
Word). L'essai réel du 2026-11-28 (OpenCode 2.3.0, modèle gratuit) l'a montré : sans elles, un
tableau Word invalide ; avec elles (254 Mo dans un dossier isolé), des Word et un classeur à
formules corrects. Le Python de macOS (3.9) est trop ancien pour les scripts des skills. Le public
de l'espace Discussion (fiche 224) n'installera pas Python lui-même. Jusqu'ici Bobine n'a jamais
téléchargé ni installé de programme tiers (l'avis de nouvelle version ouvre une page, ADR-0066).

## Décision

1. **Sur geste de l'utilisateur seulement** (« Installer », « Mettre à jour »), Bobine télécharge
   un Python autonome (`astral-sh/python-build-standalone`, GitHub) et des roues de PyPI, aux
   **adresses, versions et SHA-256 écrites dans un manifeste de l'app**, par `net.fetch` (proxy et
   certificats du système). Toute empreinte différente arrête tout ; rien n'est gardé.
2. Installation **hors ligne** (`pip --no-index --require-hashes`) dans `<données>/outils/office/`,
   avec les droits de l'utilisateur ; `pip` retiré à la fin, dossier en lecture seule. Rien n'est
   ajouté au `PATH` de l'utilisateur ni hors de ce dossier.
3. Les skills sont **livrés avec l'app** (commit figé, licence dans les avis de la fiche 217) et
   **posés par Bobine dans le dossier de chaque discussion** (`.agents/skills/`, lu par Bob et
   OpenCode), remis à chaque session. Rien n'est écrit dans `~/.agents`, `~/.claude`, `~/.bob`.
4. Seul l'agent d'une Discussion reçoit le chemin des outils (consigne, et `PATH` de son processus
   si le relevé R5 le permet). La consigne « n'installe rien » reste.
5. **Mise à jour** seulement avec une nouvelle version de Bobine (nouveau manifeste) ; pas de
   serveur interrogé. **Désinstallation** = suppression du dossier.
6. LibreOffice et Node ne sont jamais installés : détectés s'ils sont là.

## Alternatives écartées

- **Seulement vérifier et signaler** ce qui manque : le public visé n'ira pas au bout.
- **Exiger un Python sur la machine** : la plupart n'en ont pas de récent ; versions disparates.
- **Livrer Python et les bibliothèques dans l'app** : ≈ 250 Mo de plus pour tous, y compris ceux
  qui ne s'en servent pas ; avis de licence de dizaines de paquets dans chaque version.
- **Passer par `uv`** : un programme de plus avec son propre réseau (proxy, certificats) ; à
  revoir si l'installation par `pip` hors ligne pose problème.
- **Skills dans `~/.agents/skills`** : Bobine écrirait dans le dossier personnel et changerait le
  comportement d'autres outils de l'utilisateur.
- **Electron comme Node** : il faudrait rouvrir le verrou `runAsNode` de l'app packagée.

## Conséquences

- Bobine devient responsable des versions figées : correctifs de sécurité de Python et des
  bibliothèques à reprendre dans le manifeste, relu à chaque version mineure (comme le plancher
  d'Electron, ADR-0074), annoncés dans les nouveautés.
- Dépendance à GitHub et PyPI au moment de l'installation seulement ; hors ligne, échec propre.
- Bobine ne borne pas ce qu'un agent fait sans demander (ADR-0048) : il peut lire les outils et
  modifier les skills posés (remis à la session suivante).
- Un Python non notarisé exécuté sur le Mac de l'utilisateur : comportement de Gatekeeper à
  relever (fiche 296, R11) avant d'accepter cet ADR. Aucune notarisation n'est proposée.
- Linux et Windows : rien tant que ce n'est pas relevé (préversion).
