# 354 — Hooks de Bob visibles

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 136, 213, 215
- **Agents** : Bob — format documenté par IBM (« Lifecycle hooks », « group policies ») et
  déclaré dans son profil (`hooks`, repère `agent-hooks`, ADR-0011) ; l'interface ne reçoit qu'une
  liste neutre et ne sait rien de Bob.

## Pourquoi

Bob lance de lui-même des commandes à certains moments (avant un outil, à l'envoi d'un message, à
la fin d'une session depuis 2.1.0). Une équipe s'en sert comme garde-fous (un `PreToolUse` peut
refuser un outil sans carte, fiche 213) ; une organisation peut en imposer (`EnforcedHooks`).
Rien dans Bobine ne les montrait : quand un outil échouait « tout seul », il fallait ouvrir les
fichiers de Bob pour comprendre.

## Critères d'acceptation

- [x] Réglages › Agents › Bob : section « Hooks », en lecture seule, après « Propre à Bob » — les
  hooks actifs, avec pour chacun l'événement, la portée, la commande (ou l'adresse HTTPS), le
  filtre et le délai s'ils sont donnés. Choix de l'emplacement : sur la page de l'agent plutôt que
  dans le Diagnostic, parce que c'est une configuration de Bob, à côté de ses règles
  d'approbation, et non un état de santé de l'app.
- [x] Trois portées, dans l'ordre où Bob les lance : **imposés par l'organisation**
  (`EnforcedHooks` : préférences gérées `com.ibm.bob` sous macOS, `/etc/bob/policy.json` sous
  Linux, `Software\Policies\IBM\Bob` sous Windows), **vos réglages, tous les dossiers**
  (`~/.bob/settings/settings.json`), **ce dossier** (`<dossier de la conversation active>/.bob/settings.json`,
  « lancés seulement si vous faites confiance à ce dossier », doc d'IBM : dossiers de confiance) ;
  chemin montré relatif au dossier, le complet en bulle d'aide.
- [x] Chaque portée est dite par un titre en toutes lettres, une icône de forme distincte
  (bâtiment, personne, dossier) et un compte, donné seulement pour une source lue (« ignoré »
  pour un fichier mal formé ou illisible, jamais « 0 hook ») ; aucune information portée par la couleur seule
  (protanopie). Fichier illisible ou mal formé : dit en mots (« Fichier mal formé, ignoré : »),
  l'icône d'alerte n'en est qu'un renfort.
- [x] Lecture par un adaptateur côté main (`bob-hooks.ts`) : seule la section `hooks` est gardée,
  rien d'autre des réglages n'est transmis ; `auth-secrets.json` n'est jamais ouvert ; aucun refus
  de hook n'est deviné d'un texte d'erreur — on ne montre que ce que les réglages déclarent.
- [x] Le dossier lu est celui de la conversation active, choisi par le main
  (`settingsView().workspace`), jamais un chemin venu du renderer ; canal en lecture seule, permis
  en profil en lecture seule (`read-only-guard`).
- [x] Événements dits en mots (« Avant chaque outil · `PreToolUse` »), identifiant ensuite ; un
  événement inconnu est montré tel quel. Type, filtre et délai étiquetés et séparés.
- [x] Commande de modification citée seulement si le profil la déclare (`hooks.editCommand`, Bob :
  `/hooks`), sinon les fichiers de réglages (ADR-0011).
- [x] Textes par `t()`, en français et en anglais.
- [x] Essais : `bob-hooks.test.ts` (format, sources, politique), `AgentHooks.test.tsx` (portées,
  ordre, état vide, mal formé, rien de modifiable), e2e `hooks-bob` (agent factice qui lit les
  hooks comme Bob dans un dossier personnel jetable, politique dans `<dossier>/policy.json`, jamais
  celle de la machine).

## Plan

- `shared/agent-hooks.ts` (liste neutre), `shared/agent-hooks-ipc.ts` (`agentHooks:get`).
- `main/agent-config/bob-hooks.ts` (lecture, `EnforcedHooks` par système),
  `agent-hooks-ipc.ts` (canal), profil `hooks` (Bob ; agent factice avec `BOBINE_CONFIG_HOME`),
  repère `agent-hooks` (`capabilities.ts`, `docs/agents.md`).
- Renderer : `settings/AgentHooks.tsx`, `agent-hooks.css`, branché dans `AgentPage.tsx`.
- Aucune dépendance nouvelle (`plutil` et `reg` du système).

## Journal

- 2026-12-10 — Format lu dans la documentation publique d'IBM (« Lifecycle hooks » de Bob Shell :
  sept événements, `matcher`, gestionnaires `command` / `http`, `timeout` par défaut 10 s ; journal
  2.0.2, 2.0.3 et 2.1.0 ; « group policies » pour `EnforcedHooks`, chaîne JSON de l'objet des
  hooks, sans clé `hooks`). `SessionEnd` n'est que dans le journal 2.1.0 : un événement inconnu
  est montré tel quel. Écart signalé : la page « group policies » réserve les politiques à Bob IDE,
  le journal 2.0.2 de Bob Shell les annonce ; Bobine montre la politique si elle se lit, sans
  rien supposer de qui l'applique. Non documenté, donc non montré : l'état activé ou non d'un
  hook dans `/hooks` de Bob.
- 2026-12-10 — Écart : pas d'étape dans un parcours `parcours-*`. `parcours-reglages` tourne
  sans dossier personnel d'essai, sans lequel l'agent factice ne lit pas de hooks (jamais le vrai
  `~/.bob`) ; l'y ajouter changerait toutes ses autres étapes. La suite dédiée `hooks-bob` couvre
  la fonction, aux deux thèmes.
- 2026-12-10 — Captures avant / après (`e2e/captures/`, clair, sombre, anglais) : avant,
  `354-avant-page-agent{,-bas}-{light,dark}`, `en-354-avant-page-agent{,-bas}-light` (page de
  l'agent sans section) ; après, `354-hooks-*`, `354-hooks-dossier-mal-forme-*`,
  `354-hooks-aucun-*` et leurs `en-*`, aux deux thèmes.
- 2026-12-10 — Relecture UI indépendante et stricte (sous-agent, captures et code) : aucun
  défaut bloquant, 6 importants, 10 mineurs, tous corrigés :
  1. titre de portée lu « …organisation1 hook » → le compte sort du `<h4>` ;
  2. « 0 hook » pour un fichier ignoré → compte seulement pour une source lue, « ignoré » sinon ;
  3. en-tête d'un hook en mots juxtaposés → séparateurs « · » (tus aux lecteurs d'écran),
     « Filtre : … », type en étiquette à bordure neutre ;
  4. événements en jargon anglais → phrase traduite, identifiant ensuite ;
  5. « Relire » sans retour → bouton désactivé et icône qui tourne pendant la lecture, « Lu à
     HH:MM » annoncé (`role="status"`), liste retirée si la relecture échoue, `type="button"` ;
  6. filtre très long qui débordait → retour à la ligne partout (`overflow-wrap: anywhere`) ;
  7. titres de portée plus appuyés que le titre de section → graisse 500, couleur secondaire ;
  8. textes secondaires en `--text-2` → `--muted`, comme les autres indications de la page ;
  9. état vide collé au premier groupe → même marge et même filet qu'un groupe ;
  10. intro « Commandes… » fausse pour les hooks HTTPS → « Actions… : une commande ou un appel à
      une adresse web » ;
  11. « Politique EnforcedHooks, lancée… » → « Ses hooks passent avant les vôtres et ne peuvent
      pas être désactivés. Lus dans … » (où se lit la politique est maintenant montré) ;
  12. « dossier approuvé » → « si vous faites confiance à ce dossier » (glossaire) ;
  13. `/hooks` en dur dans un texte générique → `editCommand` du profil, en code ;
  14. « Délai 5 s » coupé → « Délai : 5 s » / « 5 s timeout », espace insécable ;
  15. chemin absolu du dossier sur deux lignes → `.bob/settings.json`, le complet en bulle d'aide ;
  16. commande très longue bornée (défilement), « Adresse web (HTTPS) », lieu de la politique.
