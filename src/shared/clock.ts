/**
 * Horloge de l'interface (fiche 349). Par défaut, celle du Mac. `BOBINE_CLOCK` dans
 * l'environnement de l'app la fixe :
 *
 * - `AAAA-MM-JJTHH:MM` : ce jour à cette heure locale ;
 * - `HH:MM` : cette heure, aujourd'hui.
 *
 * Sert aux captures de la vitrine (`pnpm vitrine`), qui ne doivent changer ni avec l'heure (la
 * salutation de l'accueil) ni avec le jour (l'astuce du jour, dont la longueur déplace l'accueil
 * centré). Le main lit la variable et la passe au renderer par sa ligne de commande (comme la
 * langue, fiche 074) ; le preload la lit et l'expose dans `window.api.app.clock`.
 */

/** Argument ajouté à la ligne de commande du renderer. */
export const CLOCK_ARG = '--bobine-clock='

const FIXED = /^(?:(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T)?([01]\d|2[0-3]):([0-5]\d)$/

/** Horloge fixée bien écrite (voir plus haut), ou `undefined`. */
export function parseFixedClock(value: string | undefined): string | undefined {
  const fixed = value?.trim() ?? ''
  return FIXED.test(fixed) ? fixed : undefined
}

/** Arguments du renderer pour l'horloge : aucun si elle n'est pas fixée (ou mal écrite). */
export function clockArguments(env: Readonly<Record<string, string | undefined>>): string[] {
  const fixed = parseFixedClock(env['BOBINE_CLOCK'])
  return fixed ? [`${CLOCK_ARG}${fixed}`] : []
}

/** Horloge fixée passée au renderer par le main ; '' si elle suit le Mac. */
export function clockFromArgv(argv: readonly string[]): string {
  return (
    parseFixedClock(argv.find((arg) => arg.startsWith(CLOCK_ARG))?.slice(CLOCK_ARG.length)) ?? ''
  )
}

/** Maintenant, selon l'horloge : le moment fixé (heure locale), sinon l'heure réelle. */
export function clockNow(fixed: string, real: () => Date = () => new Date()): Date {
  const now = real()
  const match = FIXED.exec(parseFixedClock(fixed) ?? '')
  if (!match) return now
  const [, year, month, day, hours, minutes] = match
  if (year && month && day) now.setFullYear(Number(year), Number(month) - 1, Number(day))
  now.setHours(Number(hours), Number(minutes), 0, 0)
  return now
}
