# 332 — Correctifs rc.3 (recette rc.2) — lot C

- **Statut** : fait, en relecture
- **Dépend de** : 093 (dossier à choisir), 108 (destination), 144 (Mon activité), 161 (Modifications
  › Travaux), 185 (F3), 188 (accueil), 206 (pilote), 224 (Discussion), 271 (onglet Fichiers),
  285 (tour de table)
- **Agents** : les deux — rien de propre à un agent ; le sous-titre de l'accueil vient de la
  capacité `providers` du profil (ADR-0011)

Numéro : 330 et 331 sont pris par les lots A et B de la même recette.

## Pourquoi

La recette réelle de la 1.4.0-rc.2 a relevé des irritants mineurs. Le tech lead les met dans la
rc.3 s'ils sont petits, locaux et sans risque : ni modèle de données, ni persistance, ni ACP.

## Critères d'acceptation

- [x] **D6** — Modifications › Travaux ne compte ni ne liste les participants d'un tour de table
      (lecture seule, sans worktree ni modification).
- [x] **D7** — Mon activité masque le panneau de la conversation et son bouton, comme Tâches
      planifiées ; le panneau revient avec la conversation. Sur les deux pages, les commandes du
      panneau (⌘J, ⇧⌘J, terminal, Modifications, Fichiers) n'agissent pas, et un panneau agrandi
      avant la page ne la rend jamais inerte.
- [x] **D8** — Navigateur intégré à 320 px : `http://` masqué hors saisie pour une app du poste
      (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`), hôte et port lisibles ; un site distant
      en http garde `http://`. L'adresse entière en saisie et en infobulle.
- [x] **D10** — Discussion › Documents : un `.md` est rendu en Markdown (rendu des messages, pas de
      HTML brut), ses liens relatifs ouverts par l'app ; les autres textes restent en texte.
- [x] **D11a** — Accueil, étape 1 : un agent sans destination propre mais à fournisseurs de modèles
      (OpenCode) a son sous-titre, « le fournisseur du modèle que vous choisissez ».
- [x] **D11b** — Pied de la barre latérale : « Dossier à choisir » tant qu'aucun dossier n'est
      choisi (blocage `workspace`), au lieu d'« Action requise ».
- [x] **Fichiers** (ajout de l'utilisateur) — plus de point « Modifié dans cette conversation »
      dans l'arbre de l'onglet Fichiers.
- [x] **P1 à P4** — pilote : « Autres outils » par son `data-testid` ; `/roundtable` devenu
      étiquette accepté par `envoyer` ; tour fini sur une carte Code reviewer qui a répondu ;
      note `--shell-reel` quand `bob` ou `opencode` manque au PATH (jamais étendu) ; « aucune
      fenêtre n'est ouverte » quand l'app répond sans page.
- [x] Testé contre l'agent factice : e2e `usage-board`, `browser`, `links`, `launch`,
      `discussion`, `onboarding`, `files` (et les suites que `--changed` y ajoute).

## Plan

Un commit par point, chacun avec son essai qui échouait avant :

| Point | Fichiers | Essai |
|---|---|---|
| D6 | `shared/children-rows.ts` (`delegatedChildrenOf`), `App.tsx` | `ChildrenView.test.tsx` |
| D7 | `App.tsx`, `app-page-panel.ts`, `useAppMenuCommands.ts` | `useAppMenuCommands.test.ts`, e2e `usage-board` |
| D8 | `BrowserTab.tsx` (`shownAddress`, `title`) | `BrowserTab.test.tsx`, e2e `browser` |
| D10 | `DocumentsPanel.tsx`, `SidePanel.tsx`, `discussion.css` | `DocumentsPanel.test.tsx`, e2e `discussion` |
| D11a | `Onboarding.tsx`, clé `onboarding.agent.providerDestination` | `Onboarding.test.tsx` |
| D11b | `Sidebar.tsx`, clé `sidebar.status.needsFolder` | `Sidebar.test.tsx`, e2e `onboarding` |
| Fichiers | `FileTree.tsx`, `files.css`, clé `files.modified` retirée | `FileTree.render.test.tsx`, e2e `files` |
| P1–P4 | `scripts/pilote/{actions,lecture,etat,cdp,instance,pilote}.mjs`, `docs/pilote.md` | `cible.test.mjs`, `shell.test.mjs` |

Aucune nouvelle dépendance.

## Journal

- **2026-12-06** — Lot codé.
  - **D6** : la fiche 285 compte les participants dans « Travaux en même temps, au plus »
    (ADR-0020, des places), pas dans la vue Modifications › Travaux, qui liste des worktrees
    (fiche 161) ; rien n'y voulait les participants. Filtre sur `roundtable` (toujours présent
    pour un participant, tour actif ou non). Le fil n'est pas touché (les participants ont leur
    carte de tour de table).
  - **D7** : écart à une décision passée. La fiche 185 (F3) avait laissé le panneau à côté de Mon
    activité parce que la fiche 144 le voulait (page responsive, panneau ouvert), et la chasse 1.4
    l'avait gardé. La recette de la rc.2 le relève comme irritant et le tech lead demande
    l'alignement : l'e2e `usage-board` vérifie désormais l'absence du panneau et de son bouton sur
    la page, et son retour avec la conversation (l'ancienne mesure « 800 px, panneau ouvert » n'a
    plus d'objet).
  - **D8** : seul `http://` est masqué ; `https://` reste (la page est chiffrée), sauf sous une
    exception de certificat (déjà masqué, fiche 269). Les e2e qui lisaient l'adresse complète
    dans la valeur du champ la lisent dans son infobulle (`title`).
  - **D11a** : la destination de Bob vient de son profil ; OpenCode n'en a pas, volontairement
    (fiche 108 : sa destination est celle du fournisseur du modèle). Lui en donner une aurait
    changé Réglages › Agents, la passation et le tour de table. Le sous-titre vient donc de la
    capacité générique `providers` du profil, sans nom d'agent dans l'UI.
  - **D11b** : à l'accueil, la conversation de l'accueil n'a pas de dossier avant l'étape 3 ; son
    statut est `needs-action` avec le blocage `workspace` (l'agent ne démarre pas sans dossier).
    Seul le texte du pied change ; un vrai blocage (connexion…) reste « Action requise ». Écart :
    une première version éteignait aussi le point ; 12 e2e (startup, quota, onboarding…) attendent
    `.status-dot.needs-action` comme signal « app prête, sans dossier » : le point est gardé
    (choisir le dossier est bien une action à faire), seul le texte change.
  - **Fichiers** : ajout de l'utilisateur en cours de lot ; détail dans le journal de la fiche
    271. L'ensemble des fichiers modifiés reste (menu « Voir les modifications », aperçu).
  - **P1 à P4** : essais unitaires du pilote (page jsdom et protocole simulé, comme la fiche
    248) ; ils échouaient tous avant.
- **2026-12-06 — revue du tech lead** :
  - **M1 (D7)** : les commandes du menu testaient encore `page !== 'scheduled'`, et `<main>`
    restait `inert` sous un panneau agrandi avant la page (piège déjà présent pour Tâches
    planifiées). `pagePanel` (`app-page-panel.ts`) : sur une page, le panneau n'est ni montré ni
    agrandi (zone principale jamais inerte, classe `panel-maximized` absente) ; il revient agrandi
    avec la conversation. `panelCommandsOutsidePages` rend sans effet, sur les deux pages, ⌘J, ⇧⌘J,
    le terminal, Modifications et Fichiers. Essais : `useAppMenuCommands.test.ts` (rouge avant),
    e2e `usage-board` (panneau agrandi → Mon activité → clic et Entrée agissent).
  - **M2 (D8)** : `http://` masqué seulement pour un hôte du poste ; un site distant le garde.
  - **D10, liens** : l'aperçu reçoit `FileLinksContext` (la fonction de l'onglet Fichiers, liens
    relatifs au dossier de la discussion, où sont ses documents). Essai rouge avant.
  - e2e `files` : l'absence du point se vérifie par le sélecteur et les deux textes d'avant, en dur.
- 2026-12-06 — CI rouge sous Windows seulement, après fusion dans 1.4 (`shell.test.mjs`, P4) :
  la recherche des agents de `pathNote` découpait le PATH par `:` (cassé par `C:\…`), joignait
  avec le séparateur du système (`\` contre les chemins `/` de l'essai) et ignorait PATHEXT.
  Correctif à la cause : séparateur et règles de chemin du système visé (`path.win32` /
  `path.posix`), `bob.cmd`, `opencode.exe`… selon PATHEXT sous Windows. Système passé
  explicitement aux essais, plus un essai Windows (rouge avant).
