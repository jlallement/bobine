/**
 * Composition IME en cours (japonais, chinois, coréen, dictée qui compose…) : la touche est pour
 * elle — Échap l'annule, Entrée la valide —, jamais pour l'app (fiche 304). Chromium marque
 * `isComposing`, et donne le code 229 à la touche qui ouvre ou ferme la composition.
 */
export function isComposing(event: {
  isComposing?: boolean
  keyCode?: number
  nativeEvent?: { isComposing?: boolean; keyCode?: number }
}): boolean {
  const native = event.nativeEvent ?? event
  return native.isComposing === true || native.keyCode === 229
}
