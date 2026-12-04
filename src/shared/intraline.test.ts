import { describe, expect, it } from 'vitest'
import {
  intraline,
  intralineCost,
  MAX_PAIR_CHARS,
  onlyLayoutChanges,
  tokenize,
  visibleBlanks,
  type IntraSpan
} from './intraline'
import { computeDiff } from './diff'
import { compactLayout } from './diff-layout'

const changed = (spans: IntraSpan[]) => spans.filter((s) => s.changed).map((s) => s.text)

describe('changement dans la ligne (fiche 312, 2b)', () => {
  it('le mot changé, des deux côtés', () => {
    const r = intraline(
      '    const user = await getUser(account.id, { cache: true })',
      '    const user = await fetchUser(account.id, { cache: true })'
    )
    if ('skipped' in r) throw new Error('surligné attendu')
    expect(changed(r.a)).toEqual(['getUser'])
    expect(changed(r.b)).toEqual(['fetchUser'])
  })

  it('la ponctuation groupée : `!==` et `!=` surlignés en entier des deux côtés (revue UX, 7)', () => {
    expect(tokenize('a !== null')).toEqual(['a', ' ', '!==', ' ', 'null'])
    const r = intraline('if (x !== null) return', 'if (x != null) return')
    if ('skipped' in r) throw new Error('surligné attendu')
    expect(changed(r.a)).toEqual(['!=='])
    expect(changed(r.b)).toEqual(['!='])
  })

  it('un ajout pur : l’emplacement est marqué de l’autre côté', () => {
    const r = intraline('f(a)', 'f(a, b)')
    if ('skipped' in r) throw new Error('surligné attendu')
    expect(changed(r.b)).toEqual([', b'])
    expect(r.a.some((s) => s.changed && s.text === '')).toBe(true)
  })

  it('une empreinte changée : seuls les caractères qui diffèrent, pas tout le mot', () => {
    const hash = 'k'.repeat(40)
    const r = intraline(
      `  resolution: {integrity: sha512-${hash}0a}`,
      `  resolution: {integrity: sha512-${hash}0b}`
    )
    if ('skipped' in r) throw new Error('surligné attendu')
    expect(changed(r.a)).toEqual(['a'])
    expect(changed(r.b)).toEqual(['b'])
    expect(r.a.map((s) => s.text).join('')).toBe(`  resolution: {integrity: sha512-${hash}0a}`)
  })

  it('deux lignes sans rapport : rien de surligné, et vite (seuil de 60 %)', () => {
    expect(intraline('row_12,840,alpha,2024', 'totally different content here')).toEqual({
      skipped: 'unrelated'
    })
  })

  it('une paire trop longue : rien de surligné', () => {
    expect(intraline('x'.repeat(MAX_PAIR_CHARS + 1), 'y')).toEqual({ skipped: 'long' })
  })

  it('des blancs changés se voient', () => {
    expect(visibleBlanks('  \t')).toBe('··→')
    expect(visibleBlanks('a b')).toBe('a b')
  })

  it('fins de ligne ou blancs seulement : dit, pas surligné ligne à ligne (revue UX, 8)', () => {
    expect(
      onlyLayoutChanges([
        ['a\r', 'a'],
        ['b\r', 'b']
      ])
    ).toBe('crlf')
    expect(onlyLayoutChanges([['a  b', 'a b']])).toBe('blanks')
    expect(onlyLayoutChanges([['a', 'b']])).toBeUndefined()
  })
})

describe('coût borné, compté en opérations (pas en millisecondes)', () => {
  it('10 000 paires d’un refactoring : peu d’opérations par paire', () => {
    intralineCost.ops = 0
    for (let i = 0; i < 10_000; i++) {
      intraline(
        `    logger.info(\`loaded \${items.length} items\`, { source: 'sync', n: ${i} })`,
        `    logger.info(\`loaded \${items.length} items\`, { source: 'refresh', n: ${i} })`
      )
    }
    // Début et fin communs écartés : il ne reste qu'un jeton de chaque côté.
    expect(intralineCost.ops).toBeLessThanOrEqual(10_000)
  })

  it('10 000 paires sans rapport : le seuil de 60 % coupe avant la sous-suite commune (revue UX)', () => {
    intralineCost.ops = 0
    let skipped = 0
    for (let i = 0; i < 10_000; i++) {
      const r = intraline(`row_${i},${i * 7},alpha,x`, `zz${i};${i * 11};beta;y`)
      if ('skipped' in r) skipped++
    }
    expect(skipped).toBe(10_000)
    expect(intralineCost.ops).toBe(0)
  })

  it('un diff de 10 000 lignes réécrit (5 000 de chaque côté) : coût borné de bout en bout', () => {
    const old = Array.from(
      { length: 5000 },
      (_, i) => `  const v${i} = getUser(id${i}, { mode: 'sync' })`
    )
    const neu = Array.from(
      { length: 5000 },
      (_, i) => `  const v${i} = fetchUser(id${i}, { mode: 'refresh' })`
    )
    const layout = compactLayout(computeDiff(old.join('\n') + '\n', neu.join('\n') + '\n').rows)
    expect(layout.pairs).toBe(5000)
    intralineCost.ops = 0
    let highlighted = 0
    for (const [k, shown] of layout.rows.entries()) {
      if (!shown.highlight || shown.partner !== k + 1) continue
      const del = shown.row
      const add = layout.rows[k + 1]?.row
      if (del.type === 'skip' || !add || add.type === 'skip') continue
      if (!('skipped' in intraline(del.text, add.text))) highlighted++
    }
    expect(highlighted).toBe(5000)
    // De « getUser » à « 'sync' » : 12 jetons de chaque côté, 144 cases par paire (MAX_PAIR_TOKENS² : 160 000).
    expect(intralineCost.ops).toBeLessThanOrEqual(5000 * 12 * 12)
  })
})
