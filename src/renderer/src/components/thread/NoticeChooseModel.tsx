import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { Cpu } from 'lucide-react'
import { requestModelMenu } from '../../model-menu-request'
import { TurnControlsContext } from '../../turn-controls'

/**
 * Bouton d'un avis de modèle (plus proposé, absent de la liste — chasse de la 1.4, revue UI) :
 * ouvre le sélecteur de modèle de la saisie, là où le modèle se règle. « Choisir un modèle »
 * quand aucun n'est en cours, « Choisir un autre modèle » sinon. Seulement quand l'agent de la
 * conversation peut en changer (contrôles du tour fournis par `App`).
 */
export function NoticeChooseModel() {
  const { t } = useTranslation()
  const choice = useContext(TurnControlsContext)?.modelChoice
  if (!choice) return null
  // Agent pas prêt (démarrage, tour en cours) : la puce ne s'ouvrirait pas ; grisé, avec sa raison
  // en infobulle, pour les lecteurs d'écran et sur une ligne visible sous le bouton (revue UI v4).
  const wait = choice.ready
    ? undefined
    : t(choice.busy ? 'transcript.notice.chooseModelWaitTurn' : 'transcript.notice.chooseModelWait')
  return (
    <>
      <button
        type="button"
        className="link-button notice-action notice-choose-model"
        data-testid="notice-choose-model"
        disabled={!choice.ready}
        title={wait}
        aria-description={wait}
        onClick={(event) => requestModelMenu(event.currentTarget)}
      >
        <Cpu size={14} />
        {t(choice.toChoose ? 'transcript.notice.chooseModelNone' : 'transcript.notice.chooseModel')}
      </button>
      {wait && (
        // Lue par l'`aria-description` du bouton : cachée aux lecteurs d'écran, pas dite deux fois.
        <span className="notice-wait" data-testid="notice-choose-model-wait" aria-hidden="true">
          {wait}
        </span>
      )}
    </>
  )
}
