import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DiffLine } from '@shared/diff'
import { breakable, CompactCells } from './CompactLine'

describe('coupure après la ponctuation (fiche 312, revue du build v3, 4)', () => {
  it('une coupure permise après « . », « , » et « ( », le texte inchangé', () => {
    const { container } = render(<pre>{breakable('getUser(account.id, { cache: true })')}</pre>)
    expect(container.textContent).toBe('getUser(account.id, { cache: true })')
    // Après « ( », « . », « , » et « { » suivis d'un caractère : pas avant un blanc.
    expect(container.querySelectorAll('wbr')).toHaveLength(2)
  })

  it('un texte court ou sans ponctuation reste d’un seul tenant', () => {
    expect(breakable('a.b')).toBe('a.b')
    expect(breakable('aucune ponctuation ici')).toBe('aucune ponctuation ici')
  })
})

describe('ligne coupée : « ↪ » et le signe dans la gouttière (fiche 327, inc. 2)', () => {
  const at = (top: number, bottom: number) =>
    ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top }) as DOMRect
  const draw = (type: 'add' | 'del' | 'ctx', bottom: number) => {
    const spy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        // La cellule a la hauteur de la rangée, plus haute que le texte (la gouttière, une
        // remarque) : seul le repère de fin dit le nombre de lignes du code.
        return this.classList.contains('diff-code-end')
          ? at(bottom - 15, bottom)
          : at(0, bottom + 38)
      })
    const text = 'const users = await db.users.page()'
    const row: DiffLine =
      type === 'del'
        ? { type, text: 'const users = await db.users.all()', oldNo: 12 }
        : type === 'add'
          ? { type, text, newNo: 13 }
          : { type, text, oldNo: 13, newNo: 13 }
    const view = render(
      <table>
        <tbody>
          <tr>
            <CompactCells row={row} other={undefined} intra={undefined} skipped={undefined} />
          </tr>
        </tbody>
      </table>
    )
    spy.mockRestore()
    return view
  }

  it('une ligne ajoutée sur trois lignes : « + », puis deux « ↪ + »', () => {
    const { container, getByTestId } = draw('add', 19 * 2 + 15)
    expect(getByTestId('diff-sign').textContent).toBe('+')
    const wraps = [...container.querySelectorAll('.diff-wrap')].map((w) => w.textContent)
    expect(wraps).toEqual(['↪+', '↪+'])
    expect(getByTestId('diff-wraps').getAttribute('aria-hidden')).toBe('true')
  })

  it('une ligne retirée sur deux lignes : « − », puis « ↪ − » ; pas de numéro', () => {
    const { container, getByTestId } = draw('del', 19 + 15)
    expect(getByTestId('diff-sign').textContent).toBe('−')
    expect([...container.querySelectorAll('.diff-wrap')].map((w) => w.textContent)).toEqual(['↪−'])
  })

  it('une ligne qui tient : ni « ↪ » ni signe en trop ; une ligne inchangée n’a pas de signe', () => {
    const { container, getByTestId } = draw('ctx', 15)
    expect(container.querySelector('.diff-wrap')).toBeNull()
    expect(getByTestId('diff-sign').textContent).toBe('')
  })

  it('le texte de la cellule de code ne contient ni « ↪ » ni signe', () => {
    const { container } = draw('add', 19 * 2 + 15)
    const code = container.querySelector('td.diff-code')
    expect(code?.textContent).not.toContain('↪')
    expect(code?.textContent?.endsWith('db.users.page()')).toBe(true)
  })
})
