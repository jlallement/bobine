import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '/' }, shell: {} }))

const { imposedForTests } = await import('./app')

describe('variables d’essai des skills Office (revue de la fiche 296)', () => {
  const env = { BOBINE_OFFICE_MACHINE_PYTHON: 'oui', BOBINE_OFFICE_LIBREOFFICE: '/x/soffice' }

  it('lues pendant les essais (app non packagée)', () => {
    const imposed = imposedForTests(env, false)
    expect(imposed.libreOfficeApp).toBe('/x/soffice')
    expect(imposed.hasMachinePython?.('')).toBe(true)
  })

  it('ignorées dans l’app packagée', () => {
    expect(imposedForTests(env, true)).toEqual({})
  })
})
