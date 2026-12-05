import { describe, expect, it } from 'vitest'
import { commitDraftPrompt, draftFromReply, draftSoFar, DRAFT_LIMITS } from './commit-draft'

describe('draftFromReply (fiche 246)', () => {
  it('garde le texte, sans le bloc de code qui l’entoure', () => {
    expect(draftFromReply('```text\nfeat: add x\n\nBody.\n```', 'end_turn')).toEqual({
      message: 'feat: add x\n\nBody.'
    })
    expect(draftFromReply('  feat: add x \n', 'end_turn')).toEqual({ message: 'feat: add x' })
  })

  it('refus, arrêt, autre fin, vide, démesuré : la raison du repli', () => {
    expect(draftFromReply('no', 'refusal')).toEqual({ reason: 'refused' })
    expect(draftFromReply('', 'cancelled')).toEqual({ reason: 'stopped' })
    expect(draftFromReply('feat: x', 'max_tokens')).toEqual({ reason: 'failed' })
    expect(draftFromReply(' \n', 'end_turn')).toEqual({ reason: 'empty' })
    expect(draftFromReply('x'.repeat(DRAFT_LIMITS.replyChars + 1), 'end_turn')).toEqual({
      reason: 'too-long'
    })
  })
})

describe('commitDraftPrompt (fiche 246)', () => {
  it('consigne, notes, intention, fichiers cochés et diff ; un fichier retenu ne donne que son chemin', () => {
    const prompt = commitDraftPrompt({
      title: 'Ajoute le filtre',
      firstMessage: 'Ajoute le filtre par statut',
      memories: [
        { name: 'style', description: 'Commits', body: 'Conventional Commits in English.' }
      ],
      files: [
        { path: 'app.js', status: 'modified', diff: '+const a = 2' },
        { path: '.env', status: 'untracked', withheld: 'secret' },
        { path: 'big.json', status: 'modified', withheld: 'too-long', added: 900, removed: 3 }
      ]
    })
    expect(prompt.startsWith('<bobine_commit_message>')).toBe(true)
    expect(prompt).toContain('Reply with the commit message only')
    expect(prompt).toContain('Conventional Commits in English.')
    expect(prompt).toContain('<first_request>\nAjoute le filtre par statut\n</first_request>')
    expect(prompt).toContain('- app.js (modified)')
    expect(prompt).toContain('- .env (new, content withheld: may contain secrets)')
    expect(prompt).toContain('- big.json (modified, diff omitted: too long) +900 -3')
    expect(prompt).toContain('<diff>\n+const a = 2\n</diff>')
  })

  it('sans mémoire ni premier message : rien de ces blocs', () => {
    const prompt = commitDraftPrompt({
      title: '',
      memories: [],
      files: [{ path: 'a', status: 'modified' }]
    })
    expect(prompt).not.toContain('<user_notes>')
    expect(prompt).not.toContain('<first_request>')
    expect(prompt).not.toContain('<diff>')
  })

  it('donne le format réglé (fiche 312) : Conventional Commits par défaut, gitmoji sur demande', () => {
    const base = { title: '', memories: [], files: [{ path: 'a', status: 'modified' as const }] }
    expect(commitDraftPrompt(base)).toContain('use Conventional Commits in English')
    const plain = commitDraftPrompt({ ...base, style: { conventional: false, gitmoji: true } })
    expect(plain).toContain('without a type prefix, starting with a gitmoji')
    expect(plain).not.toContain('use Conventional Commits')
  })
})

describe('draftSoFar : le sujet reçu jusqu’ici (fiche 327, inc. 3)', () => {
  it('la première ligne non vide, sans l’ouverture d’un bloc de code, sans le corps', () => {
    expect(draftSoFar('')).toBe('')
    expect(draftSoFar('fea')).toBe('fea')
    expect(draftSoFar('\n  feat: add login  \n\nBody line')).toBe('feat: add login')
    expect(draftSoFar('```\nfix: typo\n```')).toBe('fix: typo')
    expect(draftSoFar('```text\n')).toBe('')
  })
})
