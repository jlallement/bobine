# ADR-0086 — Message de commit : la rédaction par l'agent ne part qu'au clic

- **Statut** : accepté (décision de l'utilisateur, 2026-12-06, rc.3 de la 1.4)
- **Date** : 2026-12-06
- **Fiche** : [246](../features/246-message-de-commit-redige-par-l-agent.md)
- **Remplace** : en partie le point 6 d'ADR-0056 — le départ de la rédaction (« à l'ouverture
  du formulaire », d'elle-même) ; le reste du point 6 (ce que montre l'écran) tient.

## Contexte

ADR-0056 fait rédiger le message de commit par l'agent dans une session ACP neuve et jetable, avec
le modèle de la conversation et sans cache. Une rédaction coûte : environ 5 700 jetons mesurés sur
OpenCode, environ 0,02 à 0,035 bobcoin estimé sur Bob. Son point 6 la faisait partir d'elle-même :
à l'ouverture du formulaire, puis, dans le pupitre de la vue Modifications (fiche 312), 1,2 s après
la dernière case cochée, et de nouveau après chaque commit. Cocher, décocher, recocher pouvait donc
lancer plusieurs rédactions pour un seul commit, sans que l'utilisateur l'ait demandé.

## Décision

La rédaction par l'agent ne part **qu'au clic sur « ✦ Rédiger »** (ou « Rédiger à nouveau »,
« Réessayer »). Cocher ou décocher des fichiers, ouvrir le formulaire ou committer ne la lance
jamais ; le champ montre la proposition de Bobine (`proposeCommitMessage`, locale et gratuite).
Tout le reste d'ADR-0056 tient : session jetable en lecture seule, entrées bornées, délai, repli,
« Arrêter », message retouché jamais remplacé sans clic, réglage « Rédigé par l'agent » (coupé :
ni bouton ni rédaction).

## Alternatives écartées

- **Garder le départ automatique avec un délai plus long** — le coût reste, seulement plus rare ;
  l'utilisateur ne sait toujours pas qu'il paie.
- **Un nouveau réglage « rédaction automatique »** — refusé : plus de réglages pour un même geste ;
  le clic suffit et rend le coût visible.

## Conséquences

- Un commit sans clic ne coûte rien ; le message de l'agent demande un geste de plus.
- Le formulaire de la barre d'un worktree gagne « ✦ Rédiger » sous le champ (il n'avait aucun
  bouton avant la première réponse).
- Le clic sur « ✦ Rédiger » remplace un texte déjà tapé par la rédaction demandée, comme
  « Rédiger à nouveau » le faisait déjà ; si la rédaction finit en repli (« Arrêter », délai,
  refus), ce texte revient : il n'est jamais perdu. Le focus passe au champ du message.
- À surveiller : qu'aucun chemin futur (nouvel endroit du formulaire, tâche planifiée) ne relance
  une rédaction sans geste de l'utilisateur ; les essais `CommitDockSober.test.tsx`,
  `CommitDraft.test.tsx` et `GitView.test.tsx` le gardent.
