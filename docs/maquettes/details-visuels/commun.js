// Script classique (pas de module : file:// les refuse). Maquettes « Détails visuels » : le même contenu (<template id="tpl">) posé en clair et en sombre
// côte à côte, et une boucle pour rejouer les animations (rien ne boucle avec « Réduire les
// animations » : l'état final reste affiché).
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Pose le gabarit dans chaque thème demandé (`data-themes="light dark"` sur <body>). */
function duo() {
  const tpl = document.getElementById('tpl')
  const themes = (document.body.dataset.themes || 'light dark').split(' ')
  const labels = {
    light: 'Clair',
    dark: 'Sombre',
    aurora: 'Aurore',
    'aurora-night': 'Aurore nuit'
  }
  const wrap = document.createElement('div')
  wrap.className = 'duo'
  for (const t of themes) {
    const s = document.createElement('section')
    s.className = `t-${t}`
    s.append(tpl.content.cloneNode(true))
    const tag = document.createElement('span')
    tag.className = 'tag'
    tag.textContent = labels[t] || t
    s.append(tag)
    wrap.append(s)
  }
  document.body.append(wrap)
  return wrap
}

/**
 * Rejoue `steps` en boucle : [[délai ms, fonction], …]. La dernière étape remet à zéro : avec
 * « Réduire les animations », seules les autres sont jouées, une fois, sans délai (état final).
 */
function loop(steps, pause = 1200) {
  if (reduced) {
    for (const [, fn] of steps.slice(0, -1)) fn()
    return
  }
  let i = 0
  const next = () => {
    const [wait, fn] = steps[i]
    setTimeout(
      () => {
        fn()
        i = (i + 1) % steps.length
        next()
      },
      wait + (i === 0 ? pause : 0)
    )
  }
  next()
}

/** Tous les éléments `sel` des deux thèmes. */
const all = (sel) => [...document.querySelectorAll(sel)]

// Exposées aux pages de maquette (script classique, pas de module).
Object.assign(globalThis, { duo, loop, all })
