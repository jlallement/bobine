import { useEffect, useRef, useState } from 'react'
import type { AppDialogsState } from './components/dialogs/AppDialogs'
import { freshStartInfo } from './fresh-start'
import { onSettingsRequest } from './open-settings'
import { ComposerInbox } from './useFileDrop'

/**
 * Boîte de la zone de saisie (fichiers déposés, messages posés), et les messages qui y arrivent de
 * l'extérieur : la fenêtre rapide, `bobine <dossier> "message"`. Sorti d'`App.tsx` tel quel.
 */
export function useLaunchInbox(): ComposerInbox {
  // Fichiers déposés n'importe où sur la conversation : joints au message en cours.
  const [composerInbox] = useState(() => new ComposerInbox())
  // Message de la fenêtre rapide que l'agent n'a pas pu recevoir : dans la zone de saisie.
  useEffect(
    () => window.api.app.onPrefill((message) => composerInbox.prefill(message)),
    [composerInbox]
  )
  // `bobine <dossier> "message"` au premier lancement (fiche 158) : le message est posé dans la
  // saisie de la conversation ouverte, sans être envoyé ; les suivants arrivent par `onPrefill`.
  useEffect(() => {
    void window.api.app.takeLaunch().then((launch) => {
      if (launch) composerInbox.prefill({ id: launch.id, text: launch.text, attachments: [] })
    })
  }, [composerInbox])
  return composerInbox
}

/**
 * Réglages demandés d'ailleurs : « Nouveautés » de la fenêtre À propos (fiche 116, Réglages › À
 * propos), le lien « Diagnostic » d'un avis de version d'agent (fiche 198), `--reinitialiser`
 * (fiche 148, Réglages › Données, où la confirmation s'ouvre). Un seul abonnement chacun. Sorti
 * d'`App.tsx` tel quel.
 */
export function useSettingsRequests(open: AppDialogsState['setSettingsSection']): void {
  const openSettings = useRef(open)
  useEffect(() => {
    openSettings.current = open
  })
  useEffect(() => window.api.app.onShowChangelog(() => openSettings.current('about')), [])
  useEffect(() => onSettingsRequest((section) => openSettings.current(section)), [])
  useEffect(() => {
    void freshStartInfo().then((info) => info.askReset && openSettings.current('data'))
  }, [])
}
