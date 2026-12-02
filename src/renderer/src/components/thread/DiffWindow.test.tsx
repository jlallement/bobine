/**
 * Rendu par fenêtre d'un long diff (chasse 1.4, F14) : seuls les blocs près de l'écran sont rendus,
 * les autres sont un vide ; le défilement les échange ; une rangée à garder reste rendue.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DiffRow } from '@shared/diff'
import { DiffView } from './DiffView'
import { WINDOW_BLOCK, WindowedRows } from './DiffWindow'

const ROWS: DiffRow[] = Array.from({ length: 2000 }, (_, i) => ({
  type: 'add',
  newNo: i + 1,
  text: `l${i}`
}))
/** Hauteur simulée d'un bloc : 200 rangées de 18 px. */
const BLOCK_PX = WINDOW_BLOCK * 18

let scrolled = 0
const rect = (top: number) =>
  ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top }) as DOMRect
afterEach(() => {
  vi.restoreAllMocks()
  scrolled = 0
})

/** Les repères sont placés comme dans un vrai rendu ; la fin après le dernier bloc. */
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.classList.contains('diff-window-mark')) return rect(0)
    const block = this.getAttribute('data-block')
    const at = block === null ? ROWS.length / WINDOW_BLOCK : Number(block)
    return rect(at * BLOCK_PX - scrolled)
  })
}

const shown = (container: HTMLElement) =>
  [...container.querySelectorAll('td')].map((td) => td.textContent).filter(Boolean)

function table(keep?: (row: DiffRow) => boolean, enabled = true) {
  return render(
    <table>
      <tbody>
        <WindowedRows
          enabled={enabled}
          rows={ROWS}
          offset={0}
          columns={1}
          renderRow={(row, i) => [
            <tr key={i}>
              <td>{row.type === 'skip' ? '' : row.text}</td>
            </tr>
          ]}
          keep={keep}
        />
      </tbody>
    </table>
  )
}

describe('rendu par fenêtre d’un long diff (F14)', () => {
  it('seuls les blocs près de l’écran sont rendus ; le défilement les échange', async () => {
    layout()
    const { container } = table()
    expect(shown(container)).toHaveLength(WINDOW_BLOCK)
    expect(shown(container)[0]).toBe('l0')
    expect(container.querySelectorAll('[data-testid=diff-window-gap]')).toHaveLength(9)
    scrolled = 5 * BLOCK_PX
    await act(async () => {
      window.dispatchEvent(new Event('scroll'))
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    const now = shown(container)
    expect(now).toContain('l1000')
    expect(now).not.toContain('l0')
    expect(now.length).toBeLessThanOrEqual(2 * WINDOW_BLOCK)
  })

  it('une rangée à garder (ligne demandée, remarque en cours) reste rendue, loin de l’écran', () => {
    layout()
    const { container } = table((row) => row.type !== 'skip' && row.text === 'l1999')
    expect(shown(container)).toContain('l1999')
    expect(shown(container)).toHaveLength(2 * WINDOW_BLOCK)
  })

  it('le bloc qui a le focus reste rendu, même défilé hors de vue (liste avant relecture, I5)', async () => {
    layout()
    const { container } = table()
    const first = container.querySelector('td') as HTMLElement
    first.tabIndex = -1
    first.focus()
    scrolled = 5 * BLOCK_PX
    await act(async () => {
      window.dispatchEvent(new Event('scroll'))
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    expect(shown(container)).toContain('l0')
    expect(document.activeElement).toBe(first)
  })

  it('sans fenêtre : tout est rendu, sans repère', () => {
    const { container } = table(undefined, false)
    expect(shown(container)).toHaveLength(ROWS.length)
    expect(container.querySelector('.diff-window-mark')).toBeNull()
  })

  it('« Afficher tout » sur un diff de 6 000 lignes : quelques blocs rendus, pas tout', async () => {
    layout()
    const lines = (p: string) =>
      Array.from({ length: 3000 }, (_, i) => `${p} ${i}`).join('\n') + '\n'
    const { container } = render(
      <DiffView path="/p/rewrite.csv" oldText={lines('a')} newText={lines('b')} bare />
    )
    for (const button of screen.getAllByTestId('cap-show-all')) fireEvent.click(button)
    for (let i = 0; i < 4; i++)
      await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    const rows = container.querySelectorAll('tr.diff-del, tr.diff-add').length
    expect(screen.queryByTestId('diff-cap')).toBeNull()
    expect(rows).toBeGreaterThan(0)
    expect(rows).toBeLessThan(2000)
    expect(container.querySelectorAll('[data-testid=diff-window-gap]').length).toBeGreaterThan(0)
  })
})
