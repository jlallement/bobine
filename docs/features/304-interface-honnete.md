# 304 — Interface qui ne ment plus ni ne piège, et coûts recentrés

- **Statut** : fait, en relecture
- **Dépend de** : 016, 024, 043, 089, 148, 178, 180, 188, 264, 266, 293
- **Agents** : les deux (aucun code propre à un agent ; ADR-0011)

## Pourquoi

La chasse aux bugs de la 1.3 (2026-11-29, trouvailles `ux.md`, `accessibilite-produit.md`,
`figma.md`, `app-reelle.md`) a relevé des écrans qui disent autre chose que ce qui se passe, ou
qui piègent : une carte qui vole le focus pendant qu'on écrit (un plan accepté d'un Entrée), un
pied de barre « Répond… » quand c'est l'utilisateur qui doit répondre, Échap qui arrête le tour
pendant une composition IME, « Remettre » sans retour visible, un échec Figma inventé, une
réinitialisation qui promet « rien n'est perdu ». Et le coût s'était répandu partout, contre la
décision « pas de coûts partout » (mémoire du 2026-11-26) : décision du tech lead de le
recentrer. Pas de nouvel écran : uniquement des corrections.

## Critères d'acceptation

- [x] Plan à valider, questions de l'agent, travaux proposés (et autorisations) ne prennent plus
      le focus de la saisie à leur apparition ; seulement s'il est libre (sur la page) ou déjà dans
      la carte. Maj+Tab depuis la saisie, agent occupé, mène à la carte qui attend ; au clic ou au
      clavier, la carte marche comme avant. Le plan n'a plus d'option en surbrillance d'office.
- [x] Pied de la barre latérale : « Attend votre accord » / « Attend votre réponse » (les mots du
      fil) pendant une demande de la conversation ouverte, « Nouvelle tentative… » pendant les
      reprises réseau ; la saisie invite à répondre dans la carte pendant une question ou une
      autorisation.
- [x] Échap (et Entrée là où il valide) ne fait rien pendant une composition IME, dans tous les
      champs du renderer ; un balayage d'essai garde la règle pour les champs à venir.
- [x] « Remettre » un fichier (onglet Modifications) : la ligne dit « remis », barrée, sort du
      total, et son diff déplié ne montre plus l'ancien changement.
- [x] Figma : « Connected » ou « Cancelled » dit par OpenCode sans état relu qui le confirme →
      état relu, sinon « état inconnu », jamais « OpenCode a signalé un échec ». Diagnostic : un
      serveur connecté par l'agent n'est plus « test… » ni compté en cours. Guide : c'est Bobine
      qui ouvre la page de connexion.
- [x] « Réinitialiser Bobine » : la confirmation et le LISEZ-MOI disent que la clé du trousseau
      qui chiffre les clés d'API est supprimée définitivement (clés à recoller).
- [x] Coûts retirés de l'affichage : sous chaque réponse, en tête de la carte de groupe des
      travaux et au pied de chaque réponse de travail, sur chaque exécution planifiée, dans
      l'étape Essai de l'accueil, dans l'aide du message de commit, dans le menu MCP de la session
      et sur « Joindre l'échange récent ». Gardés : détail de la saisie (`UsageMeter`), Mon
      activité, plafonds (et l'estimation près du plafond d'une tâche planifiée). Aucune donnée
      enregistrée retirée.
- [x] Accessibilité sans changement visuel : nom accessible des boutons « Envoyer » et
      « Afficher le panneau », barre latérale repliée `inert`, chrono de l'agent hors de la région
      annoncée, `role="alert"` sur les erreurs affichées après une action.
- [x] Testé en composants (jsdom) et contre l'agent factice par les e2e (lancées par le tech lead
      sur GitHub).

## Plan

1. Focus : `components/thread/card-focus.ts` (focus libre, cible de Maj+Tab), `PlanApproval`,
   `QuestionCard`, `WorkGroup`, `ToolCall` (marque `data-awaiting`), `composer-keys.ts`
   (`focus-card`), `composer-key-down.ts` ; e2e : `ui.toCard()` (Maj+Tab) avant les touches.
2. États : `Sidebar.tsx` (`agentStatusText`), `Composer.tsx` (`waiting`), `App.tsx`.
3. IME : `ime.ts` (`isComposing`), toutes les gardes d'Échap, `ime.test.ts` (balayage).
4. Remettre : `ChangesTab.tsx` (`countedRows`), `ChangesList.tsx`, `styles.css`.
5. Figma : `mcp-oauth.ts` (`attemptOutcome`), `diagnostics-view.ts`, guides fr/en.
6. Réinitialiser : textes `settings.data.fresh.*` (fr, en).
7. Coûts : `TurnSummary`, `WorkGroup`, `WorkAnswer`/`WorkCard`, `ScheduledPage`, `Onboarding`,
   `Menus` (`SessionMcpSection`), `AsideCard`, textes ; e2e `usage`, `scheduled`.
8. Accessibilité : `ComposerBar`, `App`, `Sidebar`, `WorkingIndicator`, erreurs.

Aucune nouvelle dépendance.

## Journal

### 2026-11-29

- **Focus** : la carte ne prend le focus que s'il est sur la page ou déjà chez elle
  (`takeFreeFocus`). Raccourci pour y aller : Maj+Tab depuis la saisie quand l'agent est occupé
  (le changement de mode, agent prêt, garde la priorité) ; l'invite de la saisie le dit pendant
  une question ou une autorisation. Écart : le plan n'a plus d'option en surbrillance d'office
  (Entrée seule ne valide plus « Oui, et accepter les modifications »), comme les questions
  (fiche 254, D2).
- **États** : le pied reprend la raison d'attente de la conversation ouverte (`attentionDetails`),
  seulement pendant un tour ; « Nouvelle tentative… » pour `unreachable` (l'agent réessaie) et
  `retry` avec une heure (l'app réessaie). La connexion expirée garde la priorité.
- **IME** : garde en tête de `composerKeyAction` (toute touche en composition est pour elle) et
  dans 24 gestionnaires d'Échap ; Entrée aussi là où il valide un texte (renommer une
  conversation, note de plan, chemin de dossier, taille d'appareil). L'accueil (vérification en
  cours) est laissé hors du lot, sans champ de texte.
- **Remettre** : le mot « annulée » devient « remis » (anglais « reverted », comme le bouton
  « Revert » ; glossaire mis à jour). La pastille de l'en-tête de conversation compte encore le fichier : elle
  vient du fil, pas de l'onglet ; non traité ici.
- **Figma** : écart assumé sur un essai existant (`mcp-oauth.test.ts`, « Connected to » sans
  connexion relue) : il attendait `error`/`failed` ; il attend maintenant `unknown` (toujours pas
  « connecté »). Diagnostic : pour ces serveurs, « connexion par OpenCode : état dans Réglages ›
  Serveurs MCP » (facultatif), au lieu d'un test qui ne vient jamais.
- **Réinitialiser** : choix du texte exact plutôt que de garder la clé du trousseau : aucun
  changement de comportement du script de réinitialisation (et une désinstallation doit l'effacer).
- **Coûts** : retirés des écrans de la liste du tech lead. Laissés (à trancher) : en-tête de
  l'aparté et la saisie pendant un aparté, carte « Sous-tâches » et comptes rendus des anciennes
  conversations (`Subtasks`, `ReviewCard`), sous-agents, tour de table, poids des familles
  d'outils dans Réglages › Serveurs MCP › bobine, Session › Contexte.
- **Accessibilité** : `aria-label` sur « Envoyer » et « Afficher/Masquer le panneau » (même texte
  que l'infobulle) ; `inert` sur la barre latérale repliée ; durées de l'indicateur au travail en
  `aria-hidden` (toujours visibles et en infobulle) ; `role="alert"` sur onze conteneurs d'erreur
  (commit, worktree, PR, fusions, clé d'API, outils de Bobine, installation, document, mémoire,
  onglet Modifications), gardé par un balayage d'essai. Non fait : `aria-invalid` des formulaires
  d'agent, région « réponse terminée », le reste de la liste des erreurs (navigateur, simulateurs).
- **Essais** : environ 70 essais ajoutés (caractérisation, preuve de chaque bug rouge sur le code
  d'origine, cas limites : focus libre ou pris, carte d'une autre vue, carte sans bouton, deux
  questions de suite, composition IME et code 229, échec de « Remettre », tout remis, raisons
  d'attente une par une, connexion expirée prioritaire, plafond et estimation qui restent). Essais
  existants modifiés parce que le comportement change (justifiés dans le rapport) : coût sous la
  réponse, sur les cartes de travaux et les exécutions planifiées, à l'accueil, jetons du menu et
  de l'aparté, et l'issue Figma ci-dessus. e2e : `ui.toCard()` (Maj+Tab) avant les touches qui
  répondaient à une carte, dans `questions`, `browser`, `launch`, `parcours-outils`, `session`,
  `terminal` ; `usage` et `scheduled` vérifient ce qui reste affiché.

### 2026-11-30 — revue d'intégration (B1)

- **Régression corrigée** : une carte qui attend encore après la fin du tour (question
  `ask_user`, accord d'un outil de l'app, travaux proposés passés en « réponse tardive » au bout
  de 45 s, statut `ready`) n'était plus atteignable par Maj+Tab avec un agent à modes : le
  changement de mode passait avant (`composer-keys.ts`). Désormais une carte qui attend passe
  avant le mode ; sans carte, Maj+Tab change de mode comme avant. L'invite « Répondez dans la
  carte… » s'affiche dès qu'une question ou un accord attend, quel que soit le statut (avant :
  seulement `busy`, `Composer.tsx` `placeholderOf`), et son raccourci suit la notation de la
  plateforme (`⇧⇥` traduit par `keyNotation` : « Maj+⇥ » hors macOS, comme la liste des
  raccourcis) au lieu de « Maj+Tab » en dur.
- **Essais modifiés (changement de comportement voulu)** : `composer-keys.test.ts` (« le
  changement de mode garde la priorité » devient « la carte d'abord »), `Composer.test.tsx`
  (agent prêt + question : invite de la carte ; texte `⇧⇥`). Ajoutés : preuve rouge → verte
  (clé de touche, composant avec carte dans le DOM puis carte répondue → mode), caractérisation
  du mode sans carte, cas voisins (historique repris, menu `@`, texte saisi, file d'attente, Tab
  seul, IME, Entrée et Échap inchangés, raisons d'attente une par une, notation Linux).

