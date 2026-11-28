/**
 * Skills Office de l'espace Discussion (fiche 296, ADR-0079) : les skills `docx`, `xlsx`, `pptx`
 * et `pdf` publiés par Anthropic sous licence Apache 2.0, livrés avec l'app et posés dans le
 * dossier de chaque discussion quand l'utilisateur les active. Bobine vérifie leurs outils, ne les
 * installe jamais : s'il en manque, elle montre une commande **constante** que l'utilisateur colle
 * lui-même dans un terminal.
 *
 * Partagé par le main (pose, vérification) et le renderer (ligne des Réglages, ligne de la saisie).
 */

/** Les quatre skills livrés, dans l'ordre de l'affichage. */
export const OFFICE_SKILLS = ['docx', 'xlsx', 'pptx', 'pdf'] as const
export type OfficeSkill = (typeof OFFICE_SKILLS)[number]

/** D'où viennent les skills livrés (ADR-0079) : dépôt public, commit figé, date du commit. */
export const OFFICE_SKILLS_SOURCE = {
  repository: 'https://github.com/anthropics/skills',
  commit: 'e4bb5d960d87126ff3b3a8af1a104b7db67560ba',
  date: '2026-11-16'
} as const

/**
 * Schémas XSD des skills (`scripts/office/schemas`, ISO/IEC 29500, ECMA-376, Microsoft) livrés ou
 * non (R12) : leur droit de redistribution n'est écrit nulle part dans les fichiers, ils ne le sont
 * pas tant que ce n'est pas tranché. Sans eux, `validate.py` signale chaque partie en erreur ;
 * l'agent en est prévenu par sa consigne. Un essai vérifie que `vendor/office-skills` suit.
 */
export const XSD_SCHEMAS_SHIPPED = false

/**
 * Modules Python vérifiés (`importlib.util.find_spec`, sans les importer) et le nom du paquet que
 * la commande installe (affiché quand il manque).
 */
export const PYTHON_MODULES: readonly { module: string; package: string }[] = [
  { module: 'openpyxl', package: 'openpyxl' },
  { module: 'pandas', package: 'pandas' },
  { module: 'lxml', package: 'lxml' },
  { module: 'defusedxml', package: 'defusedxml' },
  { module: 'pypdf', package: 'pypdf' },
  { module: 'pdfplumber', package: 'pdfplumber' },
  { module: 'reportlab', package: 'reportlab' },
  { module: 'pptx', package: 'python-pptx' },
  { module: 'PIL', package: 'pillow' }
]

/** Bibliothèques npm de `docx` (Word neuf) et `pptx` (présentation neuve), vérifiées par fichier. */
export const NODE_MODULES = ['docx', 'pptxgenjs'] as const

/** Python le plus ancien que les scripts des skills acceptent (relevé : 3.9 en erreur de syntaxe). */
export const MIN_PYTHON: readonly [number, number] = [3, 10]

/**
 * Les deux commandes à copier (macOS), octet pour octet celles de la fiche 296. **Constantes** :
 * aucune valeur venue de l'utilisateur ni de la machine, seulement `$HOME` développé par son shell
 * (une valeur insérée pourrait la détourner, leçon de la fiche 293). Jamais traduites.
 */
const COMMAND_PYTHON =
  `python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else "Python 3.10 or newer is required")'` +
  ` && python3 -m venv "$HOME/Library/Application Support/Bobine/office-tools/python"` +
  ` && "$HOME/Library/Application Support/Bobine/office-tools/python/bin/python" -m pip install --only-binary :all: openpyxl pandas lxml defusedxml pypdf pdfplumber reportlab python-pptx pillow`
const COMMAND_NODE = ` && npm install --prefix "$HOME/Library/Application Support/Bobine/office-tools/node" --ignore-scripts --no-audit --no-fund docx pptxgenjs`
export const OFFICE_COMMAND_WITH_NODE = COMMAND_PYTHON + COMMAND_NODE
export const OFFICE_COMMAND_WITHOUT_NODE = COMMAND_PYTHON

/** La commande montrée : avec la partie Node seulement si `node` et `npm` sont trouvés. */
export const officeCommand = (node: boolean): string =>
  node ? OFFICE_COMMAND_WITH_NODE : OFFICE_COMMAND_WITHOUT_NODE

/** Page ouverte par « python.org » (navigateur de l'utilisateur ; Bobine ne télécharge rien). */
export const PYTHON_ORG_URL = 'https://www.python.org/downloads/macos/'

/** Ce que la ligne des Réglages peut ouvrir (canal `officeSkills:open`, valeur vérifiée). */
export const OFFICE_OPEN_TARGETS = ['tools', 'licenses', 'python'] as const
export type OfficeOpenTarget = (typeof OFFICE_OPEN_TARGETS)[number]

/** État des outils, tel que la ligne des Réglages le montre (une ligne principale à la fois). */
export type OfficeToolsState =
  /** Environnement Python dédié complet (et, avec Node, ses bibliothèques). */
  | { state: 'ready'; pythonVersion: string }
  /** Quelque chose manque ; la commande (avec ou sans Node) le pose. */
  | { state: 'missing'; missing: string[] }
  /** Aucun Python 3.10 ou plus trouvé : la commande échouerait, elle n'est pas montrée. */
  | { state: 'noPython' }

/** Ce que voit la ligne « Skills Office » (canal `officeSkills:status`). */
export interface OfficeSkillsStatus {
  /** macOS seulement tant que Linux et Windows ne sont pas relevés (R15). */
  supported: boolean
  /** Le réglage (préférence `officeSkills`). */
  enabled: boolean
  /** Outils vérifiés ; absent quand les skills sont désactivés (rien n'est vérifié) ou non pris en charge. */
  tools?: OfficeToolsState
  /** `node` et `npm` trouvés (commande avec sa partie Node ; sinon la ligne « Sans Node »). */
  node: boolean
  /** LibreOffice trouvé (facultatif ; sinon la ligne « Sans LibreOffice »). */
  libreOffice: boolean
  /** Un skill du même nom ailleurs (emplacement global d'un agent) : seulement son existence. */
  sameName?: { name: OfficeSkill; place: string }
  /** Dossier fixe des outils, `~` pour le dossier personnel (affichage seulement). */
  toolsDir: string
  /** Le dossier des outils existe (« Désactivé après usage » : « les outils restent dans… »). */
  toolsDirExists: boolean
}

/** Extensions des documents Office qui font proposer les skills dans une Discussion. */
const OFFICE_EXTENSIONS = ['.docx', '.xlsx', '.pptx', '.pdf']

/** Un nom de document Office (`.docx`, `.xlsx`, `.pptx`, `.pdf`, sans casse). */
export function isOfficeDocument(name: string): boolean {
  const lower = name.toLowerCase()
  return OFFICE_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

/** Nom de skill acceptable dans une marque ou un titre : court, sans espace ni caractère spécial. */
export const SKILL_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/** Clé de la marque posée par le main sur un appel d'outil qui ouvre un skill (jamais par l'agent). */
export const SKILL_META = 'bobine/skill'

/** Nom du skill ouvert par cet appel d'outil, d'après la marque du main ; `undefined` sinon. */
export function skillMarkOf(update: {
  _meta?: Record<string, unknown> | null
}): string | undefined {
  const mark: unknown = update._meta?.[SKILL_META]
  return typeof mark === 'string' && SKILL_NAME.test(mark) ? mark : undefined
}

/** Skill ouvert par un outil du fil (marque du main), gardé d'une mise à jour à l'autre. */
export function withSkill(
  update: { _meta?: Record<string, unknown> | null },
  kept?: string
): { skill?: string } {
  const skill = skillMarkOf(update) ?? kept
  return skill ? { skill } : {}
}
