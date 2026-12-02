import { useTranslation } from 'react-i18next'
import { proposeCommitMessage } from '@shared/commit-message'
import type { Preferences } from '@shared/preferences'
import { Row, SettingsCard, SettingsTitle } from './rows'
import '../../commit-message.css'

/** Exemple de l'aperçu : un nouveau fichier dans `composer/` (feuille de route, P3). */
const SAMPLE = [{ path: 'src/composer/BranchPicker.tsx', status: 'untracked' as const }]

/**
 * Réglages › Général › Message de commit (fiche 312, P3) : le format du message que Bobine
 * propose, pour toute l'app — Conventional Commits, gitmoji —, son aperçu en direct, et la
 * rédaction par l'agent (fiche 246), dont la réponse est remise à ce format.
 */
export function CommitMessageSettings({
  preferences,
  onPreferences
}: {
  preferences: Preferences
  onPreferences: (patch: Partial<Preferences>) => void
}) {
  const { t } = useTranslation()
  const style = { conventional: preferences.commitConventional, gitmoji: preferences.commitGitmoji }
  const toggle = (
    key: 'commitConventional' | 'commitGitmoji' | 'commitDraftEnabled',
    label: string,
    testid: string
  ) => (
    <label className="switch">
      <input
        type="checkbox"
        checked={preferences[key]}
        onChange={(e) => onPreferences({ [key]: e.target.checked })}
        aria-label={label}
        data-testid={testid}
      />
      <span />
    </label>
  )
  return (
    <>
      <SettingsTitle>{t('settings.general.commitMessage.title')}</SettingsTitle>
      <SettingsCard testId="settings-commit-message">
        <Row
          label={t('settings.general.commitMessage.conventional.label')}
          hint={t('settings.general.commitMessage.conventional.hint')}
        >
          {toggle(
            'commitConventional',
            t('settings.general.commitMessage.conventional.label'),
            'settings-commit-conventional'
          )}
        </Row>
        <Row
          label={t('settings.general.commitMessage.gitmoji.label')}
          hint={t(
            style.conventional
              ? 'settings.general.commitMessage.gitmoji.hintAfterType'
              : 'settings.general.commitMessage.gitmoji.hintFirst'
          )}
        >
          {toggle(
            'commitGitmoji',
            t('settings.general.commitMessage.gitmoji.label'),
            'settings-commit-gitmoji'
          )}
        </Row>
        <div className="settings-row commit-preview-row">
          <div className="settings-row-text">
            <div className="settings-row-hint">{t('settings.general.commitMessage.preview')}</div>
            <code className="commit-preview" data-testid="settings-commit-preview">
              {proposeCommitMessage(SAMPLE, style)}
            </code>
          </div>
        </div>
        <Row
          label={t('settings.general.commitDraft.label')}
          hint={t('settings.general.commitDraft.hint')}
        >
          {toggle(
            'commitDraftEnabled',
            t('settings.general.commitDraft.label'),
            'settings-commit-draft'
          )}
        </Row>
      </SettingsCard>
    </>
  )
}
