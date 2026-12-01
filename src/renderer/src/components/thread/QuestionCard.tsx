import { Check, MessageCircleQuestion, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  answerContent,
  emptyAnswer,
  isAnswered,
  type Question,
  type QuestionAnswer
} from '@shared/questions'
import { takeFreeFocus } from './card-focus'
import { Trans, useTranslation } from 'react-i18next'
import type { CommandFootnote, CommandNote } from '@shared/ask-user'
import { isComposing } from '../../ime'

interface Props {
  message: string
  /** Mise en garde de l'app, à part au-dessus des choix (fiche 318). */
  note?: CommandNote
  /** Note discrète de l'app en bas de carte (fiche 318). */
  footnote?: CommandFootnote
  questions: Question[]
  onSubmit: (content: Record<string, string | string[]>) => void
  onSkip: () => void
}

/**
 * Questions à choix posées par l'agent, présentées comme dans Claude Code : options numérotées,
 * clavier (1–9, ↑/↓, Entrée), « Autre… » en texte libre, un onglet par question.
 *
 * Fiche 254 (D2) : rien n'est en surbrillance avant un geste (↑/↓, survol), pour qu'aucune option
 * ne paraisse choisie sans l'être ; et rien ne part sans au moins une réponse — « Envoyer » reste
 * inactif, Entrée aussi : une réponse vide vaudrait refus (accord par site, commande). Pour ne
 * pas répondre, il y a « Passer ».
 */
export function QuestionCard({ message, note, footnote, questions, onSubmit, onSkip }: Props) {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({})
  /** Ligne en surbrillance ; -1 : aucune, tant que l'utilisateur n'a rien désigné. */
  const [focus, setFocus] = useState(-1)
  const card = useRef<HTMLDivElement>(null)
  const other = useRef<HTMLInputElement>(null)
  const question = questions[step] as Question
  const answer = answers[question.key] ?? emptyAnswer()
  const rows = question.options.length + (question.customKey ? 1 : 0)
  const last = step === questions.length - 1
  /** Le bouton envoie (dernière question, ou toutes les autres répondues) plutôt qu'il n'avance. */
  const sends = last || questions.every((q, i) => i === step || isAnswered(q, answers[q.key]))

  // La carte prend le focus à l'apparition et à chaque question, s'il est libre ou déjà chez
  // elle : jamais à la saisie où l'on écrit (fiche 304) ; on y vient par un clic ou Maj+Tab.
  useEffect(() => {
    takeFreeFocus(card.current)
  }, [step])

  const update = (key: string, next: QuestionAnswer) => setAnswers((a) => ({ ...a, [key]: next }))

  /** Obligatoires toutes répondues, et au moins une réponse en tout (jamais d'envoi vide). */
  const complete = (current: Record<string, QuestionAnswer>) =>
    questions.every((q) => !q.required || isAnswered(q, current[q.key])) &&
    questions.some((q) => isAnswered(q, current[q.key]))

  /** Envoi, si les questions obligatoires ont une réponse (et qu'il y a une réponse). */
  const submit = (current: Record<string, QuestionAnswer>) => {
    if (complete(current)) onSubmit(answerContent(questions, current))
  }

  /** Question suivante sans réponse, sinon envoi. */
  const advance = (current: Record<string, QuestionAnswer>) => {
    const next = questions.findIndex((q, i) => i !== step && !isAnswered(q, current[q.key]))
    if (next === -1) submit(current)
    else {
      setStep(next)
      setFocus(-1)
    }
  }

  const pick = (value: string) => {
    if (question.multi) {
      const picks = answer.picks.includes(value)
        ? answer.picks.filter((p) => p !== value)
        : [...answer.picks, value]
      update(question.key, { ...answer, picks })
      return
    }
    const next = { ...answers, [question.key]: { ...answer, picks: [value] } }
    setAnswers(next)
    advance(next)
  }

  const activate = (index: number) => {
    setFocus(index)
    const option = question.options[index]
    if (option) pick(option.value)
    else other.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLInputElement) return
    const digit = Number(event.key)
    if (Number.isInteger(digit) && digit >= 1 && digit <= rows) {
      event.preventDefault()
      activate(digit - 1)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      // Depuis « aucune » : ↓ mène à la première ligne, ↑ à la dernière.
      setFocus((f) =>
        f < 0
          ? event.key === 'ArrowDown'
            ? 0
            : rows - 1
          : (f + (event.key === 'ArrowDown' ? 1 : rows - 1)) % rows
      )
    } else if (event.key === ' ') {
      event.preventDefault()
      if (focus >= 0) activate(focus)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      // Choix multiple : Entrée valide la question ; choix unique : choisit l'option en surbrillance.
      if (question.multi) advance(answers)
      else if (focus >= 0) activate(focus)
    } else if (event.key === 'ArrowRight' && step < questions.length - 1) {
      setStep(step + 1)
      setFocus(-1)
    } else if (event.key === 'ArrowLeft' && step > 0) {
      setStep(step - 1)
      setFocus(-1)
    }
  }

  const onOtherKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      // Choix unique : le texte remplace l'option (« Autre »).
      const next = {
        ...answers,
        [question.key]: question.multi ? answer : { ...answer, picks: [] }
      }
      setAnswers(next)
      advance(next)
    } else if (event.key === 'Escape' && !isComposing(event)) {
      card.current?.focus()
    }
  }

  return (
    <div
      className="permission-card question-card"
      ref={card}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-awaiting=""
      data-testid="questions"
    >
      {questions.length > 1 && (
        <div className="question-tabs" role="tablist">
          {questions.map((q, i) => (
            <button
              key={q.key}
              role="tab"
              aria-selected={i === step}
              className={`question-tab${i === step ? ' active' : ''}`}
              onClick={() => {
                setStep(i)
                setFocus(-1)
              }}
            >
              {isAnswered(q, answers[q.key]) ? <Check size={13} /> : <span className="dot" />}
              {q.header ?? t('question.tab', { number: i + 1 })}
            </button>
          ))}
        </div>
      )}
      <div className="pc-head">
        <MessageCircleQuestion size={18} className="pc-icon" />
        <div>
          {questions.length === 1 && question.header && (
            <div className="question-header">{question.header}</div>
          )}
          <div className="pc-title question-text" data-testid="question-text">
            {question.text || message}
          </div>
          {question.multi && <div className="pc-sub">{t('question.multi')}</div>}
        </div>
      </div>
      <div className="question-body">
        {note && <CommandNoteBox note={note} />}
        <div className="choices" role={question.multi ? 'group' : 'radiogroup'}>
          {question.options.map((option, i) => {
            const selected = answer.picks.includes(option.value)
            return (
              <button
                key={option.value}
                type="button"
                role={question.multi ? 'checkbox' : 'radio'}
                aria-checked={selected}
                className={`choice${selected ? ' selected' : ''}${focus === i ? ' focused' : ''}`}
                onClick={() => activate(i)}
                onMouseEnter={() => setFocus(i)}
                data-testid="choice"
              >
                <span className={`choice-key${question.multi ? ' box' : ''}`}>
                  {question.multi && selected ? <Check size={12} strokeWidth={3} /> : i + 1}
                </span>
                <span className="choice-text">
                  <span className="choice-label">{option.label}</span>
                  {option.description && (
                    <span className="choice-description">{option.description}</span>
                  )}
                </span>
              </button>
            )
          })}
          {question.customKey && (
            <label
              className={`choice other${focus === question.options.length ? ' focused' : ''}${
                answer.custom.trim() ? ' selected' : ''
              }`}
              onMouseEnter={() => setFocus(question.options.length)}
            >
              <span className="choice-key">{question.options.length + 1}</span>
              <input
                ref={other}
                className="choice-input"
                placeholder={
                  question.multi ? t('question.other.multi') : t('question.other.single')
                }
                value={answer.custom}
                onChange={(e) => update(question.key, { ...answer, custom: e.target.value })}
                onFocus={() => setFocus(question.options.length)}
                onKeyDown={onOtherKey}
                data-testid="choice-other"
              />
            </label>
          )}
        </div>
      </div>
      {footnote === 'askEvery' && (
        <div className="pc-note question-footnote" data-testid="question-footnote">
          {t('approvals.askEveryNote')}
        </div>
      )}
      <div className="pc-actions">
        <span className="question-hint">
          {question.multi ? t('question.hint.multi') : t('question.hint.single')}
        </span>
        <span className="grow" />
        <button className="btn ghost" onClick={onSkip} data-testid="questions-skip">
          {t('question.skip')}
        </button>
        <button
          className="btn primary"
          onClick={() => (last ? submit(answers) : advance(answers))}
          disabled={sends && !complete(answers)}
          data-testid="questions-next"
        >
          {sends ? t('question.send') : t('question.next')}
        </button>
      </div>
    </div>
  )
}

/**
 * Mise en garde d'une commande que Bobine ne lit pas (fiche 318), comme le bandeau des cartes à
 * risque (`.pc-risks`, fiches 194 et 211) : texte en `--text-2`, seule l'icône est ambrée, le
 * passage en `<code>`.
 */
function CommandNoteBox({ note }: { note: CommandNote }) {
  const { t } = useTranslation()
  return (
    <div className="question-note" role="note" data-testid="question-note">
      <TriangleAlert size={14} className="question-note-icon" aria-hidden />
      <span>
        {note.kind === 'tooLong' ? (
          t('approvals.ruleTooLong')
        ) : note.part === undefined ? (
          t('approvals.ruleUnsure')
        ) : (
          <Trans
            t={t}
            i18nKey="approvals.ruleUnsurePart"
            values={{ part: note.part }}
            components={{ code: <code /> }}
          />
        )}
      </span>
    </div>
  )
}
