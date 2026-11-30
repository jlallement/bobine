# 310 — Fondu du haut piloté par la page affichée

- **Statut** : fait, en relecture
- **Dépend de** : 049 (fondus du fil), 050 (fondu plus discret), 144 (Mon activité dans la fenêtre), 178 (Tâches planifiées), 270 (rien sous le fondu)
- **Agents** : les deux (mise en page seule)

## Pourquoi

Retour de l'utilisateur sur la 1.3.0-rc.1, thème sombre : sous la barre de titre de **Mon
activité**, une bande sombre couvre le haut de la rangée d'outils (Semaine / Mois / Année, période,
« Tous les agents », « Exporter… »), page au repos. Précision : l'impression que la page
« commence trop haut » quand on y passe depuis une discussion.

## Cause (mesurée)

Le fondu sous la barre (`.main-header::after`, fiche 049) est une animation liée au défilement par
une ligne de temps nommée `--thread` (`timeline-scope` sur `.main`), fournie par la seule zone du
fil (`.main > .scroll`). Mon activité et Tâches planifiées remplacent le fil dans `.main` sous la
même barre, avec leur propre zone (`.activity-scroll`) qui ne fournissait aucune ligne de temps.
Sans ligne de temps, Chromium **garde l'état laissé par le fil** : fil défilé en bas, fondu plein.
Mesuré dans une instance pilotée (profil temporaire, agent factice), discussion défilée puis Mon
activité par la barre latérale : opacité du fondu 1, animation sans ligne de temps (`timeline:
null`), page au repos (`scrollTop` 0 pour la zone, ses ancêtres, `html`, `body`, `#root`), rangée
d'outils à 56 px sous une barre finie à 52 px et un fondu fini à 80 px. Même chose pour Tâches
planifiées. ⇧⌘U appelle la même action que la barre latérale (`activity.show`). Rien ne défile :
la « page qui commence trop haut » est la rangée assombrie par le fondu resté plein.

**Pas une régression récente** : présent depuis que Mon activité est dans la fenêtre principale,
sous la barre du fil (`7a121197`, 2026-10-24, archive privée ; l'historique public commence à
`2fc3d444`). La fiche 270 ne le couvrait pas : elle traitait la racine qui défile (`overflow:
clip`) et les défilements vers un élément (`scroll-padding`), et mesurait les positions, jamais
l'opacité du fondu au repos ; ses essais ouvraient Mon activité sans regarder le fondu.

## Correction (même mécanisme que la 270, règle générale)

- Toute zone qui défile d'une page sous la barre porte `.page-scroll` (le fil, Mon activité, Tâches
  planifiées) ; `.main > .page-scroll` fournit la ligne de temps `--thread` et la marge
  `scroll-padding-top` du fondu (fiche 270, jusqu'ici réservée au fil). Le fondu n'apparaît que
  lorsque le contenu de la page affichée passe sous la barre.
- Page sans zone qui défile (accueil) : `.main:not(:has(> .page-scroll)) > .main-header::after
  { animation: none }`, pas de fondu.
- `scroll-padding-bottom` reste propre au fil (fondu du bas).

## Critères d'acceptation

- [x] Discussion défilée puis Mon activité ou Tâches planifiées : fondu à 0 au repos, rangée
  d'outils non assombrie ; il apparaît quand la page défile.
- [x] Accueil après une discussion défilée : pas de fondu.
- [x] Le fil garde son comportement (fondu selon son défilement).
- [x] Clair et sombre (captures `captures-revue/activite-{avant,apres}-{activite,taches}-{repos,defilee}-{light,dark}.png`).

## Journal

- 2026-11-30 — Fait. Mesures après correctif : Mon activité au repos, opacité 0 (ligne de temps
  `ScrollTimeline`, 0 %) ; défilée de 120 px, opacité 1 ; Tâches planifiées au repos, 0 ; accueil
  après une discussion défilée, pas d'animation, opacité 0. Essais unitaires :
  `top-fade-css.test.ts` (4 : ligne de temps et marge sur `.page-scroll`, pas de fondu sans zone,
  une seule déclaration de la ligne de temps, fondu lié à elle), `ActivityPage.test.tsx` et
  `ScheduledPage.test.tsx` (leur zone porte `page-scroll`). E2e `degrade-haut` étendue (non lancée,
  méthode « marché ») : discussion longue défilée en bas (fondu affiché), puis Mon activité, puis
  de nouveau la discussion et Tâches planifiées : page au repos, fondu à 0, aucun contrôle sous un
  fondu affiché.
- 2026-11-30 — Les deux cas mesurés sur le code d'origine (`origin/1.3`, instance pilotée, agent
  factice `fil-long`), comme l'a précisé l'utilisateur (« pas au lancement, après un passage dans
  une conversation ») : **à froid**, Mon activité et Tâches planifiées ouvertes avant toute
  discussion, fondu à 0 (animation jamais jouée) ; **discussion longue défilée puis la page**,
  fondu à 1 sur les deux pages, sans aucun `scrollTop` (zone, ancêtres, `html`, `body`, `#root` à
  0), sans `min-height` ni classe restée : seul l'état du fondu est hérité. Tâches planifiées :
  l'intro (« À l'heure dite, Bobine ouvre… ») commence dans la bande du fondu ; elle n'est plus
  assombrie au repos. L'e2e `degrade-haut` couvre les deux : ouverture à froid (verte avant et
  après), puis discussion défilée → page (rouge avant le correctif d'après ces mesures, verte
  après).
- 2026-11-30 — Suite complète du lot (rc.2), `degrade-haut` rouge : la ligne de temps par page ne
  suffisait pas. Mesuré image par image dans l'e2e (fenêtre visible) : Tâches planifiées ne défile
  pas, sa ligne de temps est inactive (`currentTime` nul) et Chromium garde la valeur laissée par
  le fil (opacité 1, indéfiniment) ; Mon activité gardait l'ancien état une image avant de passer à
  0. Les mesures du pilote (fenêtre cachée) l'avaient masqué. Correction : `useTopFade` pose
  `data-page-fades="on"` sur le volet seulement quand la zone de la page affichée existe et peut
  défiler (`ResizeObserver` sur la zone et son contenu, `MutationObserver` sur les pages du
  volet) ; sinon `animation: none` pour le fondu du haut et celui du bas du fil (même ligne de
  temps : une conversation courte après une longue avait le même défaut). Changement de page :
  animation retirée puis recréée (style relu entre les deux), elle repart de zéro. Mesuré après :
  0 à toutes les images, à froid comme après la discussion. Essais `useTopFade.test.tsx` (5),
  `top-fade-css.test.ts` mis à jour.
