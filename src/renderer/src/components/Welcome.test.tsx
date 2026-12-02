import { fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Welcome } from './Welcome'
import type { OnboardingController } from './onboarding/useOnboarding'
import type { TranscriptItem } from '@shared/transcript'

/**
 * Page d'accueil d'une conversation vide (fiches 088, 188) : remplace les vérifications de
 * composant de `e2e/suites/base.mjs` (n° 1, 2, 4) et `onboarding.mjs` (n° 10, 11, 12). L'astuce
 * tirée du profil est lue au main (`agent-host.test.ts`) ; la commande de tests, par
 * `trial-folder.test.ts`.
 */

const api = window.api as unknown as Record<string, unknown>
afterEach(() => {
  delete api.help
})

function setup(
  options: {
    testCommand?: string
    welcomeHint?: string
    discussion?: boolean
    asideCard?: ReactNode
    away?: ReactNode
    tip?: ReactNode
    loading?: boolean
    notices?: Extract<TranscriptItem, { kind: 'notice' }>[]
  } = {}
) {
  const open = vi.fn()
  api.help = { open }
  const fill = vi.fn()
  const onboarding = {
    visible: false,
    hints: options.testCommand ? { testCommand: options.testCommand } : null,
    clearHints: () => {}
  } as unknown as OnboardingController
  render(
    <Welcome
      userName=""
      asideCard={options.asideCard ?? null}
      composer={<textarea data-testid="composer-input" />}
      welcomeHint={options.welcomeHint}
      fill={fill}
      onboarding={onboarding}
      configure={() => undefined}
      workspace="/tmp/projet"
      onShowTerminal={() => {}}
      {...(options.discussion ? { discussion: true } : {})}
      {...(options.away ? { away: options.away } : {})}
      {...(options.tip ? { tip: options.tip } : {})}
      {...(options.loading ? { loading: true } : {})}
      {...(options.notices ? { notices: options.notices } : {})}
    />
  )
  return { fill, open }
}

describe('accueil d’une conversation vide', () => {
  it('accueil affiché : salutation, puis la saisie, puis les suggestions (base n° 1)', () => {
    setup()
    const welcome = screen.getByTestId('welcome')
    const input = screen.getByTestId('composer-input')
    const suggestions = screen.getByTestId('suggestions')
    expect(welcome.contains(input)).toBe(true)
    const greeting = welcome.querySelector('h1.greeting')
    if (!greeting) throw new Error('salutation absente')
    // Dans l'ordre du document : salutation, saisie, suggestions (la mise au centre reste au CSS).
    expect(greeting.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      input.compareDocumentPosition(suggestions) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(screen.getAllByTestId('suggestion')).toHaveLength(4)
  })

  it('la bobine est dans la salutation, animée à l’arrivée (base n° 2)', () => {
    setup()
    const greeting = screen.getByTestId('welcome').querySelector('h1.greeting')
    const spool = screen.getByTestId('spool-mark')
    expect(greeting?.contains(spool)).toBe(true)
    expect(spool.getAttribute('data-motion')).toBe('intro')
  })

  it('astuce d’accueil du profil affichée sous les suggestions (base n° 4)', () => {
    setup({ welcomeHint: 'Tapez `/scenario demo` pour essayer.' })
    const hint = screen.getByTestId('welcome').querySelector('.welcome-hint')
    expect(hint?.textContent).toBe('Tapez /scenario demo pour essayer.')
    expect(hint?.querySelector('code')?.textContent).toBe('/scenario demo')
  })

  it('sans astuce : pas de ligne vide', () => {
    setup()
    expect(screen.getByTestId('welcome').querySelector('.welcome-hint')).toBeNull()
  })

  it('première conversation : « Lance les tests (pnpm test) » à la place de la suggestion générique (onboarding n° 10)', () => {
    const { fill } = setup({ testCommand: 'pnpm test' })
    const run = screen.getByTestId('suggestion-run-tests')
    expect(run.textContent).toBe('Lance les tests (pnpm test)')
    expect(screen.getAllByTestId('suggestion')).toHaveLength(3)
    fireEvent.click(run)
    expect(fill).toHaveBeenCalledWith(
      i18next.t('onboarding.home.runTestsText', { command: 'pnpm test' })
    )
  })

  it('première conversation : liens vers « Premiers pas » et « Autorisations » de l’aide (onboarding n° 11)', () => {
    const { open } = setup({ testCommand: 'pnpm test' })
    const help = screen.getByTestId('welcome-help')
    const [first, second] = help.querySelectorAll('button')
    if (!first || !second) throw new Error('liens absents')
    expect(first.textContent?.trim()).toBe('Premiers pas')
    expect(second.textContent?.trim()).toBe('Autorisations')
    fireEvent.click(first)
    fireEvent.click(second)
    expect(open.mock.calls).toEqual([['gettingStarted'], ['permissions']])
  })

  it('conversation ordinaire : pas de liens vers l’aide', () => {
    setup()
    expect(screen.queryByTestId('welcome-help')).toBeNull()
  })

  it('une suggestion remplit la saisie, sans rien envoyer (onboarding n° 12)', () => {
    const { fill } = setup()
    const [first] = screen.getAllByTestId('suggestion')
    if (!first) throw new Error('aucune suggestion')
    fireEvent.click(first)
    expect(fill).toHaveBeenCalledTimes(1)
    expect(fill).toHaveBeenCalledWith(i18next.t('home.suggestions.explain.text'))
  })

  // Remplace `e2e/suites/aparte.mjs` n° 1 : un aparté avant tout message, sur l'accueil.
  it('conversation vide : la carte de l’aparté sur l’accueil, au-dessus de la saisie (aparte n° 1)', () => {
    setup({ asideCard: <section data-testid="aside-card">Aparté</section> })
    const welcome = screen.getByTestId('welcome')
    const card = screen.getByTestId('aside-card')
    expect(welcome.contains(card)).toBe(true)
    expect(
      card.compareDocumentPosition(screen.getByTestId('composer-input')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })
})

describe('accueil : lignes de la fiche 306', () => {
  const follows = (a: Node, b: Node) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it('« Pendant votre absence » sous la salutation, avant la saisie ; l’astuce après les suggestions', () => {
    setup({ away: <p data-testid="away">absence</p>, tip: <p data-testid="tip">astuce</p> })
    const welcome = screen.getByTestId('welcome')
    const greeting = welcome.querySelector('h1.greeting') as Node
    const away = screen.getByTestId('away')
    const input = screen.getByTestId('composer-input')
    const tip = screen.getByTestId('tip')
    expect(follows(greeting, away)).toBe(true)
    expect(follows(away, input)).toBe(true)
    expect(follows(screen.getByTestId('suggestions'), tip)).toBe(true)
  })

  // e2e tour-de-table (GitHub, 2026-11-29) : une ligne de plus sous la saisie remontait l'accueil
  // centré ; la place au-dessus de la saisie passait sous le seuil du menu des participants, qui
  // s'ouvrait alors dessous, sur les suggestions. L'astuce prend la place de la ligne du profil :
  // l'accueil garde sa hauteur.
  it('l’astuce du profil (agent factice) garde sa place : pas d’astuce du jour en plus', () => {
    setup({ tip: <p data-testid="tip">astuce</p>, welcomeHint: 'Tapez `/scenario demo`.' })
    expect(screen.queryByTestId('tip')).toBeNull()
    expect(screen.getByTestId('welcome').querySelectorAll('.welcome-hint')).toHaveLength(1)
  })

  it('sans astuce du profil : l’astuce du jour à sa place, une seule ligne sous les suggestions', () => {
    setup({ tip: <p data-testid="tip">astuce</p> })
    const welcome = screen.getByTestId('welcome')
    expect(welcome.lastElementChild).toBe(screen.getByTestId('tip'))
    expect(welcome.querySelector('.welcome-hint')).toBeNull()
  })

  it('espace Discussion : les mêmes places', () => {
    setup({ discussion: true, away: <p data-testid="away" />, tip: <p data-testid="tip" /> })
    expect(screen.getByTestId('away')).toBeTruthy()
    expect(screen.getByTestId('tip')).toBeTruthy()
  })

  it('sans elles : l’accueil d’avant, rien de plus (mêmes enfants)', () => {
    setup()
    const children = [...screen.getByTestId('welcome').children].map(
      (e) => e.tagName + '.' + e.className
    )
    expect(children).toEqual(['H1.greeting', 'TEXTAREA.', 'DIV.suggestions'])
  })

  it('conversation enregistrée pas encore arrivée (fiche 319) : une zone neutre, pas l’accueil', () => {
    setup({ loading: true, testCommand: 'pnpm test' })
    expect(screen.getByTestId('thread-loading').getAttribute('aria-busy')).toBe('true')
    expect(screen.queryByTestId('welcome')).toBeNull()
    expect(screen.queryByTestId('composer-input')).toBeNull()
    expect(screen.queryByTestId('suggestions')).toBeNull()
  })
})

describe('accueil d’une conversation qui n’a que des avis (chasse de la 1.4)', () => {
  const notice = (id: number, text: string): Extract<TranscriptItem, { kind: 'notice' }> => ({
    kind: 'notice',
    id,
    level: 'warning',
    text
  })

  it('l’accueil reste : avis au-dessus de la saisie, suggestions et saisie là', () => {
    setup({ notices: [notice(1, 'Modèle plus proposé'), notice(2, 'Modèle à choisir')] })
    const zone = screen.getByTestId('welcome-notices')
    expect(zone.textContent).toContain('Modèle plus proposé')
    expect(zone.textContent).toContain('Modèle à choisir')
    expect(zone.querySelectorAll('.notice')).toHaveLength(2)
    expect(screen.getByTestId('suggestions')).toBeTruthy()
    expect(screen.getByTestId('composer-input')).toBeTruthy()
    // Les avis prennent la place de la salutation, qui la garde (rien ne bouge).
    expect(screen.getByTestId('welcome').classList.contains('has-notices')).toBe(true)
  })

  it('sans avis : ni zone d’avis ni salutation masquée', () => {
    setup()
    expect(screen.queryByTestId('welcome-notices')).toBeNull()
    expect(screen.getByTestId('welcome').classList.contains('has-notices')).toBe(false)
  })
})
