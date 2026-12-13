# 356 — Mises à jour mineures (SDK ACP 2.15, ESLint 10.17, lucide-react 1.91)

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 355, 348, ADR-0094
- **Agents** : les deux (SDK ACP générique ; aucune différence propre à un agent)

## Pourquoi

Trois mineures sorties après la fiche 355, à intégrer avant une éventuelle 1.6.0-beta.2. Hors
lot, comme avant : TypeScript 7 (ADR-0094), `@types/node` 26, Electron 46, et l'override
`cross-spawn` 7.0.6 (risque accepté, fiche 355).

## Critères d'acceptation

- [x] SDK ACP 2.15.0 : changelog et diff du schéma lus ; chaque nouveauté adoptée, tolérée ou
      ignorée, avec la raison ; `docs/acp.md` (« Compatibilité Bob ») et `docs/mock-agent.md` à
      jour.
- [x] Testé contre l'agent factice (scénario : `acp-1-38`, essai
      `src/main/agent/agent-host-acp-1-38.test.ts`).
- [x] ESLint 10.17.0 : lint vert sans changement de code ni de règle.
- [x] lucide-react 1.91.0 : toutes les icônes importées existent toujours.
- [x] Avis de licence régénérés ; aucune nouvelle dépendance.
- [x] `./scripts/verify` vert, e2e `--changed` vertes, CI de la branche verte (voir Journal).

## Inventaire (2026-12-13)

| Élément | Avant | Après | Remarque |
|---|---|---|---|
| `@agentclientprotocol/sdk` | 2.14.0 | **2.15.0** | schéma ACP 1.37.0 → 1.38.0 (v2 : beta.6 → beta.7, non utilisé) |
| `eslint` | 10.16.0 | **10.17.0** | outillage ; tire `eslint-scope` 9.1.3, qui ne dépend plus d'`esrecurse` (retiré du verrou, avec `@types/esrecurse`) |
| `lucide-react` | 1.90.0 | **1.91.0** | interface ; trois icônes ajoutées (`BigWave`, `HouseCrackGround`, `Volcano`), aucune retirée ni redessinée |

`minimumReleaseAge` de pnpm n'a refusé aucune version (la plus récente, lucide-react 1.91.0, a
été publiée le 2026-12-12) : aucune exception ajoutée.

## SDK ACP 2.15.0 : nouveautés et décisions

Notes de version : « update to schema v1.38.0 and v2.0.0-beta.7 ». Diff des paquets 2.14.0 et
2.15.0 lu (types, schémas JSON, `MIGRATION_STABLE_UNSTABLE.md`, transports).

| Nouveauté | Stable ? | Décision | Pourquoi |
|---|---|---|---|
| `session/rewind` (demande du client) et mise à jour `session_rewound` ; capacités `session.rewind` (client) et `capabilities.rewind` (curseur) | instable | **Tolérée** | L'app n'annonce ni `session.rewind` ni `session.cursors` : un agent conforme ne lui envoie jamais `session_rewound`. Reçue quand même, elle est ignorée (rien retiré du fil, aucun avis) : scénario `acp-1-38`. L'adopter demanderait les curseurs de session et un « revenir ici » dans le fil, une fonction à part, à ouvrir quand Bob ou OpenCode le proposeront |
| `url` d'un compteur de `quota/status` | instable | **Ignorée** | L'app n'appelle pas `quota/status` (fiche 348) |
| Documentation de `session/fork` (la réponse ne porte pas l'historique copié) et de `session/options` (`sessionId` permis aussi quand l'agent sait `fork`) | instable | **Ignorée** | L'app ne se sert ni de `session/fork` ni de `session/options` |
| `-32800` nommé « Request cancelled » | stable | sans effet | documentation seulement |
| Transport HTTP du SDK : identifiant de session lu pour plus de méthodes | — | sans effet | l'app parle à l'agent par stdio |

## Plan

1. Montée des trois dépendances, verrou relu.
2. SDK : scénario `acp-1-38`, essai de l'hôte, `docs/acp.md`, `docs/mock-agent.md`.
3. Icônes de lucide-react comparées ; notes d'ESLint lues.
4. Build, avis de licence, `pnpm opencode-probe --offline`.
5. `./scripts/verify`, e2e `--changed` sous le verrou partagé, poussée de la branche, `ci.yml`.

## Journal

### 2026-12-13

- **SDK ACP 2.15.0** : typecheck vert sans changement (l'app importe le point d'entrée
  `unstable`, où `session_rewound` est désormais un `SessionUpdate` typé ; le réducteur du fil
  ignore les mises à jour qu'il ne nomme pas). Scénario `acp-1-38` et essai : ce que l'app annonce
  (ni `session.rewind` ni `session.cursors`), et une `session_rewound` non demandée en plein tour
  ne retire rien et n'ouvre aucun avis. `pnpm opencode-probe --offline` (OpenCode 2.4.5, sans
  modèle) : vert, réponses identiques. `pnpm bob-probe` : **pas lancée** dans ce lot (elle lance
  le vrai Bob et lit `~/.bob`) ; rien ne change sur le fil stable, à lancer par Jérôme s'il le
  souhaite.
- **ESLint 10.17.0** : notes lues (règles corrigées, autocorrections plus sûres, `eslint-scope`
  9.1.3) ; lint vert sans changement.
- **lucide-react 1.91.0** : 198 icônes importées par l'app, toutes présentes ; les fichiers
  d'icônes de la 1.90.0 et de la 1.91.0 ne diffèrent que par les trois ajouts.
- **Avis de licence** : régénérés (SDK et lucide-react).
- **CHANGELOG** : rien (aucune différence visible).
- **Vérifications** : `./scripts/verify` vert (10 679 essais, 8 sautés, 130 s). `pnpm build`
  puis `pnpm e2e --changed --base origin/1.6` sous le verrou partagé : **152/152** en 9 min 21 s
  (`package.json` touché : toute la suite est retenue ; captures non revues une à une, aucune
  icône redessinée). `ci.yml` sur la branche (run 49127562164, lancé à la main) : verify vert
  sous macOS, Linux et Windows, gitleaks vert. Trois processus Electron restants au relevé,
  vieux de deux jours, appartiennent au dossier `351-objectif-agent` : pas à ce lot.
- **Reste à faire** : `pnpm bob-probe` (Jérôme) ; `session/rewind` à adopter si un agent cible
  l'annonce un jour.
