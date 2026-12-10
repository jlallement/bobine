# 352 — Questions de suivi de Bob 2.1.0

- **Statut** : questions : constat documenté, rien changé — relevé réel à refaire (feu vert du
  tech lead attendu) ; essai gratuit terminé : fait (message clair, générique)
- **Dépend de** : 011, 016, 028, 080
- **Agents** : Bob — le journal des versions de Bob 2.1.0 annonce des questions de suivi en
  formulaire ; tout changement passerait par une capacité de son profil (ADR-0011), jamais par un
  test de nom d'agent.

## Pourquoi

D'après son journal des versions, Bob 2.1.0 présente ses questions de suivi « dans un formulaire ».
`acp.md` dit que Bob n'a pas d'outil de question par ACP, et Bobine lui fournit `ask_user` par MCP
(fiche 028). Si Bob posait désormais ses questions par élicitation ACP (`elicitation/create`, mode
`form`), Bobine devrait cesser de lui imposer `ask_user` — sans jamais se substituer à ce qu'ACP
fait nativement.

## Critères d'acceptation

- [x] Ce que dit IBM, lu : journal 2.1.0, « Answer follow-up questions in a form » — « When Bob
  asks a follow-up question in the terminal UI, it now shows a form ». Il parle de **l'interface du
  terminal**, ni d'ACP ni d'élicitation, ni d'un nom d'outil.
- [ ] Trace réelle avec Bob 2.1.0 : **impossible le 2026-12-10** (voir le journal) — aucun message
  n'atteint le modèle.
- [x] Rien changé au profil de Bob ni au code : sans preuve, on ne suppose rien (règle « Compatibilité
  Bob »). `ask_user` reste fourni.
- [x] `acp.md` à jour (« Ce qui change en 2.1.0 », ligne « Questions à choix »).
- [x] Essai gratuit terminé (demande du tech lead, après le relevé) : trace réelle gardée sans
  secret (`src/main/agent/__traces__/bob-2.1.0/essai-gratuit-expire-au-tour.ndjson`) ; ce que
  Bobine affichait vérifié (capture « avant ») ; message corrigé de façon générique, test qui rejoue
  la trace, capture « après ».

## Plan (pour le relevé, quand l'accès revient)

1. Client ACP d'essai (copie : `relevé-bob-questions.mts` dans le dossier de notes de la session,
   ou le même en 60 lignes : SDK du dépôt, `TraceRecorder`), qui annonce
   `elicitation: { form: {}, url: {} }`, **sans** `mcpServers` (donc sans `ask_user`), vrai
   dossier personnel (connexion de Bob existante), dossier de test jetable.
2. Une demande courte : « pose-moi UNE question de suivi à choix (bash ou zsh) avec ton outil de
   question, n'écris rien, ne lance rien ». Puis la même **avec** `ask_user` fourni, pour voir
   lequel Bob choisit.
3. **Si Bob envoie `elicitation/create` (`mode: form`)** : capacité déclarée dans le profil
   (p. ex. `nativeQuestions: true`) qui retire `ask_user` des outils de l'app de ses sessions, sans
   test de nom d'agent ; scénario d'agent factice qui rejoue la trace (enregistrée dans
   `__traces__/bob-2.1.x/`) ; essai de l'hôte ; ligne `acp.md`. **Sinon** : constat, rien ne change.

## Journal

- 2026-12-10 — Tentative de relevé réel (client ACP d'essai, journal des échanges nettoyé ; aucun
  fichier de secrets lu, aucune connexion faite par l'agent de code) :
  - premier essai : `initialize` normal (Bob 2.1.0, `sessionCapabilities` `list`, `delete`,
    `resume`, `close` ; `authMethods: [{ id: "sso", name: "Log in with SSO" }]`), puis
    `session/new` → `{"code":-32000,"message":"Authentication required"}`. Arrêt, question posée à
    la session du tech lead.
  - essais suivants (connexion rétablie entre-temps) : `session/new` répond (modes `agent`, `plan`,
    `ask`), mais `session/prompt` →
    `{"code":-32603,"message":"Internal error","data":{"details":"TrialExpiredError: {\"title\":\"Your Free trial has expired\",…}"}}`.
    Coût : 0 bobcoin. Aucune question ne peut être provoquée tant que l'abonnement n'est pas
    rétabli.
  - Conclusion : **non vérifié**. Le journal d'IBM ne vise que l'interface du terminal ; rien ne dit
    que `bob acp` passe par l'élicitation. Rien changé ; `acp.md` le dit.
- 2026-12-10 — **Essai gratuit terminé** (fiches 091 et 200 relues : 091 lit le quota, rien sur
  un refus ; 200 reconnaît la connexion expirée au tour, motif d'API refusée, pas celui-ci).
  Avant (capture `352-essai-expire`, ancien build) : avis rouge « L'agent a renvoyé une erreur :
  « Your Free trial has expired — … Upgrade your plan to continue. ». Réessayez ; si elle revient,
  le journal… » avec un bouton **Réessayer** — faux conseil : réessayer n'y change rien, et rien
  ne dit qu'un abonnement est nécessaire ni que le message n'a pas été traité. Pas clair.
  Correctif générique, aucun nom d'agent, là où le fil classe déjà les erreurs de tour
  (`turnErrorNotice`, `src/shared/transcript-notice.ts`, comme le budget épuisé) : motif
  `TRIAL_ENDED` (tournures anglaises courantes d'un essai terminé) → avis
  `transcript.notice.errorTrial` (« Essai gratuit terminé chez l'agent : « … ». Un abonnement est
  nécessaire pour continuer ; votre message n'a pas été traité, réessayer n'y changera rien. »),
  la réponse de l'agent gardée telle quelle, **sans bouton** ; même motif ajouté à ce que
  `classifyTurnFailure` ne réessaie jamais. Tests : `turn-error-message.test.ts` (trace réelle
  rejouée jusqu'à l'avis, jamais réessayé, autres tournures, budget et clé refusée inchangés) ;
  trace ajoutée à `trace-replay` (instantané) ; scénario factice `essai-expire` ; e2e `fun`
  (avis expliqué vérifié, capture `352-essai-expire` avant et après).
- 2026-12-10 (soir) — Feu vert du tech lead (abonnement d'essai repris) : relevé refait, un
  message. `initialize` et `session/new` normaux, `session/prompt` → toujours `-32603`
  `TrialExpiredError` en 0,6 s ; `session/close` 5,0 s, sortie 23 ms après la fin de l'entrée.
  Le service de Bob ne voit pas encore l'abonnement : questions toujours **non vérifiées**, rien
  changé. Relevé à refaire quand un message passe dans `bob chat`.
