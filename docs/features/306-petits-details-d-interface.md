# 306 — Petits détails d'interface

- **Statut** : en cours
- **Dépend de** : 069 (bobine), 185 (mouvements), 191 (astuces), 024/149 (attentes), 027 (raccourcis), 264 (carte de groupe)
- **Agents** : les deux (rien de propre à un agent : états et réglages déjà connus de l'app)

## Pourquoi

Jérôme : « J'aime bien les petits détails qui font la différence », et les astuces ne sont pas
assez mises en avant (4 astuces contextuelles, derrière des déclencheurs rares). L'expert UX de la
chasse 1.3 a proposé des détails sobres (`trouvailles/ux.md`, « Idée waouh » et « Avis : les
astuces ») : ce lot en prend six, petits, génériques, qui respectent « Réduire les animations ».

## Critères d'acceptation

- [ ] **Astuce du jour sur l'accueil** : une ligne calme « Astuce · texte, la touche en `<kbd>` ·
  Essayer » sous les suggestions, tirée parmi les fonctions jamais utilisées (ce que la liste des
  conversations sait déjà : tour de table, relecture, branche d'un message), sinon en rotation ;
  une nouvelle par jour ; « Essayer » fait la chose (ou ouvre la page du guide quand la fonction a
  besoin d'une conversation en cours) ; coupée par « Astuces de Bobine ». Pas de bulle, pas de
  compteur, rien pendant un tour (l'accueil n'existe que sur une conversation vide), rien juste
  après l'accueil du premier lancement (ses deux liens suffisent).
- [ ] **« Pendant votre absence »** sur l'accueil : « 2 réponses à lire · 1 vous attend », chaque
  partie est un lien vers la conversation concernée ; rien si rien n'attend. Calculé depuis les
  attentes déjà connues (fiche 024).
- [ ] **La bobine se pose** à la fin d'un tour : dernier enroulement qui ralentit (~300 ms), sans
  décaler le fil ; rien du tout avec « Réduire les animations ».
- [ ] **Maintenir ⌘** (Ctrl hors macOS) ~600 ms : pastilles de raccourci sur les boutons qui en ont
  un, retirées au relâchement, à toute autre touche, au clic, au défilement, quand la fenêtre perd
  le focus. Aucune touche avalée, aucun raccourci changé ; les boutons annoncent leur raccourci
  (`aria-keyshortcuts`), les pastilles sont décoratives (`aria-hidden`), sans focus.
- [ ] **Copier → coche** : même retour partout (≈ 1,5 s), un seul crochet commun ; petite mise à
  l'échelle de la coche, coupée avec « Réduire les animations ».
- [ ] **Fusion qui rentre** : après une fusion réussie de tous les travaux d'une carte de groupe,
  leurs lignes se replient sous « Afficher les N travaux » ; reste le bilan « ✓ … fusionnés dans
  main » et « Nettoyer » (archiver et supprimer les dossiers de travail déjà fusionnés), avec
  l'éclair des diffs (`diff-flash`) à l'instant de la fusion.
- [ ] Tests de composants pour chaque détail (apparition, disparition, animations réduites,
  clavier, accessibilité) ; tests de caractérisation d'abord.

## Plan

1. Astuce du jour : `src/renderer/src/home-tips.ts` (catalogue, tirage pur), `components/home/HomeTip.tsx`,
   clés `homeTip.*` fr/en, sujets d'aide `restart`, `annotate`, `devicePreview`, `quickEntry`
   (`help-topics.ts`), canal `quick:show` (main, preload, garde lecture seule) pour « Essayer » de
   la fenêtre rapide. Branché dans `Welcome` par une prop `extras` (App reste sous son plafond).
2. « Pendant votre absence » : `components/home/AwayLine.tsx` sur `inboxEntries` (`@shared/inbox`).
3. Bobine qui se pose : `TurnFooter` (fin de tour vue), `SpoolMark` (`motion="settle"`), CSS.
4. Pastilles ⌘ : `Tip` (`data-shortcut-keys`, `aria-keyshortcuts`), `ariaKeyShortcuts` dans
   `@shared/shortcuts`, `components/common/ShortcutBadges.tsx` monté dans `main.tsx`.
5. Copier → coche : `components/common/useCopyFeedback.ts`, `CopyButton`, `CommandBlock`,
   `CappedText`, `AboutWindow`.
6. Fusion qui rentre : `WorkGroup` (repli), `SubtasksMerge` (« Nettoyer » après fusion), CSS.

Pas de nouvelle dépendance.

## Journal

- 2026-11-29 : fiche ouverte, plan écrit.
