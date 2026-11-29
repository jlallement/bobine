Relevés réels du 2026-11-27 (OpenCode 2.3.0, macOS, profils isolés par XDG_*), assainis :
client_id, state, code_challenge et port remplacés par des valeurs factices. Octets bruts conservés
(codes ANSI, retours chariot, tourniquet).
- sortie-reussie.txt : `opencode mcp auth figma --standalone`, accord donné dans le navigateur.
- sortie-annulee.txt : même commande, processus interrompu par SIGTERM pendant l'attente (« Cancelled »).
- Expiration (non conservée en octets, relevée à l'écran) : après ~618 s sans accord, lignes
  « ■  Authorization expired » puis « └  Failed », code de sortie 0.

Déconnexion, relevée le 2026-11-28 (OpenCode 2.3.0, macOS, profil isolé `essai-figma`, `XDG_*`
seules, sans modèle), serveur `figma` connecté, déclaré dans le dossier (`projet/opencode.json`)
puis seulement pour tous les dossiers (`opencode mcp add figma --url … --global`, lancé depuis un
dossier sans `opencode.json`). Identifiants de l'intégration et de la connexion, et libellé,
remplacés par des valeurs factices ; le reste tel quel (octets, codes ANSI) :
- mcp-logout-dossier.stderr.txt : `opencode mcp logout figma --standalone`, serveur déclaré dans le
  dossier ; sortie standard vide, **code de sortie 1** ; la connexion reste (`auth list` inchangé).
  (Le relevé de Jérôme du même jour, profil `essai-figma-2`, avait noté le code 0.)
- mcp-logout-global.stderr.txt : même commande, serveur déclaré pour tous les dossiers seulement :
  même erreur, code 1, la connexion reste. `opencode mcp list --standalone` : « No MCP servers
  configured ».
- auth-list-connecte.json : `opencode auth list --format json --standalone` avant et après ces deux
  essais (identique).
- auth-logout-reussi.txt : `opencode auth logout <id de l'intégration> <id de la connexion>
  --standalone` (entrée standard fermée), ids lus dans `auth list` ; code 0.
- auth-list-apres-deconnexion.json : `auth list` ensuite, dans les deux dossiers : `[]`.
- auth-logout-deja-fait.txt : la même commande une seconde fois (plus de connexion) : « No stored
  credentials for figma », « Failed », code 1.
