import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from 'i18next'
import { commandRuleVerdict, type CommandRuleVerdict } from '@shared/approval-rules'
import type { ToolContext } from '../mcp/tools'
import type { CommandMemory } from '../approvals'
import { initI18n } from '../i18n'
import { TerminalManager, type Pty } from './terminal-manager'
import { terminalToolsModule } from './terminal-tools'

initI18n('fr')

/** Faux pseudo-terminal dont on choisit le programme au premier plan. */
function fakePty(program = 'zsh') {
  const written: string[] = []
  const pty = {
    pid: 1,
    process: program,
    onData: () => {},
    onExit: () => {},
    write: (d: string) => written.push(d),
    resize: () => {},
    kill: () => {},
    written
  }
  return pty satisfies Pty
}

function memory(): CommandMemory & { added: string[] } {
  const kept = new Set<string>()
  const added: string[] = []
  return {
    has: (ws: string, c: string) => kept.has(`${ws}\n${c}`),
    add: (ws: string, c: string) => {
      kept.add(`${ws}\n${c}`)
      added.push(c)
    },
    added
  } as unknown as CommandMemory & { added: string[] }
}

function setup(
  options: {
    answer?: string[] | null | 'late'
    always?: CommandMemory
    denied?: (c: string) => string | undefined
    unsure?: (c: string) => string | undefined
    rule?: (c: string) => CommandRuleVerdict | undefined
    askEvery?: () => boolean
  } = {}
) {
  const ptys: ReturnType<typeof fakePty>[] = []
  const manager = new TerminalManager({
    spawn: () => {
      const pty = fakePty()
      ptys.push(pty)
      return pty
    },
    shell: '/bin/zsh',
    onData: () => {},
    onChange: () => {}
  })
  const told: string[] = []
  let late: ((choices: string[] | null) => void) | undefined
  const ask = vi.fn(async (_args: unknown, onLate?: (c: string[] | null) => void) => {
    late = onLate
    return options.answer === undefined ? [t('approvals.terminal.allow')] : options.answer
  })
  const context: ToolContext = {
    workspace: '/projet',
    conversationId: 'c1',
    ask,
    proposeChild: async () => ({ action: 'refuse' as const }),
    tellAgent: (text) => told.push(text),
    ...(options.askEvery ? { askEveryCommand: options.askEvery } : {}),
    commandRule: (command: string): CommandRuleVerdict | undefined => {
      if (options.rule) return options.rule(command)
      const denied = options.denied?.(command)
      if (denied !== undefined) return { kind: 'denied', part: denied }
      const unsure = options.unsure?.(command)
      return unsure === undefined ? undefined : { kind: 'unsure', part: unsure }
    }
  }
  const tools = terminalToolsModule(
    manager,
    options.always ? { always: options.always } : {}
  ).tools(context)
  const call = async (name: string, args: unknown = {}) => {
    const result = await tools.find((x) => x.definition.name === name)?.call(args)
    const first = result?.content[0]
    return { text: first?.type === 'text' ? first.text : '', isError: !!result?.isError }
  }
  const asked = () =>
    ask.mock.calls.map(([args]) => args as { question: string; options: { label: string }[] })
  return { manager, ptys, ask, asked, call, told, answerLate: (c: string[] | null) => late?.(c) }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('terminal_run : ce qui marchait avant la fiche 302 (caractérisation)', () => {
  it('une ligne : la carte montre la commande telle quelle, puis elle part avec Entrée', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'npm run build && npm test 2>&1 | tee log' })
    expect(s.asked()[0]?.question).toBe(
      t('approvals.terminal.question', { command: 'npm run build && npm test 2>&1 | tee log' })
    )
    expect(s.ptys[0]?.written).toEqual(['npm run build && npm test 2>&1 | tee log\r'])
  })

  it('blancs et fin de ligne autour : retirés, une seule commande', async () => {
    const s = setup()
    await s.call('terminal_run', { command: '  npm test\r\n' })
    expect(s.ptys[0]?.written).toEqual(['npm test\r'])
    expect(s.asked()[0]?.question).toBe(t('approvals.terminal.question', { command: 'npm test' }))
  })

  it('vide ou absente : erreur, pas de carte, rien ne part', async () => {
    const s = setup()
    for (const command of ['', '   ', undefined, 42]) {
      expect((await s.call('terminal_run', { command })).isError).toBe(true)
    }
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('« toujours » retenu : plus de carte, dans un onglet de l’agent', async () => {
    const always = memory()
    const s = setup({ answer: ['Toujours cette commande ici'], always })
    await s.call('terminal_run', { command: 'npm test' })
    expect(always.added).toEqual(['npm test'])
    await s.call('terminal_run', { command: 'npm test' })
    expect(s.ask).toHaveBeenCalledTimes(1)
    expect(s.ptys[0]?.written).toEqual(['npm test\r', 'npm test\r'])
  })

  it('accord de la conversation : la même commande ne redemande pas, une autre si', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'npm test' })
    await s.call('terminal_run', { command: 'npm test' })
    await s.call('terminal_run', { command: 'npm run lint' })
    expect(s.ask).toHaveBeenCalledTimes(2)
  })

  it('refusée par l’utilisateur ou passée : rien ne part', async () => {
    for (const answer of [['Refuser'], null]) {
      const s = setup({ answer })
      expect((await s.call('terminal_run', { command: 'npm test' })).text).toContain('refused')
      expect(s.ptys).toHaveLength(0)
    }
  })

  it('réponse tardive : rien ne part tout de suite ; acceptée, l’agent est invité à relancer', async () => {
    const s = setup({ answer: 'late' })
    expect((await s.call('terminal_run', { command: 'npm test' })).text).toContain('not approved')
    expect(s.ptys).toHaveLength(0)
    s.answerLate([t('approvals.terminal.allow')])
    expect(s.told).toEqual(['J’ai autorisé « npm test » : relance terminal_run.'])
    await s.call('terminal_run', { command: 'npm test' })
    expect(s.ptys[0]?.written).toEqual(['npm test\r'])
  })

  it('refusée partout par les règles de l’agent : ni carte ni lancement', async () => {
    const s = setup({ denied: (c) => (c.startsWith('rm') ? c : undefined) })
    const result = await s.call('terminal_run', { command: 'rm -rf build' })
    expect(result.text).toContain('denied everywhere')
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('tab_id d’un onglet de l’agent : la commande y part ; onglet inconnu : rien ne part', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'npm run dev' })
    await s.call('terminal_run', { command: 'npm test', tab_id: '1' })
    expect(s.ptys[0]?.written).toEqual(['npm run dev\r', 'npm test\r'])
    await s.call('terminal_run', { command: 'ls', tab_id: '9' }).catch(() => undefined)
    expect(s.ptys).toHaveLength(1)
    expect(s.ptys[0]?.written).toHaveLength(2)
  })

  it('onglet de l’utilisateur à l’invite, commande « toujours » retenue : part sans carte', async () => {
    const always = memory()
    always.add('/projet', 'npm test')
    const s = setup({ always })
    s.manager.create('c1', '/projet')
    await s.call('terminal_run', { command: 'npm test', tab_id: '1' })
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys[0]?.written).toEqual(['npm test\r'])
  })

  it('terminal_stop dans un onglet de l’agent : Ctrl+C sans demander', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'npm run dev' })
    expect((await s.call('terminal_stop', { tab_id: '1' })).text).toContain('Ctrl+C sent')
    expect(s.ask).toHaveBeenCalledTimes(1)
    expect(s.ptys[0]?.written).toEqual(['npm run dev\r', '\x03'])
  })
})

/** Onglet ouvert par l'utilisateur ; `program` : ce qui y tourne au premier plan. */
function userTab(s: ReturnType<typeof setup>, program?: string) {
  vi.useFakeTimers({ now: 0 })
  const tab = s.manager.create('c1', '/projet')
  const pty = s.ptys.at(-1)
  if (pty && program) pty.process = program
  // Le shell a fini de démarrer : le programme au premier plan compte.
  vi.setSystemTime(10_000)
  return { tab, pty }
}

describe('terminal_run : plusieurs lignes et caractères de contrôle (fiche 302)', () => {
  it('« \\r » au milieu : deux lignes montrées numérotées, tapées une à une', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'npm test\rrm -rf build' })
    const question = s.asked()[0]?.question ?? ''
    expect(question).toBe(
      t('approvals.terminal.questionLines', { number: 2, lines: '1 │ npm test\n2 │ rm -rf build' })
    )
    expect(question.split('\n')).toHaveLength(3)
    expect(s.ptys[0]?.written).toEqual(['npm test\rrm -rf build\r'])
  })

  it('\\n, \\r\\n et \\r comptent pareil ; ligne vide gardée ; numéros alignés au-delà de 9', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'a\r\nb\n\nc\rd' })
    expect(s.ptys[0]?.written).toEqual(['a\rb\r\rc\rd\r'])
    const many = setup()
    const lines = Array.from({ length: 10 }, (_, i) => `echo ${i}`)
    await many.call('terminal_run', { command: lines.join('\n') })
    const question = many.asked()[0]?.question ?? ''
    expect(question).toContain(' 1 │ echo 0\n')
    expect(question).toContain('10 │ echo 9')
  })

  it('même commande écrite avec \\r\\n ou \\n : un seul accord', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'make\r\nmake test' })
    await s.call('terminal_run', { command: 'make\nmake test' })
    await s.call('terminal_run', { command: 'make\rmake test' })
    expect(s.ask).toHaveBeenCalledTimes(1)
    expect(s.ptys[0]?.written).toHaveLength(3)
  })

  it('une ligne refusée partout parmi plusieurs : rien ne part, pas de carte', async () => {
    const s = setup({ denied: (c) => (/(^|\n)rm /.test(c) ? 'rm -rf build' : undefined) })
    expect((await s.call('terminal_run', { command: 'npm test\rrm -rf build' })).text).toContain(
      'denied everywhere'
    )
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('« toujours » d’une ligne ne vaut pas pour la même ligne suivie d’une autre', async () => {
    const always = memory()
    always.add('/projet', 'npm test')
    const s = setup({ always })
    await s.call('terminal_run', { command: 'npm test\rrm -rf build' })
    expect(s.ask).toHaveBeenCalledTimes(1)
  })

  it('tabulation : gardée dans ce qui est tapé, visible (⇥) sur la carte', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'printf "a\tb"' })
    expect(s.asked()[0]?.question).toBe(
      t('approvals.terminal.question', { command: 'printf "a⇥b"' })
    )
    expect(s.ptys[0]?.written).toEqual(['printf "a\tb"\r'])
  })

  it.each([
    ['échappement ANSI', 'echo ok\x1b[2K\x1b[1Gnpm test'],
    ['cloche', 'ls\x07'],
    ['nul', 'ls\x00rm x'],
    ['retour arrière', 'rm x\x08\x08\x08\x08ls'],
    ['DEL', 'ls\x7f'],
    ['Ctrl+C', 'ls\x03'],
    ['Ctrl+U', 'ls\x15rm x'],
    ['CSI 8 bits', 'ls\u009b2K'],
    ['saut de page', 'ls\x0c'],
    ['tabulation verticale', 'ls\x0b']
  ])('caractère de contrôle (%s) : refusé, ni carte ni frappe', async (_name, command) => {
    const s = setup()
    const result = await s.call('terminal_run', { command })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('control characters')
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('B3 : Ctrl+D seul sur sa ligne : carte « Ctrl+D », tapé dans le terminal, règles vérifiées', async () => {
    const denied = vi.fn(() => undefined)
    const s = setup({ denied })
    const result = await s.call('terminal_run', { command: '\x04' })
    expect(result.isError).toBe(false)
    expect(s.asked()[0]?.question).toBe(t('approvals.terminal.question', { command: 'Ctrl+D' }))
    expect(s.ptys[0]?.written).toEqual(['\x04\r'])
    expect(denied).toHaveBeenCalled()
  })

  it('B3 : Ctrl+D après d’autres lignes (`cat > f`) : lignes numérotées, la dernière « Ctrl+D »', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'cat > notes.txt\nbonjour\n\x04' })
    expect(s.asked()[0]?.question).toContain('3 │ Ctrl+D')
    expect(s.ptys[0]?.written).toEqual(['cat > notes.txt\rbonjour\r\x04\r'])
  })

  it.each([
    ['au milieu d’une commande', 'rm\x04 -rf x'],
    ['en fin de ligne', 'ls\x04'],
    ['avec Ctrl+C', '\x04\x03']
  ])('B3 : Ctrl+D %s : refusé, ni carte ni frappe', async (_name, command) => {
    const s = setup()
    const result = await s.call('terminal_run', { command })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('control characters')
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('accents, emoji, guillemets typographiques : passent tels quels', async () => {
    const s = setup()
    await s.call('terminal_run', { command: 'git commit -m "café ✓ « ok » 🎉"' })
    expect(s.ptys[0]?.written).toEqual(['git commit -m "café ✓ « ok » 🎉"\r'])
  })
})

describe('terminal_run dans un onglet de l’utilisateur (fiche 302)', () => {
  it('à l’invite : la carte nomme l’onglet ; « toujours » proposé', async () => {
    const s = setup({ always: memory() })
    userTab(s)
    await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    const asked = s.asked()[0]
    expect(asked?.question).toBe(
      `${t('approvals.terminal.question', { command: 'ls' })}\n\n${t('approvals.terminal.inUserTab', { title: 'projet' })}`
    )
    expect(asked?.options.map((o) => o.label)).toContain('Toujours cette commande ici')
    expect(s.ptys[0]?.written).toEqual(['ls\r'])
  })

  it('occupé (ssh) : la carte nomme le programme, et refusée rien n’est tapé', async () => {
    const s = setup({ answer: ['Refuser'] })
    const { pty } = userTab(s, 'ssh')
    await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    const asked = s.asked()[0]
    expect(asked?.question).toContain(t('approvals.terminal.inUserTabBusy', { program: 'ssh' }))
    expect(asked?.options.map((o) => o.label)).not.toContain('Toujours cette commande ici')
    expect(pty?.written).toEqual([])
  })

  it('occupé : ni « toujours » ni l’accord de la conversation ne dispensent de la carte', async () => {
    const always = memory()
    always.add('/projet', 'ls')
    const s = setup({ always })
    await s.call('terminal_run', { command: 'ls' }) // accord de la conversation, onglet de l'agent
    const { pty } = userTab(s, 'ssh')
    await s.call('terminal_run', { command: 'ls', tab_id: '2' })
    await s.call('terminal_run', { command: 'ls', tab_id: '2' })
    expect(s.ask).toHaveBeenCalledTimes(2)
    expect(pty?.written).toEqual(['ls\r', 'ls\r'])
    expect(always.added).toEqual(['ls']) // seulement celui posé par l'essai
  })

  it('le programme change pendant la carte : rien n’est tapé', async () => {
    const s = setup()
    const { pty } = userTab(s)
    s.ask.mockImplementationOnce(async () => {
      if (pty) pty.process = 'sudo'
      return [t('approvals.terminal.allow')]
    })
    const result = await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('changed')
    expect(pty?.written).toEqual([])
  })

  it('accord tardif dans un onglet occupé : vaut une fois, pour ce programme seulement', async () => {
    const s = setup({ answer: 'late' })
    const { pty } = userTab(s, 'ssh')
    await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    s.answerLate([t('approvals.terminal.allow')])
    s.ask.mockImplementation(async () => null)
    await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    expect(pty?.written).toEqual(['ls\r'])
    await s.call('terminal_run', { command: 'ls', tab_id: '1' })
    expect(pty?.written).toEqual(['ls\r'])
    // Accord tardif pour ssh, mais c'est vim qui tourne à la relance : la carte revient.
    const other = setup({ answer: 'late' })
    const tab = userTab(other, 'ssh')
    await other.call('terminal_run', { command: 'ls', tab_id: '1' })
    other.answerLate([t('approvals.terminal.allow')])
    if (tab.pty) tab.pty.process = 'vim'
    other.ask.mockImplementation(async () => null)
    await other.call('terminal_run', { command: 'ls', tab_id: '1' })
    expect(tab.pty?.written).toEqual([])
  })

  it('onglet de l’agent occupé (son serveur) : comme avant, l’accord de la conversation vaut', async () => {
    const s = setup()
    vi.useFakeTimers({ now: 0 })
    await s.call('terminal_run', { command: 'python3' })
    if (s.ptys[0]) s.ptys[0].process = 'python3'
    vi.setSystemTime(10_000)
    await s.call('terminal_run', { command: 'python3', tab_id: '1' })
    expect(s.ask).toHaveBeenCalledTimes(1)
    expect(s.ptys[0]?.written).toEqual(['python3\r', 'python3\r'])
  })
})

describe('terminal_stop dans un onglet de l’utilisateur (fiche 302)', () => {
  const stopLabel = () => t('approvals.terminal.stopAllow')

  it('occupé : la carte nomme le programme ; refusé ou passé, rien n’est envoyé', async () => {
    for (const answer of [['Refuser'], null]) {
      const s = setup({ answer })
      const { pty } = userTab(s, 'ssh')
      const result = await s.call('terminal_stop', { tab_id: '1' })
      expect(s.asked()[0]?.question).toBe(
        t('approvals.terminal.stopQuestionBusy', { program: 'ssh' })
      )
      expect(result.text).toContain('refused')
      expect(pty?.written).toEqual([])
    }
  })

  it('accepté : Ctrl+C une fois ; à l’invite, la carte prévient que la saisie serait effacée', async () => {
    const s = setup({ answer: [t('approvals.terminal.stopAllow')] })
    const { pty } = userTab(s)
    await s.call('terminal_stop', { tab_id: '1' })
    expect(s.asked()[0]?.question).toBe(t('approvals.terminal.stopQuestion', { title: 'projet' }))
    expect(pty?.written).toEqual(['\x03'])
  })

  it('le programme change pendant la carte : rien n’est envoyé', async () => {
    const s = setup()
    const { pty } = userTab(s, 'ssh')
    s.ask.mockImplementationOnce(async () => {
      if (pty) pty.process = 'zsh'
      return [stopLabel()]
    })
    expect((await s.call('terminal_stop', { tab_id: '1' })).isError).toBe(true)
    expect(pty?.written).toEqual([])
  })

  it('réponse tardive : acceptée, Ctrl+C part et l’agent le sait ; refusée, rien', async () => {
    const s = setup({ answer: 'late' })
    const { pty } = userTab(s, 'ssh')
    expect((await s.call('terminal_stop', { tab_id: '1' })).text).toContain('not approved')
    expect(pty?.written).toEqual([])
    s.answerLate([stopLabel()])
    expect(pty?.written).toEqual(['\x03'])
    expect(s.told).toEqual(['J’ai envoyé Ctrl+C à l’onglet 1.'])
    const refused = setup({ answer: 'late' })
    const other = userTab(refused, 'ssh')
    await refused.call('terminal_stop', { tab_id: '1' })
    refused.answerLate(null)
    expect(other.pty?.written).toEqual([])
    expect(refused.told).toEqual(['Je ne veux pas arrêter l’onglet 1.'])
    // Tardive, mais le programme a changé entre-temps : rien.
    const changed = setup({ answer: 'late' })
    const third = userTab(changed, 'ssh')
    await changed.call('terminal_stop', { tab_id: '1' })
    if (third.pty) third.pty.process = 'vim'
    changed.answerLate([stopLabel()])
    expect(third.pty?.written).toEqual([])
    expect(changed.told[0]).toContain('a changé')
  })
})

describe('terminal_run et les règles « refusé partout » à travers les enveloppes (fiche 318)', () => {
  const lists = { allowed: ['git'], denied: ['rm', 'git push --force'] }
  const rule = (c: string) => commandRuleVerdict(c, lists, '/projet')

  it.each([
    'sudo rm -rf build',
    'env CI=1 rm -rf build',
    'find . -name "*.o" | xargs rm',
    'sh -c "rm -rf build"',
    "nice -n 5 nohup bash -c 'sudo rm -rf build'",
    '/bin/rm -rf build'
  ])('enveloppée : %s — ni carte ni frappe', async (command) => {
    const s = setup({ rule })
    const result = await s.call('terminal_run', { command })
    expect(result.isError).toBe(true)
    expect(result.text).toContain('denied everywhere')
    expect(s.ask).not.toHaveBeenCalled()
    expect(s.ptys).toHaveLength(0)
  })

  it('douteuse : la carte dit pourquoi, à chaque fois, sans « toujours » ni accord retenu', async () => {
    const always = memory()
    const s = setup({ rule, always })
    const command = 'sh -c "$CMD"'
    expect((await s.call('terminal_run', { command })).isError).toBe(false)
    const card = s.asked()[0] as { question: string; note?: string; options: { label: string }[] }
    // La raison est à part (mise en forme sur la carte), la question reste la commande exacte.
    expect(card.question).toBe(t('approvals.terminal.question', { command }))
    expect(card.note).toBe(t('approvals.ruleUnsure', { part: command }))
    expect(card?.options.map((o) => o.label)).not.toContain(t('approvals.alwaysInProject'))
    await s.call('terminal_run', { command })
    expect(s.ask).toHaveBeenCalledTimes(2)
    expect(always.added).toEqual([])
    expect(s.ptys[0]?.written).toEqual([`${command}\r`, `${command}\r`])
  })

  it('douteuse et refusée par l’utilisateur : rien ne part', async () => {
    const s = setup({ rule, answer: ['Refuser'] })
    expect((await s.call('terminal_run', { command: '$EDITOR x' })).text).toContain('refused')
    expect(s.ptys).toHaveLength(0)
  })

  it('commandes ordinaires : comme avant (accord de la conversation, « toujours » proposé)', async () => {
    const s = setup({ rule, always: memory() })
    for (const command of ['pnpm test', 'git push origin HEAD', 'sudo ls', 'sh -c "pnpm build"']) {
      await s.call('terminal_run', { command })
      await s.call('terminal_run', { command })
    }
    expect(s.ask).toHaveBeenCalledTimes(4)
    expect(s.asked()[0]?.options.map((o) => o.label)).toContain(t('approvals.alwaysInProject'))
    expect(s.asked().every((a) => !('note' in a))).toBe(true)
  })
})

describe('réglage « Toujours demander avant que l’app lance une commande » (fiche 318)', () => {
  it('activé : même retenue par « toujours », la commande redemande, sans « Toujours »', async () => {
    const always = memory()
    always.add('/projet', 'npm test')
    const s = setup({ always, askEvery: () => true })
    await s.call('terminal_run', { command: 'npm test' })
    await s.call('terminal_run', { command: 'npm test' })
    expect(s.ask).toHaveBeenCalledTimes(2)
    expect(s.asked()[0]?.options.map((o) => o.label)).not.toContain(t('approvals.alwaysInProject'))
    expect(always.added).toEqual(['npm test'])
    expect(s.ptys[0]?.written).toEqual(['npm test\r', 'npm test\r'])
  })

  it('activé, commande refusée partout : refusée, sans carte', async () => {
    const s = setup({ askEvery: () => true, denied: (c) => (c.startsWith('rm') ? c : undefined) })
    expect((await s.call('terminal_run', { command: 'rm -rf build' })).text).toContain(
      'denied everywhere'
    )
    expect(s.ask).not.toHaveBeenCalled()
  })

  it('désactivé : comme avant (accord de la conversation retenu)', async () => {
    const s = setup({ askEvery: () => false })
    await s.call('terminal_run', { command: 'npm test' })
    await s.call('terminal_run', { command: 'npm test' })
    expect(s.ask).toHaveBeenCalledTimes(1)
  })
})
