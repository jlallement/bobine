/**
 * Dossier temporaire propre à chaque passage de `vitest` (fiche 041) : les tests créent beaucoup de
 * dossiers jetables (`mkdtempSync(join(tmpdir(), …))`) ; ils vont tous ici et disparaissent à la
 * fin, au lieu de s'accumuler par milliers dans le dossier temporaire du système.
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export default function setup(): () => void {
  const dir = mkdtempSync(join(tmpdir(), 'bobine-vitest-'))
  if (process.platform === 'win32') {
    // Sous Windows (fiche 229) : `os.tmpdir()` lit `TEMP`/`TMP`, pas `TMPDIR`. Et le dossier
    // temporaire peut s'y écrire en noms courts 8.3 (`C:\Users\RUNNER~1\…` sur GitHub), alors que
    // git et l'app rendent les noms longs : le dossier des essais est donné en noms longs.
    const long = realpathSync.native(dir)
    process.env['TEMP'] = long
    process.env['TMP'] = long
    process.env['TMPDIR'] = long
  } else process.env['TMPDIR'] = dir
  // Cache de compilation de Node pour les processus que lancent les essais (fiche 345) : l'agent
  // factice est en TypeScript, et chaque lancement le retranspilait (près de la moitié de ses
  // 0,4 s de processeur au démarrage). Une centaine d'essais en lancent plusieurs ; sur une
  // machine chargée, ce travail répété suffisait à faire passer un essai au-delà de son délai.
  // Hors du dossier du passage : un agent arrêté l'écrit encore en sortant, après la fin de
  // vitest. Une entrée par contenu de fichier (Node) : rien de périmé d'un passage à l'autre.
  process.env['NODE_COMPILE_CACHE'] ??= join(
    process.cwd(),
    'node_modules',
    '.cache',
    'node-compile-cache'
  )
  return () => rmSync(dir, { recursive: true, force: true })
}
