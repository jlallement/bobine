# Agents

Bobine pilote **IBM Bob** et **OpenCode**, et tout agent qui parle le protocole ACP. L'essentiel
marche de la même façon avec tous ; certaines fonctions dépendent de ce que l'agent propose.

Ici, vous pouvez :

- [comparer IBM Bob et OpenCode](#comparer) ;
- lire la [page d'un agent](#page-agent) dans les réglages ;
- [donner une clé d'API à IBM Bob](#cle-bob) ;
- [déclarer un fournisseur de modèles pour OpenCode](#fournisseurs) ;
- [connecter Figma à OpenCode](#figma) ;
- [ajouter un autre agent ACP](#autre-agent) ;
- [régler le réseau d'entreprise](#reseau).

<a id="comparer"></a>

## IBM Bob et OpenCode : ce qui change

| | IBM Bob | OpenCode |
|---|---|---|
| Connexion | SSO ou clé d'API, dans Bobine | `opencode auth login`, dans un terminal |
| Avant de commencer | dossier à approuver, licence à accepter | rien |
| Modes | Agent, Plan, Ask | `build`, `plan` (réglage « Session Mode ») |
| Choix du modèle | non | oui, et « Effort » selon le modèle |
| Autorisations | avant d'écrire et de lancer une commande | aucune par défaut |
| Coût | en Bobcoins, quota du mois affiché | en dollars (0 avec un modèle gratuit), avec les jetons |
| Remplissage du contexte | non communiqué | affiché |
| [Plusieurs dossiers](plusieurs-dossiers.md) | pas encore | oui (2.0.31 et plus) |
| Modèle d'un travail délégué | l'agent choisit | à choisir, ou suggéré par l'agent |
| Fichiers exclus | `.gitignore`, `.bobignore` et `.env` : non proposés avec `@` | aucun |
| Fichiers de consignes | `AGENTS.md`, `.bob/rules/` | `AGENTS.md` (jusqu'au dossier personnel) |
| Serveurs MCP | `.bob/mcp.json`, `~/.bob/settings/mcp.json` | `opencode.json` |
| Commandes « / » et skills | `.bob/commands`, `.bob/skills` | `.opencode/commands`, `.opencode/skills`, `.claude/skills`… |

<a id="autorisations"></a>

**OpenCode et les autorisations.** Par défaut, OpenCode ne demande rien : les commandes de son
terminal et ses écritures partent sans carte, même hors du dossier. C'est le réglage d'OpenCode,
pas celui de Bobine, qui n'y touche pas. Pour qu'il demande, ajoutez vous-même `permission` à
`opencode.json`, à la racine du projet (ou dans `~/.config/opencode/opencode.json` pour tous vos
projets) :

```json
{ "permission": { "bash": "ask", "edit": "ask", "external_directory": "ask" } }
```

`bash` concerne les commandes, `edit` les écritures, `external_directory` ce qui touche un autre
dossier. Bobine montre alors une carte pour chaque demande d'OpenCode.

**Les règles « refusé partout » sont celles d'IBM Bob** (voir
[Conversations](conversations.md#regles-bob)). OpenCode n'en a pas : avec lui, rien n'est refusé
d'office, ni dans son terminal ni dans les outils de Bobine.

**Le quota d'IBM Bob** s'affiche sous son nom, en bas de la barre latérale : part consommée du
mois (orange à 80 %, rouge à 95 %). Un clic donne le détail et **Actualiser**. Les chiffres viennent
du serveur de Bob, toutes machines confondues.

<a id="page-agent"></a>

## La page d'un agent

Réglages › Agents, puis cliquez sur un agent :

- son état, sa version, sa commande, et **Relancer** (redémarre l'agent de la conversation en
  cours) ;
- **Connexion** : ses clés d'API, quand il en a ;
- **Fournisseurs de modèles** (OpenCode) ;
- **Ce qu'il annonce** : ce que l'agent dit savoir faire (reprendre une conversation, images,
  fichiers joints, outils de l'app, autres dossiers…), relevé à son dernier démarrage ;
- **Propre à …** : ce que Bobine fait en plus avec lui, dont les **Versions vérifiées**.

Quand un agent annonce une version que Bobine n'a pas vérifiée, Réglages › Diagnostic le dit : ses
fonctions propres peuvent ne pas marcher.

<a id="cle-bob"></a>

## Donner une clé d'API à IBM Bob

À la place de la connexion SSO : Réglages › Agents › IBM Bob › **Connexion** › **Clé d'API Bob
Shell** › **Définir**. Il faut une clé personnelle.
<!-- si: finder -->
Elle est chiffrée dans le trousseau macOS.
<!-- si: !finder !explorer
Elle est chiffrée par le trousseau de la session (GNOME Keyring, KWallet) ; sans trousseau, elle
est gardée en clair dans un fichier que vous seul pouvez lire, et Réglages › Agents le dit.
-->
<!-- si: explorer
Elle est chiffrée par Windows (DPAPI).
-->
Vous pouvez aussi la saisir sur la carte « Connexion requise » (**Utiliser une clé d'API**).

<a id="fournisseurs"></a>

## Déclarer un fournisseur de modèles pour OpenCode

Pour utiliser un point d'accès compatible OpenAI (les modèles internes de votre entreprise) :

1. Réglages › Agents › OpenCode › **Fournisseurs de modèles** › **Ajouter un fournisseur**.
2. Donnez son identifiant, son nom, son adresse de base, ses modèles et sa clé.
3. **Tester** dit s'il répond, combien de modèles il liste, ou pourquoi pas (connexion refusée,
   proxy, certificat, clé refusée).

**Seulement ces fournisseurs** cache les autres.
<!-- si: finder -->
La clé est chiffrée dans le trousseau macOS, jamais écrite dans `opencode.json`.
<!-- si: !finder !explorer
La clé est chiffrée par le trousseau de la session (en clair, droits 600, s'il n'y en a pas),
jamais écrite dans `opencode.json`.
-->
<!-- si: explorer
La clé est chiffrée par Windows (DPAPI), jamais écrite dans `opencode.json`.
-->

<a id="figma"></a>

## Connecter Figma à OpenCode

Réglages › Serveurs MCP › OpenCode › **Connecter Figma** : Bobine ajoute le serveur officiel de
Figma (`https://mcp.figma.com/mcp`) pour tous les dossiers, puis Bobine ouvre la page de
connexion de Figma dans votre navigateur. Autorisez l'accès, puis revenez dans Bobine. Sous
l'adresse du serveur, une ligne dit où en est la connexion :

- **Connexion en cours (www.figma.com)** : la page est ouverte ; **Rouvrir la page** si vous
  l'avez fermée, **Annuler** pour arrêter. Sans réponse, la tentative s'arrête au bout de 10 min ;
- **Connecté par OpenCode** : **Se déconnecter** fait oublier l'accès à OpenCode. Juste après
  la connexion, une ligne dessous le rappelle : les outils de Figma sont disponibles dans les
  nouvelles conversations ; ouvrez-en une pour les utiliser ;
- **Connexion expirée** : **Se reconnecter** ;
- une erreur, avec sa raison : **Réessayer**, ou **Dans un terminal**, qui copie la commande
  d'OpenCode (`opencode mcp auth figma`) à coller dans un terminal.

Le jeton de Figma reste chez OpenCode : Bobine ne le voit jamais. Bobine n'ouvre que la page de
Figma (`www.figma.com`) : une autre adresse est refusée et la tentative arrêtée. Supprimer le
serveur n'enlève que sa déclaration ; pour qu'OpenCode oublie l'accès, déconnectez-vous d'abord.

Figma n'accepte que les applications de sa liste : IBM Bob n'y est pas, son onglet le dit.

<a id="autre-agent"></a>

## Ajouter un autre agent ACP

Réglages › Agents › **Ajouter un agent ACP…** : nom, commande avec ses arguments, variables
d'environnement, et au besoin la variable de sa clé d'API et sa commande de compaction. Il a
ensuite sa page comme les autres, avec **Modifier…** et **Supprimer cet agent**.

Un tel agent a tout ce que permet le protocole ACP : conversation, outils et autorisations, plan,
modes, commandes « / », consommation, reprise, outils de Bobine.

<a id="reseau"></a>

## Régler le réseau d'entreprise

Réglages › Agents › **Avancé** › **Réseau d'entreprise** : proxy, hôtes sans proxy et certificats de
l'entreprise, repris du shell de connexion ou saisis ici. Ils sont transmis à tous les agents à
leur prochain démarrage.
