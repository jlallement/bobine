import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { L, NEUTRAL_AGENT_ENV, check, withApp } from '../lib.mjs'

/** Rôles d'un contrôle : chacun doit avoir un nom accessible (fiche 321). */
const CONTROLS = new Set([
  'button',
  'link',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'tab',
  'checkbox',
  'switch',
  'radio',
  'option',
  'combobox',
  'textbox',
  'searchbox',
  'slider',
  'spinbutton',
  'listbox'
])

/**
 * Contrôles sans nom accessible de la page, tels que Chromium les calcule (arbre d'accessibilité
 * complet, par le protocole DevTools) : rôle, et de quoi les retrouver (`data-testid`, classe).
 * Ce qui est caché, `inert` ou `aria-hidden` n'y est pas (nœud ignoré).
 */
async function unnamedControls(ui) {
  await ui.cdp('Accessibility.enable')
  await ui.cdp('DOM.getDocument', { depth: 0 })
  const { result } = await ui.cdp('Accessibility.getFullAXTree')
  const found = []
  for (const node of result.nodes) {
    const role = node.role?.value
    if (node.ignored || !CONTROLS.has(role)) continue
    if (String(node.name?.value ?? '').trim()) continue
    let where = `#${node.backendDOMNodeId}`
    if (node.backendDOMNodeId) {
      const described = await ui.cdp('DOM.describeNode', { backendNodeId: node.backendDOMNodeId })
      const n = described.result?.node
      const attrs = Object.fromEntries(
        (n?.attributes ?? []).flatMap((v, i, all) => (i % 2 ? [] : [[v, all[i + 1]]]))
      )
      where = `${n?.localName ?? '?'}${attrs['data-testid'] ? `[data-testid=${attrs['data-testid']}]` : ''}${attrs.class ? `.${attrs.class.split(' ').join('.')}` : ''}`
    }
    found.push(`${role} ${where}`)
  }
  return found
}

/** Vide la saisie : tout sélectionné, puis retour arrière natif (code de touche 8). */
async function erase(ui, input) {
  await ui.ev(`${input}.select()`)
  for (const type of ['rawKeyDown', 'keyUp']) {
    await ui.cdp('Input.dispatchKeyEvent', {
      type,
      key: 'Backspace',
      code: 'Backspace',
      windowsVirtualKeyCode: 8
    })
  }
  await ui.waitFor(`${input}.value === ''`)
}

/** Écran parcouru : aucun contrôle sans nom, sinon la liste. */
async function sweep(ui, screen, seen) {
  const missing = await unnamedControls(ui)
  seen.push(screen)
  check(
    missing.length === 0,
    `${screen} : aucun contrôle sans nom${missing.length ? ` — ${missing.join(', ')}` : ''}`
  )
}

/**
 * Accessibilité (fiche 321) : un parcours de l'app (accueil, conversation, menus « / » et « @ »,
 * panneau, chaque section des Réglages, barre latérale repliée) sans contrôle sans nom ; « Réponse
 * terminée » annoncée ; barre latérale repliée hors d'atteinte du clavier et focus rendu au bouton
 * qui la rouvre ; contraste élevé du système (`prefers-contrast: more`) : jetons renforcés et
 * anneau de focus au texte. Captures : la conversation et les Réglages en contraste élevé.
 */
export async function accessibiliteSuite(scheme) {
  console.log(`\n— Accessibilité (${scheme})`)
  await withApp(
    scheme,
    async (ui) => {
      const seen = []
      await ui.ready()
      // Le détecteur voit bien un bouton icône sans nom (sinon ce balayage ne prouverait rien).
      await ui.ev(`(() => {
        const probe = document.createElement('button')
        probe.dataset.testid = 'a11y-probe'
        probe.innerHTML = '<svg width="10" height="10"></svg>'
        document.body.append(probe)
      })()`)
      const probe = await unnamedControls(ui)
      await ui.ev(`${ui.$('a11y-probe')}.remove()`)
      check(
        probe.some((found) => found.includes('a11y-probe')),
        'détecteur : un bouton icône sans nom ajouté exprès est trouvé'
      )
      await sweep(ui, 'accueil', seen)

      // Onglets Code | Discussion (motif d'onglets, activation manuelle) : Tab jusqu'à l'onglet,
      // Flèche droite : le focus reste sur un onglet, l'espace ne change pas.
      await ui.ev(`document.activeElement?.blur()`)
      let onTab = false
      for (let i = 0; i < 30 && !onTab; i++) {
        await ui.press('Tab')
        onTab = await ui.ev(`document.activeElement?.getAttribute('role') === 'tab'`)
      }
      check(onTab, 'Tab mène aux onglets Code | Discussion')
      await ui.arrow('ArrowRight')
      await new Promise((r) => setTimeout(r, 300))
      const tabs = await ui.ev(`({
        role: document.activeElement?.getAttribute('role'),
        focused: document.activeElement?.dataset.testid,
        code: ${ui.$('space-code')}.getAttribute('aria-selected')
      })`)
      check(
        tabs.role === 'tab' && tabs.focused === 'space-discussion' && tabs.code === 'true',
        `Flèche droite : focus sur l’onglet Discussion, rien de choisi (${tabs.focused})`
      )

      // Fin de tour annoncée (Ac2) : la région est là avant, vide, puis dit « Réponse terminée ».
      const live = ui.$('turn-done-live')
      await ui.send('Bonjour')
      await ui.waitFor(`${live}?.textContent === ${JSON.stringify(L('a11y.turnDone'))}`, 20000)
      check(
        (await ui.ev(`${live}.getAttribute('role') + ' ' + ${live}.getAttribute('aria-live')`)) ===
          'status polite',
        'fin de tour : région polie « Réponse terminée »'
      )
      await sweep(ui, 'conversation après un tour', seen)

      // Menus « / » et « @ » (rôles et annonces).
      const input = ui.$('composer-input')
      await ui.ev(`${input}.focus()`)
      await ui.type('/')
      await ui.waitFor(`!!${ui.$('command-menu')}`)
      const slash = await ui.ev(`(() => {
        const i = ${input}, list = ${ui.$('command-menu')}.querySelector('[role=listbox]')
        const active = document.getElementById(i.getAttribute('aria-activedescendant'))
        return {
          controls: i.getAttribute('aria-controls') === list.id,
          active: active?.getAttribute('role') === 'option' && active.getAttribute('aria-selected') === 'true',
          label: list.getAttribute('aria-label'),
          live: ${ui.$('composer-menu-live')}.textContent
        }
      })()`)
      check(
        slash.controls &&
          slash.active &&
          slash.label === L('commandMenu.title') &&
          /\d/.test(slash.live),
        `menu « / » : liste commandée, option surlignée désignée, nombre annoncé (« ${slash.live} »)`
      )
      await sweep(ui, 'menu « / »', seen)
      await ui.key('Escape')
      await ui.waitFor(`!${ui.$('command-menu')}`)
      // « / » remplacé par « @ » (sélection remplacée par la frappe).
      await ui.ev(`${input}.select()`)
      await ui.type('@')
      await ui.waitFor(`!!${ui.$('file-menu')}`)
      check(
        await ui.ev(
          `(() => { const list = ${ui.$('file-menu')}.querySelector('[role=listbox]'); return ${input}.getAttribute('aria-controls') === list.id && list.getAttribute('aria-label') === ${JSON.stringify(L('a11y.mentionMenu'))} && [...list.children].every((c) => ['option', 'group'].includes(c.getAttribute('role'))) })()`
        ),
        'menu « @ » : liste commandée et nommée, seulement des options et des groupes'
      )
      await sweep(ui, 'menu « @ »', seen)
      await ui.key('Escape')
      await ui.waitFor(`!${ui.$('file-menu')}`)
      await erase(ui, input)
      check(
        !(await ui.ev(`${input}.hasAttribute('aria-controls')`)),
        'menus fermés : la saisie ne désigne plus de liste'
      )

      // Barre latérale repliée (au clavier) : hors d'atteinte, focus au bouton qui la rouvre.
      await ui.ev(`${ui.$('sidebar-hide')}.focus()`)
      await ui.enter()
      await ui.waitFor(`!!${ui.$('sidebar-show')}`)
      await ui.waitFor(`document.activeElement === ${ui.$('sidebar-show')}`, 3000)
      check(true, 'barre repliée depuis elle-même : le focus va à « Afficher la barre latérale »')
      const reached = []
      for (let i = 0; i < 40; i++) {
        await ui.press('Tab')
        reached.push(await ui.ev(`!!document.activeElement?.closest('.sidebar')`))
      }
      check(!reached.includes(true), 'barre repliée : 40 Tab sans jamais y entrer')
      await sweep(ui, 'barre latérale repliée', seen)
      await ui.ev(`${ui.$('sidebar-show')}.focus()`)
      await ui.enter()
      await ui.waitFor(`document.activeElement === ${ui.$('sidebar-hide')}`, 3000)
      check(true, 'barre rouverte : le focus va à « Masquer la barre latérale »')

      // Contraste élevé du système (Ac4) : jetons renforcés, anneau au texte.
      const token = (name) =>
        `getComputedStyle(document.documentElement).getPropertyValue('${name}').trim()`
      const before = await ui.ev(
        `[${token('--muted')}, ${token('--border-strong')}, ${token('--focus-ring')}, ${token('--text')}]`
      )
      await ui.media({ 'prefers-contrast': 'more' })
      const after = await ui.ev(
        `[${token('--muted')}, ${token('--border-strong')}, ${token('--focus-ring')}, ${token('--text')}]`
      )
      check(
        after[0] !== before[0] &&
          after[1] !== before[1] &&
          after[2] === after[3] &&
          before[2] !== before[3],
        `contraste élevé : atténué ${before[0]} → ${after[0]}, bordure ${before[1]} → ${after[1]}, anneau au texte ${after[2]}`
      )
      // Anneau visible dans la capture : focus au clavier sur un bouton de l'en-tête.
      await ui.ev(`${ui.$('sidebar-hide')}.focus()`)
      await ui.press('Tab')
      await ui.shot('ac1-contraste-eleve')

      // Réglages : chaque section, sans contrôle sans nom ; la première en contraste élevé.
      await ui.click(ui.$('open-settings'))
      await ui.waitFor(`!!${ui.$('settings')}`)
      await ui.shot('ac2-reglages-contraste-eleve')
      await ui.media()
      const sections = await ui.ev(
        `[...document.querySelectorAll('.settings-nav-item')].map((b) => b.dataset.testid)`
      )
      for (const id of sections) {
        await ui.click(ui.$(id))
        await ui.waitFor(`${ui.$(id)}.getAttribute('aria-current') === 'true'`)
        await ui.frames()
        await sweep(ui, `Réglages › ${id.replace(/^settings-/, '')}`, seen)
      }
      check(seen.length >= sections.length + 5, `${seen.length} écrans parcourus`)

      // Aurore (fiche 226) en contraste élevé : verre et lueurs repliés, jetons renforcés.
      const aurora = scheme === 'dark' ? 'auroraNight' : 'aurora'
      await ui.click(ui.$('settings-appearance'))
      await ui.waitFor(`!!${ui.$(`theme-${aurora}`)}`)
      await ui.click(ui.$(`theme-${aurora}`))
      await ui.waitFor(`document.documentElement.dataset.palette === '${aurora}'`)
      await ui.key('Escape')
      await ui.waitFor(`!${ui.$('settings')}`)
      await ui.media({ 'prefers-contrast': 'more' })
      const glow = await ui.ev(
        `getComputedStyle(document.querySelector('.sidebar')).getPropertyValue('background-image')`
      )
      const [ring, text] = await ui.ev(`[${token('--focus-ring')}, ${token('--text')}]`)
      check(
        glow === 'none' && ring === text,
        `${aurora} en contraste élevé : sans lueur, anneau au texte`
      )
      await ui.ev(`${ui.$('sidebar-hide')}.focus()`)
      await ui.press('Tab')
      await ui.shot('ac3-aurore-contraste-eleve')
      await ui.media()
    },
    undefined,
    'echo'
  )

  // Accueil du premier lancement en contraste élevé (seconde revue UI) : rien sous la barre de
  // titre ne cache l'indicateur d'étapes ni « Passer l'accueil ».
  await withApp(
    scheme,
    async (ui) => {
      await ui.waitFor(`!!${ui.$('onboarding')}`, 20000)
      await ui.media({ 'prefers-contrast': 'more' })
      const visible = await ui.ev(`(() => {
        const seen = (el) => {
          if (!el) return false
          const r = el.getBoundingClientRect()
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return !!at && (el === at || el.contains(at))
        }
        return {
          steps: seen(document.querySelector('.onboarding-stepper')),
          skip: seen(${ui.$('onboarding-skip-all')}),
          after: getComputedStyle(document.querySelector('.main-header'), '::after').display
        }
      })()`)
      check(
        visible.steps && visible.skip && visible.after === 'none',
        `accueil en contraste élevé : étapes et « Passer l’accueil » visibles (${JSON.stringify(visible)})`
      )
      await ui.shot('ac4-accueil-contraste-eleve')
      await ui.media()
    },
    mkdtempSync(join(tmpdir(), 'bob-e2e-a11y-accueil-')),
    'echo',
    {
      BOBINE_DEFAULT_WORKSPACE: '',
      BOBINE_ONBOARDING: '1',
      BOBINE_TRIAL_DIR: mkdtempSync(join(tmpdir(), 'bob-e2e-a11y-essai-')),
      ...NEUTRAL_AGENT_ENV
    }
  )
}
