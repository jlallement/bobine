/**
 * Shell des terminaux de l'app essayée, isolé de la configuration de l'utilisateur (fiche 115,
 * journal du 2026-12-02). Le terminal intégré lance le shell de connexion de l'utilisateur
 * (`$SHELL -l`) : ses fichiers de démarrage (oh-my-zsh, invites, questions) faisaient partie de
 * l'essai. La demande de mise à jour d'oh-my-zsh (« Would you like to update? [Y/n] ») avalait le
 * premier caractère tapé (`sleep 30` devenait `leep 30`) : la suite `session` tombait, sur
 * n'importe quel code.
 *
 * - zsh : `ZDOTDIR` vers un dossier d'essai où un `.zshrc` vide (pas d'assistant de premier
 *   lancement) remplace ceux de l'utilisateur ; les fichiers du système (`/etc/zprofile`, qui
 *   règle le PATH) restent lus, comme pour tout le monde.
 * - autre shell (bash…) : zsh du système s'il existe, avec le même `ZDOTDIR` ; sinon bash sans
 *   profil ni rc (`--noprofile --norc`), par un petit lanceur qui garde le nom `bash` (le terminal
 *   reconnaît son shell à ce nom). `HOME` n'est pas touché : d'autres essais en dépendent.
 * - en filet : la mise à jour automatique d'oh-my-zsh coupée, si jamais il était chargé.
 * - témoin (`SHELL_WITNESS`) : le terminal d'un essai prouve qu'il tourne dans le shell isolé.
 *
 * Utilisé par toutes les apps essayées : suites e2e (`NEUTRAL_ENV`), pilote, app packagée du Mac
 * (`packaged.mjs`) ; `packaged-installed.mjs`, autonome, en garde une copie vérifiée à l'identique
 * (`scripts/e2e-shell-isolation.test.mjs`).
 *
 * Seulement dans l'environnement de l'app lancée par les essais : l'app ne lit aucune de ces
 * variables elle-même, rien ne change pour l'utilisateur réel.
 */
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, join, posix } from 'node:path'

/** Variables d'oh-my-zsh qui coupent sa vérification de mise à jour et sa question. */
export const OMZ_QUIET = { DISABLE_AUTO_UPDATE: 'true', DISABLE_UPDATE_PROMPT: 'true' }

/**
 * Témoin du shell isolé : posé par le `.zshrc` d'essai et par le lanceur de bash, jamais par la
 * configuration de l'utilisateur. Un terminal qui l'affiche a lu le dossier d'essai, donc pas le
 * `.zshrc` réel (zsh ne lit que celui de `ZDOTDIR`). L'app ne le lit pas.
 */
export const SHELL_WITNESS = { name: 'BOBINE_E2E_SHELL', value: 'isole' }

/**
 * Commande tapée dans le terminal d'un essai : elle écrit `bob-42-isole` sans que la ligne tapée
 * (renvoyée en écho) le contienne. Dans le shell réel de l'utilisateur : `bob-42-` seul.
 */
export const ISOLATED_PROBE = {
  command: `echo bob-$((6*7))-$${SHELL_WITNESS.name}\r`,
  expected: `bob-42-${SHELL_WITNESS.value}`
}

/**
 * Environnement d'un shell isolé dans `dir`, pour le shell de l'utilisateur `userShell`. Pur :
 * `exists` dit si un fichier existe (zsh du système), `platform` le système.
 *
 * Windows : rien à isoler ici. Le terminal intégré y lance PowerShell (`terminal-shell.ts`), qui
 * ne lit ni `SHELL`, ni `ZDOTDIR`, ni les fichiers de zsh ou de bash ; ces variables n'y feraient
 * rien (CI Windows, chasse 1.4). Ailleurs, chemins POSIX.
 */
export function isolatedShellEnv(dir, userShell, exists = existsSync, platform = process.platform) {
  if (platform === 'win32') return {}
  const zdotdir = posix.join(dir, 'zdotdir')
  if (basename(userShell ?? '') === 'zsh') return { ZDOTDIR: zdotdir, ...OMZ_QUIET }
  if (exists('/bin/zsh')) return { SHELL: '/bin/zsh', ZDOTDIR: zdotdir, ...OMZ_QUIET }
  return { SHELL: posix.join(dir, 'bin', 'bash'), ZDOTDIR: zdotdir, ...OMZ_QUIET }
}

/**
 * Écrit le dossier d'essai : `zdotdir/.zshrc` sans autre configuration que le témoin, et le
 * lanceur de bash sans profil ni rc (qui pose aussi le témoin). `path` (pilote, chasse 1.4) : le PATH que garde le shell de connexion (`zdotdir/.zprofile`),
 * celui du terminal qui a lancé l'essai ; sans lui, les outils que le `.zprofile` de
 * l'utilisateur ajoute (Homebrew…) manqueraient aux agents réels.
 */
export function prepareIsolatedShell(dir, { path } = {}) {
  mkdirSync(join(dir, 'zdotdir'), { recursive: true })
  const witness = `${SHELL_WITNESS.name}=${SHELL_WITNESS.value}`
  writeFileSync(
    join(dir, 'zdotdir', '.zshrc'),
    `# Shell des essais e2e : aucune configuration.\nexport ${witness}\n`
  )
  if (path) {
    const quoted = `'${path.replaceAll("'", "'\\''")}'`
    writeFileSync(join(dir, 'zdotdir', '.zprofile'), `export PATH=${quoted}\n`)
  }
  mkdirSync(join(dir, 'bin'), { recursive: true })
  const bash = existsSync('/bin/bash') ? '/bin/bash' : 'bash'
  writeFileSync(
    join(dir, 'bin', 'bash'),
    `#!/bin/sh\n${witness}; export ${SHELL_WITNESS.name}\nexec ${bash} --noprofile --norc "$@"\n`
  )
  chmodSync(join(dir, 'bin', 'bash'), 0o755)
  return dir
}
