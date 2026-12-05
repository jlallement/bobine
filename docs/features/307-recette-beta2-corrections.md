# 307 — Corrections de la recette réelle de la 1.3.0-beta.2

- **Statut** : fait, en relecture — en partie remplacée par la fiche 329 (git light)
- **Dépend de** : 028 (réponses tardives des outils de l'app), 034/072/302 (terminal et ses accords), 264/306 (carte de groupe et son repli), 296 (skills Office), 215 (règles d'approbation)
- **Agents** : les deux (rien de propre à un agent : accords des outils de l'app, cartes, réglages ; le défaut T1 a été vu avec OpenCode 2.3.0)

## Pourquoi

La recette réelle de la 1.3.0-beta.2 (OpenCode 2.3.0, modèle gratuit, profil temporaire, 30
novembre 2026 ; journal du pilote `recette-1.3b2/.pilote/sessions/2026-11-30-083114/`) a trouvé
des défauts gênants ou de détail : une carte d'accord fantôme dans une fille (T1), une carte de
travaux qui ne se replie pas quand ses travaux sont fusionnés en deux fois (T4), le « Copier » des
skills Office sans coche (T5), Entrée dans « Commandes refusées » (T7, à confirmer) et le libellé
d'une commande de terminal de deux lignes (T2). T3 (Fusionner cliquable pendant un tour) est gardé
tel quel : le refus est clair.

## Critères d'acceptation

- [x] T1 : l'agent qui rappelle la même commande pendant que sa carte attend l'utilisateur n'ouvre
  pas une seconde carte ; la réponse à la carte vaut pour les deux appels ; après « Lancer »,
  plus aucune carte n'attend (ni question en barre latérale).
- [x] T4 : une carte de groupe se replie, avec « Nettoyer », quand tous ses travaux sont dans la
  base, fusionnés en une ou plusieurs fois, dans n'importe quel ordre ; le bilan les compte tous.
- [x] T5 : « Copier » de la commande des skills Office devient une coche « Copié » (ou « Copie
  impossible »), comme les autres boutons Copier.
- [x] T7 : Entrée dans le champ ajoute la commande comme « Ajouter » (déjà le cas : fixé par un
  essai de composant, rien changé).
- [x] T2 : la ligne d'outil d'une commande de plusieurs lignes montre la première et « (+N
  lignes) », comptées comme la carte les numérote.
- [x] Testé contre l'agent factice (scénario : `terminal-relance-en-attente`).

## Plan

1. T1 : contrat réel d'abord (fil de la fille dans les captures), puis essais de caractérisation
   et du défaut sur `approveCommand` (`src/main/mcp/command-approval.ts`), scénario d'agent factice
   et essai d'hôte qui rejoue la séquence, correctif.
2. T4 : `mergedIn` (`WorkGroupFold.tsx`) par travail, bilan (`SubtasksMerge*.tsx`).
3. T5 : `OfficeSkillsRow.tsx` sur `useCopyFeedback`.
4. T7 : essai de composant d'abord.
5. T2 : `src/shared/app-tools.ts` (libellé de `terminal_run`).

## Journal

- 2026-11-30 : fait.
  - **T1, contrat réel.** Le journal de l'app de la recette est au niveau « normal » : pas
    d'échanges ACP ni d'appels MCP (le profil temporaire, et son `agents.log`, n'existent plus). Ce
    n'est d'ailleurs pas un `session/request_permission` : `terminal_run` est un outil de l'app,
    sa carte est une question de l'app (élicitation) qui survit au tour (fiche 028). La séquence
    est lisible dans le fil de la fille capturé (`captures/084217-capture-fil.png`, et
    `084027-capture-fenetre.png`) : `terminal_run` « node test.js » (✓, l'outil a rendu « pas
    encore autorisé, finis ton tour » au bout de 45 s), sa carte ; puis `terminal_read` (échec),
    `terminal_list` (✓), **de nouveau** `terminal_run` « node test.js » (✓, même réponse), sa
    **seconde** carte ; puis le texte « je vous laisse approuver » et la fin du tour
    (`bobine.log` : `end_turn en 223.5 s` à 07:40:05 UTC, avant « Lancer » à 07:40:45). Deux
    appels, donc deux demandes distinctes : « Lancer » sur la seconde a réglé celle-là (message
    « J'ai autorisé … : relance terminal_run. », relance sans carte), la première restait armée ;
    son « Refuser » envoyait « Je ne veux pas lancer … » à l'agent (tour gaspillé, capture
    `084217`). Cause : `approveCommand` ouvrait une carte par appel, même quand la même commande
    attendait déjà sur une carte de la même conversation.
  - **T1, correctif.** Par ensemble d'accords (la conversation) et par clé, la carte ouverte est
    retenue jusqu'à sa réponse (ou sa fermeture par un arrêt) : un appel de la même commande
    pendant ce temps attend cette carte — « pas encore autorisé » si elle est tardive, sinon sa
    décision. Commande « carte à chaque fois » (onglet occupé, fiche 302) : un appel en double ne
    part pas (l'accord vaut une fois). Générique : terminal, serveur de dev, compilations iOS et
    Android passent par `approveCommand`. La carte qui survit au tour reste voulue (fiche 028) :
    c'est elle qui porte la décision jusqu'au message suivant.
  - **T4.** `mergedIn` exigeait que tous les travaux soient dans la dernière fusion de la carte ;
    chaque travail compte maintenant par la dernière fusion qui le touche (`lastMergeFor`), la
    dernière fusion de la carte devant être finie. Le bilan d'une carte repliée entrée en plusieurs
    fusions dit « 2 travaux fusionnés dans main en 2 fois. » (au lieu de « 1 travail fusionné … »
    de la dernière). `MergeResult` sort dans `SubtasksMergeResult.tsx` (plafond de 800 lignes).
  - **T5.** Le bouton faisait sa propre copie sans retour ; il passe par `useCopyFeedback`, dont
    `copy` rend maintenant si la copie a réussi (la ligne « Commande copiée » et l'annonce restent).
    Suite e2e `skills-office` : la coche vérifiée après « Copier ».
  - **T7.** Le champ est dans un formulaire dont le premier bouton de soumission est « Ajouter »,
    actif dès qu'un texte est tapé : Entrée soumet (soumission implicite HTML). jsdom ne la fait
    pas : l'essai vérifie cette structure puis la soumission. L'Entrée de la recette était envoyée
    par CDP (sans doute un `keyDown` sans caractère). Rien changé ; pas vérifié à la main.
  - **T2.** Libellé « Lance « git add calc.js test.js » (+1 ligne) dans le terminal » ; lignes
    comptées comme la carte (blancs autour retirés, `\r\n`, `\r`, `\n`, ligne vide comprise).
  - Essais ajoutés : `command-approval.test.ts` (5 de caractérisation, 7 du défaut et cas
    limites), `agent-host-terminal-relance.test.ts` (rejoue la séquence avec l'agent factice),
    `mock-agent.test.ts` (scénario) ; `WorkGroup.test.tsx` (5) ; `OfficeSkillsRow.test.tsx` (3),
    `useCopyFeedback.test.tsx` (1) ; `ApprovalRulesPage.test.tsx` (2) ; `app-tools.test.ts` (5).
    Rouges sur le code d'origine sauf ceux de caractérisation et T7.
  - Pas fait ici (méthode « marché ») : essais e2e locaux ; une recette réelle avec OpenCode pour
    T1.
