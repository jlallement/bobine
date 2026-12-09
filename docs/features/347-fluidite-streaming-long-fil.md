# 347 — Fluidité du streaming sur un long fil

- **Statut** : fait (relecture du tech lead)
- **Dépend de** : 193 (longs fils, budgets de fluidité), 345 (`perf` mesurée en temps réel et en
  temps processeur, jouée seule)
- **Agents** : les deux (rendu du fil, rien de propre à un agent)

## Pourquoi

La fiche 345 a relevé une régression avant la rc.1 de la 1.5 : pendant le streaming d'une réponse
au bout du fil de 5 000 éléments de la suite `perf`, une dizaine de tâches de 220 à 330 ms, contre
1 à 3 tâches de 82 à 144 ms à la fiche 193. Le seuil de 400 ms n'avait plus que 20 à 40 % de marge.

## Critères d'acceptation

- [x] Causes confirmées par une trace de Chromium et un profil du renderer (agent factice,
  scénario `code-sans-langage` de `perf`).
- [x] Corrigé à la cause, sans changer ce qu'on voit : fil collé en bas, flèche « Aller en bas »,
  sommaire, heures identiques (fr et en).
- [x] `perf` jouée seule, au calme, sous le verrou : durées revenues près de la fiche 193, chiffres
  avant et après ci-dessous.
- [x] Aucun seuil relevé, aucune nouvelle tentative, aucune pause ajoutée.
- [x] Un essai unitaire par correctif, rouge sans lui.

## Constat (trace)

La suite laisse le fil **entièrement rendu** avant le streaming (l'étape « recherche dans le fil »
rend tout le fil : 71 000 à 76 000 éléments). Sur le fil fenêtré (ouvert par la fin, seul), le
streaming n'avait déjà aucune tâche longue, avant comme après cette fiche (script hors dépôt).

Dans les tâches longues, ce n'était pas le script qui dominait mais le **recalcul de style de tout
le document** (`UpdateLayoutTree` de 90 à 140 ms, 71 000 à 76 000 éléments). Le suivi des
invalidations de Chromium (`devtools.timeline.invalidationTracking`) en a donné les causes :

| Cause | Quand | Effet |
|---|---|---|
| `applyAppearance` rappelé à chaque mise à jour des réglages (modèle retenu, envois…) : la classe `appearance-switching` posée sur `html` (fiche 311) | deux fois par tour | `html.appearance-switching *` : tout le document restylé, ≈ 140 ms chaque fois |
| `--thread-dock-height` (hauteur de la saisie, chasse 1.3) posée sur le volet, **héritée** | à chaque changement de hauteur de la saisie (début du tour : repère des travaux, bouton d'arrêt) | tout le fil restylé, ≈ 185 ms |
| `.work-changes > * + *::before` (fiche 264) : sélecteur de frères au sujet universel | à chaque insertion d'élément, n'importe où | Chromium ne peut pas filtrer l'élément inséré : tout ce qui suit est invalidé, ≈ 130 ms au début du tour |

Côté script (profil échantillonné à 200 µs) :

| Fonction | Cumul sur le streaming | Cause |
|---|---|---|
| `MessageTime` / `messageTime` / `fullTime` | 146 ms | `toLocale…String` crée un formateur à chaque appel ; 1 250 heures refaites au début et à la fin du tour (les messages refont leur rendu : `busy`) |
| `update` du sommaire (`ConversationOutline`) | 186 ms, dont `querySelectorAll` 137 à 199 ms | à chaque défilement (chaque morceau, le fil suit le bas), parcours de tout le document et `getBoundingClientRect` de chaque message |
| `holdFloor` / `contentHeight` (`useThreadScroll`) | 200 à 290 ms | lit la mise en page **une fois par rendu** : c'est la mise en page de l'image avancée, pas une seconde (une seule `Layout` et un seul `UpdateLayoutTree` par tâche dans toutes les traces) ; son coût était celui des recalculs ci-dessus |
| `propagateParentContextChanges` (React) | 160 à 290 ms | voir « Reste » |

## Correctifs

- **Apparence** (`appearance.ts`) : rien n'est reposé si ce qui la compose ne change pas (clé :
  allure, polices, tailles, largeur du fil, ligatures, mode présentation). Un vrai changement
  passe comme avant, transitions retenues comprises.
- **Hauteur de la saisie** (`styles.css`) : `@property --thread-dock-height` non héritée (valeur
  initiale 0px), héritée explicitement par la zone qui défile et sa colonne, ses deux seuls
  lecteurs ; rien en dessous n'est recalculé. Les variables du volet ne sont réécrites que si elles
  changent (`setIfChanged`, aussi pour la gouttière de la barre de défilement).
- **Séparateur des travaux** (`work-card.css`) : `> :not(:first-child)::before`, même sens. Un
  essai refuse désormais tout sélecteur de frères au sujet universel dans le CSS du renderer
  (`css-invalidation.test.ts`).
- **Heures** : `MessageTime` mémoïsé (abonné à la langue), formateurs `Intl.DateTimeFormat`
  réutilisés par langue et options (`dateFormat`, comme `numberFormat`). Textes identiques à
  `toLocale…String`, vérifiés en français et en anglais.
- **Sommaire** : relevé au plus une fois par image (`requestAnimationFrame` ; les évènements de
  défilement passent avant les rappels d'image, le message lu est relevé dans l'image même) ; tout
  en bas du fil, le dernier message est cherché depuis la fin, sans parcourir tout le fil (même
  résultat qu'avant, fiche 277).

Aucune nouvelle dépendance.

## Mesures

Suite `perf` jouée seule (`pnpm e2e perf`), sous `avec-verrou-e2e.sh "347"`, Mac arm64 au calme
(charge 3 à 5, cœurs occupés à 15 à 40 %). Tâches de plus de 50 ms du fil de la page pendant le
streaming, en temps processeur, de la plus longue à la plus courte :

| Étape | Passages | Tâches longues | Max |
|---|---|---|---|
| Fiche 193 (référence) | — | 1 à 3 | 82 à 144 ms |
| Avant (`origin/1.5`, 279fe507) | 2 | 10 | 232, 247 ms |
| + apparence, variables écrites si elles changent, heures | 2 | 6 à 7 | 220, 389 ms |
| + `--thread-dock-height` non héritée | 2 | 5 | 233, 241 ms |
| + sélecteur des travaux | 3 | 4 à 5 | 143, 187, 242 ms |
| **Après (tout)** | 3 | **4 à 5** | **146, 147, 160 ms** (réel : 146 à 165 ms) |

Avant : `[232,216,177,172,171,166,164,157,148,103]`, `[247,245,233,172,166,163,161,153,126,110]`.
Après : `[160,152,106,81]`, `[147,147,145,84,53]`, `[146,141,108,79]`.

Le premier passage profilé, profileur actif, n'est pas compté.

## Reste (proposé en suite, non fait)

- **Rendu React d'un fil entièrement rendu** : à chaque morceau, `Transcript` revisite ses 5 000
  entrées mémoïsées. Chacune s'arrête (`sameItemProps`), mais React remonte alors de chacune
  jusqu'à la racine pour la propagation paresseuse des contextes (`propagateParentContextChanges`,
  ≈ 6 ms par rendu, 240 à 290 ms sur le streaming). Seul un découpage du fil en pages mémoïsées
  (seule la dernière refait son rendu) l'éviterait : un vrai remaniement de `Transcript`, trop
  risqué avant la rc.1.
- **Début et fin du tour** : `busy` change pour les 1 250 messages (bouton « Modifier » retiré puis
  remis) ; ces deux rendus, avec la coloration du bloc de code à la fin (`highlightAuto`, ≈ 60 ms),
  font les tâches restantes de 140 à 160 ms.

## Budget

Proposé, **non appliqué** (décision du tech lead) : `streamTaskMs` de 400 à **300 ms**. Le pire
mesuré après est 165 ms en temps réel ; le temps processeur s'étire aussi sous forte charge (fiche
345), d'où une marge de 1,8 fois. Plus serré (250 ms) attraperait mieux une rechute, au risque de
rougir sous charge : à mesurer sous charge avant.

## Écarts à la demande

- **« Calcul de défilement limité à une fois par image »** : fait pour le sommaire. Pas pour
  `useThreadScroll` : il tourne une fois par rendu, et les morceaux arrivent moins souvent que les
  images (40 en 2,5 s). La trace ne montre ni mise en page ni recalcul de style en double ; le
  reporter à l'image suivante n'aurait fait que déplacer le même travail.

## Journal

### 2026-12-09

- Profil et trace de `perf` (instrumentation temporaire de `perf.mjs`, non commitée ; scripts
  d'analyse hors dépôt). Causes ci-dessus ; les deux pistes de la 345 (`useThreadScroll`, heures)
  n'étaient qu'une partie, l'essentiel étant trois invalidations de style de tout le document.
- Essais : `appearance.test.ts` (réglage sans rapport : rien de reposé ; présentation), `time.test.ts`
  (mêmes textes, fr et en), `thread-dock-css.test.ts` (propriété non héritée, deux lecteurs),
  `useThreadDockInset.test.tsx` (`setIfChanged`), `css-invalidation.test.ts`,
  `ConversationOutline.test.tsx` (une fois par image ; dernier message depuis la fin). Rouges sans
  leur correctif, vérifié en remettant l'ancien fichier pour l'apparence et le sélecteur ; les
  autres portent sur ce qui n'existait pas avant (`@property`, `setIfChanged`, relevé par image).
  L'essai des heures est une équivalence (mêmes textes qu'avant), vert des deux côtés par nature.
- `./scripts/verify` vert.
- E2e sous le verrou (`pnpm build && pnpm e2e --changed --base origin/1.5` : `styles.css` touchée,
  donc toutes les suites, clair et sombre, 5 jobs ; charge de 31 à 41 par d'autres sessions) :
  254/260 ; `perf` et `git` vertes, clair et sombre. Échecs rejoués seuls (un job, machine plus
  calme) : `reprise-lancement` (sommaire en 5 216 ms pour 5 000 sous charge), `certificats` et
  `demarrer-appareil-onglets` vertes ; `demarrer-appareil` reste rouge (« largeur par défaut : le
  niveau de zoom reste affiché »), **aussi rouge sur `origin/1.5` sans cette fiche** (worktree
  témoin, même commande) : défaut d'avant, hors de cette fiche, signalé au tech lead.
