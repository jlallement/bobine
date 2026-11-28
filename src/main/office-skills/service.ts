/**
 * Skills Office de l'espace Discussion (fiche 296, ADR-0079) : ce que la ligne des Réglages
 * demande (état, vérification) et ce qui se passe avant chaque lancement de l'agent d'une
 * discussion (pose ou retrait des skills, chemin des outils dans sa consigne et son `PATH`).
 *
 * Quand Bobine vérifie : à l'ouverture de la page, sur « Vérifier », et avant chaque lancement de
 * l'agent d'une discussion (skills activés). Jamais en boucle ni en tâche de fond. Rien n'est
 * installé, téléchargé ni supprimé dans le dossier des outils.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { EnvChanges } from '../agent-config/api-keys'
import { XSD_SCHEMAS_SHIPPED, type OfficeSkillsStatus } from '@shared/office-skills'
import { abbreviateHome } from '@shared/presentation'
import { placeOfficeSkills, removeOfficeSkills } from './place'
import { checkTools, sameNameSkill, toolsPaths, type RunPython, type ToolsReport } from './tools'

export interface OfficeSkillsDeps {
  /** Dossier des skills livrés (un sous-dossier par skill). */
  bundle: string
  /** Dossier fixe des outils (`~/Library/Application Support/Bobine/office-tools`). */
  toolsDir: string
  home: string
  /** macOS seulement tant que Linux et Windows ne sont pas relevés (R15). */
  supported: boolean
  /** Le réglage, relu à chaque fois. */
  enabled: () => boolean
  /** `PATH` des agents (shell de connexion). */
  path: () => string | undefined
  /** Dossiers globaux où les agents installés lisent des skills (déclarés par leurs profils). */
  globalSkillDirs: () => readonly string[]
  run: RunPython
  hasMachinePython?: (path: string | undefined) => boolean
  libreOfficeApp?: string
}

/** Ce que le lancement de l'agent d'une discussion reçoit. */
export interface OfficeLaunch {
  /** Variables ajoutées à l'environnement de l'agent (`PATH`, `NODE_PATH`), outils prêts seulement. */
  env: EnvChanges
  /** Phrases ajoutées à la consigne de la Discussion (anglais, ADR-0014) ; absentes si rien posé. */
  context?: string
}

/**
 * Consigne ajoutée (anglais, ce qui va à l'agent n'est pas traduit) : les outils trouvés, et,
 * quand des skills de Bobine sont posés, qu'ils viennent sans leurs schémas.
 * Les schémas XSD des skills ne sont pas livrés (R12) : `validate.py` signale chaque partie en
 * erreur ; l'agent le sait plutôt que de « réparer » un fichier valide.
 */
export function officeContext(
  report: ToolsReport | undefined,
  paths: ReturnType<typeof toolsPaths>,
  /** Au moins un skill de Bobine est posé dans le dossier. */
  placed: boolean
): string | undefined {
  const lines =
    XSD_SCHEMAS_SHIPPED || !placed
      ? []
      : [
          'The Office skills in .agents/skills (docx, xlsx, pptx, pdf) come without their XSD schemas:',
          'scripts/office/validate.py reports every part as an error, so do not rely on it.'
        ]
  if (report?.tools.state === 'ready') {
    const node = report.nodeModules ? `, Node modules are in \`${paths.nodeModules}\`` : ''
    const soffice = report.soffice ? ` and LibreOffice as \`${report.soffice}\`` : ''
    lines.push(
      `Office tools are provided: run Python as \`${paths.python}\`${node}${soffice}. Use them as they are.`
    )
  }
  return lines.length ? lines.join('\n') : undefined
}

export class OfficeSkills {
  private readonly deps: OfficeSkillsDeps

  constructor(deps: OfficeSkillsDeps) {
    this.deps = deps
  }

  private get paths() {
    return toolsPaths(this.deps.toolsDir)
  }

  private check(): Promise<ToolsReport> {
    const { path, run, hasMachinePython, libreOfficeApp } = this.deps
    return checkTools({
      paths: this.paths,
      path: path(),
      run,
      ...(hasMachinePython ? { hasMachinePython } : {}),
      ...(libreOfficeApp ? { libreOfficeApp } : {})
    })
  }

  /** Texte de la licence des skills livrés (les quatre sont identiques, Apache 2.0). */
  licenseFile(): string {
    return join(this.deps.bundle, 'xlsx', 'LICENSE.txt')
  }

  /** Dossier des outils, s'il existe (« Afficher dans le Finder ») ; Bobine n'y touche pas. */
  existingToolsDir(): string | undefined {
    return existsSync(this.deps.toolsDir) ? this.deps.toolsDir : undefined
  }

  /** État de la ligne des Réglages ; vérifie les outils seulement si les skills sont activés. */
  async status(): Promise<OfficeSkillsStatus> {
    const { supported, enabled, toolsDir, home } = this.deps
    const on = enabled()
    const base: OfficeSkillsStatus = {
      supported,
      enabled: on,
      node: false,
      libreOffice: false,
      toolsDir: abbreviateHome(toolsDir, home),
      toolsDirExists: existsSync(toolsDir)
    }
    if (!supported || !on) return base
    const report = await this.check()
    const same = sameNameSkill(this.deps.globalSkillDirs(), home)
    return {
      ...base,
      tools: report.tools,
      node: report.node,
      libreOffice: !!report.soffice,
      ...(same ? { sameName: same } : {})
    }
  }

  /**
   * Avant le lancement de l'agent d'une discussion : skills posés (activés) ou retirés
   * (désactivés) dans son dossier, outils vérifiés. `basePath` : le `PATH` que l'agent aurait
   * sans les outils. Ne lève jamais.
   */
  async prepare(folder: string, basePath: string | undefined): Promise<OfficeLaunch> {
    const { supported, enabled, bundle } = this.deps
    if (!supported) return { env: {} }
    if (!enabled()) {
      removeOfficeSkills(folder)
      return { env: {} }
    }
    const placed = placeOfficeSkills(folder, bundle)
    const report = await this.check().catch(() => undefined)
    const ready = report?.tools.state === 'ready'
    const paths = this.paths
    const env: EnvChanges = ready
      ? {
          PATH: [
            join(paths.dir, 'python', 'bin'),
            ...(report.nodeModules ? [join(paths.nodeModules, '.bin')] : []),
            ...(basePath ? [basePath] : [])
          ].join(':'),
          ...(report.nodeModules ? { NODE_PATH: paths.nodeModules } : {})
        }
      : {}
    const posted = placed.refused === undefined && placed.kept.length < 4
    const context = officeContext(report, paths, posted)
    return { env, ...(context ? { context } : {}) }
  }
}
