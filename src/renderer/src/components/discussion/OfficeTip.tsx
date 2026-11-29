import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isOfficeDocument } from '@shared/office-skills'
import type { Preferences } from '@shared/preferences'
import { requestOfficeSkillsSettings } from '../../open-settings'
import { officeSkillsApi, platformFeatures } from '../../platform-features'

/**
 * Ligne « une fois » sous la saisie d'une Discussion (fiche 296) : un `.docx`, `.xlsx`, `.pptx` ou
 * `.pdf` est joint et les skills Office sont désactivés, ou leurs outils manquent (la phrase dit
 * lequel des deux). Montrée une seule fois (préférence `officeTipSeen`, posée dès qu'elle paraît) :
 * elle reste tant que le document est joint, et s'en va pour de bon avec lui, sur « Plus tard » ou
 * « Réglages… ».
 * `role="note"`, jamais de focus pris.
 */
export function OfficeTip({
  names,
  preferences
}: {
  /** Noms des fichiers joints au message en cours. */
  names: readonly string[]
  preferences: Pick<Preferences, 'officeSkills' | 'officeTipSeen'> | undefined
}) {
  const { t } = useTranslation()
  // Une seule fois : montrée, puis fermée pour de bon (« Plus tard », « Réglages… »).
  const [phase, setPhase] = useState<'waiting' | 'shown' | 'closed'>('waiting')
  // Ce qui manque vraiment (chasse 1.3) : les skills (désactivés) ou leurs outils (activés).
  const [missing, setMissing] = useState<'skills' | 'tools'>('skills')
  const office = names.some(isOfficeDocument)
  const seen = preferences?.officeTipSeen ?? true
  const enabled = preferences?.officeSkills ?? false
  useEffect(() => {
    if (!office || phase !== 'waiting' || seen || !platformFeatures().officeSkills) return
    let live = true
    const show = (what: 'skills' | 'tools') => {
      if (!live) return
      setMissing(what)
      setPhase('shown')
      // Profil en lecture seule (fiche 196) : refusé ; la ligne reste montrée une fois ici.
      window.api.settings.setPreferences({ officeTipSeen: true }).catch(() => undefined)
    }
    if (!enabled) show('skills')
    else {
      // Activés : seulement si leurs outils manquent (une vérification, pas en boucle).
      officeSkillsApi()
        ?.status()
        .then(
          (status) => status.tools && status.tools.state !== 'ready' && show('tools'),
          () => undefined
        )
    }
    return () => {
      live = false
    }
  }, [office, phase, seen, enabled])
  // Le document retiré ou envoyé : la ligne s'en va pour de bon (état ajusté au rendu).
  if (phase === 'shown' && !office) setPhase('closed')
  if (phase !== 'shown' || !office) return null
  return (
    <div className="composer-office-tip" role="note" data-testid="office-tip">
      <span>
        {missing === 'tools' ? t('discussion.officeTip.textTools') : t('discussion.officeTip.text')}
      </span>
      <span className="composer-office-tip-actions">
        <button
          type="button"
          className="office-link"
          onClick={() => {
            setPhase('closed')
            requestOfficeSkillsSettings()
          }}
          data-testid="office-tip-settings"
        >
          {t('discussion.officeTip.settings')}
        </button>
        <span className="office-state-sep">·</span>
        <button
          type="button"
          className="office-link"
          onClick={() => setPhase('closed')}
          data-testid="office-tip-later"
        >
          {t('discussion.officeTip.later')}
        </button>
      </span>
    </div>
  )
}
