import { Lightbulb } from 'lucide-react'
import { Trans, useTranslation } from 'react-i18next'
import type { HomeTip } from '../../home-tips'
import { openHelp } from '../help/HelpLink'
import '../../home.css'

/**
 * Astuce du jour de l'accueil (fiche 306) : une ligne calme sous les suggestions, « Astuce · texte
 * (la touche en `<kbd>`) · Essayer ». Pas de bulle, pas de compteur, pas de fermeture : le réglage
 * « Astuces de Bobine » la coupe. Une note (`role="note"`), jamais une zone annoncée d'office ; elle
 * ne prend pas le focus.
 */
export function HomeTipLine({ tip, fill }: { tip: HomeTip; fill: (text: string) => void }) {
  const { t } = useTranslation()
  const run = () => {
    const { action } = tip
    if (action.kind === 'roundtable') fill('/roundtable ')
    else if (action.kind === 'quick') void window.api.quick.show().catch(() => undefined)
    else if (action.topic) openHelp(action.topic)
    else void window.api.help.open(null)
  }
  return (
    <p
      className="home-tip"
      role="note"
      aria-label={t('homeTip.label')}
      data-testid="home-tip"
      data-tip={tip.id}
    >
      {/* Chaque « · » tient à son voisin (groupes insécables) : le texte passe à la ligne comme un
          paragraphe, jamais un séparateur seul en bout de ligne (chasse 1.4, n° 20). */}
      <span className="home-tip-head">
        <Lightbulb size={13} className="home-tip-icon" aria-hidden />
        <span className="home-tip-label" aria-hidden>
          {t('homeTip.label')}
        </span>
        <span className="home-tip-sep" aria-hidden>
          ·
        </span>
      </span>{' '}
      <span className="home-tip-text">
        <Trans
          i18nKey={`homeTip.${tip.id}.text`}
          values={{ keys: tip.keys ?? '' }}
          components={{ kbd: <kbd /> }}
        />
      </span>{' '}
      <span className="home-tip-tail">
        <span className="home-tip-sep" aria-hidden>
          ·
        </span>
        <button
          type="button"
          className="link-button home-tip-action"
          onClick={run}
          data-testid="home-tip-action"
        >
          {t(tip.label === 'try' ? 'homeTip.try' : 'homeTip.learn')}
        </button>
      </span>
    </p>
  )
}
