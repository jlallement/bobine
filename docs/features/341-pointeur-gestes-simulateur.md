# 341 — Pointeur et trace des gestes sur le téléphone du panneau Simulateur

- **Statut** : à faire (maquette à valider, aucun code)
- **Dépend de** : 044 (gestes à la souris), 084 (zoom), 336 (doigt en direct), 337/339 (moteurs) ;
  328 (états sans couleur seule)
- **Agents** : les deux. Le dessin est dans le panneau ; les gestes de l'agent viennent des outils
  de l'app `ios_tap`, `ios_swipe` et `ios_filmstrip`, qui ne dépendent d'aucun agent (ADR-0011).
- **Maquette** : [`docs/maquettes/341-pointeur-gestes.html`](../maquettes/341-pointeur-gestes.html)
  (trois variantes, clair et sombre, vues « protanopie simulée » et « luminance seule », téléphone à
  essayer à la souris)

## Pourquoi

Dans l'onglet Simulateur, on touche et on glisse à la souris sur l'écran du téléphone. Mais au
survol, on ne voit qu'une main. Rien ne montre l'endroit exact du toucher, ni le trajet d'un
balayage, ni le moment où un appui devient un appui long. Les gestes de l'agent ne se voient pas
non plus : l'écran change sans qu'on sache où il a touché. Jérôme trouve que l'outil simulateur de
Claude Code montre mieux tout cela. On s'en inspire seulement par ce qu'on en voit, sans rien
copier.

État actuel (captures de la suite e2e `simulator`, clair et sombre, `28-`, `28b-`, `28e-`) :
`.simulator-display.touchable` ne pose que `cursor: pointer`. Les gestes sont reconnus par
`useScreenGestures` (`src/renderer/src/screen-gestures.ts`), partagé avec l'onglet Android :
- en deçà de 6 px de déplacement, c'est un toucher (`TAP_SLOP_PX`) ;
- tenu 500 ms, c'est un appui long (`LONG_PRESS_MS`) ;
- au-delà, c'est un balayage ;
- avec le doigt en direct (fiche 336), le doigt se pose après 300 ms ou dès qu'on glisse
  (`LIVE_HOLD_MS`).

Aucun de ces seuils n'est visible.

## Critères d'acceptation

Survol et gestes de l'utilisateur :
- [ ] **Point de contact au survol.** Sur l'écran du téléphone, un indicateur suit la souris au
      point exact où partirait le toucher. Il est dessiné à l'échelle affichée (40 pt de l'appareil,
      bornés entre 20 et 36 px) et suit le zoom (fiche 084) et le défilement de la vue agrandie. Il
      disparaît quand la souris sort de l'écran, et n'apparaît pas si l'écran n'est pas tactile
      (`state.touch` faux).
- [ ] **État « appuyé ».** Bouton enfoncé, l'indicateur change de forme et de remplissage
      (pas seulement de couleur).
- [ ] **Traînée.** Pendant un glissé (au-delà de 6 px), on voit le point de départ, le trajet et le
      doigt. Au relâchement, la trace reste 600 ms à demi-teinte, puis s'efface. Cela vaut avec le
      doigt en direct comme sans, quand le geste n'est rejoué qu'au relâchement.
- [ ] **Appui long.** Tenu sans bouger, un indicateur se complète jusqu'au seuil réel :
      `LIVE_HOLD_MS` avec le doigt en direct, sinon `LONG_PRESS_MS`. Une fois le seuil passé, la
      forme change. Pas d'indicateur d'appui long si l'appareil ne le permet pas.
- [ ] **Molette.** Un balayage à la molette ou au trackpad laisse la même trace courte, avec son
      sens.
- [ ] **Curseur du système.** Avec les variantes A et B, il est masqué sur l'écran du téléphone et
      revient partout ailleurs, y compris sur le châssis et le bouton principal.

Gestes de l'agent :
- [ ] **Retour visuel des gestes de l'agent.** Quand l'agent appelle `ios_tap` (point, `ref` ou
      appui long), `ios_swipe`, ou les gestes d'`ios_filmstrip`, le panneau de la conversation
      montre le geste :
      - un toucher ou un appui long à son point ;
      - un balayage avec son trajet et son sens.

      Le dessin a une forme propre à l'agent (tirets) et une étiquette « Agent ». Il reste visible
      1,5 s, puis s'efface. Il est montré seulement si le geste a réussi.
- [ ] **`ios_tap` par libellé.** Le point est montré s'il est connu (centre de l'élément trouvé).
      Sinon, rien n'est dessiné : on ne devine jamais le point.
- [ ] **Événement générique.** C'est l'événement du main `simulator:gesture`, avec
      `{ conversationId, source: 'agent', kind, from, to?, holdMs? }`. Il ne contient rien de
      propre à un agent et n'est émis que pour la conversation qui a fait le geste.

Rendu et accessibilité :
- [ ] **Clair et sombre.** Le dessin est blanc cerné de noir, sans teinte, et ne dépend ni du thème
      ni de l'accent. Il est lisible sur une app claire, sombre ou colorée :
      - trait blanc : 21:1 sur noir, 3,3:1 sur gris moyen ;
      - liseré : 6,2:1 sur blanc ;
      - plein gris #8a8a8a : 3,4:1 sur blanc, 6,1:1 sur noir.

      L'étiquette « Agent » vient de l'i18n (fr et en).
- [ ] **Protanopie.** Aucune information n'est portée par la couleur. Les états se distinguent par
      la forme (creux, plein, continu, tirets, anneau qui se complète, étiquette) et par la
      luminosité. C'est vérifié en protanopie simulée (Machado, sévérité 1) et en luminance seule,
      en clair et en sombre.
- [ ] **Accessibilité.** Le calque est `aria-hidden` et ne capte aucun événement
      (`pointer-events: none`). Il ne change ni les gestes envoyés ni leurs seuils. Avec « Réduire
      les animations » (fiche 306), rien ne s'anime et les traces disparaissent sans fondu.
- [ ] **Couleurs forcées (Windows).** Sans objet : le simulateur iOS n'existe que sur macOS.
      Pour Android, voir la question ouverte 2.

Essais :
- [ ] **Unitaires.**
      - Le calcul du dessin : état → formes, échelle, bornes.
      - Les seuils, partagés avec `screen-gestures.ts` et non recopiés.
      - L'effacement, avec un faux minuteur.
      - L'événement `simulator:gesture` : émis après un geste réussi de l'agent, jamais après un
        échec, jamais vers une autre conversation.
- [ ] **E2e `simulator`** (faux simulateur, agent factice, clair et sombre), avec captures relues
      par l'expert UI :
      - survol ;
      - appui ;
      - glissé en cours ;
      - appui long ;
      - geste de l'agent, par le scénario `planche-ios` ou un nouveau scénario qui touche puis
        balaie.
- [ ] **Essai réel.** Un seul essai réel à la fin du lot (`pnpm simulator-smoke`, sous le verrou
      e2e, simulateur réutilisé).

## Plan

À écrire en détail après le choix de la variante. Plan prévu :

1. **Calque de dessin.** `src/renderer/src/components/panel/GestureOverlay.tsx`, plus une fonction
   pure dans `gesture-overlay.ts`, testée : état → éléments SVG. Le calque est un `<svg>` posé dans
   `.simulator-display`, en coordonnées de l'appareil (`viewBox` = taille de l'écran en points),
   donc juste au zoom. Le CSS va dans un fichier à part (`gesture-overlay.css`), pas dans
   `styles.css`.
2. **États de l'utilisateur.** `useScreenGestures` expose un état de dessin en plus de ses
   gestionnaires :
   - `hover` ;
   - `pressed` ;
   - `trail` ;
   - `holdProgress`.

   Il est mis à jour par `requestAnimationFrame` et ne change pas les gestes envoyés. Les seuils
   restent les constantes existantes.
3. **Gestes de l'agent.**
   - Le main émet `simulator:gesture` depuis `simulator-tools.ts` après un `manager.tap` ou un
     `manager.swipe` réussi.
   - Le contrat IPC est typé dans `IpcEventContract`, et le preload expose
     `simulator.onGesture`.
   - Pour `tapLabel`, le point est renvoyé par le moteur s'il le connaît. Sinon, rien.
4. **`SimulatorTab.tsx`.** Il est déjà marqué « à découper » (fiche 089). On y branche seulement
   le calque, en extrayant au passage le bloc du châssis si la limite de complexité l'impose.
5. **Textes.** La clé `simulator.gesture.agent` (« Agent ») va dans `fr.json` et `en.json`.
6. **Essais et captures.**
   - Unitaires, e2e `simulator` en clair et en sombre.
   - Captures avant et après relues par l'expert UI. Contrôle en protanopie simulée.
   - `CHANGELOG.md` et `CHANGELOG.en.md`.

Aucune nouvelle dépendance. Pas d'ADR : c'est un calque d'affichage, pas une décision
structurante. L'événement `simulator:gesture` suit le modèle de `simulator:state` et de
`simulator:frame`.

### Questions ouvertes pour Jérôme

1. **Variante.** Le tech lead recommande A, « Pastille », pour trois raisons :
   - c'est la métaphore du bout de doigt ;
   - le survol est creux et l'appui plein ;
   - les états changent de forme, l'agent est en tirets avec son étiquette.

   B, « Réticule », vise plus précisément, mais elle se lit comme un outil et masque un peu la
   cible. C, « Onde », garde le curseur du système et reste la plus discrète, mais elle est trop
   effacée sur une app claire chargée.
2. **Android.** L'émulateur Android utilise le même `useScreenGestures`. Proposition :
   - même dessin pour les gestes de l'utilisateur, sans travail en plus ;
   - gestes de l'agent sur Android dans une fiche à part.
3. **Gestes de l'agent toujours montrés ?** Proposition : oui, sans réglage. Ils sont brefs et
   aident à suivre ce que fait l'agent.

## Journal

- 2026-12-08 — Fiche ouverte.
  - Lecture du code : `SimulatorTab.tsx`, `screen-gestures.ts`, `simulator-tools.ts`, CSS
    `.simulator-display`.
  - Captures de l'état actuel par la suite e2e `simulator` (`--themes both`, verte, 21 s).
  - Maquette de trois variantes, vérifiée en protanopie simulée et en luminance seule.
  - Contrastes calculés (rapport WCAG).
  - Relecture par un expert UI indépendant (ci-dessous). Aucun code de production.
