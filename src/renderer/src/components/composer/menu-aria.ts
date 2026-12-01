/**
 * Menus « / » et « @ » de la zone de saisie suivis par le lecteur d'écran (fiche 321). Le focus
 * reste dans la saisie (motif de saisie semi-automatique d'ARIA) : elle dit la liste qu'elle
 * commande (`aria-controls`), son option surlignée (`aria-activedescendant`) et qu'elle propose
 * une liste (`aria-autocomplete`). Une zone de texte garde son rôle (`textbox` multiligne) :
 * `combobox` n'y est pas permis (ARIA in HTML).
 */
import i18next from 'i18next'

/** Identifiant de l'option `index` de la liste `listId`. */
export const optionId = (listId: string, index: number): string => `${listId}-option-${index}`

/** Menu ouvert vu par la saisie : sa liste, son nombre d'options et celle surlignée. */
export interface OpenMenu {
  listId: string
  count: number
  active: number
}

/**
 * Attributs de la zone de saisie, menu ouvert ou non : son nom, et `describedBy`, son aide (mode
 * Plan).
 */
export function composerInputAria(
  menu: OpenMenu | undefined,
  describedBy: string | undefined
): Record<string, string | undefined> {
  return {
    // Un nom stable : l'invite (`placeholder`) change avec l'état de la conversation.
    'aria-label': i18next.t('a11y.composer'),
    'aria-describedby': describedBy,
    'aria-autocomplete': 'list',
    'aria-controls': menu?.listId,
    'aria-activedescendant':
      menu && menu.count > 0 && menu.active >= 0 && menu.active < menu.count
        ? optionId(menu.listId, menu.active)
        : undefined
  }
}
