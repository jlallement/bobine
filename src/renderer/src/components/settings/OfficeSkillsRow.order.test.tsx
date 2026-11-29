import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OfficeSkillsStatus } from '@shared/office-skills'
import { ALL_FEATURES } from '@shared/platform'
import { OfficeSkillsCard } from './OfficeSkillsRow'

/**
 * Réglages › skills Office (fiche 296, chasse 1.3) : une vérification ancienne qui répond tard
 * (Python dédié lent, délai de 10 s) n'écrase jamais le résultat de la plus récente.
 */

const api = window.api
const base: OfficeSkillsStatus = {
  supported: true,
  enabled: true,
  node: true,
  libreOffice: true,
  toolsDir: '~/Library/Application Support/Bobine/office-tools',
  toolsDirExists: true
}
const missing: OfficeSkillsStatus = { ...base, tools: { state: 'missing', missing: ['openpyxl'] } }
const ready: OfficeSkillsStatus = { ...base, tools: { state: 'ready', pythonVersion: '3.13' } }

/** Chaque vérification attend qu'on la résolve (ou la rejette) à la main, dans n'importe quel ordre. */
function slowApi() {
  const pending: { resolve: (s: OfficeSkillsStatus) => void; reject: (e: unknown) => void }[] = []
  const status = vi.fn(
    () => new Promise<OfficeSkillsStatus>((resolve, reject) => pending.push({ resolve, reject }))
  )
  Object.assign(window, {
    api: {
      ...api,
      app: { ...api.app, features: ALL_FEATURES },
      officeSkills: { status, open: vi.fn() }
    }
  })
  const answer = async (i: number, s: OfficeSkillsStatus) => {
    await act(async () => pending[i]?.resolve(s))
  }
  const fail = async (i: number) => {
    await act(async () => pending[i]?.reject(new Error('délai')))
  }
  return { pending, answer, fail }
}
afterEach(() => {
  Object.assign(window, { api })
})

const card = (enabled = true) =>
  render(<OfficeSkillsCard preferences={{ officeSkills: enabled }} onPreferences={vi.fn()} />)
const check = () => fireEvent.click(screen.getByTestId('office-skills-check'))
const announced = () =>
  (document.querySelector('[role="status"]')?.textContent ?? '').replace(/\s+/g, ' ')

describe('ordre des vérifications des outils (chasse 1.3)', () => {
  it('ancienne lente puis « Vérifier » rapide : le résultat récent reste', async () => {
    const { pending, answer } = slowApi()
    card()
    await answer(0, missing)
    check()
    check()
    expect(pending).toHaveLength(3)
    await answer(2, ready)
    await answer(1, missing)
    expect(screen.queryByTestId('office-skills-ready')).not.toBeNull()
    expect(screen.queryByTestId('office-skills-missing')).toBeNull()
    expect(announced()).toContain('Prêts')
  })

  it('vérification d’ouverture encore en cours quand on clique « Vérifier » : elle est ignorée', async () => {
    const { pending, answer } = slowApi()
    const view = card()
    await answer(0, missing)
    view.rerender(<OfficeSkillsCard preferences={{ officeSkills: true }} onPreferences={vi.fn()} />)
    check()
    expect(pending.length).toBeGreaterThanOrEqual(2)
    const last = pending.length - 1
    await answer(last, ready)
    for (let i = 1; i < last; i++) await answer(i, missing)
    expect(screen.queryByTestId('office-skills-ready')).not.toBeNull()
  })

  it('ancienne qui échoue après la récente : l’état récent n’est pas effacé', async () => {
    const { answer, fail } = slowApi()
    card()
    await answer(0, missing)
    check()
    check()
    await answer(2, ready)
    await fail(1)
    expect(screen.queryByTestId('office-skills-ready')).not.toBeNull()
  })

  it('dans l’ordre (cas courant) : chaque réponse s’affiche, la dernière reste (inchangé)', async () => {
    const { answer } = slowApi()
    card()
    await answer(0, missing)
    expect(screen.queryByTestId('office-skills-missing')).not.toBeNull()
    check()
    await answer(1, ready)
    expect(screen.queryByTestId('office-skills-ready')).not.toBeNull()
    check()
    await answer(2, missing)
    expect(screen.queryByTestId('office-skills-missing')).not.toBeNull()
    expect(announced()).toContain('openpyxl')
  })

  it('récente qui échoue : l’état est effacé comme avant (rien d’affirmé à tort)', async () => {
    const { answer, fail } = slowApi()
    card()
    await answer(0, ready)
    check()
    await fail(1)
    expect(screen.queryByTestId('office-skills-ready')).toBeNull()
  })

  it('l’annonce du geste suit la réponse récente, pas l’ancienne', async () => {
    const { answer } = slowApi()
    card()
    await answer(0, missing)
    check()
    check()
    await answer(2, ready)
    expect(announced()).toContain('Prêts')
    await answer(1, missing)
    expect(announced()).toContain('Prêts')
    expect(announced()).not.toContain('openpyxl')
  })
})
