import * as Tooltip from '@radix-ui/react-tooltip'
import { render } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SidePanel } from './SidePanel'

/**
 * Recette 1.4 finale : IBM Bob en attente de connexion (`needs-action`) est une « demande » pour
 * l'attention, mais aucun tour ne tourne : la vue Git ne le compte pas comme un agent qui écrit.
 */
const seen: unknown[] = []
vi.mock('./ChangesTab', () => ({
  ChangesTab: (props: { agentStatus?: string }) => {
    seen.push(props.agentStatus)
    return null
  }
}))
vi.mock('./TerminalTab', () => ({ TerminalTab: () => null, INSERT_TEXT_EVENT: 'x' }))
vi.mock('./BrowserTab', () => ({ BrowserTab: () => null }))
Element.prototype.scrollTo = () => {}
Element.prototype.scrollIntoView = () => {}
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
)

type Props = ComponentProps<typeof SidePanel>
const panel = (props: Partial<Props>) =>
  render(
    <Tooltip.Provider>
      <SidePanel
        conversationId="c1"
        tab="changes"
        tabs={['changes']}
        width={320}
        maxWidth={800}
        maximized={false}
        onMaximize={() => {}}
        onCloseTab={() => {}}
        items={[]}
        onTab={() => {}}
        onClose={() => {}}
        onResize={() => {}}
        onResetWidth={() => {}}
        {...props}
      />
    </Tooltip.Provider>
  )

describe('vue Git : un blocage n’est pas un tour (recette 1.4 finale)', () => {
  it('« demande » d’un agent bloqué (connexion) : la vue Git ne le voit pas écrire', () => {
    seen.length = 0
    panel({ agentStatus: 'request', agentBlocked: true })
    expect(seen.at(-1)).toBeUndefined()
  })

  it('une vraie demande pendant un tour, ou un tour en cours, comptent toujours', () => {
    seen.length = 0
    panel({ agentStatus: 'request' })
    expect(seen.at(-1)).toBe('request')
    panel({ agentStatus: 'busy', agentBlocked: true })
    expect(seen.at(-1)).toBe('busy')
  })
})
