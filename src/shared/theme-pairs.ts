/**
 * Couples de contraste vérifiés par les essais de thème (fiche 134), sortis de `themes.test.ts`
 * pour servir aussi au contraste élevé (fiche 321, `theme-contrast.test.ts`). Code d'essai.
 */
import { mix } from './contrast'
import { PLAN_SOFT_PERCENT, SYNTAX, type ThemeTokens } from './themes'

/** Seuils de WCAG 2.x (niveau AA) : texte, et éléments d'interface (bordures, pastilles). */
export const TEXT = 4.5
export const UI = 3

type Role = Exclude<keyof ThemeTokens, 'scheme' | 'syn' | 'ansi' | 'chart' | 'heat' | 'touch'>

/** Couples à vérifier : [nom du texte, sa couleur, nom du fond, sa couleur, seuil]. */
export function pairs(t: ThemeTokens): [string, string, string, string, number][] {
  const list: [string, string, string, string, number][] = []
  const on = (fg: string, color: string, backgrounds: Role[], min: number) => {
    for (const bg of backgrounds) list.push([fg, color, bg, t[bg], min])
  }
  for (const role of ['text', 'text2', 'muted'] as const) {
    on(role, t[role], ['bg', 'sidebar', 'surface', 'surface2'], TEXT)
  }
  on('ok', t.ok, ['bg', 'surface', 'surface2', 'okSoft'], TEXT)
  on('warn', t.warn, ['bg', 'surface', 'surface2', 'warnSoft'], TEXT)
  on('err', t.err, ['bg', 'surface', 'surface2', 'errSoft'], TEXT)
  // Ajout et suppression (fiche 327, inc. 4) : chiffres et signes sur les fonds et les fonds de diff,
  // cases (éléments d'interface) sur les fonds.
  on('addText', t.addText, ['bg', 'surface', 'surface2', 'diffNew'], TEXT)
  on('delText', t.delText, ['bg', 'surface', 'surface2', 'diffOld'], TEXT)
  on('add', t.add, ['bg', 'surface'], UI)
  on('del', t.del, ['bg', 'surface'], UI)
  on('text', t.text, ['diffOld', 'diffNew'], TEXT)
  // Avis sur fond orange doux : commande sans sortie, plafond atteint (fiche 157).
  on('text', t.text, ['warnSoft'], TEXT)
  // L'accent sert de lien (texte) et de pastille ou d'interrupteur (élément d'interface).
  on('accent', t.accent, ['bg', 'surface'], TEXT)
  // Arrêter pendant un tour (fiche 170) : icône `--text` sur le carré neutre `--surface-3`.
  on('text', t.text, ['surface3', 'border'], TEXT)
  // Envoyer sans rien à envoyer : flèche `--muted` sur `--surface-3` (élément d'interface).
  on('muted', t.muted, ['surface3'], UI)
  on('onAccent', t.onAccent, ['accent', 'accentHover'], TEXT)
  on('borderStrong', t.borderStrong, ['bg', 'surface'], UI)
  // Anneau de focus (fiche 321) : élément d'interface, sur chaque fond où un contrôle se pose.
  on('focusRing', t.focusRing, ['bg', 'sidebar', 'surface', 'surface2'], UI)
  // Mode Plan (fiche 098) : ligne de rappel sur le fond, texte de la pastille sur son fond doux.
  on('plan', t.plan, ['bg'], TEXT)
  const planSoft = mix(t.plan, PLAN_SOFT_PERCENT[t.scheme], t.surface)
  list.push(['plan', t.plan, 'planSoft', planSoft, TEXT])
  on('codeFg', t.codeFg, ['codeBg'], TEXT)
  for (const name of SYNTAX) list.push([`syn-${name}`, t.syn[name], 'codeBg', t.codeBg, TEXT])
  // ANSI : sur le fond de la sortie de commande (fil) et du terminal (panneau). Le « papier »
  // (noir en sombre, blanc vif en clair) sert de fond (vidéo inverse, texte noir sur jaune) : il
  // n'est pas compté comme texte.
  const paper = t.scheme === 'dark' ? 0 : 15
  t.ansi.forEach((color, i) => {
    if (i !== paper) on(`ansi-${i}`, color, ['codeBg', 'surface'], TEXT)
  })
  // Graphique de consommation (fiche 137) : barres sur la carte du graphique (élément d'interface).
  t.chart.forEach((color, i) => on(`chart-${i + 1}`, color, ['surface'], UI))
  on('chartOther', t.chartOther, ['surface'], UI)
  return list
}
