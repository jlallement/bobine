import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import styles from '../../styles.css?raw'
import { McpCopyMenu } from './McpCopyMenu'

const bob = { profileId: 'bob', label: 'IBM Bob' }
const mock = { profileId: 'mock', label: 'Agent factice' }

/** Copier un serveur MCP vers un autre agent (chasse 1.4, n° 21). */
describe('copie d’un serveur MCP', () => {
  it('un seul autre agent : un bouton, qui copie', () => {
    const onCopy = vi.fn()
    render(<McpCopyMenu name="essai" targets={[bob]} onCopy={onCopy} />)
    fireEvent.click(screen.getByTestId('mcp-copy'))
    expect(onCopy).toHaveBeenCalledWith(bob)
  })

  it('plusieurs : un seul bouton, et un menu qui nomme chaque agent', () => {
    const onCopy = vi.fn()
    render(<McpCopyMenu name="essai" targets={[bob, mock]} onCopy={onCopy} />)
    expect(screen.getAllByTestId('mcp-copy')).toHaveLength(1)
    fireEvent.pointerDown(screen.getByTestId('mcp-copy'), { button: 0, ctrlKey: false })
    const items = screen.getAllByTestId('mcp-copy-to')
    expect(items.map((i) => i.textContent)).toEqual(['IBM Bob', 'Agent factice'])
    fireEvent.click(items[1] as HTMLElement)
    expect(onCopy).toHaveBeenCalledWith(mock)
  })

  it('Commandes du projet : les mots du format restent entiers, seul le chemin se coupe', () => {
    expect(styles).toMatch(/\.commands-intro code \{\s*word-break: normal;\s*white-space: nowrap;/)
    expect(styles).toMatch(/\.commands-intro code\.commands-path \{\s*white-space: normal;/)
  })
})
