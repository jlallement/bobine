# 318 — Règles « refusé partout » à travers les enveloppes de commande

- **Statut** : fait, en relecture
- **Dépend de** : 215 (règles d'approbation globales), 302 (règles sans contournement : F8, sa
  limite connue)
- **Agents** : les deux — outils de l'app qui lancent des commandes (`terminal_run`, serveurs de
  dev, compilations) face aux règles « refusé partout » de l'agent ; rien de propre à un agent.

## Pourquoi

Feuille de route 1.4, élément 6 (F8 de la fiche 302). Une commande refusée partout par
l'utilisateur (`rm`, `git push --force`…) passait encore quand elle était **enveloppée** :
`sudo rm`, `env A=1 rm`, `xargs rm`, `sh -c "rm …"`, `nice`, `time`, `nohup`, `command`, `exec`,
`find -exec`, ou simplement écrite autrement (`/bin/rm`, `\rm`, `'r'm`, `$'\x72m'`). La règle ne
comparait que les premiers mots de chaque partie.

Consigne de l'utilisateur : de la sécurité, sans rendre Bobine inutilisable ; tout ce que propose
Claude Code doit marcher. Donc : **rien de nouveau n'est interdit** hormis ce que la règle
interdit déjà ; ce que Bobine ne sait pas lire est **demandé**, jamais laissé passer.

Changement de cap après la revue de sécurité (2026-12-01) : une liste de refus ne gagnera jamais
contre le shell. La protection réelle est la **carte d'accord**, qui montre le texte exact ; la
règle « refusé partout » est un **garde-fou contre les accidents, pas une barrière**. On couvre
les enveloppes courantes, on demande dans le doute, on ne fige jamais l'app, et on le dit dans
Réglages.

## Ce que la règle promet, et ce qu'elle ne promet pas

**Elle promet**, pour les commandes que Bobine lance avec ses outils (`terminal_run`, serveurs de
dev, compilations) :

- de refuser une commande refusée partout, même passée par une enveloppe courante (`sudo`,
  `doas`, `env`, `xargs`, `sh`/`bash`/`zsh -c`, `eval`, `nice`, `time`, `nohup`, `command`,
  `exec`, `timeout`, `find -exec`, `arch -arm64`, `xcrun -r`, `uv run`, `poetry run`,
  `bundle exec`, `direnv exec`, `nix-shell --run`, `dtrace -c`, `launchctl asuser`,
  `ssh-agent`…), affectations comprises après `env`, `sudo`, `doas` (tout mot
  avec `=`, même `env a-b=1` ou `env 'a b=1'`), en majuscules (`SUDO`, `BASH -c` : macOS ne
  distingue pas la casse), ou écrite autrement (`/bin/rm`, `\rm`, `'r'm`) ;
- de **demander à chaque fois**, sans « toujours », ce qu'elle ne sait pas lire, en citant le
  texte tapé ; y compris les tournures de zsh (shell par défaut de macOS) qui lancent du code :
  qualificatifs de glob avec `e` ou `+` (`*(e:…:)`, `*(e{…})`, `*(+fonction)`) et drapeau `e`
  d'une expansion (`${(e)…}`) ; une commande de plus de 16 Ko est demandée avec la raison « trop longue pour être
  vérifiée » ;
- de ne pas figer l'app : au-delà de 16 Ko, la commande est douteuse sans analyse ; en dessous,
  la lecture est linéaire (parenthèses de `$(( ))` appariées en un passage, scripts imbriqués
  bornés à 32 Ko lus en tout) ; les pires entrées connues se lisent en moins de 50 ms (essai de
  durée) ;
- de ne pas prendre pour des commandes les chemins ni les textes passés en option à un programme
  qu'elle ne lit pas (`pnpm exec eslint src/rm/x.ts`, `npx playwright test --grep "rm button"`,
  `ssh host cat /etc/curl/x`).

**Elle ne promet pas** (limites connues, la carte d'accord reste la protection) :

- **interprètes** : `perl -e 'system("rm x")'`, `python -c`, `node -e`, `ruby -e`,
  `osascript -e`, `awk 'BEGIN{system(…)}'`, `sed e`, `vim -c '!…'`, `git -c core.pager=…`,
  `tar --to-command=…` (revue C5) ;
- **alias, fonctions et tournures du shell interactif** : `alias f=rm`, `hash -p /bin/rm f`,
  `fc -s`, `r`, `^echo^rm` (revue C4) ;
- **scripts et fichiers** : `bash script.sh`, `source x` (ce qu'ils contiennent n'est pas lu) ;
  `… | sh` n'est que douteux ;
- **substitutions dans un heredoc non protégé** : `cat <<EOF` puis `$(rm x)` dans le corps (revue
  C6, déjà le cas en 1.4 avant cette fiche) ;
- **autres particularités de zsh** : seules celles qui lancent du code et qu'on repère
  sûrement (`*(e…)`, `*(+…)`, `${(e)…}`) sont douteuses ; un qualificatif de glob anodin avec `/`
  ou `[…]` (`*(/)`, `*(om[1])`) peut être demandé en trop (lu comme un sous-shell) ;
- **lanceurs lus de l'extérieur** : `uvx`, `uv tool run`, `pipx`, `pdm`, `hatch`, `pipenv`,
  `conda run`, `mise exec`, `asdf`/`rbenv`/`pyenv exec`, `op run`, `doppler run`,
  `aws-vault exec`, `nix develop -c`, `nix shell … -c` : douteux seulement s'ils nomment une
  commande refusée, comme `npx` ; `launchctl submit` et `lldb --` ne sont pas lus. Les options
  inconnues de `uv`, `poetry`, `bundle`, `xcrun`, `arch` rendent la commande douteuse ;
- **textes évalués en arithmétique** : tout texte littéral (guillemets simples, échappé) qui
  contient un indice (un nom collé à `[`) avec `$(` ou un accent grave avant son `]` est demandé,
  où qu'il soit (`printf -v`, `declare`, `read`, `<<<`, `$(( ))`), indices imbriqués compris ;
  un message de commit ordinaire (`'fix[cli]: handle `x`'`, `'[README] `pnpm test`'`) ne l'est
  pas ;
- **valeurs de variables** : ce qu'une variable contient n'est lu que dans un cas, l'évaluation
  arithmétique de bash (contre-revue C4) : une variable qui reçoit un texte avec `$(` ou un
  accent grave puis revient dans la commande rend celle-ci douteuse. Une valeur venue d'ailleurs
  (fichier, sortie d'une commande) n'est pas lue ;
- **PowerShell** (terminal par défaut sous Windows) : `` r`m ``, `iex 'rm x'`, `cmd /c rm x` —
  toute l'analyse est en syntaxe POSIX (revue C7) ;
- **options réordonnées** : la règle `rm -rf` n'arrête pas `rm -fr`, `rm -r -f`, `rm --recursive
  --force` ; `git push --force` n'arrête pas `git push -f`. C'est la comparaison mot à mot de Bob ;
  préférez une règle plus courte (`rm`) (revue C8) ;
- options globales avant une sous-commande (`git -C d push --force`), motifs et variables en
  **argument** (`rm *` face à `rm -rf`) ;
- programmes lus de l'extérieur (`ssh`, `watch`, `npx`, `pnpm exec`…) : la valeur d'une option
  n'y est lue comme une commande que pour `-c`, `-e`, `--command`, ou quand c'est un mot seul
  suivi d'autres mots (`npx -y rm x`, `uvx -q rm x` sont demandés ; `--grep "rm button"` non) ;
- les commandes que **l'agent lance lui-même** (son propre outil shell) : ce sont ses réglages qui
  décident ; la règle et le réglage « Toujours demander » ne valent que pour les outils de l'app.

À reprendre dans une fiche suivante : C6, C7, C8, et la réunion des deux lecteurs de shell
(`shell-words.ts` et `command-wrappers.ts`, revue Q5 : toute correction de lecture est à faire
deux fois tant qu'ils sont séparés).

## Critères d'acceptation

- [x] Une commande refusée partout est refusée à travers `sudo`, `doas`, `env` (y compris `-i`,
  `-u`, `-S`), `xargs`, `sh`/`bash`/`zsh`/`dash`/`ksh`/`fish -c`, `eval`, `su -c`, `nice`, `time`
  (mot du shell et `/usr/bin/time`), `nohup`, `command`, `exec`, `timeout`, `stdbuf`,
  `caffeinate`, `noglob`, `nocorrect`, `find -exec/-execdir/-ok/-okdir`, leurs options, leurs
  combinaisons et imbrications (jusqu'à 8 niveaux), et quand le nom est écrit autrement (chemin,
  guillemets, échappement, `$'…'`).
- [x] Chasse 1.4 : `$'…'` avec `\'` ne cache plus la suite (`echo $'a\'b'; rm x`), ni pour le
  découpage du shell ni pour `commandParts` ; `<<<` n'est pas un heredoc (`cat <<<"$(rm x)"`) ;
  `arch` (`-arm64`, `-x86_64`, `-e VAR=…`…), `xcrun -r`, `uv run`, `poetry run`, `bundle exec`,
  `direnv exec`, `nix-shell --run`, `dtrace -c`, `launchctl asuser`, `ssh-agent` sont lus comme
  des enveloppes ; les tournures de zsh qui lancent du code sont douteuses.
- [x] Une règle de plusieurs mots (`git push --force`) voit aussi à travers (`sudo git push
  --force`, `git push "--force"`).
- [x] Ce qui ne se lit pas avec certitude est **douteux** : nom de commande calculé (`$CMD`,
  `${X:-rm}`, `$(echo rm)`, accents graves), motif (`r?`, `r[m]`), accolades (`{rm,-rf,x}`),
  option d'enveloppe inconnue, script de `sh -c` calculé ou lu sur l'entrée (`… | sh`),
  imbrication trop profonde, programme qui lance des commandes sans qu'on sache les lire (`ssh`,
  `watch`, `npx`, `pnpm exec`…) **avec** une commande refusée dans ses arguments, mot calculé là où
  une règle de plusieurs mots se décide (`git push $FLAG`).
- [x] Une commande douteuse : la carte d'accord est montrée **à chaque fois**, avec la raison
  (`approvals.ruleUnsure`), sans « toujours » ni accord retenu ; un accord tardif vaut une fois
  (comme `askEveryTime`, fiche 302). Un refus sûr ailleurs dans la commande l'emporte.
- [x] Sans règle de refus, rien ne change. Les commandes ordinaires (pnpm, npm, git, docker,
  chemins avec espaces, guillemets, `sudo ls`, `sh -c "pnpm test"`, `command -v rm`, `"$(git
  rev-parse --show-toplevel)/scripts/verify"`…) ne sont ni refusées ni demandées en plus.
- [x] `commandParts` (ce que Bob compare, ce que proposent ses cartes de règles) n'est pas touché
  par cette fiche, sauf la lecture de `$'…'` corrigée par la chasse de la 1.4 (T1).
- [x] Testé en unitaires (analyse du texte, rien n'est exécuté) ; e2e `autorisation-commande`,
  `regles-approbation`, `terminal` en local.

## Plan

- `src/shared/shell-parts.ts` : `shellCommands`, le découpage de `shellParts` en texte brut, une
  substitution laissant la marque `$(…)` dans la commande qui la contient (le nom de
  `$(echo rm) -rf x` n'est pas connu, au lieu d'une partie `-rf x`).
- `src/shared/command-wrappers.ts` (nouveau) : lecture des mots (guillemets, échappements, `$'…'`,
  expansions, motifs, redirections retirées), nom de la commande, table des enveloppes et de leurs
  options (macOS et GNU), shells, `eval`, `su`, `find`, programmes « à lire » ; résultat : refus
  sûr ou doute.
- `src/shared/approval-rules.ts` : `deniedPart` = parties d'avant (inchangées, d'abord) puis
  enveloppes ; `commandRuleVerdict` (`denied` | `unsure`).
- Côté main, `deniedCommand` devient `commandRule` (le verdict) : `approval-rules-settings.ts`
  (`commandRuleOf`), `host-options.ts`, `agent-host(-options).ts`, `app-tools-bridge.ts` (avis
  dans le fil pour un refus, comme avant), `mcp/tools.ts`, `mcp/command-approval.ts` (douteuse :
  carte à chaque fois, raison ajoutée).
- Textes : `approvals.ruleUnsure` (fr, en). Pas de nouvelle dépendance.

## Journal

### 2026-12-01 — fait

- **Essais rouges d'abord** : `command-wrappers.test.ts`, 77 contournements (sudo, doas, env,
  xargs, sh/bash/zsh -c, eval, su -c, nice, time, nohup, command, exec, timeout, stdbuf, noglob,
  find -exec, chemins et guillemets, redirections collées, casse du nom, règles de plusieurs mots,
  imbrications). Rejoués sur le code d'origine (`deniedPart` de `1.4`) : **77 rouges sur 77**
  (chiffre vérifié par la revue ; la première version de la fiche disait 59, avant les 18 ajoutés
  en relisant). Après : verts.
- **Doutes** : 22 commandes qui ne s'analysent pas (même fichier) : demandées, jamais refusées ni
  laissées passer ; sans règle de refus, aucune n'est demandée en plus.
- **Non-régression** : 63 commandes ordinaires (pnpm, npm, git, docker, chemins avec espaces,
  guillemets, heredoc, `for`, `if`, redirections, `$(( ))`) ni refusées ni douteuses ; les
  essais existants (`shell-parts*.test.ts`, `approval-rules.test.ts`, 302) inchangés et verts.
- **Bout en bout côté main** : `terminal-run-approval.test.ts` (refus à travers 6 enveloppes, ni
  carte ni frappe ; carte douteuse à chaque fois, sans « toujours », raison affichée ; ordinaires
  comme avant) ; `command-approval.test.ts` (douteuse déjà autorisée ou « toujours » : carte
  quand même ; accord tardif une fois) ; `bob-approval-rules.test.ts` (verdict lu du fichier).
- Écarts au plan / décisions :
  - Au-delà de la liste demandée, quelques enveloppes courantes de la même famille sont lues
    (`doas`, `timeout`, `stdbuf`, `caffeinate`, `noglob`, `nocorrect`, `eval`, `su -c`,
    `find -exec`) ; le nom écrit autrement (`/bin/rm`, `\rm`) est traité comme une enveloppe.
  - Les programmes qui lancent des commandes sans qu'on lise leurs options (`ssh`, `watch`,
    `parallel`, `npx`, `pnpm exec`, `pnpm dlx`, `npm exec`, `arch`…) ne sont **pas refusés** :
    douteux seulement si leurs arguments nomment une commande refusée (sinon `pnpm exec eslint`
    serait demandé à chaque fois).
  - Un shell sans script (`bash` seul, `… | sh`, `bash -s`) est douteux (commandes lues sur
    l'entrée). `bash script.sh` ne l'est pas (un fichier, comme `./script.sh`).
  - Le doute signalé est le plus précis trouvé : pour `sh -c "$CMD"`, c'est `$CMD`.
  - Le verdict remplace la chaîne de `deniedCommand` (renommé `commandRule`) : un seul appel,
    une seule lecture du fichier de règles par commande.
  - Deux lecteurs de shell coexistent : `src/main/agent/shell-words.ts` et `command-writes.ts`
    (fiche 211 : ce qu'une commande écrit, pour la carte de risques, côté main, indulgent : une
    option inconnue y est sautée) et celui-ci (côté `shared`, à côté des règles, strict : une
    option inconnue est un doute, `$'…'`, casse, redirection collée). Les réunir demanderait de
    déplacer `shell-words.ts` dans `shared` et de rejouer la fiche 211 : laissé pour une fiche à
    part, si le tech lead le veut.
  - `e2e/catalog.mjs` : `shell-parts.ts` et `command-wrappers.ts` ajoutés aux sources de
    `regles-approbation` (pour `pnpm e2e --changed`).
- Limites connues : voir « Ce que la règle promet, et ce qu'elle ne promet pas ».
- Suites e2e touchées : `autorisation-commande`, `regles-approbation`, `terminal` — vertes en
  local le 2026-12-01 (`pnpm e2e autorisation-commande regles-approbation terminal`, sous le
  verrou partagé ; le lanceur ne les passe qu'en clair : aucune ne vérifie un rendu sombre). Elles
  ne montrent pas la carte « douteuse » (essais unitaires du main seulement).

### 2026-12-01 — revue de sécurité, puis changement de cap

Revue indépendante (`revue-318.md`) : pas prête en l'état. Corrigé, chaque point par un essai
rouge sur `1e1851c8` puis vert (`command-wrappers.test.ts`, « revue 318 », **35 rouges**) :

- **C1, casse des enveloppes** : `SUDO`, `ENV`, `XARGS`, `NOHUP`, `BASH -c`, `/bin/SH -c`,
  `FIND -exec` ; tables cherchées en minuscules. Essai : chaque enveloppe des tirages, en
  majuscules.
- **C2, affectations entre guillemets** lues par `env`, `sudo`, `doas` (`env 'A=1' rm x`,
  `env A\=1 rm x`) : option `assignments` de `Spec`. Pour le shell, `'A=1' ls` reste une commande.
- **Gel du main** (prioritaire) : au-delà de 16 Ko (`MAX_COMMAND_LENGTH`), douteuse sans analyse
  (40 Ko en moins de 50 ms ; avant : 13,5 s pour ces entrées) ; `other()` linéaire (premiers mots
  des règles, fenêtre de la plus longue) ; `find -exec` imbriqué borné par `MAX_DEPTH` (avant :
  débordement de pile) ; accolades lues en un passage ; redirections lues sans copier le texte.
  L'essai « juste sous la borne » n'est pas un vrai rouge sur l'ancien code (la constante n'y
  existait pas) ; le rouge de durée est celui des 40 Ko.
- **Faux positifs** : `bash --version`, `zsh --version`, `sh --help` ne sont plus demandés.
- **Q1** : la carte cite le passage tapé (`` `which rm` x ``, `sh -c "$CMD"`), jamais la marque
  interne `$(…)`, borné à 160 caractères. `shellCommands` garde la place de chaque partie dans le
  texte d'origine.
- **Q2** : une seule liste `RESERVED_WORDS` (`shell-parts.ts`), `time` et `repeat` lus comme des
  enveloppes.
- **Q4** : tirage de 500 textes de 200 à 2000 caractères (avec `SUDO`, `find -exec`, `ssh`) ;
  essais de casse et de durée.
- **Carte douteuse** : la raison n'est plus collée à la question mais montrée à part, mise en
  forme (`question-note` : icône, couleur d'avertissement, `role="note"`), par un champ `note` de
  la question que seule l'app pose (jamais lu des arguments de l'agent). Scénario factice
  `terminal-douteuse` ; e2e `autorisation-commande` : la carte, la raison, le texte cité, pas de
  « Toujours », refus sans lancement ; captures `318-a-carte-douteuse` en clair et en sombre.
- Déjà écrits et simples, gardés : `csh`/`tcsh`/`rbash`, `busybox`/`toybox`, `pkexec`,
  `fish --command=`, `su -lc`, `=rm` (zsh), `repeat`, `trap`, `function f { … }` ; `sandbox-exec`,
  `prlimit`, `xcrun`, `pwsh`, `cmd` douteux seulement s'ils nomment une commande refusée.
  **Retirés** (changement de cap) : les interprètes et `alias`/`hash`/`fc`/`r`/`^…^` (C4, C5),
  qui ajoutaient des cartes sans promesse tenable.
- **Réglages › Agents › Approbations** : sous les commandes refusées, une phrase dit que la règle
  évite les accidents mais n'est pas une barrière ; la carte d'accord reste la protection
  (`approvalRules.page.deniedLimit`, fr et en).

## Réglage « Toujours demander avant que Bobine lance une commande »

Ajouté au périmètre le 2026-12-01 (décision de l'utilisateur), dans des commits à part.

- **Où** : Réglages › Confidentialité, juste sous « Autorisations retenues » (les accords qu'elle
  met de côté). Libellé et aide en fr et en (`settings.privacy.askEveryCommand`), trouvable par la
  recherche des Réglages. Préférence `askEveryCommand`, **désactivée par défaut**.
- **Désactivée** : rien ne change.
- **Activée** : tous les outils de Bobine qui lancent une commande passent par `approveCommand`
  (terminal `terminal_run`, serveur de dev `preview_start`, compilations iOS `ios_build` et
  Android `android_build`) et y prennent le chemin `askEveryTime` déjà en place : la carte à
  chaque appel, même déjà autorisée dans la conversation ou retenue par « Toujours » ; « Toujours »
  n'est pas proposé ; aucun accord n'est retenu ; un accord tardif vaut une fois. Lue à chaque
  appel : la cocher ou la décocher vaut tout de suite, sans relancer l'agent.
- La règle « refusé partout » reste **prioritaire** : une commande refusée l'est, sans carte,
  avec ou sans le réglage.
- **Mode « Tout approuver » (fiche 213)** : il n'existe pas dans la 1.4 (fiche 213 reportée après
  la 1.0). Les seuls raccourcis qui sautent la carte d'une commande de l'app sont l'accord de la
  conversation et « Toujours cette commande ici » : le réglage passe devant les deux. Le jour où un
  « Tout approuver » arrivera, il devra passer par `approveCommand` (ou lire `askEveryCommand`)
  pour que le réglage passe devant lui aussi.
- **Essais** : `command-approval.test.ts` (désactivé ou absent : comme avant ; activé : carte
  malgré l'accord de la conversation et « toujours », sans « Toujours », rien de retenu même après
  coupure, accord tardif une fois, refus partout prioritaire, fille en lecture seule) ; par outil :
  `terminal-run-approval.test.ts` (activé / désactivé / refusé partout), `preview-tools.test.ts`
  (redemandé au second démarrage), `simulator-tools.test.ts` et `android-tools.test.ts` (réglage
  consulté à chaque compilation, rien de lancé sur un refus) ; `settings-store.test.ts`,
  `preferences.test.ts`, `PrivacySettings.test.tsx`. E2e `autorisation-commande` : scénario
  factice `terminal-deux-fois`, deux cartes, sans « Toujours », capture
  `318-b-toujours-demander-seconde-carte`.

### 2026-12-01 — seconde revue

« Fusionnable après deux retouches ». Chaque point, rouge sur `45a3261d` puis vert
(`command-wrappers.test.ts`, « seconde revue 318 », 18 rouges) :

- **R1** : après `env`, `sudo`, `doas`, tout mot avec `=` après sa première lettre est une
  affectation (`env a-b=1`, `env 'a b=1'`, `env 1=1`, `env -i a.b=1`, `sudo a-b=1`), comme
  `env` (GNU, BSD) qui ne valide pas le nom.
- **R2** : `arithmeticEnd` apparie les parenthèses une fois pour tout le texte (et la recherche
  d'une substitution dedans aussi) : `'$(('.repeat(5461)` passait en 1,1 s (2,2 s ici sous
  charge), moins de 50 ms maintenant. Plafond de travail de 32 Ko lus en tout pour les scripts
  imbriqués (`eval` répété : 265 ms avant). Essai de durée sur sept pires entrées sous la borne.
- **R3** : `other()` ne coupe plus les mots sur `/` ni sur la ponctuation : chaque mot est réduit
  à son nom de base, un texte avec blancs ou séparateurs est relu en commandes, et seule la tête
  d'une commande compte, hors option et valeur d'option (sauf `-c`, `-e`, `--command`). Plus de
  carte pour `src/rm/x.ts`, `--grep "rm button"`, `-t "git push --force is refused"`,
  `/etc/curl/x`, `"ls -la /tmp/rm"` ; `ssh hote 'rm -rf x'`, `ssh hote /bin/rm`,
  `ssh hote "cd a && rm x"`, `watch rm x`, `npx rm x`, `pnpm --filter app exec rm x`,
  `prlimit -- rm x` restent douteux. Toute la batterie rejouée.
- **Trop longue** : au-delà de 16 Ko (ou du plafond de travail), la carte dit « Commande trop
  longue pour être vérifiée… » (`approvals.ruleTooLong`, fr et en) au lieu de citer le début.
- **Libellé** : « Toujours demander avant que Bobine lance une commande » ; l'aide précise que les
  commandes de l'agent suivent ses propres réglages.

### 2026-12-01 — revue UI

- **Encadré de la carte douteuse** : même famille que le bandeau des cartes à risque (`.pc-risks`,
  fiches 194 et 211) : texte en `--text-2`, seule l'icône ambrée, bordure, `--radius-md`. Il passe
  dans le corps de la carte, au-dessus des choix : même bord gauche qu'eux (les 2 px d'écart
  disparaissent).
- **Texte** court, sans jargon ni commande répétée, et qui dit que « Toujours » n'est pas proposé
  (comme `riskNoAlways`) : « Bobine ne peut pas lire cette commande en entier, donc pas la comparer
  à vos commandes refusées. Elle vous la montre à chaque fois, sans « Toujours ». » ; le passage
  n'est cité, en `<code>`, que s'il n'est pas toute la commande (`ruleUnsurePart`) ; même forme
  pour `ruleTooLong` ; fr et en. La mise en garde est désormais une donnée (`CommandNote` : genre,
  passage) traduite par l'interface, plus une phrase toute faite du main.
- **« Toujours demander » actif** : une note discrète en bas de carte (`question-footnote`,
  `approvals.askEveryNote`) dit d'où vient l'absence de « Toujours ».
- **Réglages › Confidentialité** : le réglage a son titre, « Commandes de Bobine », au lieu d'être
  collé sous « Autorisé sans demander ». Libellé selon le glossaire (« outils de Bobine » ;
  « l'app » y désigne aussi l'app de l'utilisateur, « Lancer l'app ») : « Toujours demander avant
  que Bobine lance une commande ».
- **Page des approbations** : la phrase « garde-fou » est fusionnée avec l'aide des commandes
  refusées, un seul paragraphe `settings-after-card` ; texte : « C'est un garde-fou contre les
  accidents, pas une barrière : Bob peut écrire une commande autrement. Ce qui protège, c'est de
  lire la carte d'accord avant d'accepter. »
- **Pilote** : `pilote etat` affiche la raison (`Raison : …`, lue dans `question-note`).
- **Captures** (e2e `autorisation-commande`, clair et sombre, chacun aussi en Aurore) :
  `318-a-carte-douteuse`, `318-b-toujours-demander-seconde-carte`,
  `318-c-reglages-confidentialite`, `318-d-reglages-approbations` ; le panneau Terminal est fermé
  avant chaque capture (jamais l'invite réelle).

### 2026-12-02 — chasse technique de la 1.4

Rapport `chasse-1-4-tech.md` : chaque contournement exécuté pour de vrai sous `/bin/zsh -c` et
`/bin/bash -c` avec la règle `touch` refusée (fichier témoin créé). Corrigé à la cause, chaque
point par un essai rouge sur `f1d51651` puis vert (`command-wrappers-hunt.test.ts`, 63 rouges),
et rejoué dans les deux shells après le correctif (plus aucun contournement : refusé ou douteux).

- **T1 (majeur)** : `$'…'` contenant `\'` (`echo $'a\'b'; touch X`,
  `git commit -m $'don\'t' && git push --force`) : le `'` après `$` ouvrait un guillemet simple,
  fermé trop tôt, et toute la suite restait dans une partie. `$'…'` est désormais un contexte à
  part où `\` échappe le caractère suivant, dans `shell-parts.ts` (`ansi`) et dans
  `commandParts` (`approval-rules.ts`, seule retouche de ce lecteur : il découpait de travers une
  tournure courante d'un message de commit).
- **T2 (majeur)** : `<<<` (here-string) : au premier `<`, le heredoc était écarté, mais `<<"$(…)"`
  était relu au tour suivant comme un heredoc dont la substitution était le délimiteur, jamais
  lue. `<<<` est consommé d'un bloc ; les heredocs ordinaires (`<<EOF`, `<<-EOF`, `<<'EOF'`) sont
  lus comme avant.
- **T3** : `*(e:…:)`, `*(e{…})`, `*(+fonction)`, `${(e)…}` (aussi entre guillemets doubles) :
  douteux, la carte à chaque fois (`zshCode`, `shell-parts.ts`). Repérés hors guillemets simples et
  hors corps de heredoc (un `catch(e)` écrit par `cat <<'EOF'` n'est pas demandé), en temps
  linéaire (positions suivantes calculées une fois). Le `(` doit être collé à un mot, hors `=`
  (`a=(…)`, `=(cmd)`) ; un `:` avant le `e` est un modificateur (`*(:e)`), pas un qualificatif.
- **T4** : `arch` (options d'un tiret en plusieurs lettres : nouveau champ `words` de `Spec`),
  `xcrun` (`-r`, `--sdk`, `-sdk` ; `--find`, `--show-sdk-path` ne lancent rien : genre `none`),
  `uv run`, `poetry run`, `bundle exec`, `direnv exec`, `launchctl asuser|bsexec` (champ `sub` :
  la sous-commande qui lance, après les options globales), `ssh-agent` ; `nix-shell --run|--command`
  et `dtrace -c` (la valeur de l'option est une commande, lue comme un script). `arch` et `xcrun`
  quittent `OTHER_EXECUTORS`. Une option inconnue rend la commande douteuse, jamais permise en
  silence ; `uv run -m`, `--script` lancent Python (rien de nommé).
- Durée : essais de 16 Ko répétant chacune des nouvelles lectures (`a(`, `${(`, `$'\`, `<<<`,
  `arch -arm64`, `uv run`) en moins de 50 ms. `readOptions` découpé (`readWhole`) pour rester
  sous la complexité 40.
- Limites ajoutées à « ne promet pas » : autres particularités de zsh, lanceurs non lus.

### 2026-12-02 — contre-revue des correctifs de la chasse

Verdict « fusionnable » sur `204e8958` ; points mineurs corrigés ensuite, chacun par un essai
rouge sur `204e8958` puis vert (`command-wrappers-hunt.test.ts`, « contre-revue », 39 rouges),
puis `proof-fix.mts` (92 cas exécutés sous zsh et bash : aucun contournement) et `legit.mts`
(170 commandes légitimes : seul `arch -arm64 zsh` reste demandé, shell sans `-c` qui lit son
entrée, doute voulu).

- **C1** : `$'t\ouch'` : zsh retire le `\` d'un échappement inconnu, bash le garde. Le mot n'a
  pas de valeur sûre : il est calculé (`dynamic`), donc douteux en nom de commande ou dans une
  règle de plusieurs mots (`unknownEscape`, lu de gauche à droite : `\\o` n'en est pas un).
- **C2** : `*(P:x:e:'cmd':)` : les qualificatifs sont lus un à un (`zsh-code.ts`, nouveau),
  arguments délimités sautés (`P`, `u`, `g`, `f`), nombres (`L`, `a`, `m`, `c`, `Y`), `o`/`O`
  et leur lettre ; un argument qui ne se ferme pas est douteux.
- **C3** : `${(j.).e)…}` : les arguments délimités des drapeaux (`j s Z I g _`, `l r` jusqu'à
  trois) sont sautés ; `${(s:e:)x}` n'est plus pris pour le drapeau `e`.
- **C4** : documenté dans les limites et lu dans le cas simple (`arithmeticTaint`) :
  `a='x[$(cmd)]'; echo $((a))`, `(( a ))`, `[[ a -eq 0 ]]`, `typeset -i b=a` sont douteux.
- **C5** : lanceurs ajoutés à `OTHER_EXECUTORS` et `PACKAGE_RUNNERS` (`uv tool`, `nix
  develop|shell`).
- **Faux positifs** : `uv run --max-recursion-depth`, `--torch-backend`, `--check-url` ajoutées à
  la spec ; un `(` après un mot fait seulement de `!` ou `@`, ou une liste avec `|` ou `(` hors
  guillemets (motif de groupe, `@(a|b)`, `+(src|test)`) n'est pas une liste de qualificatifs
  (zsh ne lance rien : vérifié). `*(Lk+3)`, `*(mh-2)` ne sont plus pris pour `+fonction`.
- Lectures bornées (256 caractères par liste) : essais de durée de 16 Ko sous 50 ms.

### 2026-12-02 — contre-revue 2

Verdict « fusionnable » sur `b9e00030`, deux points mineurs corrigés, chacun par un essai rouge sur
`b9e00030` puis vert (`command-wrappers-hunt.test.ts`, « contre-revue 2 », 17 rouges) :

- **Indice littéral** : `printf -v 'x[$(…)]'`, `declare 'x[$(…)]=1'`, `read 'x[$(…)]'`,
  `$(( 'x[$(…)]' ))`, `read a <<< 'x[$(…)]'` puis `$((a))`, `a=( '…' )` : tout mot littéral (et
  toute cible de redirection, lue à part par `WordReader.targets`) qui contient `[` puis `$(` ou un
  accent grave rend la commande douteuse (`LITERAL_SUBSCRIPT`). Une vraie substitution porte la
  marque `$(…)` et n'est pas concernée : `[ "$(git status)" = "" ]` reste passant.
- **Lanceurs façon `npx`** : après une option, un mot seul qui commence une règle de refus et qui
  est suivi d'autres mots compte comme la commande (`uvx -q rm …`, `pipx run --verbose rm …`,
  `npx --yes rm …`) ; `--grep "rm button"` reste passant (plusieurs mots dans la valeur).
- Rejeux : `proof-fix.mts` sur `cases-fix.txt` et `cases-fix2.txt` (zsh et bash) sans
  contournement ; `legit.mts` et `legit2.mts` sans nouvelle commande demandée.

### 2026-12-02 — essais de durée sans seuil fragile

L'essai « `${(` répété : moins de 50 ms » est tombé à 62,9 ms dans un `verify` d'intégration, sur
une machine très chargée (tests en 385 s au lieu d'environ 100). Tous les essais de durée de cette
fiche et de la chasse mesurent désormais la **croissance** du temps de 4 à 16 Ko
(`linear-time.testing.ts`) : linéaire, × 4 environ ;
quadratique, × 15 à 18. Seuil × 10, plus un plafond absolu de 500 ms pour un gel franc. Les
mesures des deux tailles durent autant (une vingtaine de millisecondes : la courte entrée lue
quatre fois plus souvent), alternées, meilleur de sept, jusqu'à trois tentatives : sur une machine
chargée, une fenêtre courte échappe plus souvent aux interruptions qu'une longue, ce qui gonflait
la croissance jusqu'à × 14 pour une lecture linéaire. À durée égale : × 4 environ, même sous
charge. Un essai de la méthode montre
qu'elle sépare une lecture linéaire d'une quadratique (`linear-time.test.ts`). Les essais au-delà
de 16 Ko (douteux sans analyse) mesurent la croissance de 20 à 80 Ko. Pour gagner de la marge,
l'analyse des enveloppes lit les commandes et les tournures de zsh d'un seul passage
(`readShell`) : 19 ms environ au lieu de 30 sur la pire entrée.

### 2026-12-02 — contre-revue 3

« Fusionnable, avec un faux positif à corriger » sur `9a7ff1a2`. L'indice littéral prenait tout
`[` suivi plus loin d'un accent grave ou d'un `$(` : `git commit -m 'fix[cli]: handle `--version`'`,
`'docs: [README] mention `pnpm test`'`, `gh pr create --body 'Closes [#12]. Run `pnpm test`…'`,
`'refactor: arr[i] now uses $(nproc)'` devenaient douteux. Corrigé, chaque point rouge sur
`9a7ff1a2` puis vert (`command-wrappers-hunt.test.ts`, « contre-revue 3 ») :

- **Faux positif** : un nom collé au `[`, et la substitution avant le `]` qui le ferme (forme
  proposée par la relecture) ; les cinq messages passent.
- **Indice imbriqué** (`x[a[0]+$(…)]`) : lu en comptant les crochets (`literalSubscript`), au lieu
  de compter tout `[` intérieur comme douteux, ce qui aurait pris du code cité ordinaire
  (`python3 -c 'print(d[k[0]])'`, `jq '.a[.b[0]]'`). Un indice plus long que 256 caractères,
  jamais fermé, est douteux si une substitution suit dans le mot. Lecture linéaire (essais de
  croissance, dont `a[` répété suivi d'une substitution).
- Rejeux : `proof-fix.mts` (zsh et bash) sans contournement ; `legit*.mts` sans nouvelle commande
  demandée (les cinq messages de `legit3.mts` passent) ; `diff.mts` sur 152 355 commandes face à
  `b9e00030` : aucune plus lâche, 6 « autres » au lieu de 22.

### 2026-12-02 — méthode de durée en temps processeur

Le `verify` d'intégration a montré l'autre sens du défaut : sous une charge de 58, l'essai de la
méthode a mesuré une lecture **quadratique** à × 5,6, donc passée pour linéaire. En temps écoulé,
une interruption tombée sur une seule des deux tailles fausse le rapport dans un sens ou dans
l'autre, quelles que soient les fenêtres. `growth()` mesure désormais le **temps processeur du fil**
(`process.threadCpuUsage`, Node 24 et plus) : le temps passé à attendre le processeur ne compte
plus. Mêmes lectures enchaînées pour les deux tailles (la courte dure quelques millisecondes),
neuf mesures de chaque taille intercalées, le minimum de chacune ; plus de nouvelle tentative. Le
seuil (× 10) et le plafond (500 ms) sont inchangés.

Preuve sous charge (douze `yes` en parallèle, arrêtés ensuite par leur PID, charge de 23 à 49) :
`linear-time.test.ts` 20 fois, puis ce fichier avec `command-wrappers.test.ts` et
`command-wrappers-hunt.test.ts` 20 fois (479 essais) : **0 échec** dans les deux sens. Rapports
mesurés sous cette charge : 3,5 à 5,6 pour les lectures de la fiche 318, 15,5 pour la lecture
quadratique de l'essai.

**2026-12-02 — « échoue sous charge » (branche `1.4-hunt-flaky`).** L'échec signalé
(« `${(` répété : moins de 50 ms », 54 à 63 ms mesurés) venait de branches de lot coupées
avant 0c3f51ac (`1.4-312`, `1.4-316`, `1.4-319`) : l'ancienne borne absolue en temps écoulé.
Sur `1.4`, elle est déjà remplacée par la croissance en temps processeur. Restait un risque de
même nature : deux essais de `command-wrappers.test.ts` enchaînaient quatre mesures dans un seul
essai, et leur temps écoulé s'additionnait sous la charge (7,5 s sur les 15 s du délai, à une
charge de 61). Ils deviennent `it.each`, une mesure par essai : vérifications inchangées
(rapport < 10, plafond de 500 ms en temps processeur, verdicts). Preuves : mutation
`LIMIT = 1_000_000_000` dans `zsh-code.ts` → rouge (rapport 15,7, charge 58) ; sous une charge
de 45 à 100, deux passages des trois fichiers de durée pendant un `verify`, verts, 3,3 s au plus
par essai de lecture (7,5 s pour l'essai quadratique de la méthode, délai de 30 s).
