import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TranscriptItem } from '@shared/transcript'
import { ToolCall } from './ToolCall'

/** Carte d'un skill ouvert (fiche 296) : « skill · xlsx », le titre de l'agent en infobulle. */

type ToolItem = Extract<TranscriptItem, { kind: 'tool' }>

const tool = (over: Partial<ToolItem>): ToolItem => ({
  kind: 'tool',
  id: 1,
  toolCallId: 't1',
  title: 'skill',
  toolKind: 'other',
  status: 'completed',
  content: [],
  locations: [],
  ...over
})

describe('carte d’un skill ouvert (fiche 296)', () => {
  it('marquée par le main : « skill · xlsx », nom accessible, titre de l’agent en infobulle', () => {
    render(<ToolCall item={tool({ skill: 'xlsx' })} onRespond={vi.fn()} />)
    const title = screen.getByTestId('tool-skill')
    expect(title.textContent?.replace(/\s+/g, ' ')).toBe('skill · xlsx')
    expect(title.getAttribute('aria-label')?.replace(/\s+/g, ' ')).toBe('skill · xlsx')
    expect(title.getAttribute('title')).toBe('skill')
    expect(title.querySelector('.tool-skill-word')?.textContent).toBe('skill ·')
  })

  it('le nom vient de l’agent : rendu comme du texte, jamais comme du HTML', () => {
    render(<ToolCall item={tool({ skill: '<b>x</b>' })} onRespond={vi.fn()} />)
    expect(screen.getByTestId('tool-skill').querySelector('b')).toBeNull()
  })

  it('sans marque (Bob : « Using skill xlsx ») : le titre de l’agent, inchangé', () => {
    render(<ToolCall item={tool({ title: 'Using skill xlsx' })} onRespond={vi.fn()} />)
    expect(screen.queryByTestId('tool-skill')).toBeNull()
    expect(screen.getByText('Using skill xlsx')).toBeTruthy()
  })
})
