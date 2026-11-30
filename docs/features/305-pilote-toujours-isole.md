# 305 — Le pilote isole toujours les agents

- **Statut** : fait, en relecture
- **Dépend de** : 206 (pilote), 148 (profil temporaire, `--agents-neufs`), 242 (rien d'office dans
  les données réelles des agents)
- **Agents** : les deux (outil d'essai et option de lancement de Bobine ; rien de propre à un agent)
- **Trouvé par** : chasse 1.3 du 2026-11-29 (`trouvailles/app-reelle.md`, entrées 21:48 et 21:50)

## Pourquoi

Pendant la chasse, `pnpm pilote lancer --profil <dossier jetable> --agents-neufs` a ignoré
`--agents-neufs` sans rien dire : `launchArgs` (`scripts/pilote/instance.mjs`) ne l'ajoutait que
sans `--profil`, et Bobine elle-même ne le suivait qu'avec `--profil-temporaire`
(`createFreshStart`, `src/main/fresh-start.ts`). Bobine a démarré IBM Bob (agent par défaut d'un
profil neuf sans accueil) avec le vrai dossier personnel, et Bob a réécrit son fichier de
connexion. Un outil d'essai ne doit jamais toucher aux connexions réelles sans qu'on le demande.

## Critères d'acceptation

- [x] `--profil` + `--agents-neufs` : les deux appliqués (agents sur `maison/` du profil donné).
- [x] Par défaut, le pilote isole toujours les agents, avec ou sans `--profil` ; le vrai dossier
  personnel seulement avec `--agents-reels`.
- [x] `--agents-reels` avec `--agents-neufs` : erreur d'usage, sortie 2, avant tout lancement.
- [x] Au lancement, la sortie (et le journal) dit le dossier personnel des agents.
- [x] App d'avant cette fiche avec `--profil` (elle ignorerait l'isolation) : le pilote l'arrête et
  le dit, au lieu de laisser les agents sur le vrai dossier.
- [x] Recettes réelles (OpenCode ou Bob déjà connectés) toujours possibles : `--agents-reels`
  (`docs/recettes/scenario-poc-complet.md` mis à jour).
- [x] Essais unitaires des arguments (toutes les combinaisons d'options de `lancer`), sans
  lancement réel.

## Choix

**Appliquer les deux plutôt que refuser `--profil --agents-neufs`.** Refuser aurait été plus
simple côté pilote, mais l'isolation par défaut (point 2) doit de toute façon valoir avec
`--profil` : il fallait que Bobine sache isoler les agents sur un dossier de données imposé. Une
fois cela fait, la combinaison est simplement le défaut, et la seule vraie contradiction
(`--agents-reels` + `--agents-neufs`) est refusée. Côté app, le changement est petit et
générique : `--agents-neufs` vaut avec `--profil-temporaire` **ou** `--user-data-dir`, jamais sur
le vrai profil (sans l'un des deux, toujours ignoré, comme avant).

**Le HOME annoncé vient de Bobine.** Le dossier du profil temporaire est créé par Bobine
(`mkdtemp`) : le pilote ne peut pas le deviner. Bobine écrit au démarrage
`Agents isolés : dossier personnel <chemin>` (`AGENTS_HOME_LOG`) ; le pilote le lit dans sa sortie
(`bobine.log`, à partir de ce lancement) et l'écrit. Absente avec `--profil` : la version de
Bobine n'isole pas (avant cette fiche), le pilote l'arrête. Absente sur le profil temporaire : une
version plus ancienne, qui isole depuis la fiche 148 ; le pilote dit « jetable, chemin non
annoncé » et continue (l'app installée 1.2 reste pilotable).

## Plan

1. Caractérisation (verte sur le code d'origine) : lecture de chaque option de `lancer`,
   arguments pour toutes les combinaisons profil × dossier × trousseau, options sans effet sur les
   arguments, environnement pour profil × dossier × versions.
2. Essais rouges : isolation par défaut et avec `--profil`, `--agents-reels`, contradiction
   (sortie 2), lecture de la ligne de Bobine, annonce ; côté app, `--user-data-dir` +
   `--agents-neufs`.
3. App : `fresh-start.ts` (`freshAgents`, `dataDir`), `index.ts` (ligne du journal).
4. Pilote : `args.mjs` (`agents-reels`, `UsageError`, `checkLaunchOptions`), `instance.mjs`
   (`launchArgs`, `agentsHomeFromLog`, `agentsHomeReport`, `launch`), `pilote.mjs` (sortie,
   code de sortie).
5. Docs : `docs/pilote.md`, recette POC, cette fiche, index.

## Journal

- 2026-11-29 : fait. 10 essais de caractérisation/bug/cas limites dans
  `scripts/pilote/pilote.test.mjs` (dont un qui lance `pilote.mjs lancer` contradictoire : sortie
  2, rien d'écrit, aucune fenêtre), 1 dans `src/main/fresh-start.test.ts`. Rouges sur le code
  d'origine (`--agents-neufs` absent avec `--profil` ; `freshAgents` faux avec `--user-data-dir`),
  verts avec le correctif. Un essai existant change, et c'est voulu : « lancement : profil
  temporaire par défaut… » attend désormais `--agents-neufs` par défaut et avec `--profil`.
- Écart : l'isolation vaut pour toute l'instance (Git, `gh`, `glab`, `ssh` lancés par Bobine
  aussi), comme `--agents-neufs` depuis la fiche 148 ; dit dans `docs/pilote.md`.
- **Reste à faire** (point 4 du lot, pas petit) : sur un profil neuf sans accueil (`testRun`),
  Bobine démarre d'office l'agent par défaut de la conversation neuve (dossier neutre, fiche 093),
  et le Diagnostic démarre l'agent ; ne pas démarrer un agent qui demande une connexion suppose
  de le savoir avant de le lancer, et toucherait le démarrage de l'agent factice de tous les essais
  e2e. Avec l'isolation par défaut du pilote, cet agent démarre désormais sur un dossier personnel
  jetable : plus rien de réel n'est touché.
- Suites e2e concernées : `pilote` (lancement par défaut désormais avec `--agents-neufs`).

### 2026-11-30 — revue d'intégration (B2)

- **Décision du tech lead** : l'isolation par défaut des agents est gardée. Les procédures qui
  supposaient le vrai dossier personnel sont mises à jour (docs seulement) : recettes Bob rc1
  (`2026-11-19-recette-bob-rc1.md`), Bob 1.0 (`2026-11-24-recette-bob-1-0.md`), tour de table
  (`2026-11-25-recette-tour-de-table.md` : environnement, contre-recette, variante pilotée),
  exploration OpenCode (`2026-11-19-exploration-opencode-sol.md`), boucle « computer use » de
  `docs/pilote.md`, et l'aide d'`AGENTS.md`. Chaque fois : `--agents-reels` ajouté là où un vrai
  agent connecté est requis, avec la raison ; le texte d'origine (ce qui a été joué alors) reste.
- Non modifiés : les fiches et recettes jouées avec l'agent factice (248, 269), ou qui ne font que
  raconter un lancement passé (223, 238, 242, 2026-11-17) ; `scenario-poc-complet.md` l'avait déjà.

