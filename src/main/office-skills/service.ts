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
/**
 * Un chemin qu'on peut écrire dans la consigne de l'agent : absolu, sans caractère de contrôle (ni
 * retour à la ligne), sans accent grave ; sinon `undefined` (refusé plutôt qu'échappé à moitié).
 */
export function agentPath(path: string): string | undefined {
  return path.startsWith('/') && !/[\u0000-\u001f\u007f-\u009f`]/.test(path) ? path : undefined
}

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
  // Chemins mis dans la consigne : seulement des chemins absolus sans caractère de contrôle ni
  // accent grave (un nom de dossier piégé n'y écrit jamais d'instruction) ; sinon, rien.
  const python = agentPath(paths.python)
  if (report?.tools.state === 'ready' && python) {
    const modules = report.nodeModules ? agentPath(paths.nodeModules) : undefined
    const soffice = report.soffice ? agentPath(report.soffice) : undefined
    const node = modules ? `, Node modules are in \`${modules}\`` : ''
    const office = soffice ? ` and LibreOffice as \`${soffice}\`` : ''
    lines.push(
      `Office tools are provided: run Python as \`${python}\`${node}${office}. Use them as they are.`
    )
  }
  return lines.length ? lines.join('\n') : undefined
}

export class OfficeSkills {
  private readonly deps: OfficeSkillsDeps
  /** Par dossier de discussion : skills activés ou non au dernier lancement de son agent. */
  private readonly prepared = new Map<string, boolean>()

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

  /**
   * Le dernier lancement de l'agent de ce dossier a-t-il suivi le réglage actuel ? `undefined` :
   * aucun lancement préparé ici (rien à rattraper).
   */
  followsSetting(folder: string): boolean | undefined {
    const at = this.prepared.get(folder)
    return at === undefined ? undefined : at === this.deps.enabled()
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
    const on = enabled()
    this.prepared.set(folder, on)
    if (!on) {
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
