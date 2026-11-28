/**
 * Skills Office de la Discussion (fiche 296), d'après le relevé R2 du 2026-11-28 sur OpenCode 2.3.0
 * (trace `__traces__/opencode-2.3.0/skills-office-appel-skill.ndjson`) : outil « skill »,
 * `kind: other`, entrée vide puis `{ id: "xlsx" }`, fin avec le contenu du skill ; aucune demande
 * d'autorisation. Le scénario ne l'appelle que si le skill est posé dans `.agents/skills` du
 * dossier de la session, puis écrit un classeur, et dit ce qu'il a reçu de Bobine (phrase des
 * outils dans la consigne, `PATH` des outils), pour que les essais le vérifient.
 */
import type { Scenario, Step } from './scenario.mts'

const SKILL_CALL = 'skill_xlsx'

/** L'outil « skill » d'OpenCode 2.3.0, message pour message (relevé R2). */
const openCodeSkill: Step[] = [
  {
    kind: 'update',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: SKILL_CALL,
      title: 'skill',
      kind: 'other',
      status: 'pending',
      locations: [],
      rawInput: {}
    }
  },
  {
    kind: 'update',
    update: {
      sessionUpdate: 'tool_call_update',
      toolCallId: SKILL_CALL,
      title: 'skill',
      kind: 'other',
      status: 'in_progress',
      locations: [],
      rawInput: { id: 'xlsx' }
    }
  },
  {
    kind: 'update',
    update: {
      sessionUpdate: 'tool_call_update',
      toolCallId: SKILL_CALL,
      status: 'completed',
      content: [
        {
          type: 'content',
          content: {
            type: 'text',
            text: '<skill_content name="xlsx">\n# Skill: xlsx\n</skill_content>'
          }
        }
      ],
      locations: [],
      rawOutput: { metadata: { name: 'xlsx', directory: '{cwd}/.agents/skills/xlsx' } }
    }
  }
]

/** Ce que l'agent a reçu de Bobine : la phrase des outils, et leur `PATH` (fiche 296). */
const received: Step = {
  kind: 'computed',
  build: ({ text }) => {
    const told = text.includes('Office tools are provided')
    const path = (process.env['PATH'] ?? '').split(':')[0]?.includes('office-tools') ?? false
    return [
      {
        kind: 'text',
        text: `\n\nOutils Office dans la consigne : ${told ? 'oui' : 'non'} ; dans le PATH : ${path ? 'oui' : 'non'}.`
      }
    ]
  }
}

export const skillsOfficeScenarios: Record<string, Scenario> = {
  'skills-office': {
    description:
      'Skills Office (fiche 296) : si `.agents/skills/xlsx/SKILL.md` est posé, ouvre le skill comme OpenCode 2.3.0 (« skill », `rawInput.id`), écrit `Budget_suivi.xlsx`, puis dit si la consigne et le PATH nomment les outils ; sinon, le dit',
    steps: [
      {
        kind: 'when-file',
        path: '.agents/skills/xlsx/SKILL.md',
        then: [
          ...openCodeSkill,
          { kind: 'opencode-write', path: 'Budget_suivi.xlsx', content: 'classeur factice\n' },
          { kind: 'text', text: 'J’ai créé **Budget_suivi.xlsx** avec le skill xlsx.' },
          received
        ],
        else: [
          { kind: 'text', text: 'Aucun skill « xlsx » dans .agents/skills : classeur fait sans.' },
          received
        ]
      }
    ]
  }
}
