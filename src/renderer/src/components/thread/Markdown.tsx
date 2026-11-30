import { createContext, memo, useContext, useRef, type ComponentProps } from 'react'
import ReactMarkdown, { defaultUrlTransform, type Options } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import '../../syntax.css'
import { CopyButton } from '../common/CopyButton'
import { isPathNotScheme } from '@shared/file-links'
import { platformFeatures } from '../../platform-features'
import { MarkdownLink } from './FileLink'
import { remarkFrenchSpaces } from '../../help/remark-anchors'
import { rehypeInlineFileCode } from './inline-file-code'
import { useInlineFiles } from './useInlineFiles'
import { MermaidBlock } from './MermaidBlock'
import { useTranslation } from 'react-i18next'
import { rehypeKnownLanguage, rehypeRememberLanguage, textOf } from './code-language'
import { closeOpenInline } from './streaming-markdown'
import { rehypeRoundtableLetters } from '../roundtable/roundtable-letters'
import { Tip } from '../common/Menus'

/** Nœud de l'arbre HTML produit par le Markdown (hast), juste ce qu'il faut ici. */
interface HastNode {
  type?: string
  tagName?: string
  value?: string
  properties?: { className?: unknown }
  children?: HastNode[]
}

/** Code d'un bloc ` ```mermaid ` (fiche 063), ou `undefined` pour un autre bloc. */
export function mermaidSource(pre: unknown): string | undefined {
  const code = (pre as HastNode | undefined)?.children?.find((c) => c.tagName === 'code')
  const classes = code?.properties?.className
  if (!code || !Array.isArray(classes) || !classes.includes('language-mermaid')) return undefined
  return textOf(code).replace(/\n$/, '')
}

/** Bloc de code avec un bouton « Copier » (texte tel qu'affiché, sans la coloration). */
export function CodeBlock({ node, ...props }: ComponentProps<'pre'> & { node?: unknown }) {
  const { t } = useTranslation()
  const pre = useRef<HTMLPreElement>(null)
  const mermaid = mermaidSource(node)
  if (mermaid !== undefined) return <MermaidBlock source={mermaid} />
  return (
    <div className="code-block">
      <pre ref={pre} {...props} />
      <CopyButton
        text={() => pre.current?.innerText.replace(/\n$/, '') ?? ''}
        label={t('markdown.copyCode')}
        className="code-copy"
        testId="copy-code"
      />
    </div>
  )
}

/** Tableau dans un cadre qui défile : un tableau large ne déborde pas du fil. */
function Table({ node: _node, ...props }: ComponentProps<'table'> & { node?: unknown }) {
  return (
    <div className="table-wrap" data-testid="markdown-table">
      <table {...props} />
    </div>
  )
}

/** Adresse d'un lien : un fichier gardé tel quel, le reste nettoyé par react-markdown. */
function keepFileUrls(url: string): string {
  if (/^file:/i.test(url)) return url
  if (isPathNotScheme(url, { windowsPaths: platformFeatures().windowsPaths })) return url
  return defaultUrlTransform(url)
}

/** Coloration des blocs de code (absente au-delà de la borne de l'onglet Fichiers). */
const COLORED: NonNullable<Options['rehypePlugins']> = [
  [rehypeHighlight, { detect: true, ignoreMissing: true }]
]

/** Noms des lettres de la synthèse affichée (fiche 285), lus par `LetterName`. */
const LetterNames = createContext<Readonly<Record<string, string>> | undefined>(undefined)

/**
 * « Participant C » dans une synthèse de tour de table (fiche 285) : le vrai nom en infobulle, au
 * survol et au focus (annoncé une fois, par l'infobulle). Une seule étape de tabulation par lettre
 * (sa première mention). Défini hors du rendu : le même élément d'un morceau de réponse à l'autre.
 */
function LetterName({
  node: _node,
  children,
  ...props
}: ComponentProps<'abbr'> & { node?: unknown }) {
  const names = useContext(LetterNames)
  const attributes = props as Record<string, unknown>
  const name = names?.[String(attributes['data-letter'] ?? '')]
  if (!name) return <>{children}</>
  return (
    <Tip label={name}>
      <abbr
        className="roundtable-letter"
        tabIndex={attributes['data-first'] ? 0 : -1}
        data-testid="roundtable-letter"
      >
        {children}
      </abbr>
    </Tip>
  )
}

/** Composants avec les lettres d'un tour de table : un seul objet, défini une fois. */
const LETTER_COMPONENTS = { abbr: LetterName }

/**
 * Rendu Markdown (GFM + coloration). Mémoïsé : seul le message en cours se re-rend en streaming.
 * `streaming` : réponse en cours, son bloc de code encore ouvert n'est pas coloré (fiche 192).
 */
export const Markdown = memo(function Markdown({
  text,
  streaming = false,
  highlight = true,
  french = false,
  letters
}: {
  text: string
  streaming?: boolean
  /** `false` : sans coloration (gros document de l'onglet Fichiers, même borne que la source). */
  highlight?: boolean
  /**
   * Texte français écrit à la main (Nouveautés) : espaces insécables posées à l'affichage dans les
   * nœuds de texte seulement, jamais dans le code ni les adresses (fiche 126). Pas pour l'agent.
   */
  french?: boolean
  /** Tour de table (fiche 285) : lettre → vrai nom, montré au survol de « Participant X ». */
  letters?: Readonly<Record<string, string>> | undefined
}) {
  // Code en ligne vers un fichier : lien seulement si le fichier existe (fiche 272, rc.3).
  const files = useInlineFiles(streaming)
  // En cours d'écriture : la mise en forme ouverte est refermée à la fin (seconde revue UI, 311).
  const shown = streaming ? closeOpenInline(text) : text
  const rendered = (
    <div className="markdown">
      <ReactMarkdown
        // Liens `file://` gardés : ils désignent un fichier (fiche 052), comme `liste.js:17`, qui a
        // l'air d'un schéma (fiche 271) ; le reste comme d'habitude.
        urlTransform={keepFileUrls}
        remarkPlugins={french ? [remarkGfm, remarkFrenchSpaces] : [remarkGfm]}
        rehypePlugins={[
          [rehypeKnownLanguage, { source: shown, streaming }],
          ...(highlight ? COLORED : []),
          rehypeRememberLanguage,
          // `fichier:ligne` en code : cliquable comme un lien de fichier, s'il existe (fiche 272).
          [rehypeInlineFileCode, { isFile: files.isFile, want: files.want, isGone: files.isGone }],
          ...(letters
            ? ([[rehypeRoundtableLetters, { names: letters }]] as Options['rehypePlugins'] & object)
            : [])
        ]}
        components={{
          // Liens de fichiers ouverts par l'app (fiche 052), liens web dans le navigateur système.
          a: MarkdownLink,
          pre: CodeBlock,
          table: Table,
          ...(letters ? LETTER_COMPONENTS : {})
        }}
      >
        {shown}
      </ReactMarkdown>
    </div>
  )
  return letters ? (
    <LetterNames.Provider value={letters}>{rendered}</LetterNames.Provider>
  ) : (
    rendered
  )
})
