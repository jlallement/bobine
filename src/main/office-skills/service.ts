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
import type { OfficeSkillsStatus } from '@shared/office-skills'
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
  /**
   * Avis de licence livrés avec l'app (`THIRD-PARTY-NOTICES.md`) : licence des skills et mentions
   * d'Ecma, de Microsoft et du W3C de leurs schémas (« Licences », chasse 1.3).
   */
  notices?: string
}

/** Ce que le lancement de l'agent d'une discussion reçoit. */
export interface OfficeLaunch {
  /** Variables ajoutées à l'environnement de l'agent (`PATH`, `NODE_PATH`), outils prêts seulement. */
  env: EnvChanges
  /** Phrases ajoutées à la consigne de la Discussion (anglais, ADR-0014) ; absentes si rien posé. */
  context?: string
}

/**
 * Un chemin qu'on peut écrire dans la consigne de l'agent : absolu, sans caractère de contrôle (ni
 * retour à la ligne), sans accent grave ; sinon `undefined` (refusé plutôt qu'échappé à moitié).
 */
export function agentPath(path: string): string | undefined {
  return path.startsWith('/') && !/[\u0000-\u001f\u007f-\u009f`]/.test(path) ? path : undefined
}

export function officeContext(
  report: ToolsReport | undefined,
  paths: ReturnType<typeof toolsPaths>
): string | undefined {
  // Chemins mis dans la consigne : seulement des chemins absolus sans caractère de contrôle ni
  // accent grave (un nom de dossier piégé n'y écrit jamais d'instruction) ; sinon, rien.
  const python = agentPath(paths.python)
  if (report?.tools.state === 'ready' && python) {
    const modules = report.nodeModules ? agentPath(paths.nodeModules) : undefined
    const soffice = report.soffice ? agentPath(report.soffice) : undefined
    const node = modules ? `, Node modules are in \`${modules}\`` : ''
    const office = soffice ? ` and LibreOffice as \`${soffice}\`` : ''
    return `Office tools are provided: run Python as \`${python}\`${node}${office}. Use them as they are.`
  }
  return undefined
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

  /** Avis de licence livrés avec l'app, s'ils sont là (« Licences » les ouvre d'abord). */
  noticesFile(): string | undefined {
    const { notices } = this.deps
    return notices && existsSync(notices) ? notices : undefined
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
    placeOfficeSkills(folder, bundle)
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
    const context = officeContext(report, paths)
    return { env, ...(context ? { context } : {}) }
  }
}
