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

## Critères d'acceptation

- [x] Une commande refusée partout est refusée à travers `sudo`, `doas`, `env` (y compris `-i`,
  `-u`, `-S`), `xargs`, `sh`/`bash`/`zsh`/`dash`/`ksh`/`fish -c`, `eval`, `su -c`, `nice`, `time`
  (mot du shell et `/usr/bin/time`), `nohup`, `command`, `exec`, `timeout`, `stdbuf`,
  `caffeinate`, `noglob`, `nocorrect`, `find -exec/-execdir/-ok/-okdir`, leurs options, leurs
  combinaisons et imbrications (jusqu'à 8 niveaux), et quand le nom est écrit autrement (chemin,
  guillemets, échappement, `$'…'`).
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
- [x] `commandParts` (ce que Bob compare, ce que proposent ses cartes de règles) n'est pas touché.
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

- **Essais rouges d'abord** : `command-wrappers.test.ts`, 59 contournements (sudo, doas, env,
  xargs, sh/bash/zsh -c, eval, su -c, nice, time, nohup, command, exec, timeout, stdbuf, noglob,
  find -exec, chemins et guillemets, règles de plusieurs mots, 8 imbrications). Rejoués sur le
  code d'origine (`deniedPart`) : **59 rouges sur 59**. Après : verts.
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
- **Limites connues** (hors périmètre, à reprendre si besoin) :
  - Commandes lues dans un fichier ou sur l'entrée (`bash script.sh`, `source x`, `curl … | sh`
    n'est que douteux), alias et fonctions du shell de l'utilisateur, `git -c alias.x='!rm'`,
    options globales avant une sous-commande (`git -C d push --force`).
  - Un motif ou une variable en **argument** n'est pas développé (`rm $X` face à `rm -rf` est
    douteux, `rm *` face à `rm -rf` ne l'est pas).
  - Le faux refus déjà connu (fiche 302) demeure : une ligne d'un heredoc qui commence par une
    commande refusée compte (découpage de Bob, `commandParts`, sur les retours à la ligne).
- Suites e2e touchées : `autorisation-commande`, `regles-approbation`, `terminal` — vertes en
  local le 2026-12-01 (`pnpm e2e autorisation-commande regles-approbation terminal`, sous le
  verrou partagé ; le lanceur ne les passe qu'en clair : aucune ne vérifie un rendu sombre). Elles
  ne montrent pas la carte « douteuse » (essais unitaires du main seulement).
