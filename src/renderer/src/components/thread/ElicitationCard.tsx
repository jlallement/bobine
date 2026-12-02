import { Ban, Check, ClipboardList, ExternalLink, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import type { ElicitationSchema } from '../../../../shared/acp-sdk.mts'
import type { ElicitationAnswer } from '@shared/agent'
import { choicesOf, validateElicitationContent } from '@shared/elicitation'
import { describeAnswer, questionsOf } from '@shared/questions'
import type { TranscriptItem } from '@shared/transcript'
import { QuestionCard } from './QuestionCard'
import { useArmedCard } from './useArmedCard'
import { Trans, useTranslation } from 'react-i18next'

type ElicitationItem = Extract<TranscriptItem, { kind: 'elicitation' }>
export type RespondElicitation = (requestId: string, answer: ElicitationAnswer) => void

/** Demande d'information de l'agent : formulaire généré depuis le schéma, ou page à ouvrir. */
export function ElicitationCard({
  item,
  onRespond
}: {
  item: ElicitationItem
  onRespond: RespondElicitation
}) {
  if (item.state !== 'pending') return <Answered item={item} />
  const respond = (answer: ElicitationAnswer) => onRespond(item.requestId, answer)
  const { prompt } = item

  if (prompt.mode === 'url')
    return <ElicitationUrl url={prompt.url} message={prompt.message} onRespond={respond} />
  const questions = questionsOf(prompt.schema, prompt.message)
  if (questions) {
    return (
      <QuestionCard
        message={prompt.message}
        {...(prompt.note ? { note: prompt.note } : {})}
        {...(prompt.footnote ? { footnote: prompt.footnote } : {})}
        questions={questions}
        onSubmit={(content) => respond({ action: 'accept', content })}
        onSkip={() => respond({ action: 'decline' })}
      />
    )
  }
  return <ElicitationForm message={prompt.message} schema={prompt.schema} onRespond={respond} />
}

/**
 * Carte armée comme celles d'autorisation (0.11, M1) : boutons nets une fois armée, un clic de souris
 * trop tôt ignoré. Sans elle, la carte restait « inactive » d'aspect pour toujours (chasse 1.4, n° 11).
 */
function useArmed<T extends HTMLElement>() {
  const card = useRef<T>(null)
  const { armed, accepts } = useArmedCard(card)
  const guard = (event: MouseEvent) => {
    if (accepts(event.nativeEvent)) return true
    event.preventDefault()
    return false
  }
  return { card, attrs: armed ? { 'data-armed': '' } : {}, guard }
}

/** Page à ouvrir (élicitation `url`). */
function ElicitationUrl({
  url,
  message,
  onRespond
}: {
  url: string
  message: string
  onRespond: (answer: ElicitationAnswer) => void
}) {
  const { t } = useTranslation()
  const { card, attrs, guard } = useArmed<HTMLDivElement>()
  const respond = (event: MouseEvent, answer: ElicitationAnswer) => {
    if (guard(event)) onRespond(answer)
  }
  let host = url
  try {
    host = new URL(url).host
  } catch {
    // Lien illisible : affiché tel quel, le main refusera de l'ouvrir.
  }
  return (
    <div className="permission-card armable" data-testid="elicitation" ref={card} {...attrs}>
      <div className="pc-head">
        <ExternalLink size={18} className="pc-icon" />
        <div>
          <div className="pc-title elicitation-message">{message}</div>
          <div className="pc-sub">
            <Trans
              t={t}
              i18nKey="elicitation.url.ask"
              values={{ host }}
              components={{ strong: <strong /> }}
            />
          </div>
        </div>
      </div>
      <div className="pc-actions">
        <button className="btn ghost" onClick={(e) => respond(e, { action: 'decline' })}>
          {t('elicitation.decline')}
        </button>
        <button
          className="btn primary"
          onClick={(e) => respond(e, { action: 'accept' })}
          data-testid="elicitation-open"
        >
          {t('elicitation.url.open')}
        </button>
      </div>
    </div>
  )
}

function Answered({ item }: { item: ElicitationItem }) {
  const { t } = useTranslation()
  const questions =
    item.prompt.mode === 'form' ? questionsOf(item.prompt.schema, item.prompt.message) : undefined
  if (questions) {
    const content = item.content ?? {}
    return (
      <div className="questions-answered" data-testid="elicitation-answer">
        {questions.map((q) => {
          const text = item.state === 'accept' ? describeAnswer(q, content) : undefined
          return (
            <div key={q.key} className="qa-row">
              <span className="qa-question">{q.text}</span>
              <span className={`qa-answer${text ? '' : ' skipped'}`}>
                {text ??
                  (item.state === 'cancel'
                    ? t('elicitation.answer.cancelled')
                    : item.state === 'accept'
                      ? t('elicitation.answer.empty')
                      : t('elicitation.answer.skipped'))}
              </span>
            </div>
          )
        })}
      </div>
    )
  }
  const url = item.prompt.mode === 'url'
  const [icon, text, cls] =
    item.state === 'accept'
      ? [
          <Check size={14} key="i" />,
          url ? t('elicitation.result.opened') : t('elicitation.result.sent'),
          'allowed'
        ]
      : item.state === 'decline'
        ? [<X size={14} key="i" />, t('elicitation.result.declined'), 'rejected']
        : [<Ban size={13} key="i" />, t('elicitation.result.cancelled'), '']
  return (
    <div className="elicitation-answered" data-testid="elicitation-answer">
      <div className="elicitation-question elicitation-message">{item.prompt.message}</div>
      <div className={`permission-answer ${cls}`}>
        {icon} {text}
      </div>
    </div>
  )
}

type Values = Record<string, unknown>

function initialValues(schema: ElicitationSchema): Values {
  const values: Values = {}
  for (const [key, property] of Object.entries(schema.properties ?? {})) {
    const fallback = (property as { default?: unknown }).default
    if (fallback !== undefined && fallback !== null) values[key] = fallback
  }
  return values
}

function ElicitationForm({
  message,
  schema,
  onRespond
}: {
  message: string
  schema: ElicitationSchema
  onRespond: (answer: ElicitationAnswer) => void
}) {
  const { t } = useTranslation()
  const [values, setValues] = useState<Values>(() => initialValues(schema))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const errorBase = useId()
  const { card, attrs, guard } = useArmed<HTMLFormElement>()
  const required = new Set(schema.required ?? [])
  const set = (key: string, value: unknown) => {
    setValues((v) => ({ ...v, [key]: value }))
    // L'erreur d'un champ disparaît dès qu'on le corrige.
    setErrors(({ [key]: _fixed, ...rest }) => rest)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = validateElicitationContent(schema, values)
    if (!result.ok) return setErrors(result.errors)
    setErrors({})
    onRespond({ action: 'accept', content: result.content })
  }

  return (
    // `noValidate` : nos messages, traduits, au lieu des bulles de Chromium (chasse 1.4, n° 11).
    <form
      className="permission-card armable elicitation-form"
      onSubmit={submit}
      noValidate
      ref={card}
      {...attrs}
      data-testid="elicitation"
    >
      <div className="pc-head">
        <ClipboardList size={18} className="pc-icon" />
        <div>
          <div className="pc-title elicitation-message">{message}</div>
          <div className="pc-sub">{t('elicitation.form.hint')}</div>
        </div>
      </div>
      <div className="form-fields">
        {Object.entries(schema.properties ?? {}).map(([key, property]) => {
          const p = property as Record<string, unknown>
          const label = typeof p['title'] === 'string' ? p['title'] : key
          return (
            <div key={key} className={`form-field${errors[key] ? ' invalid' : ''}`}>
              {p['type'] !== 'boolean' && (
                <label className="field-label" htmlFor={`f-${key}`}>
                  {label}
                  {required.has(key) && <span className="required">*</span>}
                </label>
              )}
              <Field
                id={`f-${key}`}
                label={label}
                required={required.has(key)}
                property={p}
                {...(errors[key] ? { errorId: `${errorBase}-${key}-error` } : {})}
                value={values[key]}
                onChange={(v) => set(key, v)}
              />
              {typeof p['description'] === 'string' && (
                <div className="field-help">{p['description']}</div>
              )}
              {errors[key] && (
                <div className="field-error" role="alert" id={`${errorBase}-${key}-error`}>
                  {errors[key]}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="pc-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={(e) => guard(e) && onRespond({ action: 'decline' })}
        >
          {t('elicitation.decline')}
        </button>
        <button
          type="submit"
          className="btn primary"
          onClick={guard}
          data-testid="elicitation-submit"
        >
          {t('elicitation.form.send')}
        </button>
      </div>
    </form>
  )
}

function Field({
  id,
  label,
  required,
  property,
  errorId,
  value,
  onChange
}: {
  id: string
  label: string
  /** Champ requis : une case à cocher porte l'astérisque dans son libellé, comme les autres. */
  required: boolean
  property: Record<string, unknown>
  /** Message d'erreur du champ (fiche 321) : `aria-invalid`, et le message lié. */
  errorId?: string
  value: unknown
  onChange: (value: unknown) => void
}) {
  const { t } = useTranslation()
  const choices = choicesOf(property as never)
  const aria = errorId ? { 'aria-invalid': true, 'aria-describedby': errorId } : {}
  switch (property['type']) {
    case 'boolean':
      return (
        <label className="field-check">
          <input
            {...aria}
            type="checkbox"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
          />
          {/* L'astérisque collé au libellé, comme au-dessus d'un champ (pas l'écart de la case). */}
          <span>
            {label}
            {required && <span className="required">*</span>}
          </span>
        </label>
      )
    case 'array':
      return (
        <div className="field-choices">
          {(choices ?? []).map((choice) => {
            const list = Array.isArray(value) ? (value as string[]) : []
            return (
              <label key={choice.value} className="field-check">
                <input
                  {...aria}
                  type="checkbox"
                  checked={list.includes(choice.value)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...list, choice.value]
                        : list.filter((v) => v !== choice.value)
                    )
                  }
                />
                {choice.label}
              </label>
            )
          })}
        </div>
      )
    case 'number':
    case 'integer':
      return (
        <input
          {...aria}
          id={id}
          className="field-input"
          type="number"
          step={property['type'] === 'integer' ? 1 : 'any'}
          min={typeof property['minimum'] === 'number' ? property['minimum'] : undefined}
          max={typeof property['maximum'] === 'number' ? property['maximum'] : undefined}
          value={typeof value === 'number' ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
        />
      )
    default:
      if (choices) {
        return (
          <select
            {...aria}
            id={id}
            className="field-input"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value || undefined)}
          >
            <option value="">{t('elicitation.form.choose')}</option>
            {choices.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        )
      }
      return (
        <input
          {...aria}
          id={id}
          className="field-input"
          type={
            { email: 'email', uri: 'url', date: 'date', 'date-time': 'datetime-local' }[
              String(property['format'])
            ] ?? 'text'
          }
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }
}
