import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'

/**
 * Générique d'abord (AGENTS.md, ADR-0011, ADR-0015) : ce qui est propre à Bob ou à OpenCode vit
 * dans leurs modules (`bob-*.ts`, `opencode-*.ts`), branchés par leur profil (`profiles.ts`) et
 * appelés ailleurs par les points d'extension génériques (`agent/adapters.ts`).
 */
const AGENT_MODULES = {
  group: ['**/bob-*', '**/opencode-*'],
  message:
    'Module propre à un agent : le brancher dans son profil (profiles.ts), appeler ici le point d’extension générique (ADR-0015).'
}
/**
 * SDK ACP derrière un seul module (ADR-0038, fiche 181) : monter ou redescendre sa version ne
 * touche que `src/shared/acp-sdk.mts`. Ailleurs, l'importer depuis ce module.
 */
const ACP_SDK = {
  group: ['@agentclientprotocol/sdk', '@agentclientprotocol/sdk/*'],
  message:
    'SDK ACP : importer depuis src/shared/acp-sdk.mts, seul module qui le connaît (ADR-0038).'
}
/** Le renderer ne connaît aucun agent : pas de test sur un identifiant de profil (fiche 088). */
const NO_PROFILE_ID_TEST = {
  selector:
    "BinaryExpression[operator=/^[!=]==?$/]:matches([left.property.name='profileId'][right.type='Literal'], [right.property.name='profileId'][left.type='Literal'])",
  message:
    'Test sur l’identifiant d’un agent dans l’UI : le profil doit le déclarer, côté main (AGENTS.md, ADR-0011).'
}

/**
 * Pas de « si c'est Bob » hors des modules d'agent (fiche 140) : un littéral `'bob'` ou
 * `'opencode'` (identifiant de profil, étiquette de format) n'a sa place que dans `profiles.ts`,
 * `bob-*.ts`, `opencode-*.ts`, les tests, la grille de conformité et l'agent factice.
 */
const NO_AGENT_LITERAL = {
  selector: 'Literal[value=/^(bob|opencode)$/i], TemplateElement[value.raw=/^(bob|opencode)$/i]',
  message:
    'Nom d’agent en dur : le déclarer dans son profil ou dans ses modules (bob-*.ts, opencode-*.ts), ADR-0015.'
}

/**
 * Pas de pause fixe d'au moins 100 ms dans un test (fiche 250, audit QUA-5) : sur un coureur
 * chargé (Windows), une durée devinée devient fausse ; c'était la cause de 6 des 9 derniers échecs
 * de `main`. Attendre l'évènement (`eventLog().until`, une promesse résolue par `emit`),
 * `vi.waitFor`/`expect.poll`, ou des horloges simulées (`vi.useFakeTimers`). Une pause qui vérifie
 * qu'il ne se passe RIEN pendant un délai, ou qui fait vieillir un fichier, se justifie à côté :
 * `// eslint-disable-next-line no-restricted-syntax -- raison`.
 */
const NO_FIXED_TEST_PAUSE = {
  selector:
    "CallExpression[callee.name='setTimeout'][arguments.length>=2][arguments.1.type='Literal'][arguments.1.value>=100]",
  message:
    'Pause fixe ≥ 100 ms dans un test : attendre l’évènement (eventLog().until, promesse résolue par emit), vi.waitFor ou horloges simulées ; sinon justifier par « // eslint-disable-next-line no-restricted-syntax -- raison » (fiche 250).'
}

/**
 * Pas de borne en temps écoulé dans un test (chasse 1.4, fiabilité des essais, fiche 326) :
 * `expect(Date.now() - début).toBeLessThan(n)` s'étire avec la charge de la machine (verify en
 * parallèle, coureurs de 2 à 4 cœurs, Windows) et rougit sans défaut. Prouver autrement : temps
 * processeur (`cpuTime` de `src/shared/linear-time.testing.ts`, même seuil), horloges simulées
 * (`vi.useFakeTimers`, réglé au délai exact), ou le mécanisme lui-même (message du délai,
 * `reason: 'timeout'`, nombre d'appels, processus mort, ordre des évènements). Formes vues
 * (`expect` ou `expect.soft`, `Date.now()` ou `performance.now()`) : borne haute directe,
 * `.not.toBeGreaterThan`, forme inversée (`expect(n).toBeGreaterThan(Date.now() - t0)`), booléen
 * (`expect(Date.now() - t0 < n).toBe(true)`), arrondi (`Math.round(…)`). Les bornes basses restent
 * permises. Une durée rangée dans une variable n'est pas vue.
 */
const elapsedAt = (path) =>
  `[${path}.type='BinaryExpression'][${path}.operator='-'][${path}.left.callee.object.name=/^(Date|performance)$/][${path}.left.callee.property.name='now']`
/** Une durée écoulée à `path`, telle quelle ou arrondie (`Math.round`, `Math.floor`…). */
const durationsAt = (path) => [
  elapsedAt(path),
  `[${path}.callee.object.name='Math']${elapsedAt(`${path}.arguments.0`)}`
]
/** `expect(…)` ou `expect.soft(…)` à `path`. */
const expectAt = (path) => [
  `[${path}.callee.name='expect']`,
  `[${path}.callee.object.name='expect'][${path}.callee.property.name='soft']`
]
const UPPER = '/^toBeLessThan(OrEqual)?$/'
const LOWER = '/^toBeGreaterThan(OrEqual)?$/'
const WALL_CLOCK_SELECTORS = expectAt('callee.object').flatMap((exp) => [
  // expect(durée).toBeLessThan(n)
  ...durationsAt('callee.object.arguments.0').map(
    (d) => `CallExpression[callee.property.name=${UPPER}]${exp}${d}`
  ),
  // expect(n).toBeGreaterThan(durée)
  ...durationsAt('arguments.0').map(
    (d) => `CallExpression[callee.property.name=${LOWER}]${exp}${d}`
  ),
  // expect(durée < n).toBe(true) / .toBeTruthy()
  ...durationsAt('callee.object.arguments.0.left').map(
    (d) =>
      `CallExpression[callee.property.name=/^(toBe|toBeTruthy|toEqual)$/]${exp}[callee.object.arguments.0.operator=/^<=?$/]${d}`
  ),
  // expect(durée).not.toBeGreaterThan(n)
  ...expectAt('callee.object.object').flatMap((negated) =>
    durationsAt('callee.object.object.arguments.0').map(
      (d) =>
        `CallExpression[callee.property.name=${LOWER}][callee.object.property.name='not']${negated}${d}`
    )
  )
])
const NO_WALL_CLOCK_BOUND = {
  selector: [...new Set(WALL_CLOCK_SELECTORS)].join(', '),
  message:
    'Borne en temps écoulé dans un test : elle s’étire sous la charge. Prouver par le temps processeur (cpuTime de src/shared/linear-time.testing.ts, même seuil), des horloges simulées (vi.useFakeTimers) ou le mécanisme lui-même (message du délai, nombre d’appels, processus mort, ordre des évènements) — chasse 1.4, fiabilité des essais, fiche 326.'
}

export default tseslint.config(
  // `.claude/worktrees/` : worktrees des sessions parallèles, chacun vérifié chez lui ;
  // `.worktrees/` : worktrees de conversations créés ici (essai réel, fuite d'un test).
  {
    ignores: [
      'out/',
      'dist/',
      'node_modules/',
      'vendor/',
      'coverage/',
      '.claude/worktrees/',
      '.worktrees/'
    ]
  },
  ...tseslint.configs.strict,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true }
      ],
      // Un module importé une fois ; `import type` à part reste permis (fiche 087).
      'no-duplicate-imports': ['error', { allowSeparateTypeImports: true }]
    }
  },
  {
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts', '*.config.ts', 'scripts/**/*.{ts,mts}'],
    languageOptions: { globals: globals.node }
  },
  {
    // Tout le code TypeScript, tests, agent factice et sondes compris ; les blocs plus bas qui
    // reposent `no-restricted-imports` reprennent `ACP_SDK`.
    files: ['src/**/*.{ts,tsx,mts}', 'scripts/**/*.{ts,mts}', 'e2e/**/*.{mts,mjs}'],
    ignores: ['src/shared/acp-sdk.mts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [ACP_SDK] }] }
  },
  {
    files: ['src/main/**/*.ts', 'src/shared/**/*.ts'],
    ignores: [
      'src/main/agent/profiles.ts',
      'src/main/**/bob-*.ts',
      'src/main/**/opencode-*.ts',
      '**/*.test.ts'
    ],
    rules: { 'no-restricted-imports': ['error', { patterns: [AGENT_MODULES, ACP_SDK] }] }
  },
  {
    files: ['src/**/*.{ts,tsx,mts}'],
    ignores: [
      'src/main/agent/profiles.ts',
      'src/main/**/bob-*.ts',
      'src/main/**/opencode-*.ts',
      'src/mock-agent/**',
      // Grille de conformité (fiche 139) : harnais d'essai seulement, qui charge exprès les vrais
      // profils `bob` et `opencode` pour ses personas.
      'src/main/conformance/**',
      '**/*.test.{ts,tsx}',
      '**/*.generated.d.ts'
    ],
    rules: { 'no-restricted-syntax': ['error', NO_AGENT_LITERAL] }
  },
  {
    // Scripts JavaScript (essais de bout en bout…) : sans TypeScript, une variable non définie ne
    // se voit qu'à l'exécution.
    files: ['**/*.mjs'],
    languageOptions: { globals: { ...globals.node, WebSocket: 'readonly' } },
    rules: { 'no-undef': 'error' }
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Le renderer ne doit jamais accéder à Node ni à Electron directement (voir AGENTS.md).
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['electron', 'node:*'],
              message: 'Le renderer passe par window.api (preload).'
            },
            AGENT_MODULES,
            ACP_SDK
          ]
        }
      ],
      // Code de navigateur : pas de `process`. Ses essais tournent en `vmThreads` (fiche 322), où
      // `process` (variables d'environnement, écouteurs) est partagé entre les fichiers d'un même
      // worker : un essai qui y toucherait fuirait dans le suivant.
      'no-restricted-globals': [
        'error',
        {
          name: 'process',
          message:
            'Pas de process dans le renderer : code de navigateur, et process est partagé entre fichiers d’essai en vmThreads (fiche 322).'
        }
      ],
      'no-restricted-properties': [
        'error',
        ...['globalThis', 'window', 'self'].map((object) => ({
          object,
          property: 'process',
          message: 'Pas de process dans le renderer (fiche 322, voir no-restricted-globals).'
        }))
      ],
      // Types du SDK seulement : aucun code du SDK dans le renderer (il ne parle pas ACP).
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/acp-sdk.mts'],
              allowTypeImports: true,
              message: 'Le renderer ne lit que des types du SDK ACP (import type).'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/renderer/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-syntax': ['error', NO_PROFILE_ID_TEST, NO_AGENT_LITERAL] }
  },
  {
    // Tests : pas de pause fixe sans raison (fiche 250), pas de borne en temps écoulé (chasse 1.4).
    // Aucun autre bloc ne pose
    // `no-restricted-syntax` sur les tests (ils en sont tous exclus), rien n'est donc écrasé.
    files: ['**/*.test.{ts,tsx,mts,mjs}'],
    rules: { 'no-restricted-syntax': ['error', NO_FIXED_TEST_PAUSE, NO_WALL_CLOCK_BOUND] }
  },
  {
    // Garde-fous contre les objets-dieux (fiche 089) : seuils posés sur la mesure de fin du
    // découpage, à baisser quand un fichier est assaini (cliquet). Tests, agent factice et types
    // générés à part ; chaque exception de fonction dit pourquoi, à côté de la fonction.
    files: ['src/**/*.{ts,tsx,mts}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/mock-agent/**', '**/*.generated.d.ts'],
    rules: {
      complexity: ['error', 40],
      'max-lines-per-function': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }]
    }
  },
  {
    // Tables : une longue liste de déclarations (outils de l'agent, canaux IPC, API du preload),
    // pas une complexité ; les découper serait artificiel.
    files: ['src/main/**/*-tools.ts', 'src/main/ipc.ts', 'src/preload/api.ts'],
    rules: { 'max-lines-per-function': 'off' }
  },
  {
    // Encore au-dessus de 800 lignes après le découpage (fiche 089) : plafonnés à leur taille.
    files: ['src/main/agent/agent-host.ts', 'src/main/conversations/manager.ts'],
    rules: { 'max-lines': ['error', { max: 1050, skipBlankLines: true, skipComments: true }] }
  },
  {
    files: ['src/main/index.ts'],
    rules: { 'max-lines': ['error', { max: 850, skipBlankLines: true, skipComments: true }] }
  },
  {
    // Textes de l'interface : jamais en dur, toujours par les ressources (fiche 074, ADR-0014).
    files: ['src/renderer/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXText[value=/[A-Za-zÀ-ÿ]/]',
          message: 'Texte de l’interface en dur : passer par t() (fiche 074, ADR-0014).'
        },
        {
          selector:
            'JSXAttribute[name.name=/^(title|placeholder|aria-label|alt|label|hint|description)$/] > Literal[value=/[A-Za-zÀ-ÿ]/]',
          message: 'Texte de l’interface en dur : passer par t() (fiche 074, ADR-0014).'
        },
        NO_PROFILE_ID_TEST,
        NO_AGENT_LITERAL
      ]
    }
  }
)
