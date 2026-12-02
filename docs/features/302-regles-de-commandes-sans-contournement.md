# 302 — Règles de commandes sans contournement, carte d'accord exacte

- **Statut** : fait, en relecture
- **Dépend de** : 034 (terminaux), 072 (accord des commandes), 126 (onglets de l'agent), 158
  (commande `bobine`), 215 (règles d'approbation globales)
- **Agents** : les deux — outils de l'app (`terminal_run`, `terminal_stop`) et règles « refusé
  partout » de l'agent ; rien de propre à un agent.

## Pourquoi

Chasse aux bugs 1.3 (`trouvailles/reste-securite.md`). Principe (consigne de Jérôme : tout ce que
Claude Code permet doit marcher) : **aucune capacité retirée** — commandes de plusieurs lignes,
commandes dans les onglets de l'utilisateur restent permises, avec accord. Ce qui est corrigé :

1. un refus posé par l'utilisateur (règle « refusé partout », fiche 215) se contournait par `&`
   seul, un retour chariot, un groupe `{ …; }`, un sous-shell ou une substitution ;
2. la carte d'accord de `terminal_run` ne disait pas exactement ce qui allait s'exécuter (un `\r`
   rendu comme une espace : deux commandes lues comme une) ni où (onglet de l'utilisateur où tourne
   `ssh`, une invite de mot de passe) ;
3. `terminal_stop` envoyait Ctrl+C dans un onglet de l'utilisateur sans demander ;
4. la commande `bobine` ouvrait le mauvais dossier avec `CDPATH` exporté, ou un nom en `-`.

## Critères d'acceptation

- [x] Chaque commande que le shell pourrait lancer est vérifiée contre les règles « refusé
  partout » : `&` seul (pas `&&`, `2>&1`, `&>`, `>&2`, `<&0`), `\r`, `\n`, `{ …; }`, `( … )`,
  `$( … )`, accents graves (même entre guillemets doubles), `<( … )`, mots réservés (`if`, `do`,
  `!`, `time`…), affectations en tête (`FOO=1 rm x`). Une partie refusée refuse la commande.
- [x] Pas de faux refus : le texte entre guillemets, les redirections, `$(( … ))`, le corps d'un
  heredoc ne sont pas des commandes. Les parties « telles que Bob les compare » (`commandParts`,
  propositions de règles dans les cartes de Bob) ne changent pas.
- [x] `terminal_run` accepte plusieurs lignes : la carte les montre numérotées, une par ligne, la
  tabulation visible (`⇥`) ; chaque ligne est tapée suivie d'Entrée. `\n`, `\r\n`, `\r` comptent
  pareil (un seul accord retenu). Les autres caractères de contrôle (échappements du terminal,
  Ctrl+U, retour arrière, C1…) sont refusés, sans carte.
- [x] `tab_id` d'un onglet de l'utilisateur : la carte nomme l'onglet ; s'il y tourne un programme,
  elle le nomme (« c'est ce programme qui recevra ce texte ») et elle est montrée à chaque fois
  (ni « toujours » ni l'accord de la conversation ne valent ; « toujours » n'est pas proposé). Si
  le programme change pendant la carte, rien n'est tapé.
- [x] `terminal_stop` dans un onglet de l'utilisateur : carte d'accord (programme nommé, ou « ce
  que vous tapez serait effacé » à l'invite) ; réponse tardive acceptée : Ctrl+C part si rien n'a
  changé. Onglets de l'agent : inchangé.
- [x] `bobine projet` ouvre `./projet` même avec `CDPATH` exporté, sur une seule ligne ; un nom de
  dossier en `-` (ou `-` seul) est un dossier, pas une option ni `OLDPWD`.
- [x] Testé en unitaires (pas de vrai agent) ; e2e à lancer sur GitHub.

## Plan

- `src/shared/shell-parts.ts` (nouveau) : `shellParts`, découpage « au plus large » (pile de
  contextes : guillemets, substitution, sous-shell, accents graves ; heredocs sautés ; `$(( ))`).
- `src/shared/approval-rules.ts` : `deniedPart` = parties de Bob (`commandParts`, inchangé) **puis**
  `shellParts` ; jamais moins strict qu'avant.
- `src/main/terminal/terminal-command.ts` (nouveau) : lignes, caractères de contrôle, affichage.
- `src/main/terminal/terminal-manager.ts` : `target()` (titre, ouvert par l'agent, programme).
- `src/main/mcp/command-approval.ts` : option `askEveryTime` (accord tardif : une fois).
- `src/main/terminal/terminal-tools.ts` : `terminal_run` et `terminal_stop`.
- `QuestionCard` : classe `question-text` (`white-space: pre-wrap`) pour les lignes.
- `src/main/command-line.ts` : `CDPATH= cd -P -- "$target"`, `./` devant un nom en `-`.
- Textes : `approvals.terminal.*` (fr, en), `appToolFamilies.terminal.approval`.

## Journal

- 2026-11-29 — Fait (lot de la chasse 1.3). Essais rouges des chasseurs rejoués sur `60d9ca7c` :
  7 rouges. Après : 5 verts ; les 2 restants attendaient un **refus** (`\r`, onglet de
  l'utilisateur occupé), écarté par décision du tech lead (« montrer, ne pas interdire ») et
  remplacés par des essais qui vérifient la carte (lignes numérotées, programme nommé) et que
  rien ne part sans accord.
- Écarts au plan / décisions :
  - `commandParts` (ce que Bob compare, et ce que proposent les cartes de règles de Bob) n'est
    **pas** modifié : on ne suppose rien du découpage de Bob. Le découpage plus large ne sert qu'à
    `deniedPart` (côté Bobine, plus strict).
  - Deux essais existants de `terminal-tools.test.ts` changent avec le comportement voulu :
    « plusieurs lignes refusées » (maintenant tapées une à une) et « arrêt : Ctrl+C » (onglet de
    l'utilisateur : après accord).
  - Hors périmètre (limite connue, comme Bob) : commandes enveloppées par un autre programme
    (`sudo rm`, `env rm`, `xargs rm`, `find -exec rm`, `sh -c "rm …"`) — la règle compare les
    premiers mots de chaque partie. *Repris par la fiche 318 (1.4) : enveloppes lues, doutes
    demandés à chaque fois.* Un commentaire `# ; rm x` compte comme une commande (faux refus
    possible, déjà le cas avant pour `\n`).
  - Une commande de plusieurs lignes retenue par « toujours » s'affiche sur une ligne dans
    Réglages (accords retenus) ; non modifié.
- Suites e2e à lancer sur GitHub : `terminal`, et celles des autorisations / règles d'approbation
  (`pnpm e2e --changed --dry-run` les liste).

### 2026-11-30 — revue d'intégration (B3)

- **Capacité rendue** : Ctrl+D (`\x04`, fin de saisie) part de nouveau au terminal par
  `terminal_run` (avant le lot, `\x04` passait) : seul sur sa ligne, montré « Ctrl+D » sur la carte
  (`visibleLine`), annoncé dans la description de l'outil et le message d'erreur. Jamais au milieu
  d'une ligne : readline l'y avale (effacement d'un caractère) et `rm\x04 -rf x` taperait
  `rm -rf x` sous les yeux de règles qui voient `rm\x04`. Contrôle testé sur le texte brut comme
  avant (`trim` enlèverait saut de page et tabulation verticale).
- **Restent refusés** : Ctrl+C (couvert par `terminal_stop`), Ctrl+L (efface l'écran sous les yeux
  de l'utilisateur ; `clear` fait pareil et se lit sur la carte), Ctrl+Z (suspend le programme :
  un éditeur arrêté perd son travail si l'onglet se ferme ; `terminal_stop` arrête), Échap et les
  séquences d'échappement.
- **Essais** : `terminal-command.test.ts` (nouveau : caractérisation des lignes, vides et
  contrôles refusés ; Ctrl+D seul, en fin de `cat > f`, collé à autre chose refusé ; affichage ;
  2000 entrées tirées au hasard, graine fixe) ; `terminal-run-approval.test.ts` (carte, frappe
  `\x04\r`, règles appelées, refus au milieu d'une ligne). Rouge sur le code d'origine : 5 essais.

### 2026-11-30 — revue d'intégration (commentaires)

- **Contournement prouvé puis corrigé** : un commentaire avec une apostrophe (`# it's`) ouvrait un
  guillemet dans `shellParts` ; toute la suite du script restait dans une seule partie et
  échappait aux règles « refusé partout » (`# it's\nrm -rf build` passait ; `commandParts` rend
  la commande entière, qui commence par autre chose). Désormais un `#` en début de mot (début du
  texte, après un blanc ou un métacaractère `;&|()<>` ou un accent grave) commence un commentaire
  jusqu'à la fin de la ligne, ou jusqu'à l'accent grave fermant entre accents graves ; pas dans un
  mot (`a#b`, URL), pas entre guillemets, pas dans `$#`, `${#x}`, ni échappé (`\#`).
- **Deux lectures réunies** : zsh interactif (sans `interactive_comments`, son défaut, où tape
  `terminal_run`) lit `#` à la lettre (`echo # ; rm x` y lance `rm x`) : `shellParts` fait la
  lecture sans commentaires (celle d'avant, inchangée) et, si le texte contient `#`, celle avec ;
  leurs parties sont réunies. Jamais moins strict qu'avant, par construction ; une partie de trop
  ne coûte qu'une demande d'accord.
- **Essais** : `shell-parts-comments.test.ts` (nouveau) : caractérisation (11 commandes sans faux
  refus, 4 refus déjà trouvés), 15 cas du bug rouges sur le code d'origine (après `;`, `&`, `|`,
  tabulation, dans `$( )`, `( )`, `{ }`, `if`, entre accents graves, sur la ligne d'un heredoc, CRLF,
  guillemet double), lecture littérale de zsh, 7 commandes courantes sans faux refus nouveau,
  parties exactes, 2000 commentaires tirés au hasard (graine fixe). La batterie du testeur B
  (`zz-revue-b-302`) donne le même résultat qu'avant (2 refus déjà connus : glob zsh, `# cleanup; rm`).

