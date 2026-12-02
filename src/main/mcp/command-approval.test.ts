import { describe, expect, it, vi } from 'vitest'
import type { CommandMemory } from '../approvals'
import { t as translate } from 'i18next'
import { alwaysInProject, approveCommand, type CommandApproval } from './command-approval'
import type { ToolContext } from './tools'

function setup(answer: string[] | null | 'late', always?: CommandMemory) {
  const late: ((choices: string[] | null) => void)[] = []
  const told: string[] = []
  const context: ToolContext = {
    workspace: '/projet',
    conversationId: 'c1',
    ask: vi.fn(async (_args, onLate) => {
      if (onLate) late.push(onLate)
      return answer
    }),
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: (text) => told.push(text)
  }
  const session = new Set<string>()
  const approval = (command: string): CommandApproval => ({
    workspace: '/projet',
    command,
    question: `Lancer ${command} ?`,
    header: 'Terminal',
    allow: 'Lancer',
    allowDescription: 'Dans un onglet du terminal.',
    session,
    key: command,
    ...(always ? { always } : {}),
    texts: { retry: 'relance', refusedByUser: 'non', pending: 'attends', refused: 'refusé' }
  })
  return { context, session, approval, late, told }
}

function memory(): CommandMemory & { list: string[] } {
  const list: string[] = []
  return {
    list,
    has: (workspace, command) => list.includes(`${workspace}:${command}`),
    add: (workspace, command) => list.push(`${workspace}:${command}`)
  }
}

describe('approveCommand (fiche 072)', () => {
  it('le choix « toujours » dit qu’il ne vaut que pour cette commande (fiche 247, D5)', async () => {
    const t = setup(null, memory())
    await approveCommand(t.context, t.approval('pnpm dev'))
    const option = vi
      .mocked(t.context.ask)
      .mock.calls[0]?.[0].options.find((o) => o.label === alwaysInProject())
    // Recette du 2026-11-17 : « Toujours dans ce projet » laissait croire à tout le dossier.
    expect(option?.label).toBe('Toujours cette commande ici')
    expect(option?.description).toContain('cette commande exacte')
  })

  it('trois choix ; « Toujours cette commande ici » retenu pour ce dossier seulement', async () => {
    const always = memory()
    const t = setup([alwaysInProject()], always)
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
    const options = vi.mocked(t.context.ask).mock.calls[0]?.[0].options.map((o) => o.label)
    expect(options).toEqual(['Lancer', alwaysInProject(), 'Refuser'])
    expect(always.list).toEqual(['/projet:pnpm dev'])
    // Autre conversation du même dossier : plus de question.
    const other = setup(null, always)
    expect(await approveCommand(other.context, other.approval('pnpm dev'))).toBeUndefined()
    expect(other.context.ask).not.toHaveBeenCalled()
    // Autre commande : la question revient.
    expect(await approveCommand(other.context, other.approval('rm -rf dist'))).toMatchObject({
      content: [{ type: 'text', text: 'refusé' }]
    })
  })

  it('« Lancer » : seulement pour cette conversation, rien de retenu', async () => {
    const always = memory()
    const t = setup(['Lancer'], always)
    await approveCommand(t.context, t.approval('make'))
    await approveCommand(t.context, t.approval('make'))
    expect(t.context.ask).toHaveBeenCalledTimes(1)
    expect(always.list).toEqual([])
  })

  it('sans mémoire « toujours » : deux choix, comme avant', async () => {
    const t = setup(['Lancer'])
    await approveCommand(t.context, t.approval('make'))
    const options = vi.mocked(t.context.ask).mock.calls[0]?.[0].options.map((o) => o.label)
    expect(options).toEqual(['Lancer', 'Refuser'])
  })

  it('réponse tardive « toujours » : retenue, l’agent est prévenu', async () => {
    const always = memory()
    const t = setup('late', always)
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toMatchObject({
      content: [{ type: 'text', text: 'attends' }]
    })
    t.late[0]?.([alwaysInProject()])
    expect(always.list).toEqual(['/projet:pnpm dev'])
    expect(t.told).toEqual(['relance'])
  })

  it('refus : résultat en erreur, marqué refusé pour la carte (fiche 122)', async () => {
    const t = setup([translate('approvals.refuse')])
    expect(await approveCommand(t.context, t.approval('npm test'))).toEqual({
      content: [{ type: 'text', text: 'refusé' }],
      isError: true,
      refused: true
    })
  })
})

describe('approveCommand : commandes refusées partout par l’agent (fiche 215, recette QA)', () => {
  it('refusée sans question ni lancement, même autorisée « toujours » ici', async () => {
    const always = memory()
    always.add('/projet', 'npm test && node --version')
    const t = setup(['Lancer'], always)
    t.context.commandRule = (command) =>
      command.includes('node --version') ? { kind: 'denied', part: 'node --version' } : undefined
    const result = await approveCommand(t.context, t.approval('npm test && node --version'))
    expect(result).toMatchObject({ refused: true, isError: true })
    expect(JSON.stringify(result)).toContain('node --version')
    expect(t.context.ask).not.toHaveBeenCalled()
    // Une commande que les règles ne refusent pas suit le chemin habituel.
    expect(await approveCommand(t.context, t.approval('npm test'))).toBeUndefined()
    expect(t.context.ask).toHaveBeenCalledTimes(1)
  })
})

describe('fille d’un rôle en lecture seule (relecture fiche 223)', () => {
  it('un accord « toujours dans ce projet » ne vaut pas : la commande est demandée, sans ce choix', async () => {
    const always = memory()
    always.add('/projet', 'npm test')
    const s = setup(['Lancer'], always)
    const result = await approveCommand({ ...s.context, readOnly: true }, s.approval('npm test'))
    expect(result).toBeUndefined()
    expect(s.context.ask).toHaveBeenCalledTimes(1)
    const asked = vi.mocked(s.context.ask).mock.calls[0]?.[0]
    expect(asked?.options.map((o) => o.label)).not.toContain(alwaysInProject())
  })
})

/**
 * Cartes d'une même commande (fiche 307, T1 de la recette 1.3.0-beta.2, OpenCode 2.3.0) : l'agent
 * rappelle `terminal_run` avec la même commande alors que la première carte attend encore
 * l'utilisateur (réponse tardive). Chaque appel ouvrait sa carte : deux cartes identiques, la
 * seconde restait armée après « Lancer » sur la première et son « Refuser » relançait un tour.
 */
function deferred() {
  const late: ((choices: string[] | null) => void)[] = []
  const told: string[] = []
  // Réponses des cartes, dans l'ordre ; une promesse en attente pour une carte encore ouverte.
  const answers: (string[] | null | 'late' | Promise<string[] | null | 'late'>)[] = []
  const ask = vi.fn(async (_args: unknown, onLate?: (choices: string[] | null) => void) => {
    if (onLate) late.push(onLate)
    return (await answers.shift()) ?? 'late'
  })
  const context: ToolContext = {
    workspace: '/projet',
    conversationId: 'c1',
    ask,
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: (text) => told.push(text)
  }
  const sessions = { c1: new Set<string>() }
  const approval = (command: string, extra: Partial<CommandApproval> = {}): CommandApproval => ({
    workspace: '/projet',
    command,
    question: `Lancer ${command} ?`,
    header: 'Terminal',
    allow: 'Lancer',
    allowDescription: 'Dans un onglet du terminal.',
    session: sessions.c1,
    key: command,
    texts: { retry: 'relance', refusedByUser: 'non', pending: 'attends', refused: 'refusé' },
    ...extra
  })
  return { context, ask, approval, late, told, answers, sessions }
}

const PENDING = { content: [{ type: 'text', text: 'attends' }] }

describe('approveCommand : réponses tardives (caractérisation, fiche 307)', () => {
  it('tardive puis « Lancer » : l’agent est invité à relancer, la relance part sans carte', async () => {
    const t = deferred()
    t.answers.push('late')
    expect(await approveCommand(t.context, t.approval('node test.js'))).toEqual(PENDING)
    t.late[0]?.(['Lancer'])
    expect(t.told).toEqual(['relance'])
    expect(await approveCommand(t.context, t.approval('node test.js'))).toBeUndefined()
    expect(t.ask).toHaveBeenCalledTimes(1)
  })

  it('tardive puis « Refuser » ou passée : l’agent est prévenu, une nouvelle demande montre une carte', async () => {
    for (const answer of [['Refuser'], null]) {
      const t = deferred()
      t.answers.push('late', 'late')
      await approveCommand(t.context, t.approval('node test.js'))
      t.late[0]?.(answer)
      expect(t.told).toEqual(['non'])
      expect(await approveCommand(t.context, t.approval('node test.js'))).toEqual(PENDING)
      expect(t.ask).toHaveBeenCalledTimes(2)
    }
  })

  it('deux commandes différentes en attente : deux cartes, chacune sa réponse', async () => {
    const t = deferred()
    t.answers.push('late', 'late')
    await approveCommand(t.context, t.approval('node test.js'))
    await approveCommand(t.context, t.approval('npm test'))
    expect(t.ask).toHaveBeenCalledTimes(2)
    t.late[1]?.(['Lancer'])
    t.late[0]?.(['Refuser'])
    expect(t.told).toEqual(['relance', 'non'])
    expect(await approveCommand(t.context, t.approval('npm test'))).toBeUndefined()
  })

  it('carte à chaque fois (onglet occupé) : un accord tardif vaut pour une seule relance', async () => {
    const t = deferred()
    t.answers.push('late', ['Refuser'])
    const once = { askEveryTime: true }
    await approveCommand(t.context, t.approval('ls', once))
    t.late[0]?.(['Lancer'])
    expect(await approveCommand(t.context, t.approval('ls', once))).toBeUndefined()
    expect(await approveCommand(t.context, t.approval('ls', once))).toMatchObject({
      refused: true
    })
    expect(t.ask).toHaveBeenCalledTimes(2)
  })

  it('même commande dans deux conversations : deux cartes indépendantes', async () => {
    const t = deferred()
    t.answers.push('late', 'late')
    const other = new Set<string>()
    await approveCommand(t.context, t.approval('node test.js'))
    await approveCommand(t.context, t.approval('node test.js', { session: other }))
    expect(t.ask).toHaveBeenCalledTimes(2)
  })
})

describe('approveCommand : une seule carte par commande en attente (fiche 307, T1)', () => {
  it('rappel de la même commande pendant la carte tardive : pas de seconde carte, l’agent est prié d’attendre', async () => {
    const t = deferred()
    t.answers.push('late', 'late')
    expect(await approveCommand(t.context, t.approval('node test.js'))).toEqual(PENDING)
    expect(await approveCommand(t.context, t.approval('node test.js'))).toEqual(PENDING)
    expect(t.ask).toHaveBeenCalledTimes(1)
    // La seule carte, acceptée : un seul message à l'agent, la relance part sans carte.
    t.late[0]?.(['Lancer'])
    expect(t.told).toEqual(['relance'])
    expect(await approveCommand(t.context, t.approval('node test.js'))).toBeUndefined()
    expect(t.ask).toHaveBeenCalledTimes(1)
  })

  it('trois rappels de suite : toujours une seule carte', async () => {
    const t = deferred()
    t.answers.push('late', 'late', 'late')
    for (let i = 0; i < 3; i++) await approveCommand(t.context, t.approval('node test.js'))
    expect(t.ask).toHaveBeenCalledTimes(1)
  })

  it('carte refusée ensuite : la demande suivante montre une nouvelle carte', async () => {
    const t = deferred()
    t.answers.push('late', 'late', 'late')
    await approveCommand(t.context, t.approval('node test.js'))
    await approveCommand(t.context, t.approval('node test.js'))
    t.late[0]?.(['Refuser'])
    expect(t.told).toEqual(['non'])
    expect(await approveCommand(t.context, t.approval('node test.js'))).toEqual(PENDING)
    expect(t.ask).toHaveBeenCalledTimes(2)
  })

  it('deux appels en même temps, réponse à temps : une carte, la décision vaut pour les deux', async () => {
    for (const [answer, expected] of [
      [['Lancer'], undefined],
      [['Refuser'], { refused: true }]
    ] as const) {
      const t = deferred()
      let answerNow: (choices: string[]) => void = () => {}
      t.answers.push(new Promise((resolve) => (answerNow = resolve)))
      const first = approveCommand(t.context, t.approval('node test.js'))
      const second = approveCommand(t.context, t.approval('node test.js'))
      answerNow([...answer])
      const results = await Promise.all([first, second])
      expect(t.ask).toHaveBeenCalledTimes(1)
      for (const result of results) {
        if (expected) expect(result).toMatchObject(expected)
        else expect(result).toBeUndefined()
      }
      expect(t.told).toEqual([])
    }
  })

  it('carte à chaque fois : un appel en double pendant la carte n’ouvre pas de seconde carte et ne part pas', async () => {
    const t = deferred()
    let answerNow: (choices: string[]) => void = () => {}
    t.answers.push(new Promise((resolve) => (answerNow = resolve)))
    const once = { askEveryTime: true }
    const first = approveCommand(t.context, t.approval('ls', once))
    const second = approveCommand(t.context, t.approval('ls', once))
    answerNow(['Lancer'])
    expect(await first).toBeUndefined()
    expect(await second).toMatchObject({ isError: true })
    expect(t.ask).toHaveBeenCalledTimes(1)
  })

  it('carte à chaque fois, tardive : le rappel n’ouvre pas de seconde carte ; l’accord vaut une relance', async () => {
    const t = deferred()
    // Une seule carte ouverte pendant le rappel ; la suivante (après la relance) est refusée.
    t.answers.push('late', ['Refuser'])
    const once = { askEveryTime: true }
    await approveCommand(t.context, t.approval('ls', once))
    expect(await approveCommand(t.context, t.approval('ls', once))).toEqual(PENDING)
    expect(t.ask).toHaveBeenCalledTimes(1)
    t.late[0]?.(['Lancer'])
    expect(t.told).toEqual(['relance'])
    expect(await approveCommand(t.context, t.approval('ls', once))).toBeUndefined()
    expect(await approveCommand(t.context, t.approval('ls', once))).toMatchObject({
      refused: true
    })
  })

  it('carte fermée par un arrêt (annulée) : la demande suivante montre une nouvelle carte', async () => {
    const t = deferred()
    t.answers.push('late', 'late')
    await approveCommand(t.context, t.approval('node test.js'))
    t.late[0]?.(null)
    await approveCommand(t.context, t.approval('node test.js'))
    expect(t.ask).toHaveBeenCalledTimes(2)
  })
})

describe('commande douteuse face aux règles « refusé partout » (fiche 318)', () => {
  const unsure = (command: string) =>
    command.startsWith('$') ? { kind: 'unsure' as const, part: command } : undefined

  it('déjà autorisée ici ou « toujours » : la carte revient quand même, sans « toujours »', async () => {
    const always = memory()
    always.add('/projet', '$CMD x')
    const t = setup(['Lancer'], always)
    t.session.add('$CMD x')
    t.context.commandRule = unsure
    expect(await approveCommand(t.context, t.approval('$CMD x'))).toBeUndefined()
    expect(await approveCommand(t.context, t.approval('$CMD x'))).toBeUndefined()
    const calls = vi.mocked(t.context.ask).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0]?.[0].options.map((o) => o.label)).toEqual(['Lancer', 'Refuser'])
    expect(calls[0]?.[0].question).toBe('Lancer $CMD x ?')
    // Toute la commande : pas citée une seconde fois (elle est dans la question).
    expect(calls[0]?.[0].note).toEqual({ kind: 'unsure' })
    expect(calls[0]?.[0].footnote).toBeUndefined()
  })

  it('réponse tardive : vaut une seule fois, pour la relance annoncée', async () => {
    const t = setup('late')
    t.context.commandRule = unsure
    expect(await approveCommand(t.context, t.approval('$CMD x'))).toMatchObject({
      content: [{ text: 'attends' }]
    })
    t.late[0]?.(['Lancer'])
    expect(t.told).toEqual(['relance'])
    const again = setup(null)
    again.context.commandRule = unsure
    // Même ensemble d'accords : la relance passe une fois, la suivante redemande.
    const shared = { ...again.context, ask: t.context.ask }
    expect(await approveCommand(shared, t.approval('$CMD x'))).toBeUndefined()
    expect(await approveCommand(shared, t.approval('$CMD x'))).toMatchObject({
      content: [{ text: 'attends' }]
    })
  })
})

describe('réglage « Toujours demander avant que Bobine lance une commande » (fiche 318)', () => {
  it('désactivé (par défaut, ou absent) : accords de la conversation et « toujours » comme avant', async () => {
    for (const option of [undefined, () => false]) {
      const always = memory()
      const t = setup([alwaysInProject()], always)
      if (option) t.context.askEveryCommand = option
      expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
      expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
      expect(t.context.ask).toHaveBeenCalledTimes(1)
      expect(always.list).toEqual(['/projet:pnpm dev'])
    }
  })

  it('activé : déjà autorisée ici ou « toujours » retenu, la carte revient, sans « Toujours »', async () => {
    const always = memory()
    always.add('/projet', 'pnpm dev')
    const t = setup(['Lancer'], always)
    t.session.add('pnpm dev')
    t.context.askEveryCommand = () => true
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
    const calls = vi.mocked(t.context.ask).mock.calls
    expect(calls).toHaveLength(2)
    expect(calls[0]?.[0].options.map((o) => o.label)).toEqual(['Lancer', 'Refuser'])
    // Ni raison de doute (la commande se lit), ni accord ajouté.
    expect(calls[0]?.[0].note).toBeUndefined()
    // D'où vient l'absence de « Toujours » : le réglage, dit en bas de carte.
    expect(calls[0]?.[0].footnote).toBe('askEvery')
    expect(always.list).toEqual(['/projet:pnpm dev'])
  })

  it('activé : l’accord donné n’est pas retenu une fois le réglage coupé', async () => {
    let on = true
    const t = setup(['Lancer'])
    t.context.askEveryCommand = () => on
    await approveCommand(t.context, t.approval('pnpm dev'))
    on = false
    await approveCommand(t.context, t.approval('pnpm dev'))
    await approveCommand(t.context, t.approval('pnpm dev'))
    // Deux cartes : celle du réglage, puis la première après coupure ; la troisième est retenue.
    expect(t.context.ask).toHaveBeenCalledTimes(2)
  })

  it('activé : un accord tardif ne vaut qu’une fois', async () => {
    const t = setup('late')
    t.context.askEveryCommand = () => true
    await approveCommand(t.context, t.approval('pnpm dev'))
    t.late[0]?.(['Lancer'])
    expect(t.told).toEqual(['relance'])
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toBeUndefined()
    expect(await approveCommand(t.context, t.approval('pnpm dev'))).toMatchObject({
      content: [{ text: 'attends' }]
    })
  })

  it('activé : la règle « refusé partout » reste prioritaire (ni carte ni lancement)', async () => {
    const t = setup(['Lancer'])
    t.context.askEveryCommand = () => true
    t.context.commandRule = () => ({ kind: 'denied', part: 'rm -rf x' })
    expect(await approveCommand(t.context, t.approval('rm -rf x'))).toMatchObject({
      refused: true
    })
    expect(t.context.ask).not.toHaveBeenCalled()
  })

  it('activé, fille en lecture seule : pareil (carte à chaque fois)', async () => {
    const t = setup(['Lancer'], memory())
    t.context.askEveryCommand = () => true
    t.context.readOnly = true
    await approveCommand(t.context, t.approval('pnpm dev'))
    await approveCommand(t.context, t.approval('pnpm dev'))
    expect(t.context.ask).toHaveBeenCalledTimes(2)
  })
})

describe('commande trop longue pour les règles (fiche 318, seconde revue)', () => {
  it('la mise en garde dit pourquoi, sans citer le début de la commande', async () => {
    const t = setup(['Lancer'])
    t.context.commandRule = (command) => ({ kind: 'unsure', part: command, tooLong: true })
    await approveCommand(t.context, t.approval('echo aaaa'))
    const card = vi.mocked(t.context.ask).mock.calls[0]?.[0]
    expect(card?.note).toEqual({ kind: 'tooLong' })
    expect(card?.options.map((o) => o.label)).toEqual(['Lancer', 'Refuser'])
  })
})

describe('mise en garde : passage cité seulement s’il n’est pas toute la commande (fiche 318)', () => {
  it('passage : cité ; désactivé : pas de note de bas de carte', async () => {
    const t = setup(['Lancer'])
    t.context.commandRule = () => ({ kind: 'unsure', part: '$CMD' })
    await approveCommand(t.context, t.approval('ls; $CMD'))
    const card = vi.mocked(t.context.ask).mock.calls[0]?.[0]
    expect(card?.note).toEqual({ kind: 'unsure', part: '$CMD' })
    expect(card?.footnote).toBeUndefined()
  })
})
