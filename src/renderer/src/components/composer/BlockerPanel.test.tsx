import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AgentBlocker, SessionControl } from '@shared/agent'
import { BlockerPanel } from './BlockerPanel'

const trust = (extra: Partial<Extract<AgentBlocker, { kind: 'trust' }>> = {}): AgentBlocker => ({
  kind: 'trust',
  message: 'Workspace "/tmp/projet" is not trusted.',
  canTrustForSession: true,
  trustRemembered: false,
  ...extra
})

function panel(
  blocker: AgentBlocker,
  onChooseWorkspace = () => {},
  onRetry: () => unknown = () => {}
) {
  const noop = () => {}
  return render(
    <BlockerPanel
      blocker={blocker}
      agentLabel="Un agent"
      workspace="/tmp/projet"
      onAuthenticate={noop}
      onRetry={onRetry}
      onUseApiKey={async () => {}}
      onRunStep={noop}
      onTrustForSession={noop}
      onOpenTerminal={noop}
      onChooseWorkspace={onChooseWorkspace}
    />
  )
}

/** Libellés des boutons du pied de carte, de gauche à droite. */
const actions = (testId: string) =>
  [...screen.getByTestId(testId).querySelectorAll('.pc-actions button')].map((b) => ({
    text: b.textContent?.trim(),
    primary: b.classList.contains('primary')
  }))

describe('panneau « Dossier non approuvé » (fiche 088)', () => {
  it('commande déclarée par le profil : affichée telle quelle, sans rien supposer de l’agent', () => {
    panel(trust({ approveCommand: 'bob' }))
    const code = screen.getByText('bob', { selector: 'code' })
    expect(code.closest('p')?.textContent).toContain('ouvrez un terminal dans ce dossier')
    expect(screen.queryByText(/Approuvez ce dossier dans l’agent/)).toBeNull()
  })

  it('sans commande : texte générique', () => {
    panel(trust())
    expect(screen.getByText('Approuvez ce dossier dans l’agent, puis réessayez.')).toBeTruthy()
    expect(screen.getByTestId('blocker-trust').querySelector('.blocker-body p code')).toBeNull()
  })
})

describe('pied de la carte « Dossier non approuvé » (fiche 093)', () => {
  it('la confiance est le bouton principal, à droite ; terminal et Réessayer à sa gauche', () => {
    panel(trust({ trustRemembered: true }))
    expect(actions('blocker-trust')).toEqual([
      { text: 'Ouvrir un terminal ici', primary: false },
      { text: 'Réessayer', primary: false },
      { text: 'Faire confiance à ce dossier', primary: true }
    ])
  })

  it('confiance pour cette session seulement : même place', () => {
    panel(trust())
    expect(actions('blocker-trust').at(-1)).toEqual({
      text: 'Faire confiance pour cette session',
      primary: true
    })
  })

  it('profil sans confiance possible : Réessayer reste l’action principale', () => {
    panel(trust({ canTrustForSession: false }))
    expect(actions('blocker-trust')).toEqual([
      { text: 'Ouvrir un terminal ici', primary: false },
      { text: 'Réessayer', primary: true }
    ])
  })
})

describe('carte « Choisissez le dossier de votre projet » (fiche 093)', () => {
  it('titre, explication et un seul bouton, qui ouvre le choix du dossier', () => {
    const choose = vi.fn()
    panel({ kind: 'workspace' }, choose)
    const card = screen.getByTestId('blocker-workspace')
    expect(card.textContent).toContain('Choisissez le dossier de votre projet')
    expect(card.textContent).toContain('L’agent y lira et modifiera des fichiers.')
    expect(actions('blocker-workspace')).toEqual([{ text: 'Choisir un dossier…', primary: true }])
    fireEvent.click(screen.getByTestId('choose-workspace'))
    expect(choose).toHaveBeenCalledOnce()
  })
})

describe('connexion expirée en pleine conversation (recette 0.9, D10)', () => {
  const expired = (extra: Partial<Extract<AgentBlocker, { kind: 'auth' }>> = {}): AgentBlocker => ({
    kind: 'auth',
    methods: [
      {
        id: 'opencode-login',
        name: 'Login',
        step: { id: 'opencode-login', label: 'Se connecter', command: 'opencode auth login' }
      }
    ],
    authenticating: false,
    atTurn: true,
    ...extra
  })
  const primaries = () =>
    [...screen.getByTestId('blocker-auth').querySelectorAll('button.primary')].map((b) =>
      b.textContent?.trim()
    )

  it('un seul bouton principal : la connexion, puis « Réessayer » une fois l’étape lancée', () => {
    panel(expired())
    expect(screen.getByText('Connexion expirée')).toBeTruthy()
    expect(screen.getByText('opencode auth login', { selector: 'code' })).toBeTruthy()
    expect(primaries()).toEqual(['Se connecter'])
    expect(screen.queryByTestId('auth-api-key')).toBeNull()
    expect(screen.queryByTestId('auth-tools-ran')).toBeNull()
    fireEvent.click(screen.getByTestId('auth-opencode-login'))
    expect(primaries()).toEqual(['Réessayer'])
  })

  it('outils déjà lancés : « Réessayer » demande confirmation, seule mention des outils (spec v5)', () => {
    const onRetry = vi.fn()
    panel(expired({ toolsRan: true }), undefined, onRetry)
    expect(screen.queryByTestId('auth-tools-ran')).toBeNull()
    fireEvent.click(screen.getByTestId('retry'))
    expect(onRetry).not.toHaveBeenCalled()
    expect(
      screen.getByText('Des outils ont déjà tourné pour ce message ; les relancer ?')
    ).toBeTruthy()
    expect(primaries()).toEqual(['Relancer'])
    fireEvent.click(screen.getByTestId('retry-cancel'))
    expect(onRetry).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('retry'))
    fireEvent.click(screen.getByTestId('retry-confirm'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('« Réessayer » désactivé tant que l’appel est en cours (pas de double envoi)', async () => {
    let finish = () => {}
    const onRetry = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    panel(expired(), undefined, onRetry)
    const button = screen.getByTestId('retry') as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(button)
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(button.disabled).toBe(true)
    finish()
    await vi.waitFor(() => expect(button.disabled).toBe(false))
  })
})

describe('connexion dans le navigateur qui ne revient pas (fiche 207)', () => {
  const sso = (extra: Partial<Extract<AgentBlocker, { kind: 'auth' }>> = {}): AgentBlocker => ({
    kind: 'auth',
    methods: [{ id: 'mock-sso', name: 'Se connecter avec le SSO' }],
    authenticating: true,
    ...extra
  })

  it('en attente du navigateur : la question, et « Réessayer » (principal) relance l’agent', () => {
    const onRetry = vi.fn()
    panel(sso(), undefined, onRetry)
    expect(screen.getByTestId('authenticating').textContent).toContain(
      'Terminez la connexion dans votre navigateur'
    )
    expect(screen.getByTestId('auth-stuck').textContent).toContain(
      'Connecté dans le navigateur, mais rien ne se passe ici'
    )
    expect(actions('blocker-auth')).toEqual([{ text: 'Réessayer', primary: true }])
    fireEvent.click(screen.getByTestId('retry'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('pas d’attente du navigateur : ni question ni « Réessayer »', () => {
    panel(sso({ authenticating: false }))
    expect(screen.queryByTestId('auth-stuck')).toBeNull()
    expect(screen.queryByTestId('retry')).toBeNull()
  })

  it('connexion expirée refaite par SSO : la même question, un seul « Réessayer »', () => {
    panel(sso({ atTurn: true }))
    expect(screen.getByTestId('auth-stuck')).toBeTruthy()
    expect(actions('blocker-auth')).toEqual([{ text: 'Réessayer', primary: true }])
  })
})

describe('clé d’API de la carte « Connexion requise » : jamais silencieuse (fiche 207)', () => {
  const withKey: AgentBlocker = {
    kind: 'auth',
    methods: [],
    apiKey: { env: 'CLE', label: 'Clé d’API', stored: false, fromEnvironment: false },
    authenticating: false
  }

  function keyPanel(onUseApiKey: () => Promise<void>) {
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={withKey}
        agentLabel="Un agent"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={onUseApiKey}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
      />
    )
    fireEvent.click(screen.getByTestId('auth-api-key'))
    fireEvent.change(screen.getByTestId('api-key-input'), { target: { value: 'cle-123' } })
    fireEvent.click(screen.getByTestId('api-key-save'))
  }

  it('trousseau qui tarde : désactivé, « Enregistrement… », puis l’attente du trousseau dite', async () => {
    vi.useFakeTimers()
    try {
      keyPanel(() => new Promise<void>(() => {}))
      const input = screen.getByTestId('api-key-input') as HTMLInputElement
      const save = screen.getByTestId('api-key-save') as HTMLButtonElement
      expect(input.disabled && save.disabled).toBe(true)
      expect(save.textContent).toContain('Enregistrement…')
      expect(screen.queryByTestId('keychain-wait')).toBeNull()
      await act(async () => vi.advanceTimersByTime(1000))
      expect(screen.getByTestId('keychain-wait').textContent).toContain(
        'En attente du trousseau macOS…'
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('délai dépassé : le message, la valeur gardée, « Réessayer »', async () => {
    const onUseApiKey = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(
        new Error(
          "Error invoking remote method 'settings:setApiKey': Error: BOBINE_KEYCHAIN_TIMEOUT: Le trousseau macOS n’a pas répondu en 60 s : la clé n’est pas enregistrée."
        )
      )
      .mockResolvedValueOnce(undefined)
    keyPanel(onUseApiKey)
    await screen.findByTestId('api-key-error')
    expect(screen.getByTestId('api-key-error').textContent).toBe(
      'Le trousseau macOS n’a pas répondu en 60 s : la clé n’est pas enregistrée.'
    )
    expect((screen.getByTestId('api-key-input') as HTMLInputElement).value).toBe('cle-123')
    const save = screen.getByTestId('api-key-save') as HTMLButtonElement
    expect(save.disabled).toBe(false)
    expect(save.textContent).toContain('Réessayer')
    fireEvent.click(save)
    await vi.waitFor(() =>
      expect((screen.getByTestId('api-key-input') as HTMLInputElement).value).toBe('')
    )
    expect(onUseApiKey).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('api-key-error')).toBeNull()
  })
})

describe('modèle refusé faute de connexion (fiche 210)', () => {
  const refused = (extra: Partial<Extract<AgentBlocker, { kind: 'auth' }>> = {}): AgentBlocker => ({
    kind: 'auth',
    methods: [
      {
        id: 'opencode-login',
        name: 'Login',
        step: { id: 'opencode-login', label: 'Se connecter', command: 'opencode auth login' }
      }
    ],
    authenticating: false,
    atTurn: true,
    model: { id: 'openai/gpt-5.2', name: 'OpenAI/GPT-5.2' },
    ...extra
  })
  const models = (): SessionControl => ({
    id: 'model',
    name: 'Modèle',
    category: 'model',
    type: 'select',
    currentValue: 'openai/gpt-5.2',
    options: [
      { value: 'opencode/big-pickle', name: 'OpenCode Zen/Big Pickle' },
      { value: 'openai/gpt-5.2', name: 'OpenAI/GPT-5.2', authRequired: true }
    ]
  })
  function modelPanel(blocker: AgentBlocker, control?: SessionControl) {
    const onSetControl = vi.fn()
    const onRunStep = vi.fn()
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={blocker}
        agentLabel="OpenCode"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={async () => {}}
        onRunStep={onRunStep}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
        {...(control ? { modelControl: control } : {})}
        onSetControl={onSetControl}
      />
    )
    return { onSetControl, onRunStep }
  }
  const buttons = () =>
    [...screen.getByTestId('blocker-auth').querySelectorAll('button')].map((b) => ({
      text: b.textContent?.trim(),
      primary: b.classList.contains('primary')
    }))

  it('la carte nomme le modèle : « Choisir un autre modèle » (principal) et « Se connecter »', () => {
    modelPanel(refused(), models())
    expect(screen.getByText('Le modèle OpenAI/GPT-5.2 n’a pas répondu')).toBeTruthy()
    expect(screen.getByText('L’agent n’est pas connecté au fournisseur de ce modèle.')).toBeTruthy()
    expect(screen.queryByText('Connexion expirée')).toBeNull()
    expect(buttons()).toEqual([
      { text: 'Choisir un autre modèle', primary: true },
      { text: 'Se connecter', primary: false }
    ])
  })

  it('le sélecteur s’ouvre ; un autre modèle choisi est rendu, le modèle refusé marqué', () => {
    const { onSetControl } = modelPanel(refused(), models())
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    const tagged = screen.getByTestId('control-model-openai/gpt-5.2')
    expect(tagged.classList.contains('model-auth-required')).toBe(true)
    expect(tagged.textContent).toContain('connexion à faire')
    expect(
      screen.getByTestId('control-model-opencode/big-pickle').querySelector('.model-auth-tag')
    ).toBeNull()
    // Le modèle en cours n'est jamais rendu ; l'autre l'est.
    fireEvent.click(tagged)
    expect(onSetControl).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    fireEvent.click(screen.getByTestId('control-model-opencode/big-pickle'))
    expect(onSetControl).toHaveBeenCalledWith('model', 'opencode/big-pickle', {
      choiceOnly: true
    })
  })

  it('même fournisseur qu’un modèle refusé : « sans doute », jamais d’autres (fiche 266, D31)', () => {
    const control = models()
    control.options.push(
      // Marqué par le main (`markRefused`, fiche 266) ; le sélecteur le dit.
      { value: 'openai/gpt-6.1-sol', name: 'OpenAI/GPT-6.1 Sol', authLikely: true },
      { value: 'solo', name: 'Sans fournisseur' }
    )
    modelPanel(refused(), control)
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    const sibling = screen.getByTestId('control-model-openai/gpt-6.1-sol')
    expect(sibling.classList.contains('model-auth-likely')).toBe(true)
    expect(sibling.textContent).toContain('sans doute')
    expect(sibling.textContent).not.toContain('connexion à faire')
    expect(sibling.getAttribute('title')).toMatch(
      /Connexion sans doute à faire\s: un modèle de ce fournisseur a été refusé/
    )
    for (const other of ['opencode/big-pickle', 'solo', 'openai/gpt-5.2']) {
      expect(screen.getByTestId(`control-model-${other}`).querySelector('.likely')).toBeNull()
    }
  })

  it('revue UI 323 v3 : choisir un modèle ne vaut pas accord, rien ne part sans « Réessayer »', () => {
    const { onSetControl } = modelPanel(refused({ toolsRan: true }), models())
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    fireEvent.click(screen.getByTestId('control-model-opencode/big-pickle'))
    // Le choix seul : le main garde la carte (`choiceOnly`), aucune question ici.
    expect(onSetControl).toHaveBeenCalledWith('model', 'opencode/big-pickle', { choiceOnly: true })
    expect(screen.queryByText(/les relancer/)).toBeNull()
    // Le focus ne revient pas sur « Choisir un autre modèle » : la carte le donnera à sa suite.
    expect(document.activeElement).not.toBe(screen.getByTestId('auth-choose-model'))
  })

  it('connexion lancée dans le terminal : « Réessayer » apparaît et devient le principal', () => {
    const { onRunStep } = modelPanel(refused(), models())
    expect(screen.queryByTestId('retry')).toBeNull()
    fireEvent.click(screen.getByTestId('auth-opencode-login'))
    expect(onRunStep).toHaveBeenCalledWith('opencode-login')
    expect(buttons().filter((b) => b.primary)).toEqual([{ text: 'Réessayer', primary: true }])
  })

  it('un seul modèle : pas de « Choisir un autre modèle », la connexion en principal', () => {
    const only: SessionControl = { ...models(), options: models().options.slice(1) }
    modelPanel(refused(), only)
    expect(screen.queryByTestId('auth-choose-model')).toBeNull()
    expect(buttons()[0]).toEqual({ text: 'Se connecter', primary: true })
  })

  it('sans modèle connu (Bob) : la carte « Connexion expirée » d’avant', () => {
    modelPanel(refused({ model: undefined }), models())
    expect(screen.getByText('Connexion expirée')).toBeTruthy()
    expect(screen.queryByTestId('auth-choose-model')).toBeNull()
  })
})

describe('modèle indisponible (fiche 259, D6)', () => {
  const unavailable = (
    methods: Extract<AgentBlocker, { kind: 'auth' }>['methods']
  ): AgentBlocker => ({
    kind: 'auth',
    methods,
    authenticating: false,
    atTurn: true,
    model: { id: 'openai/gpt-6.2-sol', name: 'OpenAI/GPT-6.2 Sol', unavailable: true }
  })
  const login = [
    {
      id: 'opencode-login',
      name: 'Login',
      step: { id: 'opencode-login', label: 'Se connecter', command: 'opencode auth login' }
    }
  ]
  const models = (values: string[]): SessionControl => ({
    id: 'model',
    name: 'Modèle',
    category: 'model',
    type: 'select',
    currentValue: 'openai/gpt-6.2-sol',
    options: values.map((value) => ({ value, name: value }))
  })
  function show(blocker: AgentBlocker, control: SessionControl) {
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={blocker}
        agentLabel="OpenCode"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={async () => {}}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
        modelControl={control}
        onSetControl={vi.fn()}
      />
    )
  }
  const buttons = () =>
    [...screen.getByTestId('blocker-auth').querySelectorAll('button')].map((b) => ({
      text: b.textContent?.trim(),
      primary: b.classList.contains('primary')
    }))

  it('la même carte que le modèle refusé, avec la raison de l’agent', () => {
    show(unavailable(login), models(['openai/gpt-6.1-sol', 'openai/gpt-6.2-sol']))
    expect(screen.getByText('Le modèle OpenAI/GPT-6.2 Sol n’a pas répondu')).toBeTruthy()
    expect(screen.getByText('L’agent dit que ce modèle n’est pas disponible.')).toBeTruthy()
    expect(screen.queryByText('L’agent n’est pas connecté au fournisseur de ce modèle.')).toBeNull()
    // Spec v5 (fiche 323), état 1 : « Réessayer » reste, en contour (panne passagère).
    expect(buttons()).toEqual([
      { text: 'Choisir un autre modèle', primary: true },
      { text: 'Se connecter', primary: false },
      { text: 'Réessayer', primary: false }
    ])
  })

  it('fiche 267 (N3) : quota gratuit épuisé, la raison dite, « Choisir un autre modèle » d’abord', () => {
    const blocker = unavailable(login)
    show(
      blocker.kind === 'auth' && blocker.model
        ? { ...blocker, model: { ...blocker.model, quota: true } }
        : blocker,
      models(['openai/gpt-6.1-sol', 'openai/gpt-6.2-sol'])
    )
    expect(screen.getByText('Le modèle OpenAI/GPT-6.2 Sol n’a pas répondu')).toBeTruthy()
    expect(
      screen.getByText(
        'Son quota gratuit est épuisé : choisissez un autre modèle, ou connectez un fournisseur.'
      )
    ).toBeTruthy()
    expect(buttons()[0]).toEqual({ text: 'Choisir un autre modèle', primary: true })
  })

  it('fiche 267, revue UX : « Utiliser une clé d’API » en second, en contour, quand un autre modèle est proposé', () => {
    const blocker = unavailable([])
    show(
      blocker.kind === 'auth' && blocker.model
        ? {
            ...blocker,
            apiKey: { env: 'K', label: 'Clé', stored: false, fromEnvironment: false },
            model: { ...blocker.model, quota: true }
          }
        : blocker,
      models(['openai/gpt-6.1-sol', 'openai/gpt-6.2-sol'])
    )
    expect(buttons()).toEqual([
      { text: 'Choisir un autre modèle', primary: true },
      { text: 'Utiliser une clé d’API', primary: false },
      { text: 'Réessayer', primary: false }
    ])
    expect(screen.getByTestId('auth-api-key').className).not.toContain('ghost')
  })

  it('ni autre modèle ni connexion : « Réessayer » reste, jamais une carte sans issue', () => {
    show(unavailable([]), models(['openai/gpt-6.2-sol']))
    expect(screen.queryByTestId('auth-choose-model')).toBeNull()
    expect(screen.getByTestId('retry')).toBeTruthy()
  })

  it('spec v5 (fiche 323), état 1 : un autre modèle proposé, « Réessayer » reste, en contour', () => {
    show(unavailable([]), models(['openai/gpt-6.1-sol', 'openai/gpt-6.2-sol']))
    expect(buttons()).toEqual([
      { text: 'Choisir un autre modèle', primary: true },
      { text: 'Réessayer', primary: false }
    ])
  })
})

describe('revue UI 323 : carte du quota épuisé ou du modèle indisponible', () => {
  /** Le cas des captures : agent factice, pas de connexion par terminal, une clé d'API. */
  const quota = (extra: Partial<Extract<AgentBlocker, { kind: 'auth' }>> = {}): AgentBlocker => ({
    kind: 'auth',
    methods: [],
    authenticating: false,
    atTurn: true,
    apiKey: { env: 'MOCK_KEY', label: 'Clé', stored: false, fromEnvironment: false },
    model: { id: 'rapide', name: 'Factice rapide', quota: true },
    toolsRan: true,
    ...extra
  })
  const control: SessionControl = {
    id: 'model',
    name: 'Modèle',
    category: 'model',
    type: 'select',
    currentValue: 'rapide',
    options: [
      { value: 'rapide', name: 'Factice rapide' },
      { value: 'precis', name: 'Factice précis' }
    ]
  }
  function show(blocker: AgentBlocker) {
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={blocker}
        agentLabel="Agent factice"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={async () => {}}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
        modelControl={control}
        onSetControl={vi.fn()}
      />
    )
    return screen.getByTestId('blocker-auth')
  }
  const primaries = (card: HTMLElement) =>
    [...card.querySelectorAll('button.primary')].map((b) => b.textContent?.trim())

  it('(3) un seul bouton plein, « Choisir un autre modèle » ; « Réessayer » en contour', () => {
    const card = show(quota())
    expect(primaries(card)).toEqual(['Choisir un autre modèle'])
    expect(screen.getByTestId('retry').classList.contains('primary')).toBe(false)
  })

  it('(4) pas de « Une fois connecté » pour un modèle refusé ; pendant la question, plus de redite', () => {
    const card = show(quota())
    expect(card.textContent).not.toContain('Une fois connecté')
    expect(card.textContent).toMatch(/Après avoir changé de modèle ou de connexion/)
    fireEvent.click(screen.getByTestId('retry'))
    // La question porte tout : plus de phrase qui parle de « Réessayer », bouton absent.
    // Spec v5 : « Réessayer » reste en bouton grisé, mais plus aucune phrase ne le cite.
    expect(card.textContent).not.toMatch(/«\s?Réessayer/)
    expect(card.textContent).not.toContain('avait déjà lancé des outils')
    expect((card.textContent?.match(/les relancer/g) ?? []).length).toBe(1)
  })

  it('(4) connexion expirée sans modèle : « Une fois connecté » reste juste', () => {
    const card = show(quota({ model: undefined, toolsRan: undefined }))
    expect(card.textContent).toContain('Une fois connecté')
  })

  it('(5) la liste ouverte depuis la carte marque le modèle refusé et s’ouvre vers le bas', () => {
    show(quota())
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    const refused = screen.getByTestId('control-model-rapide')
    expect(refused.querySelector('[data-testid=model-unavailable]')?.textContent).toBe(
      'quota épuisé'
    )
    expect(
      screen.getByTestId('control-model-precis').querySelector('[data-testid=model-unavailable]')
    ).toBeNull()
    expect(screen.getByTestId('model-menu-content').dataset['side']).toBe('bottom')
    // Marqué, et plus coché : on ne le reprend pas sans s'en rendre compte.
    expect(refused.querySelector('.menu-check')).toBeNull()
  })

  it('(5) modèle indisponible : marqué « indisponible »', () => {
    show(quota({ model: { id: 'rapide', name: 'Factice rapide', unavailable: true } }))
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    expect(
      screen.getByTestId('control-model-rapide').querySelector('[data-testid=model-unavailable]')
        ?.textContent
    ).toBe('indisponible')
  })

  it('(6) icône du modèle pour quota et indisponible ; la clé reste pour la connexion', () => {
    const icon = (card: HTMLElement) =>
      card.querySelector('.pc-head .pc-icon')?.getAttribute('class')
    expect(icon(show(quota()))).toContain('lucide-cpu')
    cleanup()
    expect(
      icon(show(quota({ model: { id: 'rapide', name: 'Factice rapide', unavailable: true } })))
    ).toContain('lucide-cpu')
    cleanup()
    expect(icon(show(quota({ model: undefined })))).toContain('lucide-key-round')
  })
})

describe('revue UI 323 v2 (2) : focus de la liste ouverte depuis la carte', () => {
  it('sur le premier modèle disponible, jamais le refusé ; Entrée le choisit', () => {
    const onSetControl = vi.fn()
    const noop = () => {}
    render(
      <BlockerPanel
        blocker={{
          kind: 'auth',
          methods: [],
          authenticating: false,
          atTurn: true,
          model: { id: 'rapide', name: 'Factice rapide', unavailable: true }
        }}
        agentLabel="Agent factice"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={noop}
        onUseApiKey={async () => {}}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
        modelControl={{
          id: 'model',
          name: 'Modèle',
          category: 'model',
          type: 'select',
          currentValue: 'rapide',
          options: [
            { value: 'rapide', name: 'Factice rapide' },
            { value: 'precis', name: 'Factice précis' },
            { value: 'autre', name: 'Autre' }
          ]
        }}
        onSetControl={onSetControl}
      />
    )
    fireEvent.click(screen.getByTestId('auth-choose-model'))
    const refused = screen.getByTestId('control-model-rapide')
    expect(refused.getAttribute('aria-disabled')).toBe('true')
    // Grisé avec sa raison (liste avant relecture, I6).
    expect(refused.getAttribute('aria-description')).toBe('indisponible')
    expect(refused.getAttribute('title')).toBe('Factice rapide — indisponible')
    expect(refused.hasAttribute('data-highlighted')).toBe(false)
    expect(screen.getByTestId('control-model-precis').hasAttribute('data-highlighted')).toBe(true)
    // Le pointeur ne surligne pas non plus le modèle refusé.
    fireEvent.mouseMove(refused)
    expect(refused.hasAttribute('data-highlighted')).toBe(false)
    // Les flèches le sautent.
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'ArrowUp' })
    expect(screen.getByTestId('control-model-autre').hasAttribute('data-highlighted')).toBe(true)
    fireEvent.keyDown(list, { key: 'ArrowDown' })
    expect(screen.getByTestId('control-model-precis').hasAttribute('data-highlighted')).toBe(true)
    fireEvent.keyDown(list, { key: 'Enter' })
    expect(onSetControl).toHaveBeenCalledWith('model', 'precis', { choiceOnly: true })
  })
})

describe('spec v5 de la fiche 323 : états de la carte d’un modèle refusé', () => {
  const blocker = (toolsRan: boolean): AgentBlocker => ({
    kind: 'auth',
    methods: [],
    authenticating: false,
    atTurn: true,
    apiKey: { env: 'MOCK_KEY', label: 'Clé', stored: false, fromEnvironment: false },
    ...(toolsRan ? { toolsRan: true as const } : {}),
    model: { id: 'rapide', name: 'Factice rapide', quota: true }
  })
  const control = (current: string): SessionControl => ({
    id: 'model',
    name: 'Modèle',
    category: 'model',
    type: 'select',
    currentValue: current,
    options: [
      { value: 'rapide', name: 'Factice rapide' },
      { value: 'precis', name: 'Factice précis' }
    ]
  })
  const panelWith = (current: string, toolsRan = true, onRetry = vi.fn()) => {
    const noop = () => {}
    return (
      <BlockerPanel
        blocker={blocker(toolsRan)}
        agentLabel="Agent factice"
        workspace="/tmp/projet"
        onAuthenticate={noop}
        onRetry={onRetry}
        onUseApiKey={async () => {}}
        onRunStep={noop}
        onTrustForSession={noop}
        onOpenTerminal={noop}
        onChooseWorkspace={noop}
        modelControl={control(current)}
        onSetControl={vi.fn()}
      />
    )
  }
  const nb = (text: string) => text.replace(/ ([:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0')
  const card = () => screen.getByTestId('blocker-auth')
  const labels = () =>
    [...card().querySelectorAll('button')].map((b) => ({
      text: b.textContent?.trim(),
      primary: b.classList.contains('primary'),
      disabled: b.disabled
    }))

  it('état 1 : titre, sous-titre, corps ; un bouton plein ; Tab : Choisir, Clé, Réessayer actif', () => {
    render(panelWith('rapide'))
    expect(card().querySelector('.pc-title')?.textContent).toBe(
      'Le modèle Factice rapide n’a pas répondu'
    )
    expect(card().querySelector('.blocker-body')?.textContent).toBe(
      nb(
        'Après avoir changé de modèle ou de connexion, « Réessayer » renvoie votre dernier message, une seule fois.'
      )
    )
    expect(labels()).toEqual([
      { text: 'Choisir un autre modèle', primary: true, disabled: false },
      { text: 'Utiliser une clé d’API', primary: false, disabled: false },
      { text: 'Réessayer', primary: false, disabled: false }
    ])
  })

  it('états 3 et 4 : « Modèle choisi : Y » en titre, sous-titre, aucun corps ; « Réessayer » plein et focalisé ; annonce polie', () => {
    const { rerender } = render(panelWith('rapide'))
    rerender(panelWith('precis'))
    expect(card().querySelector('.pc-title')?.textContent).toBe(
      nb('Modèle choisi : Factice précis')
    )
    expect(card().querySelector('.pc-sub')?.textContent).toBe(
      'Factice rapide n’a pas répondu. Réessayez pour renvoyer votre message avec ce modèle.'
    )
    expect(card().querySelector('.blocker-body')?.textContent ?? '').toBe('')
    expect(card().textContent).not.toMatch(/choisissez un autre modèle/i)
    expect(labels()).toEqual([
      { text: 'Changer de modèle', primary: false, disabled: false },
      { text: 'Utiliser une clé d’API', primary: false, disabled: false },
      { text: 'Réessayer', primary: true, disabled: false }
    ])
    expect(document.activeElement).toBe(screen.getByTestId('retry'))
    expect(screen.getByTestId('auth-model-chosen-live').getAttribute('aria-live')).toBe('polite')
    expect(screen.getByTestId('auth-model-chosen-live').textContent).toBe(
      nb('Modèle choisi : Factice précis')
    )
  })

  it('état 5 : la question, « Réessayer » grisé avec sa raison ; Échap ou Annuler rend le focus à « Réessayer »', () => {
    const onRetry = vi.fn()
    const { rerender } = render(panelWith('rapide', true, onRetry))
    rerender(panelWith('precis', true, onRetry))
    fireEvent.click(screen.getByTestId('retry'))
    expect((card().textContent?.match(/les relancer/g) ?? []).length).toBe(1)
    const retry = screen.getByTestId('retry') as HTMLButtonElement
    expect(retry.disabled).toBe(true)
    expect(retry.getAttribute('aria-description')).toBe('Répondez d’abord à la question.')
    expect(document.activeElement).toBe(screen.getByTestId('retry-confirm'))
    fireEvent.keyDown(screen.getByTestId('retry-confirm'), { key: 'Escape' })
    expect(screen.queryByTestId('retry-confirm')).toBeNull()
    expect(document.activeElement).toBe(screen.getByTestId('retry'))
    fireEvent.click(screen.getByTestId('retry'))
    fireEvent.click(screen.getByTestId('retry-cancel'))
    expect(document.activeElement).toBe(screen.getByTestId('retry'))
    expect(onRetry).not.toHaveBeenCalled()
  })

  it('choisir de nouveau le modèle refusé ramène à l’état 1', () => {
    const { rerender } = render(panelWith('precis'))
    rerender(panelWith('rapide'))
    expect(card().querySelector('.pc-title')?.textContent).toBe(
      'Le modèle Factice rapide n’a pas répondu'
    )
  })
})
