# 350 — Sonde d'OpenCode en CI remise en état

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 078 (sonde de suivi), 172 (référence sans modèle), 198 (sonde hebdomadaire en CI)
- **Agents** : OpenCode (la sonde ne joue que lui ; rien ne change dans l'app)

## Pourquoi

La sonde hebdomadaire `.github/workflows/opencode-probe.yml` était rouge trois lundis de suite :
le 23 et le 30 novembre sur l'écart des commandes, le 7 décembre en `startup_failure`. Une sonde
toujours rouge ne prévient plus de rien. La référence avec modèle datait d'OpenCode 2.3.0.

## Critères d'acceptation

- [x] Cause du `startup_failure` du 2026-12-07 trouvée, corrigée si elle vient du fichier (elle
  n'en vient pas).
- [x] Échecs des 23 et 30 novembre expliqués, et la sonde verte contre la dernière version (2.5.1,
  sans modèle).
- [x] Référence 2.5.1 enregistrée par `--accept`, sur un passage complet (aucun sondage en échec,
  aucun contrôle non vérifié), ou rien d'enregistré si le modèle gratuit n'est pas disponible :
  sans modèle, enregistrée ; avec modèle, **rien** (aucun passage complet, quota épuisé).
- [x] `docs/acp.md` (« Sonde de suivi ») à jour.

## Plan

1. Lire les trois runs (`gh run view`, page du run pour l'annotation du `startup_failure`).
2. `pnpm opencode-probe --offline --opencode <2.5.1>`, puis `--accept` avec le modèle gratuit.
3. Documentation et `testedVersions` du profil.

## Journal

### 2026-12-10

- **`startup_failure` du 2026-12-07 (run 47899945507, 19:18 UTC)** : pas le fichier de workflow.
  L'annotation du run (page GitHub, rien dans l'API) dit « An unexpected error has occurred and
  we've been automatically notified. Errors are sometimes temporary… » : une erreur interne de
  GitHub. Ce soir-là, githubstatus.com a ouvert l'incident « Disruption with GitHub Actions »
  (premières remontées 19:29 UTC, résolu à 20:09 UTC : « failures or delays when queueing and
  running workflows »). Le fichier au commit du run (280125fd) est valide : mêmes actions épinglées
  et même `ubuntu-26.04` que `ci.yml`, vert sur ce commit ; `actionlint` ne relève que le libellé
  `ubuntu-26.04`, qu'il ne connaît pas encore (les autres workflows l'utilisent sans souci). Le
  « likely failed because of a workflow file issue » de `gh run view` est sa phrase par défaut
  pour tout `startup_failure`. Rien à corriger dans le fichier ; le prochain lundi le dira.
- **23 et 30 novembre** : `session/new.commands` gagnait `browser`, `opencode` et `report`
  (OpenCode 2.4.5), absents de la référence hors ligne 2.4.1 ; contrat de l'app vert (12/12).
  Déjà absorbé le 2026-12-07 par la fiche 335 (`--offline --accept`, c48b6190), avant le run du
  7 qui n'a pas démarré. OpenCode 2.5.1 hors ligne : contrat 12/12, réponses identiques.
- **`--accept` enregistrait un passage incomplet** : premier passage avec `opencode/big-pickle`,
  tout vert sauf « question d'un sous-agent » non vérifiée (le parent a posé la question à la
  place du sous-agent) ; `--accept` refusait seulement les sondages en échec, il a donc écrit ce
  passage comme référence. Fichier remis tel quel ; `--accept` refuse désormais aussi un passage
  avec un contrôle non vérifié (`acceptRefusal`, essai dans `opencode-probe.test.ts`).
- **Passages avec modèle** (`opencode/big-pickle`, Zen gratuit), aucun complet : 2ᵉ passage,
  `question` hors délai (`session/prompt`), rien d'enregistré ; 3ᵉ, « Free usage limit reached »
  sur `commande dans un sous-dossier`, `commande hors du dossier` et `règles`, rien d'enregistré.
  Chaque contrôle du contrat a été vert au moins une fois sur les trois. Écart vu à chaque fois :
  `outils de l'app.calledTools`, absent de la référence 2.3.0 (fiche 293), à accepter au prochain
  passage complet. **Reste** : `pnpm opencode-probe --accept --opencode <2.5.1>` quand le quota
  gratuit le permet.
- **Sans modèle** : `pnpm opencode-probe --offline --accept` (2.5.1) : contrat 12/12, réponses
  identiques ; seule la version hors ligne change dans `scripts/opencode-probe.expected.json`.
  `testedVersions` du profil et `docs/agents.md` : 2.5.1 ajoutée (comme 2.4.1 et 2.4.5).
- Le fichier de workflow n'a pas changé : rien à corriger. La sonde de lundi prochain dira si
  elle repasse (elle prendra la dernière release, 2.5.1 ou plus).

