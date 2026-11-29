/**
 * Outil `browser_resize` de l'agent (fiches 031, 129, 295) : ses préréglages, ses arguments et la
 * phrase qu'il rend. Sorti de `browser-tools.ts` (taille bornée, fiche 089). En anglais, non
 * traduit : c'est pour l'agent (ADR-0014).
 */
import { SCREEN_SIZE_MAX, SCREEN_SIZE_MIN } from '@shared/browser-devices'
import type { ToolArgs } from '../mcp/tools'
import type { BrowserDriver } from './browser-tools'
import { AgentTurnOver } from './device-emulation'

/** Préréglages de `browser_resize` (ceux de l'agent ; pas la liste d'appareils de l'utilisateur). */
export const PRESETS: Record<
  string,
  { width: number; height: number; mobile: boolean } | undefined
> = {
  mobile: { width: 375, height: 812, mobile: true },
  tablet: { width: 768, height: 1024, mobile: true },
  desktop: undefined
}

/**
 * Ce que l'agent apprend : la fenêtre en pixels CSS, la réduction à l'affichage, et ce qui revient
 * à la fin de son tour — la largeur du panneau, ou le réglage de l'utilisateur s'il en a un (fiche
 * 295 : l'agent n'en apprend rien d'autre).
 */
export function resizeResult(
  viewport: { width: number; height: number },
  emulation: { scale: number } | undefined,
  userDevice: boolean
): string {
  const { width, height } = viewport
  const reset = userDevice ? '' : ' The size is reset at the end of your turn.'
  const note = emulation
    ? ` Shown at ${Math.round(emulation.scale * 100)}% to fit the panel; screenshots and click coordinates use these ${width}×${height} CSS pixels.${reset}`
    : ''
  const back = userDevice
    ? " The user's own screen size and theme settings for this browser come back at the end of your turn."
    : ''
  return `Fenêtre : ${width}×${height} px.${note}${back}`
}

/** Nombre borné d'un argument (comme `num` de `browser-tools.ts`). */
function bounded(args: ToolArgs, key: string, fallback: number): number {
  const value = args[key]
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new Error(`\`${key}\` : nombre attendu`)
  return Math.min(SCREEN_SIZE_MAX, Math.max(SCREEN_SIZE_MIN, value))
}

/**
 * `browser_resize` : taille (préréglage ou libre) puis thème, posés pour le tour relevé au départ
 * (une fin de tour pendant l'appel fait refuser ce qui n'est pas encore posé). Une largeur
 * décimale n'est pas arrondie (contrat de la 1.2) : Chromium la refuse, l'agent reçoit l'erreur. Un préréglage est une clé **propre** de
 * `PRESETS` : `constructor`, `toString`… sont refusés (revue du lot 1).
 */
export async function browserResize(
  page: Pick<
    BrowserDriver,
    'emulate' | 'colorScheme' | 'agentTurn' | 'viewport' | 'emulation' | 'userDevice'
  >,
  args: ToolArgs
): Promise<string> {
  const preset = typeof args['preset'] === 'string' ? args['preset'] : undefined
  if (preset !== undefined && !Object.hasOwn(PRESETS, preset)) {
    throw new Error('`preset` : mobile, tablet ou desktop')
  }
  const custom =
    args['width'] !== undefined || args['height'] !== undefined
      ? {
          width: bounded(args, 'width', 375),
          height: bounded(args, 'height', 812),
          mobile: args['mobile'] === true
        }
      : undefined
  // Tour en cours relevé au départ ; aucun (appel arrivé après la fin du tour) : refusé, rien de
  // posé (revue du second passage). Pilote sans tour (essais) : sans contrôle.
  const turn = page.agentTurn?.()
  if (page.agentTurn && turn === undefined) throw new AgentTurnOver()
  const at: [] | [number] = turn === undefined ? [] : [turn]
  if (preset !== undefined || custom)
    await page.emulate(custom ?? PRESETS[preset ?? 'desktop'], ...at)
  const scheme = args['color_scheme']
  if (scheme === 'light' || scheme === 'dark') await page.colorScheme(scheme, ...at)
  else if (scheme === 'auto') await page.colorScheme(undefined, ...at)
  return resizeResult(page.viewport(), page.emulation?.(), page.userDevice?.() === true)
}
