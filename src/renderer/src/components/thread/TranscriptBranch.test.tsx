import * as Tooltip from '@radix-ui/react-tooltip'
import { fireEvent, render, screen } from '@testing-library/react'
import { t } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import styles from '../../styles.css?raw'
import { Transcript } from './Transcript'

const noop = () => {}
const branch = (id: number, first = false): TranscriptItem => ({
  kind: 'branch',
  id,
  fromId: 'o',
  fromTitle: 'Ajoute sub()',
  restored: 0,
  skipped: 0,
  ...(first ? { first: true as const } : {})
})

function show(items: TranscriptItem[]) {
  render(<Transcript items={items} onRespondPermission={noop} onRespondElicitation={noop} />, {
    wrapper: Tooltip.Provider
  })
  return screen.getByTestId('branch-banner').textContent ?? ''
}

/** « Repartir de ce message » (fiche 023), chasse 1.4, n° 10. */
describe('début d’une branche', () => {
  it('branche du premier message : pas d’« échange ci-dessus », il n’y en a pas', () => {
    const text = show([branch(1, true), { kind: 'user', id: 2, text: 'Autre départ' }])
    expect(text).toContain(t('transcript.branch.bannerFirst', { title: 'Ajoute sub()' }))
    expect(text).not.toContain(t('transcript.branch.banner', { title: 'Ajoute sub()' }))
  })

  it('branche d’un message plus loin : l’échange d’avant est repris', () => {
    const text = show([
      { kind: 'user', id: 1, text: 'Avant' },
      { kind: 'agent', id: 2, text: 'Réponse' },
      branch(3)
    ])
    expect(text).toContain(t('transcript.branch.banner', { title: 'Ajoute sub()' }))
  })
})

describe('modifier un message', () => {
  it('la zone d’édition prend la hauteur de son texte, lignes repliées comprises', () => {
    render(
      <Transcript
        items={[{ kind: 'user', id: 1, text: 'Un long message' }]}
        onRespondPermission={noop}
        onRespondElicitation={noop}
        messageActions={{ busy: false, onEdit: noop, onOpenConversation: noop }}
      />,
      { wrapper: Tooltip.Provider }
    )
    fireEvent.click(screen.getByTestId('message-edit'))
    // Plus de `rows` compté en retours à la ligne : une longue ligne repliée était coupée.
    expect(screen.getByTestId('message-edit-input').hasAttribute('rows')).toBe(false)
    const rule = /\n\.msg-user-edit \{([^}]*)\}/.exec(styles)?.[1] ?? ''
    expect(rule).toMatch(/field-sizing: content;/)
    expect(rule).toMatch(/min-height: calc\(3lh \+ 20px\);/)
  })
})
