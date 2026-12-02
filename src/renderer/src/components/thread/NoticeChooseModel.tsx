import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Cpu } from 'lucide-react'
import { TurnControlsContext } from '../../turn-controls'
import { ModelPickButton } from '../common/ModelMenu'

/**
 * « Choisir un autre modèle » d'un avis de modèle (plus proposé, absent de la liste — chasse de
 * la 1.4) : ouvre la liste des modèles de la conversation, comme la puce. Seulement quand l'agent
 * de la conversation peut en changer (contrôles du tour fournis par `App`).
 */
export function NoticeChooseModel() {
  const { t } = useTranslation()
  const pick = useContext(TurnControlsContext)?.modelPick
  if (!pick) return null
  return (
    <ModelPickButton
      control={pick.control}
      className="link-button notice-action notice-choose-model"
      testId="notice-choose-model"
      onPick={pick.onPick}
    >
      <Cpu size={14} />
      {t('transcript.notice.chooseModel')}
    </ModelPickButton>
  )
}
