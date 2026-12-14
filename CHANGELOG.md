# Nouveautés

Ce qui change pour l’utilisateur, version par version. Affiché dans Réglages › Nouveautés.

## 1.6.0-beta.2 — 14 décembre 2026

- **Composants à jour** : protocole ACP (SDK 2.15), bibliothèques de l’interface (icônes,
  traductions) et outils de fabrication ; rien ne change à l’écran.

## 1.6.0-beta.1 — 11 décembre 2026

- **L’objectif de l’agent sous le titre** : quand vous donnez un objectif à OpenCode (`/goal …`), il y travaille seul, tour après tour, sans rien en dire dans le fil. Un bandeau sous le titre de la conversation montre maintenant l’objectif en cours, ou en pause avec la raison, et les tours joués ; « Détails » le déplie en entier. Une fois l’objectif atteint, le bandeau disparaît et une ligne « Objectif atteint » reste dans le fil, avec l’avis de l’agent.
- **Les agents finissent proprement** : en fermant une conversation ou en quittant Bobine, l’agent
  a le temps de clore sa session et de lancer ses hooks de fin (comme `SessionEnd` de Bob 2.1.0)
  avant d’être arrêté ; un agent qui ne répond plus est toujours arrêté au bout de quelques
  secondes.
- **Essai gratuit terminé, dit clairement** : quand l’essai gratuit d’un agent est terminé (Bob
  2.1.0 refuse alors chaque message), Bobine dit qu’un abonnement est nécessaire et que le message
  n’a pas été traité, au lieu d’une erreur brute avec un « Réessayer » qui n’y changeait rien.
- **Questions de Bob dans son formulaire** : Bob 2.1.0 pose ses questions de suivi dans son
  propre formulaire, que Bobine affiche dans la conversation ; l’outil de question de Bobine ne
  lui est plus donné, pour une seule façon de demander.
- **Les hooks de Bob en clair** : Réglages › Agents › IBM Bob montre, en lecture seule, les hooks
  que Bob lance de lui-même — imposés par votre organisation, de vos réglages ou du dossier
  ouvert — avec leur événement, leur commande, leur filtre et leur délai, et dit quand un fichier
  est mal formé.

### Corrections

- **Simulateur iOS, saisie de deux conversations à la fois** : quand deux conversations tapaient du texte en même temps sur le même simulateur, l’une pouvait coller le texte de l’autre, ou voir sa saisie refusée. Les collages passent désormais l’un après l’autre.

## 1.5.0 — 10 décembre 2026

Version finale de la 1.5 : le contenu de la 1.5.0-rc.1, sans changement.

Depuis la 1.4.0, la 1.5 réunit ce qu’ont apporté ses préversions. L’essentiel :

- **Un simulateur iOS bien plus rapide, avec son propre moteur** : un toucher répond deux fois
  plus vite, les captures viennent de l’image déjà à l’écran, le glissé suit la souris en direct,
  et l’agent lit l’écran environ quatre fois plus vite. Le moteur natif de Bobine fait tout et AXe
  n’est plus livré ; il demande Xcode 27, et sans lui le panneau Simulateur dit quoi faire.
- **Vidéo, rotation et iPhone Duo** : enregistrer l’écran du simulateur en MP4 (⏺, jusqu’à
  5 minutes, rangé dans Vidéos › Bobine), tourner l’appareil d’un quart de tour, choisir la
  posture d’un iPhone Duo ; l’agent peut en faire autant (`ios_record`, `ios_rotate`,
  `ios_posture`).
- **Des gestes visibles** : sur le téléphone du panneau, un anneau montre où tombera le toucher,
  et l’appui, le glissé et l’appui long se voient aussi ; les gestes de l’agent s’affichent en
  tirets, avec l’étiquette « Agent ». Les états se distinguent par la forme, pas par la couleur ;
  même dessin sur l’émulateur Android.
- **Une saisie qui suit le clavier du simulateur** (AZERTY, QWERTZ…), et plus de collage vide en
  silence quand le presse-papiers du simulateur ne prend pas le texte.
- **Plus fluide pendant les longues réponses**, et Réglages › Diagnostic lisible sans les couleurs.
- **Plus fiable** : longues sorties d’outils bornées avant d’arriver à l’agent, arrêt des
  processus plus sûr, modèle imposé vérifié pour chaque participant d’un tour de table, textes
  plus clairs, et DOMPurify 3.5.1 pour les diagrammes Mermaid.

## 1.5.0-rc.1 — 9 décembre 2026

### Amélioré

- **Plus fluide pendant les longues réponses** : sur une très longue conversation, l’affichage d’une réponse qui s’écrit saccade moins (les pauses les plus longues passent d’environ 240 à 150 ms).

- **Un seul moteur pour le simulateur iOS** : le moteur natif fait désormais tout (touchers, lecture de l’écran, clavier, vidéo, rotation, iPhone Duo) ; AXe n’est plus livré avec Bobine, et le réglage « Moteur du simulateur iOS » disparaît (un choix déjà fait est simplement oublié). Il demande Xcode 27 : sans lui, ou si le moteur ne répond pas, le panneau Simulateur dit pourquoi et quoi faire (installer Xcode 27, réinstaller ou relancer Bobine), et l’agent le sait aussi ; les captures, le lancement de l’app et les compilations marchent toujours. Réglages › Diagnostic a une ligne « Moteur du simulateur » à la place de celle d’AXe.

### Corrections

- **Saisie dans le simulateur iOS avec Xcode 27** : quand le presse-papiers du simulateur ne prend pas le texte (cas vu avec Xcode 27), Bobine ne colle plus du vide ou un ancien texte en silence ; rien n’est collé et l’agent sait qu’il peut recommencer touche par touche.
- **Niveau de zoom du simulateur** : il est de retour dans la barre à la largeur par défaut du panneau (il disparaissait depuis peu) ; seul le direct, qui remplit la barre, le masque encore.
- **Fin d’enregistrement du simulateur** : l’avis de fin d’une vidéo reste affiché quand le simulateur est arrêté.
- **Réglages › Diagnostic lisible sans les couleurs** : chaque vérification a désormais sa forme (coche si tout va bien, triangle à regarder, croix en erreur, cercle pointillé si facultatif), et « à regarder » ou « en erreur » est écrit à côté de son nom. Avant, seule la couleur (vert, ambre, rouge) distinguait les niveaux, ce qui ne suffisait pas à tout le monde.
- **Tour de table, modèle imposé** : quand l’ordinateur était très occupé, un participant dont l’agent avait gardé un autre modèle que celui demandé pouvait passer pour avoir le bon modèle. Bobine lit désormais la réponse de l’agent avant de conclure, et refuse ce participant en le disant.

## 1.5.0-beta.7 — 9 décembre 2026

### Nouveau

- **Rotation du simulateur iOS et iPhone Duo** : avec le moteur natif, deux boutons de la pastille du panneau Simulateur tournent l’appareil d’un quart de tour, à gauche ou à droite ; le téléphone du panneau se couche avec l’image, et les touchers restent sous le doigt. Si l’app au premier plan ne tourne pas, le téléphone reste debout et un bandeau le dit. Sur un iPhone Duo, l’écran allumé s’affiche enfin (il restait noir), et trois boutons sous la pastille choisissent la posture (Fermé, Entrouvert, Ouvert), avec l’écran allumé écrit en toutes lettres. L’agent peut faire de même (`ios_rotate`, `ios_posture`). Pendant un enregistrement vidéo, ou avec AXe, ces boutons sont grisés et disent pourquoi.
- **Vidéo du simulateur iOS** : avec le moteur natif, le bouton ⏺ de la barre du panneau Simulateur enregistre l’écran du simulateur en vidéo (MP4), jusqu’à 5 minutes. Pendant l’enregistrement, la barre affiche « REC » et la durée écoulée, avec un bouton ■ pour arrêter. À la fin, Bobine propose d’ouvrir la vidéo ou de la montrer dans le Finder. Les vidéos vont dans le dossier Vidéos (Movies), sous « Bobine ». L’agent peut aussi filmer (`ios_record` : il démarre, puis s’arrête et reçoit le chemin du fichier ; « Agent » s’affiche alors à côté de « REC »). Si le simulateur s’arrête en route, la vidéo est gardée jusqu’à l’interruption. Avec AXe, le bouton est grisé, et une infobulle dit qu’il faut le moteur natif.

## 1.5.0-beta.5 — 8 décembre 2026

### Amélioré

- **Lecture de l’écran du simulateur iOS par le moteur natif** : quand l’agent lit l’écran du simulateur (`ios_describe`) ou touche un élément par son nom, le moteur natif le fait lui-même, en général environ quatre fois plus vite qu’avec AXe, avec les mêmes éléments. Si l’écran change pendant la lecture, l’agent en est prévenu et relit. Toucher par nom ne devine plus : un nom porté par plusieurs éléments visibles, ou seulement par un élément hors de l’écran, est refusé en le disant. Sur un simulateur tout juste créé, la lecture attend la mise en route de son accessibilité (une trentaine de secondes) : l’agent en est prévenu et relit ; si elle ne démarre pas, AXe lit l’écran à la place, s’il est installé. L’onglet Simulateur ne dit plus « lecture de l’écran : AXe ».
- **Gestes visibles sur le téléphone du panneau Simulateur** : au survol de l’écran, un anneau montre l’endroit exact du toucher ; l’appui, le trajet d’un glissé (et de la molette) et l’appui long (un anneau qui se complète) se voient aussi. Les gestes de l’agent apparaissent un instant à leur place, en tirets, avec l’étiquette « Agent ». Le dessin est blanc cerné de gris très sombre, lisible sur une app claire, sombre ou colorée, et ses états se distinguent par la forme, pas par la couleur. Même dessin sur l’émulateur Android pour vos gestes.

## 1.5.0-beta.3 — 8 décembre 2026

### Amélioré

- **Moteur natif du simulateur iOS par défaut** : avec Xcode 27, le simulateur passe tout seul au moteur natif, bien plus réactif ; sans Xcode 27, AXe continue de servir, sans message. Le réglage « Moteur du simulateur iOS » propose « Automatique », nouveau choix par défaut, qui dit le moteur employé (« Automatique (natif) ») ; « AXe » et « Natif » restent au choix, et un choix déjà fait est gardé. Si le moteur natif ne démarre pas, AXe prend le relais une fois, sans interrompre le travail, et le réglage le dit. Le moteur natif n’est plus marqué « bêta ».

### Corrections

- **Saisie touche par touche dans le simulateur iOS** : quand l’agent tape touche par touche (`ios_type` avec `keystrokes`), le texte suit la disposition du clavier du simulateur (AZERTY, QWERTZ, britannique…, accents et touches mortes compris) au lieu d’arriver transformé (« q » pour « a », symboles pour les chiffres) ; un caractère que cette disposition ne sait pas taper est refusé par son nom, et une disposition que Bobine ne sait pas lire de façon sûre (par exemple avec plusieurs claviers de dispositions différentes) est refusée plutôt que devinée : l’agent colle le texte à la place.

## 1.5.0-beta.2 — 8 décembre 2026

### Amélioré

- **Simulateur iOS plus rapide** : un toucher répond en deux fois moins de temps, et la capture d’écran de l’agent est prise dans l’image déjà affichée (≈ 0,08 s au lieu de 0,5 s ; jamais une image d’avant le dernier geste). Dans le panneau, glisser suit la souris en direct au lieu d’être rejoué au relâchement, et un appui maintenu devient un appui long. Nouveau réglage « Moteur du simulateur iOS » (Réglages › Général › Mac) : AXe, le moteur actuel, en attendant un moteur natif en bêta.
- **Moteur natif du simulateur iOS (bêta)** : avec Xcode 27, le réglage « Moteur du simulateur iOS » propose « Natif (bêta) » : les touchers et les images de l’écran passent directement par le simulateur, sans AXe ; AXe reste seulement pour lire l’écran pour l’agent, ce que dit l’onglet Simulateur (« Natif (bêta) · lecture de l’écran : AXe »). Sans Xcode 27, le choix est grisé avec sa raison. Changer de moteur prend effet tout de suite, sans relancer Bobine.

## 1.5.0-beta.1 — 7 décembre 2026

### Corrections

- **Textes plus justes** : un fichier modifié dont on ne connaît pas le nombre de lignes ne dit plus « sans compte de lignes » (« 1 fichier » suffit ; à côté d’autres, « · 1 non compté ») ; « de » s’élide devant tout nom qui commence par une voyelle (« Modification d’E-mail au torréfacteur.md ») ; un travail confié à un rôle, relecture comprise, porte le seul sujet de la demande (le rôle est dit par son icône et sa sous-ligne ; plus de « Relecture : … ») ; l’onglet du navigateur intégré garde son nom quand il tient, en français comme en anglais ; l’invite de la saisie, quand une carte attend, tient sur une ligne ; le lecteur d’écran n’annonce plus « +0 −0 » pour un fichier dont on ne compte pas les lignes.
- **Sécurité** : les diagrammes Mermaid s’appuient sur DOMPurify 3.5.1, qui corrige deux failles de nettoyage du HTML.
- **Sorties d’outils bornées** : une sortie très longue d’un outil de Bobine (terminal,
  navigateur…) n’est plus envoyée entière à l’agent ; il en reçoit le début et la fin, avec une
  ligne « sortie coupée, N lignes de plus » qui lui dit comment en demander moins. Une capture
  d’écran renvoyée aussi par l’agent n’est plus gardée ni affichée deux fois.
- **Arrêt des processus plus sûr** : quand un agent ou un outil s’arrêtait normalement dans les 3 s suivant la demande d’arrêt, Bobine envoyait quand même, à la fin de ces 3 s, un arrêt forcé à son ancien numéro de processus, qu’un autre programme avait pu reprendre. Cet arrêt forcé ne vise plus que le groupe de processus lancé par Bobine ; de même, Bobine ne vise plus le groupe d’un agent sorti depuis longtemps.

## 1.4.0 — 6 décembre 2026

Version finale de la 1.4 : le contenu de la 1.4.0-rc.3, avec une seule retouche : quand vous dépliez un travail délégué, l’avis « pas encore transmise » ne s’affiche plus deux fois.

Depuis la 1.3.0, la 1.4 réunit ce qu’ont apporté ses préversions. L’essentiel :

- **Vue Modifications refaite** : fichiers groupés par état ou par dossier, rien de coché
  d’office, un clic sur la ligne ouvre son diff, le clavier marche dès l’ouverture ; les gros
  diffs se lisent à la largeur du panneau, et « Ce tour » montre ce que le dernier tour a modifié.
- **Git plus simple** : Bobine montre les modifications, committe et crée le worktree d’un travail
  délégué ; pour fusionner, « Demander à l’agent de fusionner ». Le reste (pousser, fusionner,
  ouvrir une PR…) passe par l’agent, le terminal ou l’éditeur, et Bobine ne supprime ni ne force
  jamais rien sur un dépôt distant.
- **Message de commit** : Bobine propose le sujet (Conventional Commits, gitmoji au choix dans
  Réglages › Général) ; « ✦ Rédiger » le demande à l’agent, seulement quand vous cliquez.
- **Démarrer un simulateur iOS ou un émulateur Android depuis le panneau**, sans passer par
  l’agent ; l’onglet dit quoi faire s’il manque quelque chose.
- **Ajouts et suppressions lisibles par tous** : vert et rouge plus contrastés, distincts aussi
  pour les daltoniens, et chaque ligne d’un diff porte son + ou son −.
- **Reprendre où vous en étiez** : au lancement, la dernière conversation se rouvre là où vous la
  lisiez.
- **Plus fiable** : modèle absent ou quota épuisé expliqués avec un choix, réponses en retard qui ne
  dépassent plus le plafond de coût, fil regroupé et plus fluide dans une longue conversation, et
  les corrections de la recette.
- **Sécurité** : une commande refusée ne passe plus cachée dans une enveloppe (`sudo`, `sh -c`…),
  et Electron 45.6.1 (correctifs de Chromium et V8).

## 1.4.0-rc.3 — 6 décembre 2026

### Corrections

- **Message de commit rédigé seulement à votre demande** : cocher des fichiers dans Modifications
  ne lance plus l’agent ; le champ montre la proposition de Bobine, et « ✦ Rédiger » demande le
  message à l’agent. Chaque rédaction est une session à part, qui coûte : elle ne part plus
  seule, parfois plusieurs fois pour un seul commit.
- **Faire relire juste après un commit** : « Faire relire… » relit les commits faits depuis le
  début de la conversation (ou depuis la dernière relecture), modifications non commitées
  comprises, et dit avant le clic ce qu’il relira. Si ces commits mêlent ceux d’autres personnes
  (un `git pull`), seules les modifications non commitées sont relues, et le dialogue le dit. S’il
  n’y a vraiment rien à relire, le bouton reste grisé, au lieu d’une erreur après coup.
- **Fichiers et ⌘P sans les worktrees** : le dossier `.worktrees` des tâches filles, des copies du
  projet, n’apparaît plus dans l’onglet Fichiers ni dans la recherche de fichiers.
- **Fichier de lancement dans `.bobine`** : pour lancer l’app du projet, l’agent écrit désormais
  `.bobine/launch.json` (et plus `.bob/launch.json`, le dossier d’IBM Bob) ; vos fichiers
  `.bob/launch.json` et `.claude/launch.json` restent lus, sans être déplacés.
- **Relecture sans redite** : l’avis du Code reviewer n’apparaît plus deux fois sur sa carte.
- **Planche contact d’une animation discrète** : un jeu ou une page à fond sombre où seuls de
  petits éléments bougent donne enfin plusieurs images à l’agent, au lieu d’une seule.
- **Cartes en fin de message visibles** : quand un message de l’agent se termine par une carte
  (souvenir à retenir, question), le fil descend jusqu’à elle, même si votre pointeur est resté
  dans le fil ; il ne bouge toujours pas si vous avez remonté.
- **Modifications › Travaux** : les participants d’un tour de table ne sont plus comptés ni
  listés ; ils n’ont ni worktree ni modification (« Travaux 2 », plus « Travaux 4 »).
- **Mon activité** : le panneau de la dernière conversation ne reste plus ouvert à côté de la page,
  comme pour Tâches planifiées ; il revient en rouvrant la conversation. Sur ces deux pages, un
  panneau agrandi ne bloque plus la page.
- **Navigateur intégré** : l’adresse d’une app de votre Mac (`localhost`…) s’affiche sans
  « http:// », pour que l’hôte et le port restent lisibles dans un panneau étroit ; l’adresse
  entière reste au survol et en saisie.
- **Discussion › Documents** : l’aperçu d’un document Markdown (`.md`) est mis en forme, comme
  dans le fil, au lieu d’être affiché en texte brut.
- **Accueil** : chaque agent trouvé a sa ligne sous son nom ; OpenCode dit que ses messages vont au
  fournisseur du modèle choisi.
- **Accueil et barre latérale** : tant qu’aucun dossier n’est choisi, le pied de la barre dit
  « Dossier à choisir » au lieu d’« Action requise ».
- **Onglet Fichiers** : plus de point sur les fichiers modifiés par la conversation ; la vue
  Modifications le dit déjà.

## 1.4.0-rc.2 — 6 décembre 2026

### Corrections

- **Sécurité** : Electron 45.6.1 (correctifs de Chromium et V8) et librairies à jour.

## 1.4.0-rc.1 — 6 décembre 2026

### Nouveautés

- **Démarrer un simulateur iOS ou un émulateur Android depuis le panneau** : quand aucun appareil
  ne tourne, l’onglet iOS ou Android propose la liste de vos appareils et « Démarrer », sans passer
  par l’agent. Le démarrage s’affiche avec son temps écoulé et « Arrêter » ; l’écran arrive tout
  seul quand l’appareil est prêt, et il reste démarré quand vous fermez Bobine. S’il n’a pas
  démarré, l’onglet dit pourquoi (avec « Détails ») et propose « Réessayer » ; s’il tarde, « Attendre
  encore ». S’il manque Xcode, le SDK Android ou un appareil virtuel, l’onglet dit quoi faire.
  Un appareil lancé depuis Xcode ou Android Studio est montré pendant son démarrage, et Bobine ne
  l’arrête jamais. En marche, cliquez sur le nom de l’appareil : choisissez un autre appareil
  démarré, démarrez-en un autre ou arrêtez-le. L’agent est prévenu si vous changez d’appareil ou
  l’arrêtez. Revenir sur l’onglet pendant un démarrage le montre toujours en cours ; un appareil
  démarré mais pas encore prêt affiche une roue d’attente, puis « L’écran ne répond pas encore ».

### Amélioré

- **Git plus simple** : Bobine montre les modifications, committe, et crée le worktree d’une tâche
  fille. Pour le reste, elle laisse faire l’agent, le terminal ou l’éditeur. Partent : Fusionner
  le worktree et Fusionner les travaux (remplacés par « Demander à l’agent de fusionner »),
  Abandonner la fusion, Garder la version de…, Continuer, Défaire le dernier commit, Pousser,
  Publier la branche, Mettre de côté, Committer d’abord, Ouvrir une PR ou une MR, le suivi des PR
  et de la CI, la recommandation de la mère, Nettoyer un worktree. « Demander à l’agent de
  fusionner » ne vise que les travaux qui ont des commits : si l’un d’eux est bloqué (modifications
  non commitées, agent qui répond encore…), rien ne part et il est nommé avec la raison ; ceux qui
  n’ont rien à fusionner sont laissés de côté. Supprimer une conversation avec son worktree passe
  par git seul : un worktree modifié ou verrouillé reste, et une branche que git dit non fusionnée
  est gardée avec ses commits. Les worktrees sans conversation restent listés dans Réglages ›
  Données, avec « Ouvrir le terminal ». Bobine ne supprime ni ne force jamais rien sur un dépôt
  distant.
- **Vue Git plus sobre** : les fichiers sont groupés (En conflit, Modifiés, Renommés, Nouveaux,
  Supprimés), chaque groupe a sa case, « Tout cocher » est en tête, et « Ranger » les classe par
  état ou par dossier. Chaque fichier a l’icône de son type et une petite barre de taille du
  changement ; un clic sur la ligne ouvre son diff, dans un seul cadre avec elle. Un fichier
  renommé montre son ancien nom. Un fichier en conflit n’a pas de case et ne se coche jamais,
  quel que soit le geste ; il s’ouvre dans l’éditeur. Le clavier marche dès l’ouverture : ↑↓ pour
  parcourir, Espace pour cocher, → pour ouvrir le diff. Un fichier apparu pendant votre relecture
  porte un petit point, « nouveau » au survol, et n’est jamais coché d’office. La liste s’efface en
  fondu au-dessus du pupitre au lieu d’y couper une ligne.
- **Message de commit** : le champ a toujours l’air d’un champ, même sans agent connecté ou sans
  fichier coché. « ✦ Rédiger » demande le message à l’agent, qui l’écrit dans le champ sous vos
  yeux, avec « Arrêter » ; sans agent, le bouton grisé dit pourquoi. « Committer » ne donne plus de
  nombre, les cases suffisent, et le jeton « type: » quitte le pupitre : le format se règle dans
  Réglages › Général.
- **Ajouts et suppressions plus lisibles, dans toute l’app** : un vert et un rouge plus contrastés,
  distincts aussi pour les daltoniens. Une suppression est en contour, un ajout plein ; dans un
  diff, chaque ligne porte son + ou son −, et une ligne trop longue coupée en deux est marquée d’un
  « ↪ ».

### Corrections

- Dans un worktree, « N modifications non commitées du dossier d’origine » suit ce dossier tel qu’il
  est.
- **Message de commit** : la proposition de Bobine ou de l’agent arrive sélectionnée ; ce que vous
  tapez la remplace au lieu de s’y coller, et ⌘Z la rend.
- **Pendant une fusion en cours**, « Committer » refuse avec un message clair (finir la fusion avec
  l’agent ou dans le terminal) au lieu de l’erreur de git.
- Un fichier en conflit après une fusion n’est plus marqué « nouveau », ni dit « sans
  modification ».
- Pendant une réponse, les pastilles du mode, du modèle et de l’agent disent pourquoi elles sont
  grisées.
- **Navigateur intégré sous Linux** : après le choix d’un appareil de même proportion dans la barre « Appareil », la page n’est plus dessinée réduite avec une bande blanche à droite et en bas.

## 1.4.0-beta.1 — 2 décembre 2026

### Nouveautés

- **Vue Git refaite** : rien n’est coché d’office, les fichiers sont rangés par état ou par
  dossier ; un fichier apparu pendant votre relecture n’est jamais coché, et « secret ? » vous
  prévient. Un fichier en conflit bloque le commit, des marqueurs de conflit demandent « Committer
  quand même ». En bas, le pupitre propose le message et « Committer ».
- **Message de commit** (Réglages › Général) : Conventional Commits (activé) et gitmoji
  (désactivé). Bobine propose le sujet, en anglais, d’après les fichiers cochés ; le message de
  l’agent le remplace tant que vous n’y avez pas touché.
- **« Pousser » et « Publier sur <distant> »** depuis Modifications : le cas simple d’un clic, sans
  jamais forcer ni récupérer quoi que ce soit ; un refus est montré tel que git l’écrit, avec
  « Ouvrir dans » votre éditeur.
- **« Toute la conversation | Ce tour »** dans Modifications › Conversation : ce que le dernier
  tour a modifié, et « Annuler » qui remet le fichier dans son état d’avant ce tour.
- **Reprendre où vous en étiez** : au lancement, la dernière conversation se rouvre là où vous la
  lisiez, avec le panneau de droite tel que vous l’aviez laissé.

### Amélioré

- **Gros diffs** : lisibles à la largeur du panneau ; la ligne du fichier reste en haut, lignes
  retirées et ajoutées alternent, et ce qui change dans la ligne est barré d’un côté, souligné de
  l’autre.
- **Fil regroupé** : les commandes commentées d’une petite phrase tiennent sur une ligne,
  « 22 commandes · Je regarde le module 22. » ; les échecs, la réponse, les questions et les
  autorisations restent dans le fil.
- **Fin d’une réponse plus fluide** : la zone de saisie ne fige plus l’app dans une longue
  conversation.
- **Accessibilité** : « Augmenter le contraste » suivi dans tous les thèmes, anneau de focus plus
  net ; le lecteur d’écran annonce la fin d’une réponse et les erreurs.

### Corrections

- **Git sans perte** : « Nettoyer » ne supprime plus la branche distante, et Bobine ne supprime ni
  ne force jamais rien sur un dépôt distant. Supprimer ou nettoyer un worktree annonce ce qui
  serait perdu, puis le revérifie au moment de supprimer.
- **Worktrees et travaux délégués** : HEAD détachée, branche renommée par l’agent, « Repartir »
  dans un worktree : chaque cas est dit, et rien n’est fusionné sans vous. « Mettre de côté » ne
  range que ce qui gêne la fusion ; si vos modifications ne peuvent pas revenir sans conflit, elles
  restent dans git stash, et la carte donne la commande qui les reprend.
- **Modèles** : aucun message ne part vers un modèle absent de la liste de l’agent (« Modèle à
  choisir »). Avec OpenCode, un modèle indisponible ou un quota épuisé propose « Choisir un autre
  modèle » ; sur la carte du quota, choisir ne renvoie rien à votre place, « Réessayer » le fait.
- **Réponses de l’agent** : une réponse donnée en retard ne part plus au-delà du plafond de coût
  ni après une limite d’étapes ; un agent qui ne répond pas à la fermeture est arrêté ; une erreur
  de l’agent est expliquée, avec « Réessayer ».

### Sécurité

- **Règles « refusé partout »** (IBM Bob) : une commande refusée ne passe plus cachée dans une
  enveloppe (`sudo`, `env`, `sh -c`, `find -exec`…) quand Bobine la lance avec ses outils ; ce
  qu’elle ne sait pas lire est demandé à chaque fois. C’est un garde-fou, pas une barrière. Elles ne
  valent pas pour OpenCode, qui suit son propre réglage `permission`. Nouveau réglage « Toujours
  demander avant que Bobine lance une commande » (Réglages › Confidentialité, désactivé par défaut).
- **Poussées et Electron** : « Ouvrir une PR », « Pousser » et « Publier » n’envoient que la
  branche, sans étiquettes ni options de poussée du dépôt ; un réglage qui détournerait la poussée
  est refusé et nommé. Electron 45.5.0 : correctifs de sécurité de Chromium.

## 1.3.0 — 1er décembre 2026

Version finale de la 1.3 : le contenu de la 1.3.0-rc.3, sans changement.

Depuis la 1.2.0, la 1.3 réunit ce qu’ont apporté ses préversions. L’essentiel :

- **Navigateur : taille d’écran et thème** : voir la page comme sur un téléphone, une tablette ou
  un portable, à une taille libre, tournée, en clair ou en sombre.
- **Figma en un clic, avec OpenCode** : Réglages › Serveurs MCP › OpenCode › « Connecter Figma ».
- **Skills Office dans une Discussion** (macOS) : l’agent lit et produit des Word, Excel,
  PowerPoint et PDF propres.
- **Un accueil qui vous attend** : l’astuce du jour, ce qui attend dans vos autres conversations
  pendant votre absence, et les raccourcis visibles en maintenant ⌘ (Ctrl sous Linux et Windows).
- **Fichiers, fusions et commandes plus sûrs** : la remise des fichiers n’écrit plus hors du
  dossier de la conversation, aucun commit n’est perdu en nettoyant sans votre accord, les
  conflits binaires ou de suppression ne sont plus tranchés en silence, et une commande refusée ne
  passe plus en se cachant.
- **Moins de coûts à l’écran**, et des lecteurs d’écran mieux servis.
- **Des détails visuels plus soignés** : la zone de saisie flotte au-dessus du fil, les fenêtres
  et les cartes s’animent en douceur, sauf si vous avez demandé de réduire les animations.

## 1.3.0-rc.3 — 1er décembre 2026

### Amélioré

- Des détails visuels plus soignés : Mon activité et Tâches planifiées respirent sous la barre de titre, Aurore n’a plus de bande sous la barre, les Réglages et les fenêtres s’ouvrent en douceur, la zone de saisie prend la couleur d’accent au focus, le message envoyé se pose, les coches du plan se tracent, les pages vides se ressemblent toutes, les diffs des réponses vont d’un bord à l’autre, listes déroulantes et sélecteurs sont habillés comme le reste, la carte de travaux n’a plus qu’un bouton plein (« Tout lancer »), le changement de thème se fait en fondu et les suggestions de l’accueil se rangent en 2 × 2 quand la place manque. Tout mouvement est coupé par « Réduire les animations » de macOS.

### Corrections

- Les formulaires des fenêtres (tâche planifiée, travail confié, relecture, rôle, questions de l’agent) ont des champs et des listes de la même hauteur que leurs boutons, avec le chevron de l’app.
- Dans une fenêtre étroite, le nom de l’agent en bas de la barre latérale reste sur une ligne ; le nom complet s’affiche au survol.
- Pendant qu’une réponse s’écrit, un gras ou un code pas encore fermé n’affiche plus ses astérisques ou ses accents graves.
- En Aurore nuit, les infobulles ne sont plus un aplat presque blanc.
- Le passage du clair au sombre (et l’inverse) se fait d’un seul geste : plus d’éclair sombre sur les listes ni de texte presque blanc dans les sélecteurs.
- En colonne étroite, le pied de la carte du plan ne coupe plus son texte au milieu des mots : ses boutons passent sur leur propre ligne.
- Quand une carte attend votre réponse, le texte d’invite de la zone de saisie n’est plus coupé à mi-hauteur : la zone grandit.
- La ligne du dossier et le rappel du mode Plan, sous la zone de saisie, commencent sur son texte.

## 1.3.0-rc.2 — 30 novembre 2026

### Corrections

- La barre de défilement de la conversation descend jusqu’en bas de la fenêtre : la zone de saisie flotte au-dessus du fil, qui défile dessous. La fin de la conversation (dernière réponse, plan, autorisation, question) reste toujours entièrement visible au-dessus de la saisie, même sur plusieurs lignes.
- En densité compacte, les actions qui apparaissent au survol d’une réponse (copier, heure) ne chevauchent plus le résumé des outils qui la suit (« 4 lectures et 4 commandes »).
- Mon activité et Tâches planifiées ne s’ouvrent plus avec une bande sombre sur leur rangée d’outils quand on y arrive depuis une discussion défilée : le dégradé sous la barre de titre n’apparaît que lorsque la page elle-même défile.

## 1.3.0-rc.1 — 30 novembre 2026

Version candidate de la 1.3.0 : le contenu de la 1.3.0-beta.3, sans changement.

## 1.3.0-beta.3 — 30 novembre 2026

### Corrections

- **Carte d’accord en double** : quand l’agent redemande la même commande pendant que sa carte
  attend votre réponse, il attend cette carte au lieu d’en ouvrir une seconde. Il n’en reste plus
  une encore active après votre réponse, ni de question en attente dans la barre latérale.
- **Carte de travaux fusionnés en plusieurs fois** : elle se replie aussi sur son bilan, avec
  « Nettoyer », quand ses travaux ont été fusionnés l’un après l’autre ; le bilan les compte tous.
- **« Copier » des skills Office** : le bouton devient une coche, comme les autres.
- **Commande de plusieurs lignes** : dans le fil, la ligne de l’outil montre la première ligne et
  combien d’autres suivent, au lieu de les coller bout à bout.

## 1.3.0-beta.2 — 30 novembre 2026

### Nouveau

- **Skills Office dans une Discussion** (macOS) : Réglages › Conversations › Discussion propose
  « Skills Office », les skills publiés par Anthropic sous licence Apache 2.0 pour que l’agent
  lise et produise des Word, Excel, PowerPoint et PDF propres. Activés, ils sont posés dans le
  dossier de chaque discussion. Bobine vérifie leurs outils sans rien installer : s’il en manque,
  elle montre la commande à coller dans Terminal, avec « Copier ». Dans le fil, la carte dit quel
  skill l’agent a ouvert (« skill · xlsx »), et un document Office joint à une discussion le
  propose une fois. Les schémas de validation des formats Office (Ecma) sont livrés avec eux :
  l’agent peut vérifier les documents qu’il produit.
- **Astuce du jour** : l’écran d’accueil propose chaque jour une astuce sur une fonction que vous
  n’avez pas encore essayée (tour de table, faire relire, repartir d’un message, fenêtre rapide,
  aide, annoter une page, taille d’écran du navigateur), avec un lien pour l’essayer. Le réglage
  « Astuces de Bobine » la coupe.
- **Pendant votre absence** : l’accueil dit ce qui attend dans vos autres conversations (« 2
  réponses à lire · 1 conversation vous attend ») ; un clic ouvre la conversation.
- **Raccourcis à portée de main** : maintenez ⌘ (Ctrl sous Linux et Windows) pour voir les
  raccourcis des boutons qui en ont un ; ils s’effacent dès que vous relâchez.
- **Petites finitions** : la bobine se pose à la fin de chaque réponse ; « Copier » devient une
  coche partout ; une fois tous ses travaux fusionnés, une carte de travaux se replie sur son
  bilan, avec « Nettoyer » pour archiver ceux qui n’ont plus rien à garder. Rien ne bouge si vous
  avez demandé de réduire les animations.

### Corrections

- **Remise des fichiers en état** : remettre des fichiers en état (en modifiant un message pour
  repartir de là, ou par « Annuler cette modification ») n’écrit plus jamais hors du dossier de la
  conversation, même par un lien symbolique ou physique ; un tel fichier n’est pas touché, et le
  fil le dit. Un tube nommé à la place d’un fichier ne bloque plus « Repartir de ce message » ni
  l’annulation.
- **Repartir d’un message dans une Discussion** : la case « Remettre … dans leur état d’alors »
  remet les documents de la nouvelle discussion ; ceux de la discussion d’origine ne bougent plus
  (ils étaient remis en arrière, et les documents créés depuis, effacés).
- **Fusion pendant que l’agent travaille** : fusionner des sous-tâches (même avec « Mettre de
  côté ») ou reprendre une fusion depuis l’onglet Git n’est plus possible tant qu’un agent répond
  dans le dossier du projet : ses fichiers en cours d’écriture ne sont plus rangés de côté sous
  ses pieds. Réessayez à la fin de son tour.
- **Aucun commit perdu en nettoyant** : « Nettoyer » un worktree, supprimer une conversation en
  worktree ou quitter une conversation jamais commencée ne supprime plus une branche dont des
  commits ne sont gardés nulle part ailleurs sans l’avoir dit (« 3 commits seraient perdus ») et
  sans votre accord ; un travail qui a lancé ses propres travaux n’emporte plus leurs worktrees.
- **Conflits de fusion** : un conflit sur un fichier au nom accentué (`café.txt`) se conclut
  normalement ; un conflit sur un fichier binaire, ou supprimé d’un côté, n’est plus tranché en
  silence pour la version du travail : l’onglet Git propose de garder l’une ou l’autre version.
  « Conflit résolu » ne dit plus « par l’agent » quand vous l’avez résolu vous-même, et la consigne
  envoyée à l’agent s’affiche repliée sous une ligne de Bobine, plus comme votre message.
- **Fusions et nettoyage plus sûrs** : « Nettoyer » est grisé pendant que l’agent travaille ; une
  branche de base renommée ou supprimée est dite au lieu d’annoncer le travail « fusionné » ; deux
  fusions lancées en même temps ne s’écrasent plus ; « Mettre de côté » ne touche plus à vos
  anciens stash quand git n’a rien mis de côté.
- **Commandes refusées** : une commande que vous avez refusée partout dans les règles de l’agent
  ne passe plus par les outils de Bobine en la cachant derrière `&`, un retour à la ligne, des
  accolades, des parenthèses, `$( … )` ou un commentaire contenant une apostrophe.
- **Commandes de plusieurs lignes** : l’agent peut lancer dans le terminal une commande de
  plusieurs lignes ; la carte d’accord les montre toutes, numérotées, au lieu d’une seule ligne
  trompeuse. Les caractères de contrôle invisibles sont refusés, sauf Ctrl+D seul sur sa ligne
  (fin de saisie, quitter un interpréteur), montré « Ctrl+D » sur la carte.
- **Vos onglets de terminal** : quand l’agent veut taper dans un onglet que vous avez ouvert, la
  carte d’accord le nomme et dit quel programme y tourne (ssh, vim…) ; dans ce cas elle est
  demandée à chaque fois. L’agent demande aussi avant d’arrêter (Ctrl+C) un de vos onglets.
- **Commande `bobine`** : `bobine projet` ouvre bien `./projet` même si vous exportez `CDPATH`, et
  un dossier dont le nom commence par « - » s’ouvre normalement (réinstallez la commande depuis
  Réglages › Général).
- **Plafond de coût et file d’attente** : un message mis en attente pendant le tour qui franchit le
  plafond ne part plus sans votre accord : il reste en attente, et part quand vous relevez ou
  retirez le plafond (« Continuer », plafond de la conversation changé) ou avec « Envoyer
  maintenant », avant un message retenu plus récent.
- **Sous-agent en arrière-plan** : un sous-agent qui finit sans réponse lisible (dernière commande
  en échec…) n’est plus dit « en cours » pour toujours : au bout d’un moment sans rien de neuf, sa
  carte le dit fini sans rapport lisible, et son travail reste consultable. Si l’agent s’arrête
  brusquement, ses sous-agents ne sont plus suivis.
- **Coupure réseau puis réouverture** : après des nouvelles tentatives d’envoi pendant une panne
  réseau, rouvrir la conversation n’ajoute plus au fil des copies du message présentées comme une
  « suite de la conversation ailleurs ».
- **Questions et autorisations après « Relancer »** : une question ou une autorisation en attente
  se ferme quand l’agent est relancé, archivé ou mis en veille, au lieu de garder des boutons qui
  ne répondent plus ; elle ne peut plus répondre par erreur à une question du nouvel agent.
- **« Arrêter » au moment d’une autorisation** : arrêter la réponse juste quand l’agent demande une
  autorisation ne laisse plus de carte en attente ni l’agent arrêté de force au bout de quelques
  secondes.
- **File d’attente** : un message écrit pendant la préparation d’un message refusé (fichier
  introuvable…) part aussitôt au lieu de rester en attente ; ajouter un dossier ou relancer
  l’agent pendant que la file part ne perd plus ses messages ; après « Arrêter », une panne réseau
  ne relance plus l’envoi.
- **Cartes qui attendent votre réponse** : un plan à valider, une question de l’agent ou des
  travaux proposés ne prennent plus le focus de la zone de saisie quand ils apparaissent : ce que
  vous tapiez ne répond plus à leur place. Pour y aller au clavier, Maj+Tab depuis la zone de
  saisie, même après la fin de la réponse (avant le changement de mode) ; le plan n’a plus de
  choix présélectionné.
- **Ce qu’attend l’agent** : le pied de la barre latérale dit « Attend votre accord » ou « Attend
  votre réponse » (comme le fil) au lieu de « Répond… », et « Nouvelle tentative… » quand le
  réseau fait défaut ; pendant une question, la zone de saisie invite à répondre dans la carte.
- **Saisie en japonais, chinois, coréen ou en dictée** : Échap pour annuler une composition
  n’arrête plus la réponse de l’agent et n’efface plus le texte en cours (saisie, titres,
  remarques, aparté…).
- **« Remettre » un fichier** : dans l’onglet Modifications, le fichier remis est marqué
  « remis », sort du total et ne montre plus l’ancien changement.
- **Figma** : quand OpenCode dit « Connected » sans que l’état puisse être relu, la ligne dit
  « État de la connexion inconnu » au lieu de « La connexion n’a pas abouti » ; le Diagnostic ne reste plus
  bloqué sur « test… » pour un serveur connecté par l’agent.
- **Réinitialiser Bobine** : la confirmation ne promet plus que « rien n’est perdu » : elle dit
  que les clés d’API enregistrées dans Bobine seront à recoller.
- **Moins de coûts à l’écran** : le coût n’apparaît plus sous chaque réponse, sur les cartes de
  travaux, sur chaque exécution planifiée, dans l’essai de l’accueil ni dans les menus ; il reste
  dans le détail de la zone de saisie, dans Mon activité et dans les plafonds.
- **Lecteurs d’écran** : les boutons « Envoyer » et « Afficher le panneau » ont un nom, la barre
  latérale masquée ne prend plus le focus, le chrono de l’agent n’est plus lu chaque seconde, et
  les erreurs après une action (commit, fusion, clé d’API…) sont annoncées.
- **Mon activité en colonne étroite** : avec la barre latérale et le panneau ouverts, une semaine à
  cheval sur deux mois ou deux années (« 30 nov. – 6 déc. 2026 ») passe sur deux lignes au lieu de
  déborder et de couper la flèche de la période suivante ; un jour choisi dans la grille fait de même.
- **Sommaire juste après une réponse** : un clic dans le sommaire dans la seconde qui suit la fin
  d’une réponse amène bien au message ; le fil restait parfois en bas.

## 1.3.0-beta.1 — 28 novembre 2026

### Nouveau

- **Navigateur : taille d’écran et thème** : le bouton « Appareil » de la barre d’adresse ouvre
  une barre pour voir la page comme sur un téléphone, une tablette ou un portable (iPhone 14,
  iPad mini, Portable…), à une taille libre, tournée, et en thème clair ou sombre. Le réglage vaut
  pour tous les onglets de la conversation ; refermer la barre rend la largeur du panneau. Quand
  l’agent essaie une autre taille pendant son tour, la barre le montre, « Reprendre la main » vous
  la rend, et votre réglage revient de lui-même à la fin de son tour.
- **Figma en un clic, avec OpenCode** : Réglages › Serveurs MCP › OpenCode propose « Connecter
  Figma ». Le serveur officiel de Figma est ajouté pour tous les dossiers, et la page de connexion
  de Figma s’ouvre dans votre navigateur : vous autorisez l’accès, Bobine montre où en est la
  connexion (en cours, connecté, expirée, erreur) et permet de se déconnecter. Une fois connecté,
  les outils de Figma sont disponibles dans les nouvelles conversations. Le jeton reste chez
  OpenCode. Figma n’accepte pas IBM Bob : son onglet dit pourquoi.
- **Le nom des outils appelés par OpenCode** : dans le fil, une carte « execute » d’OpenCode finie
  porte le nom des outils qu’elle a appelés (« figma · whoami », « Cherche parmi les outils de
  figma ») ; le titre d’OpenCode reste au survol.

### Corrections

- **Navigateur : page réduite mal dessinée** : sous une taille d’écran imposée par l’agent, la
  page pouvait rester dessinée trop petite dans son cadre (deux tailles de même proportion à la
  suite, navigation vers un autre site, rechargement après un plantage), et un clic tombait à
  côté. Elle remplit maintenant son cadre.
- **Navigateur : page plantée pendant une alerte** : une page qui plantait pendant qu’une boîte
  (`alert`, `confirm`…) était ouverte ne répondait plus aux outils de l’agent jusqu’à la fermeture
  de la conversation ; elle reprend après rechargement.

## 1.2.0 — 28 novembre 2026

Depuis la 1.0, la 1.2 réunit ce qu’ont apporté les versions candidates de la 1.1 et les
préversions de la 1.2. L’essentiel :

- **Onglet Fichiers** : l’arbre du dossier de la conversation dans le panneau de droite, chaque
  fichier ouvert en lecture seule ; une remarque sur une ligne part à l’agent.
- **Tour de table** (`/roundtable`) : la même question part à deux à cinq modèles, sans qu’aucun
  voie les autres, puis la conversation rend une synthèse. La carte du tour dit sur une seule ligne
  ce qu’il a consommé, avec un total qui se recoupe avec Mon activité.
- **Autres dossiers** : dans l’onglet Session, un chemin tapé ou collé, ou un dossier glissé ; un
  chemin refusé dit pourquoi.
- **Conflit résolu par un travail** : la résolution reste dans sa branche et la fusion s’arrête ;
  rien n’entre dans la branche principale sans votre clic.
- **Travaux et fusions** : nettoyer un travail qui a des fichiers non commités dit ce qui serait
  perdu, et « Committer puis fusionner » est refusé tant qu’un agent écrit encore dans le dossier
  principal.

### Amélioré

- **La zone de saisie s’aligne sur la conversation** : ce que vous tapez commence là où commence
  la réponse de l’agent et s’arrête au bord de vos messages ; le cadre déborde un peu de chaque
  côté. Le texte tapé a la taille de vos messages envoyés et suit le réglage « Taille des réponses »
  (Réglages › Apparence) et le mode présentation.

## 1.2.0-rc.2 — 27 novembre 2026

### Nouveau

- **Autres dossiers : un chemin tapé ou un dossier glissé** : dans l’onglet Session, la ligne
  « Autres dossiers » accepte un chemin saisi au clavier (ou collé, `~/…` et `file://…` compris)
  et un dossier glissé sur le champ, en plus de la fenêtre du système. Un chemin refusé dit
  pourquoi (introuvable, fichier, trop large comme le dossier personnel entier, déjà dans le
  dossier de travail…). Un lien est suivi : l’agent reçoit l’accès au dossier réel, celui que
  montre la liste.

### Corrections

- **Conflit résolu par un travail : rien n’entre dans la branche principale sans vous.** Quand la
  fusion depuis une carte bute sur un conflit et que le travail le résout, la résolution reste dans
  sa branche et la fusion s’arrête : la carte dit « conflit résolu · à relire », avec « Voir la
  résolution » et « Faire relire ». Même chose pour « Laisser l’agent résoudre » dans la vue Git
  d’un worktree. La fusion ne part que sur votre clic, avec les vérifications habituelles. Pour un
  travail, cet état survit à la fermeture de l’app.
- **Tour de table, « Consommé »** : une seule ligne, et un total qui se recoupe avec Mon activité :
  synthèse, décision, et tout ce qu’ont consommé les conversations des participants. « Demander à …
  de l’appliquer » compte avec la conversation. Le détail est dans Mon activité.
- **Astuce « Planifier… »** : elle dit « Même message, trois jours différents », ce qu’elle
  compte vraiment, plus « Troisième fois ce message ».
- **Aide** : le guide décrit l’accueil du premier lancement, l’avis de nouvelle version, l’onglet
  Fichiers, `/roundtable` dans la liste des commandes, et les retouches des tâches et des autres
  dossiers de la 1.2.

## 1.2.0-rc.1 — 26 novembre 2026

### Nouveau

- **Construire Bobine avec Electron 45.2.3** : sur un Mac qui ne peut pas obtenir la version
  d’Electron du projet (45.4.1), `pnpm electron-local` accepte aussi l’archive officielle
  d’Electron 45.2.3 (empreinte vérifiée), puis `pnpm package --dir` construit l’app sans rien
  modifier dans les sources. Une app construite ainsi n’a pas les correctifs de sécurité
  d’Electron 45.4.1 : c’est dit à l’installation et à la construction. Le `.dmg` publié reste
  sur Electron 45.4.1.

## 1.2.0-beta.3 — 26 novembre 2026

### Corrections

- **Repartir de ce message** : si l’un des fichiers à remettre dans leur état d’alors a été commité
  depuis ce message, la case n’est plus cochée d’office et le dialogue dit combien de fichiers
  commités seraient touchés (les remettre déferait ces commits). Vous pouvez toujours la cocher.
- **Mon activité** : un échange renvoyé avec un autre modèle après un refus (« Choisir un autre
  modèle ») est compté sous le modèle qui a répondu, plus sous le modèle refusé.
- **Tâches filles lancées ensemble** : deux worktrees créés dans la même minute ne peuvent plus
  tomber sur le même nom ; la création ne finit plus en erreur « branch already exists ».
- **« Committer puis fusionner »** pendant qu’un agent écrit encore dans le dossier principal (ou
  qu’un travail répond encore) : refusé avant tout commit, la raison dite ; plus de commit fait à
  moitié suivi d’une fusion refusée.
- **Tâche fille fusionnée puis nettoyée depuis son onglet Git** : la carte de la conversation mère
  dit « fusionné », plus « À revoir ».
- **Boutons grisés** : « Fusionner » (carte des travaux, onglet Git, carte d’un travail) et
  « Ajouter un dossier… » disent pourquoi ils attendent, au survol comme au clavier.
- **« Ajouter un dossier… »** ouvre la fenêtre de choix à côté du dossier de la conversation, plus
  sur Téléchargements.

## 1.2.0-beta.2 — 26 novembre 2026

### Corrections

- **Nettoyer une tâche fille** qui a des fichiers non commités : la question le dit (« 1 fichier non
  commité serait perdu ») et « Garder » est le bouton par défaut.
- **Faire relire…** : le modèle proposé est celui de la conversation relue, qui vient de répondre ;
  plus un autre modèle annoncé par l’agent mais pas ouvert à votre compte. Un autre modèle se
  choisit toujours dans le dialogue.
- **Annoter la page** : les bulles des remarques posées restent fermées ; celle d’une épingle
  s’ouvre à son survol, ou quand l’épingle a le focus du clavier. Elles ne cachent plus la page, et
  un clic pour une nouvelle remarque ne rouvre plus une remarque déjà posée (dont le texte pouvait
  être remplacé sans qu’on le voie).
- **Tour de table** : le coût de « Demander de l’appliquer » (et de tout message qui suit) n’est
  plus ajouté au total du tour ; un coût nul de modèles gratuits s’affiche « gratuit », plus
  « coût inconnu » ; un avis sans réponse courte lisible montre son début sur sa ligne ; si
  l’agent de la conversation lance une commande pendant la synthèse ou la décision, la carte le
  dit.
- **Tour de table** : avec un agent qui dit son coût après coup, le coût de l’échange précédent
  n’est plus compté dans une étape du tour, et celui de l’étape est lu à sa fin, plus au message
  suivant ; au pire, le total est un peu bas, jamais gonflé.
- **Tour de table** : après « Faire réagir les participants », la carte du tour garde sa ligne
  « Consommé en tout » (jetons, et « coût inconnu » quand l’agent ne dit pas de coût), repliée
  comme dépliée.
- **Fusion d’une tâche fille** : le commit de fusion dit « Merge branch '<branche de la tâche>'
  into <branche de travail> » et suit l’historique de la branche de travail, comme une fusion faite
  à la main (avant : « Merge branch 'master' into bobine/… », dans le mauvais sens).
- **OpenCode avec un compte ChatGPT** : un modèle que le compte ne permet pas (« … is not supported
  when using Codex with a ChatGPT account ») montre la carte « Le modèle … n’a pas répondu » avec
  « Choisir un autre modèle », plus l’erreur brute.
- **Nettoyer ou archiver une tâche fille** ouverte ramène à sa conversation d’origine, au lieu
  d’ouvrir une conversation vide.
- **Modèles récents** : un modèle n’y entre plus au seul choix ou s’il a été refusé, seulement après
  avoir répondu (menu des participants du tour de table, « Continuer avec un autre agent »).
- **Premier lancement avec `bobine <dossier>`** : l’étape « Où travailler ? » de l’accueil propose
  d’abord ce dossier, sous « Le dossier demandé » (« Utiliser ce dossier »).

## 1.2.0-beta.1 — 25 novembre 2026

### Nouveau

- **Tour de table** (`/roundtable`, ou le bouton de la barre de saisie) : la même question part à
  deux à cinq modèles, sans qu’aucun voie les autres, puis la conversation compare les avis et rend
  une synthèse qui tranche. Les participants se cochent dans un menu (le dernier choix est
  retenu), en lecture seule ; le modèle de la conversation, qui fait la synthèse, n’en fait pas
  partie. Une ligne dit avant l’envoi le minimum de jetons consommés (« au moins 4 fois les jetons
  d’une question simple »). Une carte suit chaque avis, avec la lettre de chacun ; la synthèse se
  fait elle aussi en lecture seule, et la carte le dit si l’agent écrit quand même ; elle montre
  le vrai nom derrière « Participant A, B… » ; « Demander de l’appliquer » et, une fois, « Faire
  réagir les participants ». Voir l’aide : Tour de table.

## 1.1.0-rc.2 — 24 novembre 2026

### Corrections

- Après un clic sur un lien vers un fichier disparu, « Fichier introuvable » ne s’affiche plus
  deux fois (la bulle et une infobulle par-dessus) quand la souris reste sur place.

## 1.1.0-rc.1 — 23 novembre 2026

### Nouveau

- **Onglet Fichiers**, à la demande dans le panneau de droite (menu « + », **⌘P** qui met le
  curseur dans le filtre, **⇧⌘Y** pour l’arborescence) : l’arbre du dossier de la conversation et
  de ses autres dossiers, fichiers cachés et ignorés compris (atténués), un point sur ceux que la
  conversation a modifiés ; un filtre par nom ou chemin (`chemin:42` va à la ligne). Un fichier
  s’ouvre **en lecture seule**, coloré et numéroté : Markdown rendu ou source, images ; ⌘F y
  cherche, ⌃G va à une ligne. Une **remarque sur une ligne** ou une plage part à l’agent avec les remarques
  de diff. Menu de chaque fichier : ouvrir dans l’éditeur ou l’app par défaut, Finder, mentionner
  dans la zone de saisie (ou glisser la ligne sur la saisie), copier le chemin, voir le diff. Agrandi
  (⇧⌘J), le fichier et l’arbre côte à côte. Un lien `fichier:ligne` dans une réponse ouvre l’onglet
  à la ligne (⌘-clic : l’éditeur) ; « Parcourir les fichiers » sur un travail délégué.
- Simulateur iOS : AXe, livré avec l’app, passe en 2.0.4 ; touchers et lecture de l’écran
  plus rapides (selon AXe, un toucher ≈ 0,1 s au lieu d’environ 1 s).
- Un lien vers un fichier qui n’existe plus le dit lui-même : au clic, il devient du code barré,
  une bulle « Fichier introuvable » s’affiche dessous quelques secondes (et le survol le redit),
  sans avis rouge dans le fil ; si le fichier revient, le lien aussi.
- Simulateur iOS : l’agent voit aussi les champs de saisie vides et sans nom (« TextField
  (vide) »), et peut les toucher pour y écrire.

## 1.0.1 — 24 novembre 2026

### Corrections

- La boîte « Supprimer » d’une conversation fille dont la branche est déjà fusionnée n’annonce
  plus de commits perdus ; seuls comptent ceux qu’aucune autre branche ne garde. Même correction
  dans Réglages › Données › Worktrees orphelins.
- Le titre donné par l’agent à une conversation ne reprend plus ce que Bobine joint à votre
  premier message (« Résumer le projet bobine_capabilities ») : la conversation garde alors le
  titre tiré de votre message.
- IBM Bob : le quota de Bobcoins s’affiche en bas à gauche dès le lancement — le dernier relevé
  du mois, avec son heure de lecture dans le détail —, puis se met à jour quelques secondes après
  que Bob est prêt. Il n’apparaissait qu’une fois sa lecture finie.
- Mon activité › IBM Bob sur ce Mac : l’aide de « Dépense sur ce Mac » dit pourquoi ce total peut
  être plus bas que celui de la page : les sessions que Bobine supprime chez Bob (message de commit
  rédigé, apartés…) n’y sont plus.

## 1.0.0 — 24 novembre 2026

### Corrections

- Linux et Windows : le menu ☰ rouvert par Alt juste après l’avoir fermé reste ouvert ; il se
  refermait aussitôt, ou restait affiché après un nouvel appui sur Alt.

## 1.0.0-rc.5 — 24 novembre 2026

### Corrections

- Réglages › Données › Worktrees orphelins : le worktree d’une conversation restaurée de la
  corbeille (ou encore dans la corbeille) n’est plus listé, et « Nettoyer » ne peut plus le
  supprimer avec son travail non commité. Seule une conversation effacée pour de bon de la
  corbeille laisse son worktree orphelin ; la liste se met à jour d’elle-même.
- Windows : une tâche planifiée dans un dossier comme `C:\Users\…\projet` s’enregistre et se
  lance ; elle était refusée, ou oubliée à la relecture de la liste.
- Navigateur intégré : un onglet neuf qui ne finit pas de s’ouvrir ne bloque plus l’agent sans fin ;
  au bout de 20 secondes, l’agent apprend que la page n’a pas fini de se charger et continue son
  travail ; l’onglet reste utilisable et peut être rechargé.
- Navigateur intégré : un clic ou une saisie de l’agent juste après l’ouverture d’une page, ou dans
  un onglet que le panneau ne montre pas, n’est plus perdu sans erreur ; l’agent attend que la page
  soit affichée.
- Plusieurs travaux proposés d’un coup : la carte les range toujours dans l’ordre où l’agent les a
  proposés, le même d’une fois à l’autre, et une ligne affichée ne change plus de place.
- Sommaire d’une longue conversation : tout en bas du fil, le dernier message est bien celui mis en
  avant, même quand les derniers échanges sont courts.
- **Arrêter** une conversation fille qui vient d’être lancée (son agent démarre encore) l’arrête
  bien : le tour ne va plus à son terme.
- Préparation d’un worktree à autoriser : la carte ne bouge plus sous le pointeur pendant que
  la réponse s’écrit dessous, « Autoriser » n’est plus manqué.
- Fichier vide déjà présent, réécrit par l’agent : Modifications › Conversation ne le marque plus
  « créé » (la carte de l’outil disait déjà « Modification »), et **Annuler cette modification**
  ou **Repartir de ce message** le remettent vide au lieu de le supprimer.
- Annotation d’une image : **Échap** pendant la saisie d’un texte abandonne seulement ce texte ;
  l’annotation reste ouverte (elle se fermait entièrement). Hors saisie, Échap la ferme comme avant.

## 1.0.0-rc.4 — 23 novembre 2026

### Nouveau

- **Avis de nouvelle version** : au lancement, une fois par jour au plus, Bobine regarde les
  versions publiées sur GitHub. S’il en existe une plus récente, une ligne discrète l’annonce en
  bas de la barre latérale ; **Voir** ouvre sa page dans le navigateur, ✕ la masque, et cette
  version ne sera plus annoncée. Rien ne se télécharge ni ne s’installe, et rien ne s’affiche hors
  ligne. Réglages › Nouveautés : **Vérifier les nouvelles versions** (activé par défaut) et
  **Vérifier maintenant**.

### Corrections

- Proxy changé dans Réglages pendant qu’un agent ne joint pas son modèle : le bandeau le dit
  (« Les réglages réseau ont changé depuis le lancement… ») et **Relancer l’agent** l’applique ;
  le message en cours revient dans la zone de saisie, sans partir.
- Bandeau « L’agent n’a rien envoyé depuis… » : les boutons passent sous le texte, qui garde
  toute la largeur ; l’adresse du proxy n’est plus coupée en deux. Pendant ce silence,
  l’indicateur dit « Réponse en cours » au lieu de « Écrit… ».
- Textes moins tronqués : dans un en-tête étroit, la pastille du profil temporaire ne garde que
  son icône avant que le titre ne soit coupé ; Session › Modifications passe à la ligne au lieu
  de couper « non commités » ; zone de saisie étroite, les réglages de la session rejoignent le
  menu 📎 avant que le nom du modèle ne soit coupé.
- Clic droit sur une conversation de la barre latérale : le menu de la conversation (comme ⋯),
  plus un mot sélectionné et « Copier ».
- Tâches planifiées › Nouvelle tâche : le dossier de la conversation ouverte est proposé d’office,
  et **Changer…** liste les dossiers récents, puis « Autre dossier… ».
- Discussion : le panneau Modifications parle des documents de la discussion, plus de « dernier
  commit ».
- Une conversation restaurée depuis la corbeille se reprend comme une autre : son agent repart et
  le message part. Elle restait « Arrêté », le message dans la zone de saisie, sans explication.
  Restaurer une conversation supprimée avec ses travaux les restaure avec elle ; dans la corbeille,
  sa ligne le dit (« avec ses 2 travaux »). Un travail supprimé seul avant y reste.
- Carte de travaux : l’en-tête ne dit plus « ont répondu » pour un travail dont la conversation a
  été supprimée (« 1 supprimé »), ni pour un travail fusionné (« 1 fusionné »).
- Un agent qui ne joint pas son modèle (proxy injoignable, réseau coupé) ne laisse plus la
  réponse sur « Réfléchit… » sans rien dire. OpenCode : un bandeau le dit dès sa deuxième
  tentative, avec le décompte de la suivante, son message, et une piste : le proxy défini (sans
  ses identifiants), ou la connexion (Wi-Fi, VPN) ; **Réglages réseau** ouvre le champ du proxy.
  Tout agent : au bout de 5 min sans rien, le bandeau « L’agent n’a rien envoyé depuis… »
  s’affiche, et cite le proxy quand il y en a un.
- Réglages › Agents › Avancé, Réseau d’entreprise : le proxy n’est plus perdu quand on passe
  aussitôt au champ suivant (« Sans proxy ») et qu’on le quitte à son tour.
- Zone de saisie : quand la fenêtre rétrécit, la barre se replie dans la même image ; le bouton
  d’envoi ne déborde plus un instant de la zone, sur une machine chargée.
- Un clic dans le fil n’est plus perdu quand un tour se termine au même instant : le fil ne
  remonte plus sous le pointeur entre l’appui et le relâché (par exemple sur une ligne d’une carte
  de travaux, qui ne se dépliait pas). De même quand le fil était presque en bas, ou qu’une
  réponse arrivait pendant l’appui : il ne descend plus qu’au relâché (par exemple sur
  **Autoriser une fois**, qui restait sans effet).
- Une ligne d’une carte de travaux ne glisse plus sous le pointeur quand le tour se termine au
  moment où on la vise : le clic sur sa flèche n’est plus perdu.
- Carte « Retenir ce souvenir ? » : pendant que l’agent écrit dessous, elle ne remonte plus sous
  le pointeur ; le clic sur **Retenir** ou **Non** n’est plus perdu.
- Les boutons d’un travail qui écrit dans sa branche arrivent en une fois, à leur place, quand il
  a fini : **Fusionner dans main** ne s’ajoute plus en tête un instant après les autres, et ne
  fait plus glisser **Voir les modifications** ou **Ouvrir sa conversation** sous le pointeur.
- Zone de saisie étroite : pendant une réponse, l’invite « Ajouter une suite… » ne passe plus
  sous le rappel « ↑ Messages précédents ». La première ligne lui garde sa place ; dans une
  fenêtre étroite, le rappel se réduit à la touche ↑ (son nom en infobulle) et l’invite passe à
  la ligne si elle ne tient pas.
- Carte de travaux : un travail qui a fini pendant que l’agent répond encore est dit « a répondu »
  (et compté dans « 1 a répondu », même si d’autres travaux restent proposés), comme dans la barre
  latérale et le panneau, plus « en cours » ; l’infobulle précise que sa réponse s’affichera à la
  fin de celle de l’agent. Ce qu’il fait s’écrit sans le chemin de son dossier
  (« Modification de README.md »), le chemin complet en infobulle.
- Fusion arrêtée sur un conflit qui reste : **Réessayer**, **Abandonner** et **Voir le conflit**
  n’apparaissent plus un instant pour disparaître aussitôt ; ils attendent que la branche ait été
  relue après l’arrêt, puis restent.
- Pointeur posé sur une carte de travaux, le fil ne bouge pas, mais ce qui arrive en bas hors de
  vue (une demande d’autorisation, par exemple) n’était signalé par rien : la flèche **Aller en
  bas** apparaît désormais, avec le nombre de nouveautés, sans déplacer la carte.
- Après **Mettre à la corbeille**, le focus va à la zone de saisie : il ne se perd plus dans la
  page avec la ligne supprimée.
- Le clavier ne se perd plus dans la page quand le bouton utilisé disparaît ou se désactive
  (**Autoriser une fois**, **Refuser**, **Retenir**, **Attendre** ou **Arrêter** d’un bandeau, le
  bouton Stop, **Committer**, Réglages fermés par Échap ou ✕) : il va à la zone de saisie, ou à
  l’élément suivant de la fenêtre encore ouverte (**Vérifier maintenant** pendant
  « Vérification… »). **Modifier** un souvenir place le curseur dans son premier champ ; ouvrir
  l’onglet Terminal ou Navigateur leur donne le clavier.
- **Tout lancer** : les travaux d’une carte gardent l’ordre proposé, au lieu de changer d’ordre
  (et de ligne sous le pointeur) selon celui qui démarre le premier.
- Pendant un appui sur une ligne de travail, ce qui arrive en bas hors de vue montre aussitôt la
  flèche **Aller en bas**, plus seulement au relâché.
- Lecteur d’écran : les listes Langue, Fenêtre rapide, Éditeur (et celles des autres réglages)
  ont un nom ; les thèmes nouveaux sont annoncés « Aurore, nouveau », plus « AuroreNouveau ».

## 1.0.0-rc.3 — 21 novembre 2026

### Corrections

- Panneau de droite : l’état vide de Modifications a sa marge et ne touche plus les bords ;
  Mon activité ne montre plus un nom de mois coupé (« s » pour « mars ») ; dans les Nouveautés,
  les guillemets et les signes « : ; ? ! » ne se séparent plus de leur mot en fin de ligne.
- Un message envoyé juste après **Nouvelle conversation** ou **Nouvelle discussion**, pendant que
  l’agent démarre, n’est plus ignoré : il reste dans la zone de saisie et part tout seul dès que
  l’agent est prêt. Si l’agent demande d’abord une connexion, il reste simplement dans la saisie.
- Un fichier **réécrit** par l’agent sans qu’il en envoie le contenu (OpenCode, `write`) compte
  désormais dans le bilan du tour et dans Modifications › Conversation, marqué « modifié », « sans
  totaux » plutôt qu’un « +0 −0 » ; la vue Git montre son état réel.
- **Exécuter le plan** se désactive une fois le plan exécuté avec succès (« Plan déjà exécuté ») :
  plus de double exécution ; une question en Ask ou une exécution arrêtée le laissent actif.
- Onglets du panneau : le **✕** d’un onglet n’apparaît plus sous le pointeur qui vient de l’activer,
  et un double clic ne ferme jamais un onglet.
- Les remarques du relecteur dans le diff passent à la ligne dans la largeur visible du panneau.
- Un travail dont la conversation a été **supprimée** le dit sur sa carte (« conversation
  supprimée »), explique pourquoi ses boutons ont disparu ; sa réponse ne part plus à l’agent et ne le
  réveille plus.
- `/compact` n’emporte plus les réponses des travaux en attente : elles partent avec votre prochain
  vrai message.
- Dossier d’une conversation **déplacé ou supprimé** : Bobine le dit avant d’envoyer, et rien ne
  part ; le journal ne prétend plus que git est absent.
- Le fil suit la réponse après « Demander à … de corriger », même pointeur immobile sur la carte.
- Un lien local (`http://localhost…`) passe le panneau sur le Navigateur tout de suite, sans
  attendre la fin du chargement.
- Textes : menus du modèle et du mode nommés en français (« Modèle », « Mode ») ; activité des
  travaux lisible (« Lecture de liste.js » plutôt que « read ») ; « Sera confié à … » sous la saisie,
  dont l’invite s’adresse au rôle choisi ; apostrophes typographiques partout ; « Bobcoin » avec sa
  majuscule.
- Menus de macOS (Fermer tout, Plein écran, Dictée…) dans la langue de l’app ; le navigateur intégré
  demande les pages dans les langues de macOS.
- La recherche de conversations ne montre plus la consigne cachée d’un rôle.
- Fenêtre étroite : le sélecteur Code / Discussion ne déborde plus.
- Plus de « Voir les modifications » sur une carte de travaux tous en lecture seule.
- Le dossier interne de repli de Bobine n’apparaît plus parmi les dossiers récents.
- Agent arrêté : « L’agent s’est arrêté » une seule fois, et un arrêt forcé dit en clair.
- Invite de l’adresse du navigateur jamais coupée ; Discussion : plus de navigateur sans son onglet ;
  bouton de la barre latérale nommé pour VoiceOver.
- `fichier:ligne` écrit en code dans une réponse s’ouvre d’un clic.
- Un lien vers un fichier sans dossier suivi d’une ligne (`liste.js:9`), en lien ou en code, s’ouvre
  au clic : il ne reste plus souligné sans effet.
- Un chemin écrit en code n’est souligné comme un lien que si le fichier existe dans le dossier de la
  conversation : plus de lien vers un fichier à créer (`tests/liste.test.js`), relatif à un autre
  fichier (`../liste.js`) ou hors du dossier de la conversation. Un fichier créé ensuite par l’agent
  devient un lien dès que l’outil qui l’écrit se termine.
- Un clic sur un lien vers un fichier introuvable n’empile plus un avis par clic, et le pied du tour
  (heure, durée, fichiers) reste visible.
- Carte du plan suivie de son pied (heure, durée) ; ligne « fichiers non commités » de l’onglet
  Session sur une ligne ; `@git-changes` et `@terminal` rangés sous « Contexte » dans le menu `@`.
- Menu `/` : les commandes de Bobine portent le nom de l’agent de la conversation seul.
- Lancement par `bobine <dossier>` : l’agent de la conversation affichée avant ne démarre plus pour
  rien.
- Plusieurs rôles pour un même message : chaque travail porte le nom de son rôle ; en anglais, les
  rôles fournis gardent leur nom anglais dans le fil.
- Sous Windows, un git installé dans « Program Files » est bien reconnu quand il manque ou que le
  dossier du projet a disparu : un message clair plutôt que l’erreur brute « spawn … ENOENT ».

## 1.0.0-rc.2 — 20 novembre 2026

### Nouveautés

- **Navigateur intégré et certificat auto-signé** (serveur de dev HTTPS : Vite, Webpack…) : au lieu
  d’une ligne rouge `ERR_CERT_AUTHORITY_INVALID`, un avertissement comme dans Chrome, avec
  l’empreinte du certificat ; pour une adresse locale ou privée, **Avancé** puis **Continuer vers
  … (non sécurisé)**, pour ce certificat seulement, le temps de la session ou retenu sur demande.
  « Non sécurisé » s’affiche dans l’adresse ; révocable dans Réglages › Confidentialité. Sans droits
  d’administrateur, sans rien installer dans le trousseau ; l’agent ne peut jamais accepter.
- **Un seul vocabulaire** pour le travail délégué, partout (fil, barre latérale, Session › En
  cours, Modifications, Réglages, notifications, export, guide) : ce qu’on confie à un rôle ou à un
  autre agent est un **travail**, qui rend une **réponse** et vient de sa **conversation
  d’origine** ; il « a répondu », est « arrêté » ou « en erreur ». Plus de « conversation fille »,
  « sous-tâches », « compte rendu » ni « tâches proposées » ; Modifications › Filles devient **Travaux**, la rubrique des Réglages **Travaux
  délégués**. Les sous-agents de l’agent gardent leur nom.
- **Coût honnête**, partout (cartes, détail de la consommation, `/cost`, Mon activité, tâches
  planifiées, aparté, sous-agents) : un coût nul s’affiche « gratuit » seulement pour un modèle qui
  se dit gratuit ; sinon (OpenCode connecté par abonnement, par exemple) « coût inconnu », jamais
  « ≈ 0,00 $US ». Le plafond de coût dit alors qu’il ne peut pas se déclencher. Un seul coût par
  carte ; une carte dont une partie des travaux n’a pas de coût dit « ≈ 0,05 $US + coût inconnu ».
- Menu des modèles : après un refus faute de connexion, les autres modèles du même fournisseur sont
  marqués « sans doute » (connexion sans doute à faire, dit en infobulle).
- Un modèle retenu que l’agent ne propose plus : l’avis le dit en une phrase claire (« Le modèle
  « GPT-6.2 Sol » n’est plus proposé par OpenCode : cette conversation utilise … »), sans identifiant
  brut, une seule fois par conversation, et dit où changer le modèle par défaut. Un réglage que
  l’agent applique après le délai le dit aussi.
- Déplier une ligne en bas du fil (carte des travaux, « Lire la suite ») ne fait plus défiler le
  fil sous le pointeur : il reprend en bas quand le pointeur quitte la carte.
- Après le réveil de l’agent, la carte des travaux dit « Réponses transmises ».
- Durées : « < 1 s » sous la seconde, jamais « 0 s », délais dépassés compris.
- « Faire relire » lance le rôle **Code reviewer** : un seul chemin de relecture, depuis
  Modifications, la vue « Travaux » ou la carte d’un travail. La demande s’affiche dans le fil
  (« @Code reviewer Relis la branche … ») avec sa carte, qui montre **chaque remarque** : sa gravité,
  `fichier:ligne` (un clic ouvre le diff sur ce fichier), une phrase, puis son avis, ou « Rien à
  signaler ». « Demander à <agent> de corriger » envoie ses remarques à l’agent de la conversation ;
  « Voir sur le diff », « Répondre à Code reviewer » et « Ouvrir sa conversation » suivent. La
  relecture d’un travail s’affiche dans la carte de ce travail. Un autre modèle que celui du
  travail relu est proposé d’office. Dans la conversation du relecteur, sa consigne est repliée
  (« Consigne du rôle »). `@code-reviewer` tapé dans la saisie fait la même relecture : ce qui
  n’est pas commité, sinon la branche courante, sinon le dernier commit, avec votre texte comme
  points à surveiller. Un clic sur `fichier:ligne` montre la ligne dans le diff.
- La recommandation de fusion de l’agent n’est plus une ligne du fil : elle est sur la ligne du
  travail (« Recommandé », « Pas encore prêt »), sa note en infobulle. Fusionner un travail ne
  supprime plus jamais une branche qui a changé depuis la fusion, ni le dossier d’un travail qui
  travaille ou a des modifications : c’est dit, et tout reste.
- Les travaux que l’agent propose dans un tour forment **une seule carte**, à la place où il les a
  proposés, qui change d’état sur place : proposés (Lancer, Faire ici, Refuser, « Tout lancer »),
  puis « 3 travaux · 1 en cours, 2 finis » ; chaque ligne se déplie sur la réponse entière du
  travail. Le pied de la carte fusionne ses travaux prêts dans main (« Fusionner les 2 prêts dans
  main », recommandation de l’agent), et la progression et le résultat s’affichent dans la carte.
  Plusieurs `@rôles` dans un même message forment la même carte. Plus de carte « Sous-tâches » qui
  saute vers le bas, ni de ligne « L’agent a lancé… » ni de compte rendu séparés.
- Un travail qui écrit (un `@rôle` qui code, ou « Lancer en parallèle… ») se fusionne depuis sa
  propre carte : « Voir les modifications », « Faire relire », « Fusionner dans main » ; la carte
  montre les étapes de la fusion, puis « Fusionné dans main · branche supprimée ».
- Une demande à un rôle (`@Expert UX/UI …`) reste dans le fil, comme un message, avec la puce du
  rôle. Juste dessous, une seule carte, qui ne bouge plus : ce que fait le rôle et depuis combien de
  temps, puis **sa réponse entière** (repliée après une dizaine de lignes, « Lire la suite »), sa
  durée et son coût. « Demander à <agent> d’appliquer cette réponse » envoie la réponse à l’agent de la
  conversation ; « Répondre à <rôle> » poursuit le même travail, dans la même carte. Une ligne dit
  si l’agent de la conversation connaît déjà cette réponse. Plus de carte de lancement, de ligne
  « Sous-tâches » ni de compte rendu séparés pour ces travaux.
- Le bilan d’un tour est maintenant le pied de la réponse qui le finit : « 21:17 · 2 min 29 s ·
  9 fichiers +346 −0 », avec le coût, sans répéter la durée. Il reste sous sa réponse, et ce qui
  arrive ensuite s’affiche dessous. Quand l’agent travaille encore après la fin du tour (un
  sous-agent en arrière-plan, par exemple), ce pied dit « Travaille encore… · 32 s », une seule
  fois. Le nombre de fichiers ouvre l’onglet Modifications.
- Quand un travail confié à un rôle répond pendant que sa carte est hors de l’écran, une ligne fine
  au-dessus de la saisie le dit (« ↑ Expert UX/UI a répondu · Voir ») ; « Voir » fait défiler
  jusqu’à la carte et l’entoure un instant. La ligne disparaît dès que la carte a été vue.

### Corrections

- Le haut d’un message ne passe plus sous le dégradé de la barre de titre quand on y va par le
  sommaire, une carte ou le clavier ; et la fenêtre ne reste plus calée trop haut, barre de titre
  rognée (conversation, Mon activité, Tâches planifiées, Réglages en fenêtre basse).
- **Un nouveau rôle ne cache plus un rôle existant.** Créer un rôle dont l’identifiant est déjà
  pris (par un rôle fourni comme `@code-reviewer`, un rôle personnel ou un rôle du projet) est
  refusé dès la première étape, en nommant le rôle qui le porte, avec « Utiliser @…-2 » pour en
  prendre un libre ; renommer un rôle suit la même règle. Deux rôles de même icône ou de même
  couleur ont toujours été deux rôles distincts. « Enregistrer en rôle personnel » d’un rôle fourni
  le remplace, comme avant.
- Un travail bloqué par un modèle refusé (quota gratuit épuisé…) le dit partout : « quota épuisé »
  ou « modèle refusé » dans sa carte, la barre latérale et Session › En cours, au lieu de
  « attend votre accord ».
- La carte du Code reviewer dit d’où part ce qu’il a relu (« les 4 commits de cette conversation »,
  « depuis la dernière relecture », « les 5 derniers commits ») ; un clone superficiel et les
  sous-modules non relus sont signalés.
- **« @Code reviewer Relis ce qui a été fait » relit ce qui a été fait** : sur la branche
  principale, les commits de la conversation (depuis la dernière relecture, sinon depuis son
  début), jamais un commit de fusion seul ; avec du non commité, le non commité et ces commits. La
  carte dit toujours ce qui a été relu (« Relu : 4 commits, 12 fichiers (a3f2c1e..9b8e7d0) »), même
  quand il n’y a rien à signaler.
- Un clic sur `fichier:ligne` d’une remarque ouvre le diff de ce qui a été relu, même si le fichier
  a été corrigé depuis (la vue le dit), au lieu de « Aucune modification ».
- **Quota gratuit épuisé** (OpenCode : « Free usage limit reached ») : la carte « Le modèle … n’a
  pas répondu » avec « Choisir un autre modèle », au lieu de l’erreur en anglais ; dans la carte
  d’un travail aussi, d’où l’on change le modèle du travail.
- L’activité d’un travail tient sur une ligne : une longue commande est coupée, entière en
  infobulle.
- Le texte tapé pendant qu’un travail se prépare n’est plus effacé.
- « Relancer » un travail ne répète plus sa demande dans la carte.
- La réponse d’un rôle commence par un résumé de deux lignes, sans titre « Compte rendu ».
- L’aide sous la saisie avec un rôle est grise, plus en couleur d’alerte.
- « Répondre à <rôle> » met le curseur dans la bonne saisie, même avec deux conversations côte à
  côte.
- Une réponse en erreur vue dans sa carte n’est plus « à lire ».
- L’indicateur de travail donne la durée du tour, l’étape en plus petit.
- Les travaux restent dans leur ordre de lancement sous leur conversation.
- Mon activité : la tuile du coût compte les échanges au coût inconnu comme le tableau (son chiffre
  augmente si votre modèle est inclus dans un abonnement), et la première étiquette de mois n’est
  plus coupée.
- Onglet Modifications : la barre du haut passe à la ligne quand le panneau est étroit ;
  « Actualiser » ne sort plus du panneau.
- Confier un travail à un rôle qui écrit n’affiche plus d’avertissement avant même de taper : une
  ligne discrète sous la saisie dit d’où il partira (« depuis le dernier commit, sans vos N
  modifications »), Entrée envoie toujours, et « Changer… » permet de committer d’abord, de
  demander juste un avis en lecture seule (pour ce message) ou de voir les modifications. Sur un
  dépôt sans aucun commit, le rôle travaille directement dans le dossier : plus de « dernier
  commit () », ni de commit vide.
- Le rôle Expert UX/UI propose une direction sans rien modifier (lecture seule), comme Expert
  sécu ou Tech lead : l’agent principal ou un architecte l’applique. Une copie que vous avez
  modifiée dans Réglages › Rôles garde son réglage.
- Chaque conversation garde son mode et son modèle : changer de mode ou de modèle dans une
  conversation ne change plus ceux d’une autre conversation rouverte ensuite (après une relance ou
  une mise en veille). Une conversation laissée en Plan est rouverte en Plan. Le dernier choix
  sert toujours de départ aux nouvelles conversations.
- Jauge de contexte après un résumé de la conversation (`/compact`) : elle ne reste plus à l’ancien
  remplissage jusqu’au message suivant. Quand l’agent ne donne pas le nouveau chiffre (OpenCode),
  Bobine l’estime, précédé de « ≈ » et expliqué, jusqu’à ce que l’agent le donne. Dans Session ›
  Contexte, « Agent (non détaillé) » ne gonfle plus de la place libérée, et les messages échangés
  après le résumé restent comptés.
- Modèle que l’agent dit indisponible (OpenCode : « Model unavailable ») : la carte « Le modèle …
  n’a pas répondu » s’affiche, avec « Choisir un autre modèle », au lieu d’une erreur brute en
  rouge. L’avis « … n’est pas connecté à son fournisseur » disparaît dès que l’agent répond
  autrement, par exemple après la connexion.
- Premier lancement avec un dossier (`bobine <dossier>`) : aucun agent ne démarre avant votre
  choix dans l’accueil ; la conversation de ce dossier s’ouvre ensuite, avec l’agent choisi.
- Accueil, étape « Où travailler ? » : pour un agent qui modifie les fichiers sans demander, le
  texte ne promet plus « avec votre accord ».
- Réglages › Diagnostic : une session pas essayée l’est pour la vraie raison (profil d’essai, ou
  agent qui ne sait pas la supprimer), sans contredire le pied de page.
- Journal : l’avertissement bénin « ResizeObserver loop … » du redimensionnement n’est plus noté
  comme une erreur.
- Travaux délégués : un travail arrêté par ■ est dit « Arrêté » (barre latérale, carte des
  travaux, carte d’un rôle, Modifications › Travaux), et non plus « a fini » avec une coche verte.
  Modifications › Travaux dit « fusionné » comme la carte des travaux. La réponse d’un travail
  compte comme lue dès que vous la voyez dans le fil de la conversation qui l’a lancé. Les outils
  de l’agent citent le travail par son titre, plus par son identifiant.
- Sous-agents en arrière-plan (OpenCode) : tant qu’un sous-agent travaille après la fin du tour,
  puis le temps que l’agent réponde à son rapport, la conversation reste « en cours » (indicateur
  sous le fil, « Travaille encore… » en bas de la barre latérale, ligne de la conversation).
  « Terminé en … » ne s’affiche qu’à la vraie fin, durée de la réponse au rapport comprise.
- Chaque tour garde son bilan « Terminé en … », sous sa propre réponse : avec un message en file,
  le tour précédent ne perd plus le sien, et le bilan ne reste plus collé sous les cartes arrivées
  après.
- La durée du bilan ne compte plus le temps passé à attendre votre réponse (autorisation,
  question, propositions) : il est affiché à part, « 40 s à vous attendre ».

## 1.0.0-rc.1 — 19 novembre 2026

### Corrections

- Electron 45.4.1 : correctifs de sécurité de Chromium et de V8 ; un élément cliqué du bouton
  droit n’est plus gardé en mémoire après sa disparition.
- Message de commit rédigé par l’agent : son coût est maintenant compté dans la conversation, son
  plafond et Mon activité, même avec IBM Bob qui l’écrit après sa réponse. Le coût des apartés
  apparaît aussi dans Mon activité.
- Cartes de questions (dont « Site web » et les commandes à autoriser) : aucune option ne paraît
  choisie tant que vous n’en avez pas désigné une, et « Envoyer » reste grisé sans choix ; une
  réponse vide ne part plus (elle valait un refus). Pour ne pas répondre : « Passer ».
- Réglages : chaque interrupteur (plafond par conversation, notifications, mémoire…) porte son nom
  pour les lecteurs d’écran.
- Navigateur intégré : l’accord par site ne se contourne plus. Avant de lire une page ou d’y agir
  (capture, clic, saisie, JavaScript…), l’agent doit avoir l’accord pour le site affiché ; sinon la
  carte « Site web » le demande. Pendant une action de l’agent, la page ne peut plus partir vers
  un site non autorisé (lien, `location = …`, redirection) : la navigation est arrêtée et l’agent
  prévenu. Votre propre navigation n’est pas gênée.
- `main.log` masque désormais les secrets, comme `agents.log` : une clé passée en argument d’un
  agent personnalisé (`--api-key …`) ou une clé enregistrée n’y apparaît plus en clair.
- Un fichier de configuration écrit par Bobine (`mcp.json`, `opencode.json`…) garde ses droits :
  un fichier réservé à vous (0600) ne redevient plus lisible par les autres comptes, et un fichier
  créé par Bobine l’est en 0600.
- « Committer d’abord » signale aussi comme « secret ? » `.npmrc`, `.netrc`, `.pypirc`, les clés
  SSH (`id_ed25519`, `id_ecdsa`…), `*.pfx`, `*.jks`, `*.keystore`, `credentials.json` et
  `service-account*.json`.
- Les cookies du navigateur intégré sont chiffrés sur le disque (clé du trousseau). Vos sessions
  restent ouvertes.
- « Toujours autoriser » n’est plus retenu pour les prochaines conversations quand l’agent ne dit
  pas de quel genre d’outil il s’agit.
- Un agent qui ne répond pas à un changement de mode ou de modèle ne bloque plus la conversation
  au démarrage ni le sélecteur : au bout de 30 s, la conversation démarre sans ce réglage et le
  dit (« Réglage … non appliqué »), et le sélecteur affiche l’erreur.
- Lecture du PATH au lancement : un fichier de démarrage du shell qui attend une saisie ne fait plus
  patienter 10 s, et un shell qui ne s’y prête pas (tcsh, nushell…) n’empêche plus de trouver les
  agents : Bobine lit alors le PATH avec zsh (macOS) ou sh.
- Conversation ouverte à côté : la recherche de fichiers après `@` aboutit même pendant que cette
  conversation écrit sa réponse.
- Fermer Bobine est plus rapide : seules les conversations modifiées sont réécrites sur le disque.

### Nouveautés

- macOS 15 Sequoia ou plus récent est désormais requis : c’est le plus ancien macOS sur lequel
  chaque version est essayée avant publication. Sous macOS 13 ou 14, Bobine refuse de s’ouvrir.
- Le `.dmg` est publié avec sa somme SHA-256 (`SHA256SUMS-macos-arm64.txt`), comme les paquets
  Linux et Windows, et chaque fichier d’une version avec une attestation de provenance de GitHub :
  `gh attestation verify <fichier> --repo jlallement/bobine` dit qu’il a été construit par ce
  dépôt, depuis ce tag. Le détail dans `docs/installation.md`.
- Bobine déclare macOS 13 comme version minimale, celle qu’annonce le README : un Mac plus ancien
  le dit à l’ouverture, au lieu de lancer une version jamais essayée sur lui.

## 1.0.0-beta.9 — 19 novembre 2026

### Corrections

- Le choix « Toujours dans ce projet » des commandes s’appelle désormais « Toujours cette
  commande ici » : il n’a jamais retenu que la commande exacte, dans ce dossier, et le dit.
- Une conversation fille dont le compte rendu (ou un message à sa mère) est coupé ne force plus la
  mère à le lui redemander : la ligne coupée dit à l’agent comment lire le texte entier.
- File d’attente : un message modifié garde sa place au lieu de passer en dernier.
- Export : un nom saisi avec son extension (« notes.md ») ne donne plus « notes.md.md ».
- « Jetons traités » compte la même chose partout : l’entrée et la sortie annoncées par l’agent,
  dans `/cost`, le détail de la consommation et Mon activité. Avant, `/cost` y ajoutait le cache
  relu (4 051 903 au lieu de 242 370 dans un passage avec OpenCode). Le cache et la réflexion
  s’affichent à part (« En plus : … relus en cache »). Le plafond en jetons, lui, compte toujours
  tout : il le dit désormais (« jetons, cache compris »).
- Un coût en dollars annoncé par l’agent est une estimation (ses tarifs, sans votre abonnement ni
  vos remises) : il s’affiche partout avec « ≈ », et « estimation » dans le détail de la
  consommation, `/cost` et Mon activité (« Coût estimé »). Les bobcoins de Bob, son propre
  décompte, restent sans « ≈ ».
- L’essai de l’accueil envoie son message avec le modèle de la conversation (celui de sa puce),
  et non avec le modèle que l’agent choisit pour une session neuve. Si l’agent ne le propose pas,
  le résultat dit avec quel modèle il a répondu.
- « Toute mon activité… », au pied du détail de la consommation, ressemble enfin à un lien.
- Un groupe d’outils arrêté montre tous ses états : « ✕ 1 échec · ⊘ 1 interrompu » au lieu du
  seul échec.

### Nouveautés

- Le message de commit proposé par « Committer » (vue Git, « Committer d’abord ») est rédigé par
  l’agent de la conversation, d’après les fichiers cochés, leur diff et la mémoire du projet (par
  exemple « Conventional Commits en anglais »), dans une session à part : rien n’arrive dans la
  conversation, même si l’agent y travaille. « Arrêter » pendant la rédaction ; le message reste
  modifiable. Sans réponse en 45 s, ou si l’agent ne peut pas répondre, le message proposé est en
  anglais, déduit des fichiers, sans mot coupé, et une ligne dit pourquoi. Un fichier « secret ? »
  n’envoie que son nom. Réglages › Général › « Message de commit rédigé par l’agent » pour s’en
  passer.

### Corrections

- Après « Committer puis fusionner » ou un autre commit fait par Bobine hors du panneau
  Modifications, la vue Git se met à jour d’elle-même ; elle gardait « Committer (23) » jusqu’à
  « Actualiser ».

## 1.0.0-beta.8 — 18 novembre 2026

### Corrections

- « Committer d’abord » (fusion refusée, lancement d’une conversation fille) montre la liste
  complète des fichiers avant de valider, une case par fichier, toutes cochées au départ. Avant,
  tous les fichiers modifiés ou nouveaux partaient, même ceux qui n’étaient pas affichés (un
  `.env` non ignoré, par exemple). Seuls les fichiers cochés partent, et le message proposé ne
  cite qu’eux. Un nom qui ressemble à un fichier de secrets porte l’étiquette « secret ? ». Les
  fichiers décochés restent non commités : la fusion les met de côté puis les remet, et une
  conversation fille part sans eux.
- Bobine ne sollicite plus un agent que vous n’utilisez pas : si Bob n’est pas l’agent utilisé, son
  quota n’apparaît plus au lancement ; il s’affiche quand une conversation avec Bob est prête, puis
  se relit avec « Actualiser » ; chaque lecture crée puis supprime une session chez Bob. Un profil
  jetable (« Essayer Bobine comme neuve », dossier de données d’essai) ne lit plus du tout ce
  quota, et le diagnostic n’y ouvre plus de session d’essai d’office : rien ne s’écrit dans votre
  vrai `~/.bob` sans que vous l’ayez demandé.
- Projet iOS ou Android créé pendant une conversation : l’agent reçoit les outils de Bobine pour
  le compiler et le lancer dans le simulateur ou l’émulateur dès la fin de sa réponse, s’il sait
  relire sa liste d’outils (OpenCode) ; sinon, un avis dans le fil le dit, avec « Redémarrer
  l’agent ».
- Changement : Bobine ne s’ouvre plus sur une nouvelle conversation à chaque lancement ; elle
  rouvre la conversation affichée quand on l’a quittée (quittée en plein tour, celle qui
  travaillait, prête à reprendre). Une nouvelle conversation reste à un clic (⌘N) ; elle s’ouvre
  aussi au lancement si la dernière affichée était vide, ou a été archivée ou supprimée depuis.
- Un message envoyé juste avant de quitter Bobine ne revient plus dans la zone de saisie au
  lancement suivant.
- Conversations filles : une fille qui partirait dans son worktree sans le travail non commité de
  ce dossier ne part plus en silence. Bobine le dit avant (`@rôle`, carte « Tâches proposées »,
  « Lancer en parallèle… ») avec le nombre de modifications, et propose « Committer d’abord » ou
  « Partir quand même » ; pour des rôles cités avec `@`, « Demander un avis en lecture seule » :
  ils lisent ce dossier tel quel, non commité compris. Une fille partie quand même le rappelle
  sur sa carte et sur chacun de ses comptes rendus, et l’agent qui lance des filles en est averti.

## 1.0.0-beta.7 — 17 novembre 2026

### Corrections

- Conversations filles : une fille qui vient de partir reste « En cours » (« au travail » pour un
  rôle) jusqu’à sa réponse ; elle ne s’affiche plus un instant « Finie », avec une coche, avant
  même d’avoir reçu sa consigne.
- Plafond de coût (Bob) : quand le coût relu à la fin d’une réponse dépasse le plafond, la
  carte ne dit plus la réponse interrompue, et « Continuer » ne relance plus l’agent pour rien.
- Réglages de la session : le menu ne grandit plus sous le pointeur quand ses règles et ses
  outils arrivent tard : un clic sur « Modèle » ne tombe plus sur la ligne d’en dessous.
- OpenCode 2.3.0 : ses sous-agents, désormais toujours en arrière-plan, restent « en cours »
  jusqu’à leur rapport, puis montrent leur réponse et tout leur travail ; la réponse que l’agent
  donne ensuite de lui-même s’affiche en message à part, au lieu de se coller au précédent.
- Electron 45.3.3 : correctifs de sécurité de Chromium et de V8 ; un cookie posé par un site du
  navigateur intégré juste avant de quitter Bobine est désormais bien gardé.

## 1.0.0-beta.6 — 16 novembre 2026

### Nouveau

- Bobine pour Linux et Windows, en préversion, à télécharger avec chaque version : paquet `.deb`
  pour Ubuntu 24.04 ou plus récent et Debian, installeur pour Windows 11, en x64 et arm64.
  L’installeur Windows n’est pas signé : SmartScreen avertit au premier lancement
  (« Informations complémentaires › Exécuter quand même »).

### Amélioré

- Linux et Windows (préversions) : l’app ne parle plus du Mac, du Finder, du Dock ni du trousseau
  macOS ; elle dit « cet ordinateur », le gestionnaire de fichiers (l’Explorateur sous Windows), le
  trousseau de la session ou DPAPI, aide comprise.
- Linux sans trousseau de session (ni GNOME Keyring ni KWallet) : une clé d’API est gardée en
  clair dans un fichier que vous seul pouvez lire, et Réglages › Agents le dit, avec de quoi la
  chiffrer ; elle l’est dès qu’un trousseau répond.
- Réglages › Apparence : « Ligatures du code », coupées par défaut (`!=` reste `!=`) ; activées,
  une police du code qui en a dessine `!=` en ≠ et `=>` en flèche.
- Nouvelles polices, les mêmes sur Mac, Linux et Windows : Inter pour l’interface, JetBrains Mono
  pour le code et les diffs, livrées avec Bobine. Celles du système (SF Pro, SF Mono sur le Mac)
  restent au choix dans Réglages › Apparence ; le terminal ne change pas.
- Supprimer une conversation mère propose de supprimer aussi ses conversations filles (coché
  d’office) ; décoché, elles continuent seules, comme des conversations ordinaires.

### Corrections

- Coût de Bob : un coût enregistré par Bob un peu tard après sa réponse s’affiche quand même,
  sans attendre le tour suivant.
- Linux et Windows : le bandeau « Fichier enregistré » du navigateur ne réduit plus son texte
  à une lettre par ligne ; le bouton « Afficher dans le gestionnaire de fichiers » (ou
  l’Explorateur) passe à la ligne.
- Linux : les agents et les commandes lancés par Bobine ne reçoivent plus ses fichiers et
  connexions ouverts ; un agent resté seul après un arrêt brutal de Bobine ne l’empêche plus de
  redémarrer.
- Espace Discussion : un fichier qui porte aussi un autre nom ailleurs sur le Mac (lien physique)
  n’est plus modifié sans vous demander ; la demande d’autorisation dit pourquoi. Bobine ne le
  montre plus parmi les documents, et ne l’ouvre ni ne le copie.
- Archiver une conversation mère archive aussi ses filles ; une fille dont la mère a été supprimée
  redevient une conversation ordinaire au lieu de rester rattachée à une conversation disparue.

## 1.0.0-beta.5 — 15 novembre 2026

### Corrections

- Espace Discussion : le dossier d’une discussion n’apparaît plus sous son identifiant
  (« 3973c57d-… »). L’onglet Session dit « Documents : Cette discussion » (un clic l’affiche dans
  le Finder), les outils et commandes de l’agent disent « Documents », et la recherche, la
  corbeille, l’infobulle de la barre latérale et l’export n’en montrent plus le chemin ; dans Mon
  activité, les discussions comptent sur une seule ligne « Discussions ». La fenêtre rapide,
  ouverte depuis une discussion, vise votre dossier de projet et non celui de la discussion.
- En-tête d’une conversation fille dans une fenêtre étroite : le titre se raccourcit d’abord, puis
  la pastille « lecture seule » se réduit à son icône (le texte en infobulle), au lieu d’être
  coupée au milieu d’un mot.
- Long fil : aller à un message du début par le sommaire, ou chercher dans le fil, ne fige plus
  l’app (17 s sur un fil de 1 250 échanges, un peu plus d’une seconde maintenant) ; remonter le fil
  est aussi plus fluide.

## 1.0.0-beta.4 — 14 novembre 2026

### Nouveau

- Nouveau thème Aurore, en clair (« Aurore ») et en sombre (« Aurore nuit »), à la place de Sépia :
  une base sobre et quelques touches d’aurore (une lueur en haut de la barre latérale, votre bulle
  en dégradé doux, un liseré coloré autour de la saisie quand vous écrivez, le bouton principal en
  dégradé, une ombre teintée sous les demandes d’autorisation, du verre dépoli sur les menus et les
  Réglages). Avec « Réduire la transparence » ou « Augmenter le contraste » de macOS, le verre
  devient opaque et les dégradés unis. Si vous utilisiez Sépia, Bobine passe sur Clair.
- Le panneau de droite s’ouvre à 320 px au lieu de 380 : plus de place pour la conversation. La
  largeur que vous réglez en tirant le bord est retenue ; un double-clic sur le bord revient à la
  largeur par défaut (il agrandissait le panneau : le bouton ⤢ le fait toujours). Dans un panneau
  étroit, les actions d’un fichier de Modifications apparaissent au survol, pour laisser le nom
  entier.
- Espace Discussion : Bobine sert aussi de chat, à côté du code. Le sélecteur Code | Discussion,
  en haut de la barre latérale (⌘1 / ⌘2), ouvre un espace sans projet pour poser une question,
  rédiger un e-mail ou travailler sur des documents. Glissez-y des PDF, Word, Excel ou images :
  ils sont copiés dans la discussion (vos originaux ne sont pas touchés) et y restent avec elle.
  Les documents que l’agent crée ou modifie apparaissent en cartes dans le fil et dans le panneau
  « Documents » (aperçu, Ouvrir, Enregistrer une copie…). L’agent n’y a pas les outils de Bobine
  (navigateur, terminal, conversations filles) ; ses écritures sont accordées dans les documents
  de la discussion et refusées ailleurs, et chaque réponse est dite. « Continuer dans un projet… »
  (menu du titre) reprend la discussion dans une conversation de l’espace Code, documents copiés
  si vous le voulez.
- Saisie : ↑ dans une saisie vide reprend le dernier message envoyé de la conversation, ↑ encore
  les précédents, ↓ revient (puis rend la saisie vide). Le message revient tel que tapé, avec ses
  jetons `@rôle` ; dans un message de plusieurs lignes, les flèches parcourent d’abord les lignes.
  Une pastille « 9/10 » dit où vous en êtes, Échap vide la saisie, et toute modification en fait
  un brouillon ordinaire. Chaque conversation a son historique, gardé avec elle.

## 1.0.0-beta.3 — 14 novembre 2026

### Nouveau

- Rôles : « Installer dans… » sur la page d’un rôle l’ajoute comme mode d’IBM Bob (Bob Shell, Bob
  IDE) ou comme agent d’OpenCode, pour vous ou pour le projet. La feuille dit où et quoi, montre le
  texte exact, copie le fichier avant d’écrire, et ne touche jamais un mode ou un agent que Bobine
  n’a pas écrit ; la page dit ensuite s’il est à jour, propose « Mettre à jour » quand le rôle a
  changé et « Retirer ». Dans Bobine, le rôle peut alors être lancé dans ce mode : sa lecture seule
  est tenue par l’agent lui-même.

### Amélioré

- Rôles : `@rôle` peut être le tout premier message d’une nouvelle conversation ; elle entre dans
  l’historique et la conversation fille s’y rattache. La fille d’un rôle répond dans la langue de
  l’interface, nommée à l’agent.
- Rôles fournis : leur description (« Quand faire appel à lui ? ») et leur consigne sont
  maintenant en français ou en anglais, selon la langue de l’interface ; un rôle personnel tiré
  d’un rôle fourni garde la langue affichée.

## 1.0.0-beta.2 — 14 novembre 2026

### Nouveau

- Rôles : des spécialistes à qui confier un travail, chacun dans une conversation fille qui porte
  son icône et sa couleur. Sept rôles sont fournis (expert UX/UI, expert Flutter, architecte
  front-end, architecte back-end, expert sécurité, tech lead, code reviewer) ; créez les vôtres en
  trois étapes (qui, comment, avec quoi), à partir d’un rôle fourni, d’une page blanche ou d’une
  conversation fille réussie (« Enregistrer comme rôle… » sur son compte rendu), pour vous seul ou
  pour le projet (`.bobine/roles/`, partagé par git). Pour faire appel à un rôle, tapez `@` dans la
  saisie (les rôles viennent en tête) ou cliquez-le dans la section « Équipe » de la barre
  latérale : il devient un jeton, la ligne « Partira à… » dit où ira le message, et l’envoi lance
  une conversation fille par rôle cité, en parallèle. L’agent connaît aussi vos rôles et peut
  proposer de leur confier un travail. Les rôles en lecture seule travaillent dans votre dossier
  sans rien y écrire : Bobine refuse leurs écritures et signale tout changement du dossier (pour
  un agent qui écrit sans demander, la lecture seule n’est que demandée, et c’est dit). Modifiez,
  désactivez ou supprimez-les dans Réglages › Rôles, qui signale aussi un rôle du projet qui en
  remplace un autre et les fichiers écartés.

### Amélioré

- Conversations filles : l’agent les propose de lui-même quand elles servent — plusieurs tâches
  indépendantes, un long travail à suivre à part, une relecture ou un audit par un regard neuf —
  sans qu’il faille insister ; un court rappel le lui redit après un résumé de la conversation et
  à la reprise d’une conversation (sauf réglage « Jamais »).

## 1.0.0-beta.1 — 10 novembre 2026

Première bêta publique de Bobine : attendez-vous à des aspérités, et signalez-les sur GitHub.
L’app n’est pas encore notarisée par Apple : macOS demande une étape de plus pour l’ouvrir (voir
le README).

### Nouveau

- IBM Bob : sur une carte de commande, « Pour tous les projets » (replié en bas de la carte) ajoute
  la commande — ou, pour une commande enchaînée, les parties choisies — aux commandes autorisées
  ou refusées partout, comme dans Bob IDE ; la carte en cours reçoit aussi votre réponse. Ces
  règles sont celles de Bob IDE et Bob Shell : un refus s’applique tout de suite, même dans une
  conversation ouverte ; une autorisation aussi si « Commandes de la liste » était déjà activé,
  sinon à partir de la conversation suivante, comme les groupes.
  La première autorisation active aussi « Commandes de la liste », et c’est dit ; un préfixe d’un
  seul mot est signalé, et se confirme dans les Réglages. Une commande refusée partout n’est pas
  non plus lancée par les outils de Bobine (terminal, serveurs, compilations).
- Réglages › Agents › IBM Bob › Approbations : les groupes approuvés pour toutes les
  conversations, l’accès hors du dossier, les commandes autorisées et refusées (ajouter, modifier,
  retirer). Un fichier de réglages de Bob illisible n’est jamais réécrit ; Bobine garde une copie
  (`settings.json.bobine.bak`) avant chaque changement.

### Amélioré

- Cartes d’autorisation : avec Bob, « Toujours dans cette conversation » dit la portée du choix
  (une commande et chacune de ses parties, toutes les modifications de fichiers) ; avec un autre
  agent, la carte ne promet rien de plus que « c’est l’agent qui décide ». Le dossier de la
  conversation, dans une commande, est montré par une pastille (chemin entier au survol). La liste de
  tâches montre ses tâches (faite, en cours, à faire) et leur compte ; un outil MCP montre ses
  arguments ; une carte à risque dit pourquoi « Toujours » n’est pas proposé.
- À propos de Bobine : une ligne discrète rappelle que Bobine est un projet indépendant, non
  affilié à IBM.
- Les textes de licence sont livrés avec l’app (dossier `licenses` des ressources) : ceux de
  Bobine, d’Electron et de Chromium, de la police du terminal, et les avis complets de chaque
  composant tiers embarqué.

### Corrections

- Quand l’agent retire lui-même sa demande d’autorisation (Bob le fait pour les autres demandes
  déjà autorisées par un « Toujours »), la carte disparaît sans bruit et la pastille d’attente de la
  liste des conversations aussi, au lieu de rester à attendre une réponse inutile.
- Réglages › Confidentialité › Autorisé sans demander : « Updating todo list » s’affiche « Mise à
  jour de la liste de tâches ».
- Dans les libellés de cartes, votre dossier personnel est abrégé en `~` (le bloc de la commande à
  autoriser reste entier).

## 0.11.2 — 9 novembre 2026

### Amélioré

- Cartes d’autorisation : une commande ou une modification qui écrit hors du dossier de la
  conversation, dans un fichier caché de votre dossier personnel (`~/.zshrc`…) ou dans un dossier
  du système, ou qui demande les droits d’administrateur (`sudo`), est signalée par un bandeau
  ambré, et « Toujours autoriser » n’y est plus proposé. C’est un avertissement, pas une garantie.
  Sur les autres cartes, une note rappelle que c’est l’agent qui décide ce que couvre « toujours ».
- Quand l’agent atteint son nombre maximal d’étapes, une carte le dit et propose « Continuer ». S’il
  refuse ensuite tout message sans rien faire (Bob compte sa limite sur toute la session), la carte
  propose « Rouvrir la session et continuer » ou « Nouvelle session avec le résumé », au lieu de
  vous laisser bloqué ; un message en attente n’est plus envoyé tout seul pour se faire refuser.
- Onglet Session, « Modifications » : deux lignes qui ne se confondent plus. « Conversation » dit
  ce que la conversation a modifié (« Aucune » pour une conversation neuve), « Dossier » ce qui
  n’est pas commité dans le dossier ; chacune ouvre sa vue de l’onglet Modifications.

### Corrections

- Modèle dont le fournisseur n’est pas connecté : la carte dit « Le modèle … n’a pas répondu »
  au lieu de « Connexion expirée », et propose « Choisir un autre modèle » (votre message repart
  aussitôt avec lui, une fois) ou « Se connecter ». Le modèle refusé est marqué « connexion à
  faire » dans la liste des modèles ; la conversation affiche « Modèle refusé ».
- Sous une carte de connexion, l’icône « Réessayer » du message n’est plus affichée : elle ouvrait
  une nouvelle branche qui échouait de la même façon. Son nom devient « Réessayer dans une nouvelle
  branche ».
- Quitter Bobine pendant le Diagnostic (essai d’un agent en cours) ou pendant la lecture du
  quota ne laisse plus d’agent ni de `bob chat` en marche après l’app.
- Connexion par SSO (accueil et carte « Connexion requise ») : si rien ne se passe après la
  connexion dans le navigateur, « Réessayer » relance la vérification au lieu d’attendre sans fin.
- Clé d’API : l’enregistrement n’est plus silencieux quand le trousseau macOS attend une
  autorisation. Bobine dit qu’il attend la fenêtre du trousseau ; sans réponse en 60 s, la clé
  n’est pas enregistrée, la valeur saisie est gardée et « Réessayer » est proposé.
- Le bouton Arrêter de la zone de saisie a maintenant un nom (« Arrêter la réponse ») pour les
  lecteurs d’écran et les outils d’accessibilité ; il n’avait que son icône.
- Plafond de Bobcoins : quand la lecture du quota avait échoué (Bob pas encore connecté au
  lancement), il n’apparaissait plus de la session, même après la connexion par SSO. Il est
  maintenant relu dès que Bob se montre prêt (conversation ouverte, essai de connexion réussi).
- Cartes « Connexion requise » et « Connexion expirée », accueil, Diagnostic : le bouton de
  connexion de Bob s’appelle « Se connecter par SSO » (et non plus « Log in with SSO » en
  anglais).

## 0.11.1 — 8 novembre 2026

### Amélioré

- Onglet Session, « En cours » : un terminal n’y apparaît plus dès qu’il est ouvert, seulement
  pendant qu’une commande y tourne (`npm run dev`, `sleep 30`…), sous le nom de la commande et
  avec sa durée depuis son lancement. Arrêter interrompt la commande sans fermer le terminal.
- Cartes d’autorisation plus lisibles : le fichier est nommé par rapport au dossier de la
  conversation (« notes.md », « src/…/notes.md », hors du dossier avec « ~ »), un chemin trop long
  est coupé par le début, jamais le nom du fichier, et le chemin entier s’affiche au survol. Un
  nouveau fichier est annoncé comme tel : « Création de notes.md », « Autoriser la création de ce
  fichier ? ». Pour une commande, le dossier n’est plus répété sous la commande ; celui de la
  conversation se lit « Dans projet » (« Dans projet/src » pour un sous-dossier), un dossier
  extérieur reste montré en entier avec son avertissement, et « Copier » reste en haut à droite.
  Sur la ligne de l’outil et dans Modifications aussi, le dossier est coupé avant le nom du
  fichier : son extension reste visible.

### Corrections

- Connexion de Bob expirée en pleine conversation : au lieu de l’erreur brute « Request Failed —
  Invalid or expired API key », la carte « Connexion expirée » s’affiche (se reconnecter par SSO
  ou utiliser une clé d’API), puis votre message est renvoyé une fois, dans la même conversation.
- Terminal : les icônes des invites (powerlevel10k, starship, oh-my-posh…) s’affichent au lieu de
  carrés vides, sans rien installer : Bobine apporte une Nerd Font (MesloLGS Nerd Font).
  Les lettres gardent la police choisie dans Réglages › Apparence.
- OpenCode : les fichiers qu’il crée comptent désormais dans Modifications › Conversation et
  dans le résumé des modifications en haut de la conversation (seules les
  modifications de fichiers existants y étaient), en direct comme à la réouverture.

## 0.11.0 — 7 novembre 2026

### Nouveau

- Mémoire commune à tous les agents : un agent peut proposer de retenir ce que vous lui apprenez
  (une préférence, une correction, le contexte d’un projet). Rien n’est gardé sans votre accord :
  chaque proposition arrive en carte « Retenir ce souvenir ? » dans la conversation, avec le texte
  entier, et la conversation continue en attendant. Les souvenirs retenus sont donnés aux agents au
  début de chaque conversation du projet, quel que soit l’agent. Une proposition faite juste après
  la lecture d’une page ou qui contient une commande à exécuter est signalée. Réglages › Mémoire :
  lire, modifier, déplacer, supprimer, exporter ; la mémoire se désactive sans rien effacer.

- **Aide de Bobine** (menu Aide, ⌘?) : le guide de l’utilisateur dans une fenêtre à part, posée à
  côté de la conversation, dans la langue de l’interface et sans réseau. Un sommaire, une recherche
  qui répond pendant la frappe et montre aussitôt la page du résultat choisi (↑↓, ↩, Échap), mots
  trouvés surlignés, et la page des
  raccourcis clavier tirée du vrai menu. De petits « ? » ouvrent l’aide à la bonne section :
  préparation d’un worktree, « Faire relire », tâches planifiées, aparté, et plusieurs sections
  des Réglages (dont Mémoire et la Corbeille). Le guide décrit aussi la mémoire commune, la
  corbeille, la sauvegarde, l’avis de version d’un agent et le bandeau « l’agent n’a rien
  envoyé ».
- **Astuces de Bobine** : au plus une par jour, au bon moment, sur le bord haut de la saisie (une
  question à côté pendant que l’agent travaille, un contexte presque plein, le même message un
  troisième jour, à planifier en un clic) ou au pied de la vue Git (un gros changement à faire
  relire avant de fusionner). × la ferme pour aujourd’hui, « Ne plus
  montrer » pour toujours ; une fonction déjà utilisée n’a plus d’astuce. Réglages › Général ›
  Astuces de Bobine les coupe toutes, et « Tout réafficher » rend celles qu’on a masquées.
- GitLab, y compris auto-hébergé : sur un dépôt GitLab, la vue Git propose « Ouvrir une MR » à la
  place de « Ouvrir une PR » (avec `glab`, la GitLab CLI, connecté à l’hôte) : la branche est
  poussée, la merge request ouverte vers la branche de base et son lien affiché (court : « demo/app!1 ») ; une MR déjà
  ouverte est retrouvée, et « Pousser vers la MR » apparaît après de nouveaux commits. Quand ça ne
  marche pas, le message dit quoi faire : `glab` absent ou pas connecté à l’hôte, hôte injoignable
  (VPN), certificat refusé, pas les droits, branche protégée. Le suivi du pipeline n’est pas encore
  là (GitHub seulement). Un dépôt ni GitHub ni GitLab garde
  le bouton de GitHub, comme avant, jusqu’à « Actualiser » : la vue Git dit alors pourquoi il n’y
  a pas de PR, et le bouton disparaît. Rien n’est envoyé à un hôte inconnu.
- Corbeille : une conversation supprimée y reste 30 jours (Réglages › Données), d’où elle se
  restaure, ou s’efface tout de suite. « Supprimer aussi chez l’agent » n’est plus coché d’office,
  et n’est proposé que si l’agent sait le faire.
- Sauvegarde complète : conversations, réglages, autorisations, tâches planifiées, consommation et
  mémoire (pas les clés d’API). « Restaurer une sauvegarde… » la remet en place après confirmation ; ce
  qu’il y avait avant est gardé à côté et se restaure de la même façon.

### Amélioré

- Vue Git d’un worktree : une seule issue à la fois sous les boutons (la dernière action ;
  « Actualiser » l’efface) ; le lien d’une PR ou d’une MR ouverte est court et cliquable
  (`owner/repo#12`, `groupe/projet!1`) ; « Ouvrir une PR » grisé se voit grisé, et sa raison est
  dite dessous ; sur un dépôt sans dépôt distant, plus de bouton « Ouvrir une PR ».
- Premier lancement : un accueil court vous mène à une première réponse — choisir un agent parmi
  ceux trouvés sur ce Mac (ou savoir comment en installer un), le connecter, choisir un dossier
  (ou en créer un d’essai), puis vérifier qu’il répond par un message très court, au coût affiché et gardé dans « Mon
  activité ».
  Chaque étape dit clairement ce qui ne va pas (agent absent, connexion expirée, réseau,
  plantage) ; l’accueil se passe à tout moment et ne revient jamais une fois fini.
- Quand votre agent (IBM Bob, OpenCode) a une version plus récente que celles essayées avec
  Bobine, un avis discret le dit une fois dans la conversation, avec un lien vers le Diagnostic ;
  une version plus ancienne donne un avertissement, une fois aussi. Rien ne bloque. Un agent qui
  parle une version du protocole ACP que Bobine ne connaît pas ne démarre pas, et l’app dit quoi
  mettre à jour.

### Corrections

- Sécurité : « Autoriser cette commande ? » montre désormais la commande entière, telle que
  l’agent la lancera, avec son dossier et « Copier », ses caractères invisibles rendus visibles ; une commande longue défile dans la carte, et
  la ligne de l’outil donne toute la commande au survol. Avant, avec IBM Bob, la carte restait vide
  et la fin de la commande était invisible.
- Message de commit proposé : il ne parle plus que des fichiers cochés et suit les cases cochées
  ou décochées tant que vous ne l’avez pas retouché ; le curseur est à la fin ; un titre de
  conversation trop long laisse place à un résumé des fichiers (« update app.js ») plutôt qu’à un
  sujet coupé.
- Libellés plus justes : un outil de Bobine appelé par OpenCode dit ce qu’il fait (« Propose de
  retenir : … », « Relit 2 souvenirs ») au lieu de « execute » ; les options d’autorisation d’un
  agent (« Allow once », « Reject »…) s’affichent dans la langue de Bobine ; l’agent porte partout
  le même nom, celui de Réglages › Agents (« IBM Bob », plus « Bob » ici et « IBM Bob » là) ; dans
  Réglages › Données, un dossier récent au chemin long garde son nom entier, le début du chemin est
  coupé au milieu.
- Lecture du budget d’IBM Bob : un seul dossier de travail par Mac, propre à Bobine (dans
  `~/Library/Caches/Bobine`), au lieu d’un par profil ; chaque profil temporaire ajoutait sinon un
  dossier de plus à ceux que Bob retient comme approuvés. Quand Bob n’est pas connecté, la lecture
  abandonne au bout de 20 s au lieu de 60, puis n’est plus retentée au lancement pendant 12 heures,
  et jamais avec des agents neufs (`--agents-neufs`).
- Un très gros diff de l’agent (un `package-lock.json` réécrit, des milliers de lignes) ne fige
  plus Bobine : la conversation s’ouvre aussitôt, et le diff n’est calculé qu’en dépliant sa carte.
  Au-delà d’un certain nombre de changements, il montre l’ancien texte puis le nouveau, en entier.
- Les longues conversations s’ouvrent bien plus vite : la fin s’affiche d’abord, les messages plus
  anciens apparaissent en remontant. La recherche dans la conversation, le sommaire et « Aller en
  bas » voient toujours toute la conversation.
- Une réponse qui écrit un long bloc de code ne saccade plus pendant qu’elle s’affiche.
- Très gros diff ou très longue sortie de commande dépliés : Bobine en montre le début du diff
  (l’ancienne version puis la nouvelle quand le fichier a trop changé) ou la fin de la sortie,
  avec « Afficher tout » et, pour une sortie, « Copier tout » ; au-delà de 50 000 lignes,
  « Ouvrir dans l’éditeur ». Les nombres de lignes s’écrivent « 20 000 ».
- Quand l’agent n’a rien envoyé depuis 5 minutes pendant une réponse, un bandeau le dit, sans
  rien couper : « Attendre » ou « Arrêter ». Un message, une action de l’agent ou des
  modifications qui ne peuvent pas s’afficher sont remplacés par une ligne qui le dit ; le reste de
  la conversation, le panneau et les réglages restent utilisables (« Réessayer » pour un panneau ou
  une page). Un problème interne de Bobine est signalé en haut de la fenêtre au lieu de passer
  inaperçu. Après un arrêt inattendu, Bobine le dit au lancement suivant et range un rapport sur le
  Mac, sans rien envoyer. Si l’interface s’arrête trois fois en une minute, Bobine propose de se
  relancer sur l’accueil au lieu de rester sur une fenêtre blanche.
- Quitter Bobine arrête tout ce qu’elle a lancé, même un agent qui ne répond plus, une compilation
  ou le flux vidéo d’un simulateur, et les commandes que l’agent a mises en arrière-plan avec lui (un
  processus que l’agent détache lui-même, comme un serveur, continue). Un agent qui plante n’abandonne plus derrière lui la commande qu’il avait lancée. Un agent dont la connexion se coupe est arrêté avec une
  explication claire. Si git n’est pas installé, Bobine le dit et donne la commande à copier. Les
  avis colorés de la conversation sont plus lisibles.


- Un profil ouvert par une version plus ancienne de Bobine ne perd plus les réglages qu’elle ne
  connaît pas. Un profil écrit par une version plus récente s’ouvre en lecture seule : les
  conversations se relisent, rien n’est enregistré ni envoyé, et Bobine propose de se mettre à
  jour.
- Liste des conversations illisible : elle est refaite à partir des conversations sur le disque,
  au lieu de repartir vide.
- Réglages ou autorisations illisibles : mis de côté et signalés, au lieu d’être remplacés en
  silence.
- Disque plein : Bobine le dit en clair, ne laisse plus de fichiers temporaires qui reprenaient la
  place libérée, et enregistre dès que de la place revient. En quittant, elle prévient au lieu de
  perdre les derniers messages (ou le dit au lancement suivant après un arrêt du Mac).

## 0.9.1 — 7 novembre 2026

### Corrections

- Fenêtre étroite, panneau ouvert : les onglets du panneau passent en icônes plutôt que d’être
  coupés au bord, l’onglet ouvert garde son ✕, et ceux qui ne tiennent plus vont dans le menu « + »
  (« + 3 »), sous « Onglets ouverts » ; dans la saisie, le choix de l’agent montre son nom
  entier ou son icône, plus jamais un chevron seul ou un nom tronqué.
- « Réinitialiser Bobine » marche dans l’app installée : avant, elle se fermait et une autre Bobine
  s’ouvrait sans rien mettre à la corbeille. Si les données ne peuvent pas aller à la corbeille,
  rien n’est supprimé et Bobine le dit au lancement suivant. Fermer une Bobine sur un profil
  temporaire n’ouvre plus une autre Bobine. Une Bobine ouverte sur un autre dossier de données
  (`--user-data-dir`) se rouvre sur ce dossier après la réinitialisation, plus sur le profil
  habituel.
- Un fil de conversation enregistré dans un format que Bobine ne reconnaît pas (par exemple écrit
  par une version plus récente) est mis de côté, comme un fichier abîmé, au lieu d’être remplacé
  par un fil vide.
- Suivi de la pull request : un commit fait par l’agent ou dans un terminal est vu dès la fin du tour, au retour dans la fenêtre ou sur « Actualiser » (« Pousser vers la PR » apparaît). Après `gh auth login`, la carte arrive aussitôt. Juste après un push, la carte suit la CI de près : « Contrôles en attente » tant que GitHub ne les a pas signalés, puis « en cours ». Cochée, « Fusionner quand tout est vert » dit ce qu’elle attend (contrôles, conflit, relecture, brouillon, règles de la branche sur GitHub). Sans CI détectée, la carte le dit et propose « Fusionner maintenant ». La note « envoyé à l’agent » s’efface quand les contrôles changent, et l’extrait de journal envoyé à l’agent n’a plus de codes de couleur. Après une PR fusionnée, « Nettoyer » supprime aussi la branche sur GitHub (pas si elle a reçu des commits depuis).
- Après « Nettoyer » un worktree, la conversation affichée et les suivantes partent du dépôt d’origine, plus du dossier supprimé. Plus généralement, une nouvelle conversation ne part jamais d’un dossier qui n’existe plus : elle repart du dépôt ou du dernier dossier connu, et le dit. « Nouveau worktree » depuis un dossier disparu le dit tout de suite.
- « Committer » marche aussi quand un fichier a été supprimé par `git rm` (la suppression était déjà indexée) : avant, git refusait le commit. Après « Fusionner maintenant » sur une PR sans CI, la note dit « sans CI détectée » au lieu de « tout était vert ».
- Onglets du panneau de droite : un onglet montre son nom entier ou son icône seule (nom en
  infobulle), jamais un bout de mot ; le ✕ de l’onglet actif n’est plus rogné.
- Modifications : « Conversation · Git » reste sur une ligne, c’est le nom de branche qui se
  raccourcit ; la vue « Git » choisie revient après une fenêtre rétrécie puis élargie.
- La page Tâches planifiées n’affiche plus le panneau de la dernière conversation ; sur ses
  cartes, fréquence, agent et dossier forment une seule ligne.
- Réglages › Apparence : les vignettes des thèmes passent à la ligne dans une fenêtre étroite ou
  agrandie au zoom, au lieu de sortir de la carte.
- Réglages : la section survolée ne se confond plus avec la section ouverte.
- Mon activité : sans échange sur la période, coût et jetons affichent « — » plutôt que « non
  communiqué ».
- Une infobulle ne reste plus affichée après le clic : celle de « Autres outils » recouvrait le
  champ d’adresse du navigateur.

- Réglages : les encarts sous un réglage (langue de macOS, commande `bobine`…) font désormais
  partie de leur ligne, sans filet collé au-dessus, sur un fond dans la teinte du thème ; les
  mises en garde gardent leur teinte d’avertissement, et l’avertissement de la fenêtre rapide
  s’affiche sous la fenêtre rapide (et non plus sous « Éditeur »).
- Connexion d’un agent expirée en pleine conversation (OpenCode : `opencode auth login`) : au lieu
  d’une erreur brute en anglais et d’un agent « Prêt », le fil dit que la connexion a expiré, l’agent
  passe à « Connexion expirée » et une carte donne la commande à lancer dans le terminal de Bobine.
  « Réessayer » renvoie ensuite le message refusé, une seule fois, dans la même conversation ; si
  l’agent avait déjà lancé des outils, la carte le dit.
- Menu des modèles : la recherche trouve aussi un modèle par son identifiant (`gpt-6.1-sol`), pas
  seulement par son nom.

### Amélioré

- Le panneau de droite glisse en s’ouvrant, les cartes qui attendent une réponse (autorisation,
  question, aparté, préparation du worktree) arrivent en douceur, les blocs du fil se déplient sans
  à-coup et le bouton d’envoi répond au clic. Rien ne bouge si macOS demande de réduire les
  animations.
- Sous la dernière réponse, une ligne de bilan : « Terminé en 42 s · 2 fichiers +6 −1 · ≈ 0,12 $US ».
- Le bouton « Aller en bas » dit combien de blocs sont arrivés pendant que vous relisiez plus haut.
- « Copier » : partout le même retour, une coche verte et « Copié ».
- Les infobulles des boutons qui ont un raccourci le montrent (« Afficher le panneau ⌘J »).
- Écrans vides soignés : Mon activité avant le premier échange, Tâches planifiées sans tâche,
  recherche des réglages sans résultat.
- Une nouvelle conversation s’ouvre avec sa barre de saisie en place, sans décalage.

## 0.9.0 — 6 novembre 2026

### Nouveau

- Après « Ouvrir une PR », la vue Git du worktree suit la pull request : contrôles de la CI (en
  cours, réussis, en échec, chacun avec son lien), commentaires, avis de relecture et conflit avec
  la base ; une ligne « Pull request » dans l’onglet « Session ». « Corriger les contrôles en
  échec » envoie à l’agent les contrôles en échec et un extrait de leur journal. Deux cases,
  décochées par défaut : « Corriger d’office » et « Fusionner quand tout est vert » (avec la méthode que le dépôt permet : commit de fusion, squash
  ou rebase). Une PR ouverte, « Ouvrir une PR » devient « Pousser vers la PR ». Il faut la
  commande `gh` connectée à GitHub ; sans elle, rien ne change.
- Tâches planifiées : une page « Tâches planifiées » (barre latérale, sous « Mon activité »)
  enregistre une consigne, un dossier, un agent et une fréquence (une fois, chaque jour, jours de
  semaine, toutes les N heures). À l’heure dite, Bobine ouvre une nouvelle conversation (au besoin
  dans un nouveau worktree) et envoie la consigne ; elle est marquée d’une petite horloge dans la
  barre latérale. Chaque tâche montre son coût par exécution (et par jour quand elle tourne
  plusieurs fois par jour) et peut avoir son plafond ; une exécution ne part jamais tant que la
  précédente tourne, et les échéances manquées (Mac en veille, Bobine fermée) ne sont pas rejouées :
  au plus un rattrapage. Les tâches ne tournent que Bobine ouverte, et une demande d’autorisation
  attend toujours votre réponse.
- « Faire relire… » dans l’onglet Modifications (et sur chaque fille de la vue « Filles ») : un
  autre agent — celui de la conversation par défaut, à confirmer ou changer, son coût affiché —
  relit le travail sans rien modifier, les erreurs d’abord puis ce qui se simplifie. Ses remarques
  arrivent sur les lignes du diff, avec leur gravité ; vous retirez celles qui ne servent pas et
  envoyez les autres à la conversation relue, comme vos propres remarques. Bobine vérifie que le
  dossier n’a pas changé pendant la relecture.
- Un nouveau worktree (conversation « dans un worktree » ou conversation fille) peut être prêt
  à l’emploi : les fichiers ignorés par git listés dans `.worktreeinclude` (`.env`, par exemple)
  sont copiés depuis le dossier d’origine, et la commande `setup` de `.bobine/worktree.json`
  (par exemple `pnpm install`) y est lancée, avec son état et sa sortie dans le fil ; sa commande
  `archive` est lancée avant la suppression du worktree. La carte montre les deux commandes
  (« à la création », « à la suppression ») et Bobine demande votre accord une fois par dépôt
  (« Autoriser et lancer »), de nouveau si une commande change, même entre l’affichage et votre
  clic. Un message envoyé pendant la préparation est signalé sur la carte et part à sa fin ;
  « Arrêter » et « Continuer sans attendre » pendant la commande, « Continuer sans préparer »
  avant l’accord. Une tâche planifiée n’attend pas l’accord : elle part sans la préparation, et
  son historique le dit. La liste des fichiers copiés se déplie. Accords révocables dans
  Réglages › Confidentialité.
- Une conversation peut voir plusieurs dossiers : dans l’onglet « Session », « Ajouter un
  dossier… » donne à l’agent un autre dossier en plus du dossier de travail (une bibliothèque, le
  serveur d’une app…), et la croix le retire. Proposé seulement avec un agent qui le prend en
  charge (OpenCode, pas IBM Bob pour l’instant) ; sa session repart aussitôt avec la nouvelle
  liste, sans perdre le fil, et le message suivant dit à l’agent quels dossiers il a en plus.
- Aparté : `/btw` suivi d’une question (ou ⇧⌘A, menu Conversation › Aparté…) pose une question à
  côté, même pendant que l’agent travaille ou avant le premier message. Le même agent y répond dans une session à part, en
  lecture seule, dans une carte au-dessus de la zone de saisie : rien n’est ajouté à la conversation
  ni à ce que l’agent en retient. Par défaut l’aparté ne reçoit rien de la conversation ; une case
  joint l’échange récent, avec son coût estimé en jetons. Son coût est compté dans celui de la
  conversation, et « Ajouter au fil » recopie la question et la réponse dans la zone de saisie,
  sans les envoyer.

### Amélioré

- Bobine parle aux agents avec la dernière version du protocole ACP (SDK 2.4), sans rien changer
  à ce que vous voyez avec IBM Bob et OpenCode.

## 0.8.0 — 6 novembre 2026

Disponible pour macOS (Apple Silicon). La préversion Linux sera publiée ultérieurement.

### Nouveau

- Un onglet « Session » en tête du panneau de droite résume la conversation d’un coup d’œil :
  agent, modèle, mode, dossier et branche (modèle et mode se changent d’un clic) ; la place
  occupée dans le contexte, par catégorie (messages, outils de Bobine, autres serveurs MCP,
  agent, libre), en estimation et sans aucun coût ; les modifications du dépôt ; ce qui tourne
  (terminaux, serveurs de dev, sous-agents en arrière-plan, conversations filles) avec sa durée et
  un bouton Arrêter. Le panneau s’ouvre de lui-même sur cet onglet quand la fenêtre le permet, et
  reste fermé dans une conversation où vous l’avez fermé.
- Les nombres de jetons s’écrivent en format court dès 1 000 (« 1,2k », « 122,9k », « 1,2M »),
  dans la puce de consommation, Mon activité et l’onglet « Session ».
- Compatible avec IBM Bob 2.0.9 : quand Bob demande d’accepter sa licence au premier message, le
  formulaire s’affiche dans la conversation ; s’il est refusé, Bobine explique quoi faire au lieu
  d’afficher l’erreur brute. Une nouvelle conversation réglée sur le mode Plan démarre directement
  dans ce mode avec Bob.
- Le coût d’une conversation compte toutes ses sessions : après une session perdue (IBM Bob efface
  ses tâches au bout de 30 jours) ou un passage à un autre agent, le compteur de la saisie et le
  plafond de coût n’oublient plus ce qui a été dépensé avant ; le détail montre « Cette session »
  et, dans une autre devise, ce qu’a coûté l’autre agent.
- Nouveau thème Fjord, dans Réglages › Apparence : des gris bleutés calmes, en clair (« Fjord ») et
  en sombre (« Fjord nuit »), avec les mêmes six couleurs d’accent.
- Une seule couleur pour agir : le bouton de l’action principale (Autoriser, Fusionner,
  Enregistrer…) prend la couleur d’accent partout, les actions secondaires gardent un contour, et
  Refuser ou Annuler ne sont plus que du texte. Pendant une réponse, le bouton Arrêter devient un
  carré discret au lieu d’un carré blanc en sombre ; Envoyer reste gris tant qu’il n’y a rien à
  envoyer. Les coins arrondis suivent une même échelle dans toute l’app.
- Les comptes rendus des conversations filles sont plus légers dans le fil de la mère : repliés sur
  deux lignes (titre et coût, puis la première phrase), ils se déplient pour montrer la réponse, la
  branche, les fichiers modifiés et le nombre d’échanges. « aucun fichier modifié » devient « rien
  modifié », et l’extrait ne s’efface plus quand il est court (plus de bandeau vide).

### Corrections

- Electron 45.2.3 (Chromium 156.0.8078.80) : correctifs de sécurité de Chromium.
- Zone de saisie dans une conversation étroite : l’invite et le texte tapé ne sont plus coupés à mi-hauteur quand ils passent sur une ligne de plus.
- Le fil ne défile plus de côté : un lien, un chemin ou un mot très long passe à la ligne, seuls le code, les diffs, les tableaux et les terminaux défilent dans leur cadre ; sur une longue conversation, le sommaire reste court (un trait pour plusieurs messages) et sa liste s’ouvre sur le message lu.
- Fenêtre réduite avec le panneau de droite ouvert : le panneau rétrécit pour laisser 500 px à la conversation, se replie s’il ne tient plus et revient quand la fenêtre s’élargit ; la conversation n’est plus écrasée.

## 0.7.0 — 30 octobre 2026

Disponible pour macOS (Apple Silicon). La préversion Linux sera publiée ultérieurement.

### Nouveau

- Dans une conversation mère, l’onglet Modifications a une vue « Filles » : les worktrees de ses
  conversations filles, avec leur état, leur branche, ce qu’elles ont modifié et l’avis de la mère ;
  un clic les ouvre dans le Finder, dans votre éditeur ou dans leur conversation.
- Le clic droit ouvre un menu réduit à l’essentiel : dans la saisie, les corrections d’orthographe
  puis Couper, Copier, Coller et Tout sélectionner ; sur un texte sélectionné, un lien ou une image,
  Copier.
- Un lien vers une adresse de votre Mac (`http://localhost:3000`…) s’ouvre dans le navigateur
  intégré du panneau (⌥-clic : dans celui du Mac) ; les autres liens web s’ouvrent dans le
  navigateur du Mac.
- Densité compacte (Réglages › Apparence) : moins d’espace entre les messages, dans les cartes
  d’outils et entre les lignes de la barre latérale.
- Mode présentation, pour une démo ou un partage d’écran (menu Affichage ou Réglages › Apparence) :
  texte de la conversation agrandi, dossier personnel abrégé en `~`, coûts et quota masqués,
  bannières et sons coupés. Une pastille le rappelle ; il n’est pas gardé au lancement suivant.
- Le dossier sous la zone de saisie a un vrai menu : « Afficher dans le Finder » (« dans le
  gestionnaire de fichiers » sous Linux), « Copier le chemin » et « Ouvrir un terminal ici », qui
  ouvre le terminal de Bobine dans ce dossier.
- La commande `bobine` : dans un terminal, `bobine .` ouvre une nouvelle conversation dans le
  dossier courant, et `bobine . "premier message"` écrit aussi ce message dans la zone de saisie
  (il n’est jamais envoyé tout seul). Réglages › Général › « Commande bobine » l’installe et la
  désinstalle.
- Un long texte collé (plus de 40 lignes ou de 4 000 caractères) devient une pièce jointe
  « Texte collé · N lignes » : un clic l’affiche, et « Remettre dans la saisie » le replace dans
  le message.
- Le brouillon garde ses pièces jointes quand vous changez de conversation, et après un
  redémarrage (fichiers, textes collés, et images tant qu’elles restent légères).
- Bobine respecte les fichiers d’exclusion de l’agent (pour IBM Bob : `.bobignore`, `.gitignore`
  et `.env`) : la mention `@` ne propose plus ces fichiers, `@git-changes` les saute en le disant,
  et en joindre un demande confirmation.
- Le fil de conversation montre la durée de chaque tour sous la réponse de l’agent (« 2 min 14 s »),
  et vos messages envoyés se copient comme les réponses.
- Un clic sur une image d’un message ou sur une capture d’outil l’affiche en grand (Échap ferme) ;
  elle se glisse directement vers le Finder.
- « Ouvrir dans VS Code » (ou Cursor, Zed, IntelliJ IDEA et les IDE de JetBrains) sur un fichier
  d’une carte d’outil, d’un diff ou d’un lien : le fichier s’ouvre à la bonne ligne. L’éditeur se
  choisit dans Réglages › Général, parmi ceux installés sur le Mac.
- En rouvrant une conversation laissée depuis plus d’un jour, une carte « Où en était-on ? »
  rappelle la dernière demande, les tâches faites et en cours, et les fichiers modifiés non
  commités. Bobine la construit seule : rien n’est envoyé à l’agent.
- Pendant que l’agent travaille : une commande qui ne rend plus rien depuis quelques minutes est
  signalée sur sa carte (« Aucune sortie depuis 3 min »), avec « Interrompre » ; le délai se règle
  dans Réglages › Conversations. Quand le contexte est presque plein, « Compacter » apparaît à
  côté de la puce orange de consommation. Et un plafond de coût pour les nouvelles conversations
  (Réglages › Conversations, désactivé par défaut ; modifiable dans le détail de la consommation de
  chaque conversation) arrête la réponse à la fin de l’outil en cours une fois dépassé, puis
  demande « Continuer » ou « Arrêter » ; au-delà, un nouveau message attend votre accord. En
  bobcoins pour Bob, en dollars sinon, en jetons pour un agent qui ne donne pas son coût.
- La conversation mère pilote ses filles comme un tech lead : elle peut suggérer l’agent de
  chaque fille, et son modèle quand l’agent le permet (OpenCode ; jamais avec Bob), avec sa
  raison : la suggestion attend votre confirmation sur la carte « Tâches proposées », où vous la
  gardez ou la changez. Elle lit un compte rendu court à chaque fin de tour, vérifie le travail
  elle-même, renvoie ses corrections à la fille, puis dit si la branche est prête à fusionner :
  « Recommandée » ou « Pas encore prête » sur la ligne de la fille. C’est toujours vous qui
  fusionnez : « Fusionner » ne prend d’abord que les filles recommandées, les autres après
  confirmation.

### Corrections

- Le DMG peut être construit sans télécharger d’outil auxiliaire supplémentaire : il utilise
  les outils de macOS. La fenêtre d’installation est simplifiée et garde le glisser-déposer
  vers Applications ainsi que l’installation proposée par Bobine.
- Cliquer une conversation de l’historique juste après « Nouvelle conversation » n’affiche plus
  d’erreur « Conversation inconnue ».
- Les onglets du panneau restent à leur place : un nouvel onglet s’ajoute à droite au lieu de
  s’intercaler et de décaler les autres.

## 0.6.0 — 27 octobre 2026

Disponible pour macOS (Apple Silicon). La préversion Linux sera publiée ultérieurement.

### Nouveau

- Les consignes données aux conversations filles sont consultables dans le fil de la mère :
  dépliez un lancement ou « Consigne pour… » pour lire le texte complet, y compris les demandes
  de correction. Elles restent repliées par défaut et sont conservées dans l’historique.
- La barre latérale garde les conversations à leur place : les filles restent sous leur mère,
  avec les mêmes liens arrondis, et les états se lisent par icônes avec infobulles. La section
  « À traiter » disparaît ; les notifications et le compteur du Dock restent disponibles. Une
  nouvelle fille apparaît dès la préparation de son worktree, même si son dossier était replié.
  La carte « Sous-tâches » aligne ses icônes et ses boutons ; les forks portent une icône au lieu
  du libellé « branche ».
  Le survol d’une conversation affiche une seule infobulle, également accessible au clavier.
- Réglages › Données › « Recommencer à neuf » : « Essayer Bobine comme neuve » ouvre une seconde
  Bobine sur un profil vide, effacé à sa fermeture (et, si vous le voulez, des agents comme sur un
  Mac neuf, qui redemandent leur connexion) ; « Réinitialiser Bobine » met tout ce qu’elle garde
  sur ce Mac dans un dossier daté de la corbeille, avec un LISEZ-MOI, puis la relance comme au
  premier lancement — ou la désinstalle. Vos projets et vos agents ne sont jamais touchés.
- Un bouton rouge survolé (Remettre à zéro, Supprimer…) reste rouge et lisible.
- Mon activité compare ce qui se compare : le graphique gagne « Temps » (le temps de travail par
  agent), et échanges et temps de travail passent en tête des chiffres. Une mesure qu’un agent ne
  communique pas le dit (« Jetons : OpenCode seulement. IBM Bob ne communique pas ses jetons. »),
  comme le chiffre « Jetons traités · OpenCode ». Filtrée sur un agent, la page ne montre plus que
  ses comptes (« IBM Bob sur ce Mac » seulement pour Bob).
- Annoter une page du navigateur ne la fige plus : en mode Annoter, la page défile et zoome comme
  d’habitude (molette, trackpad, pincement, ⌘+) et le clic pose la remarque, sans atteindre la
  page. L’élément visé est entouré au survol ; les épingles et leurs bulles restent accrochées à
  leur élément, et gardent leur taille quand la page est zoomée. On peut annoter plusieurs écrans :
  l’agent reçoit une capture par écran annoté, et le message dit quelle remarque est sur laquelle.
  « Envoyer à l’agent » regroupe les remarques en un message, avec les captures et les éléments
  visés. Échap quitte le mode Annoter ; les remarques restent jusqu’à l’envoi.
- Pendant que l’agent prépare un outil sans encore dire sur quoi (OpenCode écrit un patch pendant
  près de 40 s), la carte et l’indicateur disent « Prépare une modification… » (ou une commande, une
  lecture, une recherche) au lieu du mot brut « patch » ; le titre de l’agent reste en infobulle.
  Un tel outil interrompu ou en échec garde le nom de son genre : « Modification · interrompu ».
- Le temps de l’indicateur d’activité est celui de l’étape en cours (l’outil, le texte ou la
  réflexion du moment) et repart de zéro à chaque étape ; la durée du tour est dans son infobulle
  (« Tour commencé il y a 2 min 10 »).
- La consommation est désormais gardée : chaque échange avec un agent est noté sur ce Mac (agent,
  modèle, projet, jetons, coût avec son unité, durée), même si la conversation est supprimée ensuite
  ou continuée avec un autre agent.
- « Mon activité » (barre latérale, sous « Nouvelle conversation », ou ⇧⌘U) montre toute la
  consommation, toutes conversations confondues, à la place de la conversation : une grille
  d’activité sur les douze derniers mois (ou une année passée), comme celle de GitHub, puis la
  semaine, le mois ou l’année, ou le jour cliqué dans la grille ; l’agent ; les échanges, jetons
  traités, temps de travail et coût dans chaque unité (dollars et Bobcoins ne s’additionnent
  jamais), avec l’écart à la période d’avant ; un graphique par heure, par jour ou par mois, par
  agent ou par modèle ; les tableaux par modèle, par projet et des conversations qui ont le plus
  consommé (un clic l’ouvre). « Toute mon activité… », dans le détail de la consommation d’une
  conversation, y mène. Les échanges d’avant sont repris une fois depuis l’historique.
  « Exporter… » enregistre un CSV (une ligne par échange ou par jour, ou tout l’historique). Le
  quota du mois et la dépense d’IBM Bob sur ce Mac y sont désormais. La page reste lisible en
  fenêtre étroite, panneau ouvert compris.
- « Remettre à zéro… » la consommation enregistrée est dans Réglages › Données.
- « Rechercher » devient une loupe en haut de la barre latérale (⌘K ne change pas).
- Dans les graphiques, IBM Bob est en bleu et OpenCode en vert d’eau ; l’unité de Bob s’écrit
  « Bobcoins ».
- Réglages › Diagnostic prévient quand un agent annonce une version que Bobine n’a pas vérifiée
  (par exemple IBM Bob 2.0.7, vérifié avec 2.0.6) : ses fonctions propres peuvent ne pas marcher.
  La page de chaque agent dans Réglages › Agents liste les versions vérifiées.
- Réglages › Agents › « Ajouter un agent ACP… » : n’importe quel agent qui parle ACP se déclare
  sans toucher au code (nom, commande avec ses arguments, variables d’environnement, et au besoin la
  variable de sa clé d’API, saisie ensuite sur sa page et chiffrée dans le trousseau). Il a sa page
  comme les autres, avec « Modifier… » et « Supprimer cet agent ».
- Un agent qui ne sait pas reprendre une conversation (ou qui a perdu sa session) ne la fige plus
  en lecture seule après un redémarrage ou une panne : la conversation continue dans une nouvelle
  session, marquée « Nouvelle session avec … » dans le fil, et l’échange d’avant lui est transmis
  avec votre prochain message.
- La barre latérale est organisée en Épinglées, Récents (ou Dossiers) et Archivées, toujours
  en dernier et repliée par défaut. Chaque section et chaque dossier se replient d’un clic, et
  Bobine s’en souvient. Les boutons de création et de recherche restent accessibles en haut.
  En mode Dossiers, le dossier est le projet : les filles lancées dans un worktree restent sous
  leur mère. Un fork (« Repartir de ce message ») cite sa conversation d’origine dans son en-tête
  et son infobulle ; il est rangé comme une conversation indépendante. Le survol se distingue
  de la conversation ouverte.
- Le navigateur intégré se comporte comme dans Claude Code : la page défile à la molette, au
  trackpad et au clavier, et se remet en page quand on élargit la colonne ou agrandit le panneau.
  ⌘+, ⌘− et ⌘0 zooment la page quand elle a le focus (une puce « 110 % » dans l’adresse la remet
  à 100 % d’un clic), sans décaler la vue même quand l’interface est zoomée ; ⌘L, ⌘R, ⌘[ et ⌘]
  marchent dans la page. Une taille d’écran imposée par l’agent (mobile…) est réduite pour tenir
  entière dans le panneau, se signale dans l’adresse (un clic l’annule) et s’annule à la fin de
  son tour.
- Un nouvel outil du panneau, « Échanges ACP » (menu « + »), montre en direct les messages
  échangés entre Bobine et l’agent, dans les deux sens : heure à la milliseconde, méthode, détail,
  durée d’une réponse et taille. Un clic déplie le JSON brut ; les morceaux de texte d’un même
  message sont regroupés ; filtre, pause et copie en NDJSON. Les clés et jetons sont masqués, les
  2 000 derniers messages de la conversation restent en mémoire seulement, quel que soit le niveau
  du journal.
- Réglages › Diagnostic s’ouvre sur une carte « Journal » : `main.log` et `agents.log` avec leur
  taille et ce qu’ils contiennent, « Ouvrir » et « Afficher dans le Finder », puis le niveau du
  journal. Le chemin du dossier des journaux n’est plus écrit dans la section « Bobine ».
- Les réglages sont rangés en trois groupes de quatre onglets : Général, Apparence, Notifications,
  Raccourcis ; Conversations, Agents, Serveurs MCP, Commandes ; Confidentialité, Données,
  Diagnostic, Nouveautés. Chaque page présente ses réglages en cartes, sous un titre ; ce qui sert
  rarement est replié dans « Avancé ». La recherche retrouve toujours chaque réglage et le déplie.
  Nouveautés présente Bobine (icône, version), puis une ligne par version, la plus récente ouverte.
- Nouvelle page Apparence, avec un aperçu qui change pendant qu’on règle : le thème en un clic
  parmi cinq (Système, qui suit le Mac en Clair et Sombre, Clair, Sépia, Sombre, Nuit noire), six
  couleurs d’accent, police des réponses parmi
  celles installées sur le Mac, police et taille du code, police et taille du terminal, chacune
  prise parmi les polices à chasse fixe installées.
- Chaque agent a sa page dans Réglages › Agents : état, version, commande, « Relancer », ses clés
  d’API, ses fournisseurs de modèles, ce qu’il annonce et ce qui lui est propre. Le réseau
  d’entreprise passe dans « Avancé », avec un résumé de ce qui est défini.
- Quand la connexion tombe pendant une réponse (réseau coupé, proxy, limite de débit atteinte),
  Bobine réessaie tout seul : un bandeau dans le fil dit « Connexion perdue » et « Nouvelle
  tentative dans 8 s (3 sur 5) », votre message reste en attente et repart sans avoir à le
  renvoyer. Cinq tentatives, de plus en plus espacées (2 s à 32 s), et tout de suite si le réseau
  revient ou si le Mac sort de veille ; « Réessayer maintenant » n’attend pas, Échap ou Stop
  arrête. Après la cinquième, « Connexion impossible » et « Réessayer ». Un message écrit pendant
  l’attente part juste après.
- Electron 45 (Chromium 156, Node 24.22) : correctifs de sécurité de Chromium. Les clés d’API
  passent par l’accès au trousseau macOS non bloquant d’Electron ; celles déjà enregistrées restent
  lisibles.

### Corrections

- La progression des fusions reste visible pendant qu’une conversation fille résout un conflit.
- Quand la connexion de l’agent tombe en plein tour, l’outil qu’il venait d’annoncer ne reste plus
  « en cours » à côté de l’avis d’erreur : il est interrompu, et le reste à la réouverture. Un tour
  coupé par l’arrêt de l’agent compte désormais dans la consommation de la conversation.
- Un agent qui ne s’arrête pas quand on le lui demande est arrêté de force au bout de 3 s, et ceux
  laissés en marche par un plantage de Bobine sont arrêtés au lancement suivant (le journal dit
  lesquels). Le commit, la fusion et l’état git d’une conversation ne se gênent plus entre eux
  (« index.lock ») ; un verrou laissé par un autre programme est réessayé une fois, puis l’erreur
  de git est montrée en entier.
- Les couleurs suivent tout le thème : les blocs de code, la sortie des commandes et le terminal
  prennent les couleurs de Clair, Sombre, Sépia ou Nuit noire (fini le code toujours sombre), le
  terminal change de couleurs avec le thème et l’accent sans rouvrir l’onglet, et la fenêtre s’ouvre
  directement sur le fond du thème choisi. Sépia et Nuit noire ont leurs propres accents.
- Textes plus lisibles : les textes discrets, l’accent en lien, le texte posé sur l’accent et les
  couleurs du terminal (le jaune sur fond clair) atteignent tous le contraste recommandé (AA).
- La sortie d’une commande qui est du JSON s’affiche indentée, avec de vrais retours à la ligne dans
  les chaînes.
- Le message de commit proposé reprend le titre de la conversation coupé à un mot entier, sans finir
  sur « à une », avec « … ».
- Réglages › Conversation : les polices des réponses s’appellent « Sans serif » et « Serif » ;
  chercher « empattements » les trouve toujours.
- Réglages : plus de doublons. « Relire le PATH » n’est plus que dans Diagnostic (un lien y mène
  depuis Agents quand un agent manque), et À propos ne répète plus la version, Electron et le
  système, déjà dans la fenêtre « À propos » et dans Diagnostic. Les aides tiennent en une phrase,
  les textes des notifications et du compteur du Dock ne se contredisent plus, et « Comme
  maintenant » n’est plus coupé dans la liste de la nouvelle conversation.

### Limites connues

- Le renvoi spontané d’une remarque à une conversation fille dépend de l’agent et n’est pas
  garanti ; les consignes effectivement envoyées sont consultables dans le fil de la mère.

## 0.5.0 — 23 octobre 2026

### Nouveau

- Les conversations filles finies se fusionnent toutes d’un geste depuis la carte « Sous-tâches » de
  la mère : une phrase dit lesquelles sont prêtes, lesquelles travaillent encore, lesquelles touchent
  les mêmes fichiers et lesquelles ont des modifications non commitées ; « Fusionner les N dans
  main » les fusionne l’une après l’autre, dans l’ordre de lancement, avec l’état de chaque ligne en
  direct et « Arrêter ». Au premier conflit, la fille concernée le résout, puis la fusion reprend.
  « Puis nettoyer » archive ensuite les filles fusionnées et supprime leurs worktrees et branches.
- Quand le dossier principal a des modifications non commitées, la fusion (depuis la carte
  « Sous-tâches » ou la vue Git d’un worktree) ne part pas et dit pourquoi, fichiers à l’appui, avec
  « Committer d’abord » (message proposé, puis la fusion part) et « Mettre de côté » (les
  modifications sont rangées le temps de la fusion, puis remises, et le fil le dit). Les erreurs de
  git sont montrées en entier, plus seulement « Aborting ».
- « Committer » existe aussi dans la vue Git d’une conversation ordinaire, hors worktree : fichiers
  cochés, message proposé modifiable, « Défaire » tant que c’est le dernier commit et qu’il n’est
  pas poussé.
- Les sous-agents de l’agent ont leur propre carte « Sous-agents » dans le fil, distincte des outils :
  ceux lancés ensemble partagent la carte, une ligne chacun (état, type, consigne, durée et coût en
  direct), avec le nombre en cours et fini et leur coût total ; « Réponse » déplie la consigne, la
  réponse et son travail.
- Chaque conversation fille montre ce qu’elle coûte : une pastille sur sa ligne de « Sous-tâches »
  (bobcoins, dollars, ou ses jetons), le total des filles dans l’en-tête de la carte, et sur son
  compte rendu le coût et le nombre d’échanges à ce moment-là.
- Le départ d’une conversation en worktree tient en une carte en tête du fil : branche et commit de
  départ, date, sujet du commit, et un avertissement s’il reste des modifications non commitées dans
  le dossier d’origine ; « Vue Git » ouvre l’onglet Modifications. L’en-tête d’une conversation
  fille dit de quelle conversation elle vient (« ↳ depuis « … » »), et y ramène d’un clic.
- Le haut du fil ne passe plus sous le fondu de l’en-tête : le premier message reste lisible quand
  le fil défile.
- Bobine › « À propos de Bobine » ouvre une fenêtre sobre : la version et sa date, « Nouveautés »
  (Réglages › À propos), « Signaler un problème » (issue GitHub préremplie), les liens vers GitHub
  et la licence, et « Copier les infos techniques » (version, commit, Electron, macOS, agents
  installés) à coller dans un signalement.
- L’agent propose de lui-même des conversations filles quand votre message contient plusieurs
  chantiers indépendants : il sait, dès le début de la session, qu’il peut les confier à des
  filles, chacune dans son worktree, et que rien ne démarre sans votre accord sur la carte
  « Tâches proposées ». Réglages › Conversation › « Proposer des conversations filles » : Jamais,
  Quand ça s’y prête (par défaut) ou Toujours demander. La commande `/split` demande
  explicitement ce découpage pour le message qui la suit.
- Une section « À traiter » en tête de la barre latérale réunit les conversations qui vous
  attendent : autorisation ou question (en premier), erreur, réponse ou compte rendu de
  conversation fille à lire, avec la raison et depuis quand. Le même nombre s’affiche sur l’icône
  du Dock (Réglages › Général › « Compteur sur l’icône du Dock »). Plusieurs conversations qui
  finissent ou attendent en même temps (des filles lancées ensemble) ne font plus qu’une
  notification, un son et un rebond.
- La barre latérale suit une seule grille : chaque titre commence au même endroit, qu’il ait une
  icône ou non. Dans « À traiter », le titre en gras dit ce qui n’est pas lu, l’icône dit pourquoi
  (en couleur quand l’agent est bloqué, en gris quand c’est à lire, en rouge pour une erreur), le
  temps écoulé est à droite du titre et le compte s’écrit « À traiter · 2 ». Une branche porte un
  repère « branche » visible même quand son titre est coupé, et son titre complet en infobulle.

### Corrections

- Les titres d’outils de l’agent ne montrent plus de chemins absolus ni de « cd /chemin/du/projet
  && … » : « Autorisation : Modification de src/books.js » plutôt que « Applying diff to
  /Users/… », et « Mise à jour de la liste de tâches (8) » (la liste en infobulle) plutôt que
  « Updating todo list », dans les cartes, « À traiter » et les notifications.
- Le texte que Bobine joint à votre message (contexte de l’app, demande de `/split`, échange repris
  d’une branche ou d’un autre agent) part après lui : il ne devient plus le titre de la tâche chez
  IBM Bob, n’apparaît plus dans la carte « Nouvelle branche de … », et ne remplace plus le titre
  d’une conversation après « Continuer avec… » ou une branche.

### Corrections

- Après une panne de l’agent, le message qui le relance ne mélange plus l’historique rejoué par
  l’agent avec sa nouvelle réponse : le fil reste celui d’avant la panne (bulles, cartes de plan,
  compteurs de modifications), suivi du nouvel échange, comme après avoir quitté puis rouvert
  Bobine. Le message part une fois cet historique reçu, au plus 2 secondes après.
- Un outil refusé n’a plus de coche verte : « refusé » est un état à part entière d’une carte du
  fil (et d’un groupe d’outils, ou d’un sous-agent), que le refus vienne d’une autorisation de
  l’agent ou d’une commande de Bobine (terminal, serveur, compilation). Un outil de Bobine en
  erreur est « échec », même quand l’agent le dit fini.
- Android : la compilation d’un projet Flutter qui réussit n’est plus dite « Build failed » ; l’APK
  est cherché aussi là où Flutter l’écrit (`build/app/outputs/flutter-apk`), et s’il n’est nulle
  part, la compilation reste réussie et l’agent sait où il a été cherché. L’erreur d’une
  installation (`adb install`) arrive entière, avec sa raison, et la carte « Lance … » nomme
  l’APK même quand son chemin est long.
- Avec OpenCode, un outil de Bobine appelé par du code (`execute`) qui échoue met la carte en
  échec, au lieu d’une coche verte.
- Un sous-agent qu’OpenCode lance en arrière-plan n’est plus dit « fini, < 1 s » : sa ligne de la
  carte « Sous-agents » reste en cours, même après la fin de la réponse, jusqu’à ce qu’il ait
  vraiment fini ; elle montre alors sa durée et sa réponse finale. « Voir son travail » montre
  l’état du moment tant qu’il travaille.
- Capture d’écran sans l’autorisation « Enregistrement de l’écran » de macOS : au lieu de laisser
  choisir une zone pour ne rien joindre, la fenêtre rapide et la zone de saisie disent que la
  capture est indisponible et pourquoi, avec un bouton « Ouvrir les Réglages Système ». Une capture
  que macOS refuse après la sélection le dit aussi ; Échap reste silencieux.
- Carte du plan : « Envoyer mes remarques » et « Exécuter le plan » restent à droite, à la même
  place, quand le texte d’aide change (« 1 remarque ») : « Exécuter le plan » ne vient plus sous le
  pointeur après « Ajouter la remarque ».
- Carte « Tâches proposées » : quand l’agent ajoute des propositions pendant son tour, elles
  arrivent en dessous et le fil ne défile plus tant que le pointeur est sur la carte : la ligne
  qu’on s’apprête à lancer ne bouge plus sous le pointeur.

### Corrections

- `/context` et `/cost` donnent chacun un encadré titré (« Contexte de la conversation », « Coût de
  la conversation ») ; quand l’agent ne transmet pas le remplissage de son contexte (IBM Bob),
  `/context` le dit. `/compress` d’IBM Bob est dans la liste « / », et sa réponse s’affiche en carte
  « Conversation résumée », avec le résumé mis en forme.
- Un outil arrêté par Échap ou ■ est marqué « interrompu », plus « échec ».
- Les commandes que l’agent lance dans le terminal tournent sans pager : `git log` ne reste plus
  bloqué sur « (END) ». Elles s’ouvrent dans un onglet de l’agent ; vos onglets gardent votre pager.
- La mention `@` propose d’abord les fichiers dont le nom ou un dossier commence par ce que vous
  tapez : `@books` ne propose plus les fichiers d’Xcode qui contiennent ces lettres dans le désordre.
- Une infobulle se ferme quand l’élément survolé défile ou disparaît (changement d’onglet, fil qui
  défile à la molette).
- Supprimer un fournisseur, un serveur MCP, une commande ou une clé d’API, révoquer une autorisation
  ou nettoyer un worktree orphelin se confirme dans la ligne, sous l’élément cliqué
  (« Supprimer · Garder ») : plus de second clic sur une corbeille qui ne changeait pas d’aspect.
- Retirer le dernier serveur MCP (ou fournisseur) d’un fichier ne laisse plus un `opencode.json`
  vide : le fichier est supprimé s’il ne contient rien d’autre.
- Le message de commit proposé ne coupe plus un mot : le titre d’une conversation s’arrête à un mot
  entier.
- Textes : « d’OpenCode », « d’IBM Bob » ; espaces insécables avant « : » et dans les guillemets
  (plus de « » » en début de ligne) ; un seul « Plein écran » dans le menu Affichage, qui devient
  « Quitter le plein écran » en plein écran ; « Remettre 1 fichier dans son état d’alors ».
- Réglages › Serveurs MCP › Bobine : les interrupteurs des familles d’outils se prennent au clavier
  et par l’accessibilité ; « Questions » affiche « Toujours fournie » au lieu d’un
  interrupteur grisé. La recherche des réglages trouve aussi ce que Bobine sait faire avec chaque
  agent (« quota » mène à IBM Bob).
- Un sous-agent qu’OpenCode lance en arrière-plan finit dans sa carte (durée, réponse finale) même
  si vous avez envoyé d’autres messages entre-temps ; avant, il restait « en cours » pour toujours.
- Envoyer un message quand le fil est remonté ramène en bas : la bulle envoyée et la réponse se
  voient, on ne croit plus le message perdu. La flèche ↓ sert toujours à redescendre en lisant.
- Carte du plan : quand le formulaire de remarque se replie, la barre « Envoyer mes remarques ·
  Exécuter le plan » ne remonte plus sous le pointeur ; la place est gardée jusqu’à ce que le
  pointeur quitte la carte.

### Limites connues

- Dans le fil, un lien `http://localhost…` écrit par l’agent ne s’ouvre pas encore dans le
  navigateur intégré ; `prompt()` d’une page n’y est pas pris en charge ; « Ouvrir une PR » reste
  sans effet quand le dépôt n’a pas de distant.
- Le compte rendu d’une conversation fille menée par Bob n’indique pas son coût ; la pastille de la
  carte « Sous-tâches » le donne.
- Après un changement de langue, la ligne de réponse d’une question déjà posée garde l’ancienne
  langue.
- Proxy d’entreprise : seules les variables `HTTPS_PROXY`, `HTTP_PROXY` et `NO_PROXY` en
  majuscules sont reprises du shell de connexion.

## 0.4.0 — 22 octobre 2026

### Nouveau

- Une conversation en worktree revient dans `main` sans terminal. À sa création, le fil dit de
  quelle branche et de quel commit elle part, et prévient si le dossier d’origine a des
  modifications non commitées (elles ne sont pas dans le worktree). Dans l’onglet Modifications,
  vue « Git » : « Committer » les fichiers cochés avec un message proposé (modifiable, défaisable
  tant qu’il est le dernier), « Ouvrir une PR » si `gh` est installé et connecté (sinon la raison
  est dite), « Fusionner dans main » qui liste les conflits fichier par fichier avec « Laisser
  l’agent résoudre », puis « Nettoyer » (conversation archivée, worktree et branche supprimés).
  Réglages › Agents et dossiers liste les worktrees orphelins avec « Nettoyer ».
- Le coût de la conversation (bobcoins, dollars ou jetons selon l’agent) se lit en un seul endroit :
  la puce de consommation sous la zone de saisie, dont le détail donne le total, la moyenne par
  échange et une ligne par échange.
- La barre latérale se règle en largeur à la souris (de 220 à 440 px, 300 par défaut) ; un
  double-clic sur sa poignée la ramène à sa largeur par défaut. Sur une fenêtre étroite, elle cède
  la place dont la conversation a besoin et la reprend ensuite.
- Réglages › Serveurs MCP › Bobine : le poids estimé de chaque famille d’outils dans le contexte de
  l’agent, et un interrupteur pour ne plus la proposer. Le menu ⚙ de la conversation dit quand le
  changement s’applique et propose de redémarrer l’agent.
- Continuer une conversation avec l’autre agent : dans le menu de l’agent, « Continuer avec »
  propose OpenCode (et ses derniers modèles utilisés ou ceux de vos fournisseurs) depuis Bob, ou
  l’inverse. Avant de confirmer, Bobine dit où partiront vos messages (agent, modèle, fournisseur et
  adresse). La conversation reste la même : le fil est gardé, un trait « Suite avec … » marque la
  bascule, et l’échange précédent part en texte avec votre prochain message, pas avant.
- Quand l’agent propose des conversations filles, elles arrivent sur une seule carte « Tâches
  proposées » : pour chacune, Lancer, Faire ici (l’agent s’en charge dans la conversation) ou
  Refuser, avec l’agent et le modèle au choix. La carte garde ce que vous avez décidé.
- Une conversation mise en veille ou rouverte après un redémarrage garde tout son fil : cartes des
  outils de Bobine, comptes rendus des conversations filles, remarques, « Réponse interrompue ».
  Si la session a continué ailleurs entre-temps (`bob chat`, Bob IDE, `opencode`), les échanges
  manquants sont ajoutés à la fin, avec un avis.
- Réglages › Diagnostic : « Signaler un problème » ouvre dans le navigateur une issue GitHub
  préremplie avec la version et le rapport de diagnostic (coupé s’il est trop long pour l’adresse :
  le reste se colle depuis « Copier le rapport »). Rien ne part avant que vous ne validiez sur
  GitHub.
- Bobine est publiée sous licence Apache 2.0 ; le dépôt a un README en anglais et en français, un
  guide de contribution et une politique de sécurité.
- Les cartes d’outils de l’agent disent ce qu’il a fait et sur quoi, même repliées dans un groupe :
  « Lecture de src/books.js », « Modification de README.md », « Recherche « TODO » », « Page
  example.com/doc », au lieu du nom brut de l’outil (« read », vingt fois). Les chemins sont
  relatifs au dossier de la conversation, raccourcis au milieu s’ils sont longs ; le chemin entier
  et le titre de l’agent restent au survol. Une commande garde son texte.
- Réglages › Agents et dossiers › Fournisseurs de modèles : les points d’accès compatibles OpenAI
  d’OpenCode (modèles internes de l’entreprise) se déclarent dans l’app, sans éditer
  `opencode.json` à la main : nom, adresse, modèles, « Seulement ces fournisseurs ». La clé est
  chiffrée dans le trousseau macOS, jamais écrite dans le fichier. « Tester » dit si le point
  d’accès répond, combien de modèles il liste, ou pourquoi pas (connexion refusée, proxy,
  certificat non reconnu, clé refusée) et quoi faire ; Réglages › Diagnostic a une ligne par
  fournisseur.
- Réglages › Agents et dossiers › Réseau d’entreprise : proxy, hôtes sans proxy et fichier des
  certificats de l’entreprise, repris du shell de connexion ou saisis ici, transmis à tous les
  agents à leur lancement.
- Quand une réponse est finie ou qu’un agent attend, fenêtre en arrière-plan, l’icône de Bobine
  rebondit dans le Dock, même quand macOS bloque les notifications (Réglages › Général › Faire
  rebondir l’icône du Dock).
- Réglages › Conversation : choisissez combien de conversations restent actives (6 par défaut, de 2
  à 12). Au-delà, les plus anciennes sont mises en veille et rechargées quand vous y revenez ;
  chacune garde son agent en mémoire, environ 300 Mo.
- Réglages › Serveurs MCP s’ouvre sur un onglet « Bobine » : les outils que Bobine donne à tous les
  agents (questions, navigateur intégré, lancer l’app, terminal, simulateur iOS, émulateur Android,
  conversations filles), une carte par famille avec son nombre d’outils, quand elle est proposée et
  quand elle demande votre accord ; dépliée, elle liste les outils, leur description au survol. Le
  menu ⚙ de la conversation commence par « bobine · intégré » et le nombre d’outils qu’elle reçoit
  vraiment, qui mène à cet onglet.
- En mode Plan, la zone de saisie prend la couleur du mode (bordure, halo, fond teinté), la puce du
  mode devient une pastille « Plan » et une ligne rappelle que l’agent lit et propose sans rien
  modifier, et comment en sortir.
- « Lancer en parallèle… », dans le menu d’une conversation, ouvre une conversation fille. Elle
  travaille dans son propre worktree, et apparaît sous sa mère avec son état. À chaque fin de tour,
  la mère reçoit son compte rendu (carte « Sous-tâches »), qui part à son agent avec votre prochain
  message.
- L’agent peut lancer lui-même des conversations filles pour des tâches longues et indépendantes :
  chacune demande votre accord sur une carte (Lancer / Refuser). Il les suit, leur écrit, et elles
  peuvent lui écrire ; ces messages passent par la file d’attente, avec leur provenance (« De la
  conversation mère »). Quand toutes ont fini, il est réveillé une seule fois avec leurs comptes
  rendus. Le nombre de filles en cours se règle dans Réglages › Conversation (5 par défaut) ;
  au-delà, « Lancer en parallèle… » est grisé.
- Au premier lancement, Bobine demande d’abord le dossier du projet : aucun agent ne démarre avant
  ce choix, et le dossier « workspace » de l’app n’apparaît plus dans les dossiers récents.
- Le dossier et la branche passent sous la zone de saisie. Quand la place manque, la barre se
  replie étape par étape (capture dans le menu 📎, anneau seul pour la consommation, icône seule
  pour le mode) au lieu de tronquer toutes les puces ; le mode plan a sa propre icône.
- Le menu des modèles s’ouvre sur le modèle choisi, tient dans la fenêtre et propose une recherche
  au-delà de 10 modèles (OpenCode) ; le fournisseur est estompé à droite.
- Le navigateur intégré accepte les téléchargements : chaque fichier demande « Enregistrer sous »,
  même quand c’est l’agent qui clique, et rien n’est enregistré sans votre accord ; un bandeau
  confirme, avec « Afficher dans le Finder ».
- Une branche s’affiche juste sous sa conversation d’origine, en retrait, avec une flèche.
- La fenêtre rouvre à sa place et à sa taille, agrandie ou en plein écran si elle l’était ; restée
  sur un écran débranché, elle revient sur l’écran principal.
- Le quota de bobcoins de Bob s’affiche sous son nom, en bas de la barre latérale : part
  consommée et barre (orange à 80 %, rouge à 95 %) ; au clic, consommé, plafond, reste et
  « Actualiser ». Chiffres du serveur de Bob, toutes machines confondues, lus au démarrage.
- Le modèle utilisé se voit dans la barre de saisie, à côté du choix de l’agent (OpenCode) : un
  clic ouvre la liste des modèles.
- Zoom des onglets iOS et Android : en haut de l’onglet, dézoomer, ajuster au panneau, taille
  réelle et zoomer, avec le niveau affiché. Zoomé, l’appareil défile et la molette déplace la vue ;
  on fait défiler l’app en glissant sur l’écran.
- La zone de saisie demande « Que voulez-vous faire ? » sur l’accueil, propose « Répondre à … »
  (avec le nom de l’agent) dans une conversation, et « Ajouter une suite… » pendant une réponse.
- Remarques sur les modifications : dans l’onglet « Modifications », le « + » au survol d’une ligne
  du diff ajoute une remarque (Maj-clic pour une plage) ; « Envoyer à l’agent » les envoie toutes
  en un message qui cite le fichier, les lignes et le code. Elles sont gardées jusqu’à l’envoi.
- ⌘F cherche dans la conversation ouverte (Édition › Rechercher…), sans tenir compte de la casse
  ni des accents : résultats surlignés, compteur, ⌘G / ⇧⌘G pour passer de l’un à l’autre. Une
  conversation trouvée par son contenu dans ⌘K s’ouvre directement sur les mots cherchés.

### Corrections

- Sans clé d’API enregistrée, Bobine ne demande plus le mot de passe du trousseau macOS au
  lancement. Avec une clé, il n’est demandé qu’au démarrage de l’agent qui s’en sert, une fois par
  lancement.
- Une boîte de confirmation d’une page du navigateur intégré ne bloque plus l’agent : ses outils
  rendent la main, il sait que la page attend votre réponse, puis ce que vous avez répondu.
- « Enregistrer sous » dit de quelle conversation vient le téléchargement. Pendant cette fenêtre ou
  une boîte d’une page, la conversation est marquée « Attend votre réponse » dans la liste.
- Le texte tapé après un choix dans un menu de la zone de saisie (mode, modèle…) n’est plus perdu :
  le curseur revient dans la saisie, et les infobulles ne bloquent plus le clic.
- L’accueil tient dans une fenêtre étroite.
- « Faire confiance à ce dossier » devient le bouton principal de la carte « Dossier non
  approuvé ».
- Menu Fenêtre en français : Minimiser, Réduire/agrandir, Tout ramener au premier plan.
- Une branche de conversation (« Repartir de ce message ») reprend la page ouverte dans le
  navigateur.
- Panneau agrandi : « Joindre cette page au message » affiche « Page jointe au message » dans
  l’en-tête.
- Annotation d’une image : un texte long revient à la ligne au lieu de sortir de l’image ;
  Maj+Entrée pour aller à la ligne.
- La liste des conversations ne bouge plus sous la souris : elle se réordonne quand le pointeur la
  quitte.
- Le chronomètre du tour ne reprend plus la durée du tour précédent.
- Le plan annoté se lit en entier : ses remarques ne cachent plus sa fin.
- Après un redémarrage, l’onglet Modifications d’une conversation OpenCode liste de nouveau tous
  les fichiers modifiés, même ceux qui ont changé depuis.
- Une conversation dans un worktree travaille sur une branche `bobine/…` (et non plus `bob/…`).
- Réglages › Agents et dossiers : « Comme la conversation en cours » s’affiche en entier.
- Messages d’erreur sans préfixe technique : la cause seule, sans « Error invoking remote
  method… » ni « Error: » devant (onglets Simulateur, Android, Navigateur, Modifications, Aperçu,
  Réglages, reprise d’une session, installation).

### Sécurité

- L’aperçu HTML cloisonne chaque dossier prévisualisé (une page ne peut plus lire les fichiers
  d’un autre dossier ouvert dans la même session) et ne suit plus un lien symbolique vers un
  fichier ou dossier caché (`.env`, `.git`…).

### Limites connues

- Proxy d’entreprise : Bobine reprend du shell de connexion les variables `HTTPS_PROXY`,
  `HTTP_PROXY` et `NO_PROXY` écrites en majuscules ; leurs équivalents en minuscules ne sont pas
  encore lus, et `localhost` n’est exclu automatiquement du proxy que pour celui réglé dans
  Réglages › Agents. Un proxy local (PreProxy) déclaré en majuscules est pris en compte.

## 0.3.0 — 19 octobre 2026

### Nouveau

- L’interface existe en anglais : Réglages › Général › Langue (Système, Français, English). Elle
  change tout de suite, sans relancer ; vous écrivez aux agents dans la langue de votre choix.
- La fenêtre du `.dmg` est en français et en anglais.
- Journal réglable (Réglages › Diagnostic) : Normal, Détaillé (chaque échange avec les agents,
  dans `agents.log`) ou Trace (avec des extraits, secrets masqués, jusqu’au prochain lancement),
  pour comprendre un souci sans outil à part.
- Planche contact : l’agent peut filmer la page du navigateur, le simulateur iOS ou l’émulateur
  Android pendant un geste (défilement, transition, animation) et voir l’enchaînement en une
  seule image.
- OpenCode 2 : le travail d’un sous-agent (ses outils, sa réponse) s’affiche en direct dans sa
  carte « Sous-agent », au lieu de se mêler à la réponse de l’agent. Ses questions s’affichent
  comme un questionnaire, et la suppression d’une session est proposée.
- OpenCode 2 : les règles actives et les serveurs MCP suivent ses fichiers (`AGENTS.md` jusqu’au
  dossier personnel, plus de `CLAUDE.md` ; serveurs au format `mcp.servers`). OpenCode 1 reste
  pris en charge.
- La liste de tâches de l’agent reste affichée juste au-dessus de la zone de saisie pendant qu’il
  travaille, au lieu de remonter avec le fil ; un clic la replie sur une ligne. Les tâches faites
  sont cochées et grisées, plus barrées.
- L’onglet Android montre l’émulateur dans un vrai téléphone ou une vraie tablette, de votre
  couleur d’accent (Réglages › Général), tourné comme l’appareil en paysage. On y glisse pour
  balayer, la molette fait défiler, un appui long tient le toucher, et les boutons de la tranche
  (marche/arrêt, volume) se cliquent. Son débit (images par seconde) s’affiche comme sur iOS.
- Onglets iOS et Android : les commandes (Accueil, Retour, verrouillage, joindre l’écran au
  message) sont dans une barre sous l’appareil.
- Le panneau de droite s’agrandit à la place de la conversation (bouton ⤢, double-clic sur son
  bord, ou Affichage › Agrandir le panneau, ⇧⌘J) pour voir une page, un appareil ou des
  modifications en grand. Il dit si l’agent travaille ou attend votre réponse ; un clic vous
  ramène à la conversation.
- Ses onglets portent leur nom (« Navigateur », « Modifications 2 », « Tâches 3/5 ») et ne
  montrent que les outils qui servent dans la conversation ; les autres sont dans le menu « + ».
  Un ✕ (ou un clic molette) retire un onglet sans arrêter l’outil ; il revient quand l’agent s’en
  sert à nouveau.

### Corrections

- La flèche « Aller en bas » n’apparaît plus sur une conversation qui tient dans la page (par
  exemple après avoir remonté un long fil puis ouvert une autre conversation).
- OpenCode 2 : les outils de Bobine qu’il appelle depuis du code (« execute ») affichent de
  nouveau ce qu’ils font et leurs captures, au lieu de « execute ».
- Le fil suit de nouveau la fin de la réponse quand une image arrive dans une carte d’outil
  (capture, planche contact) : la fin n’est plus cachée sous la zone de saisie.
- Émulateur Android en paysage : l’écran n’est plus écrasé, et les touchers (les vôtres comme ceux
  de l’agent) tombent au bon endroit.
- L’iPhone de l’onglet iOS tient de nouveau en entier dans le panneau (il était coupé en bas).
- Le menu « Réglages de la session » s’ouvre d’emblée à sa place : il ne saute plus de l’autre
  côté de la zone de saisie quand ses règles arrivent, et le clic qui l’ouvre ne choisit plus,
  parfois, une de ses lignes (une règle s’ouvrait en aperçu sans qu’on l’ait demandé).

## 0.2.0 — 16 octobre 2026

### Nouveau

- Bob Desktop s’appelle désormais **Bobine**, avec sa nouvelle icône. L’historique et les
  réglages de l’ancien nom sont repris au premier lancement.
- Le `.dmg` s’ouvre sur une fenêtre illustrée. Double-cliquez sur Bobine : elle propose de
  s’installer elle-même, pour tous les utilisateurs du Mac ou pour vous seul (dans le dossier
  Applications de votre dossier personnel, sans droits d’administrateur).
- Fenêtre rapide (⌥⌘B) : écrire à l’agent depuis n’importe quelle app, capture d’écran comprise.
- Joindre au message la page du navigateur intégré ou l’écran d’un simulateur, et annoter une
  image avant de l’envoyer.
- Diagrammes Mermaid dessinés dans la conversation.
- Aperçu des pages HTML du projet dans le navigateur intégré.
- Navigateur intégré : les fenêtres de connexion (Google…) s’ouvrent quand vous cliquez vous-même ;
  « Effacer les données du navigateur » et « Garder les cookies du navigateur » dans
  Réglages › Général.
- « Toujours autoriser » un site, « Toujours dans ce projet » pour une commande ou une
  compilation : retenus, listés et révocables dans Réglages › Agents.
- Diagnostic intégré (Réglages › Diagnostic, ou Aide › Diagnostic…).
- Serveurs MCP : bouton « Tester » et pastille d’état dans les réglages.
- Un son quand un agent attend une action et que la fenêtre est en arrière-plan.
- Installation sans accès à Internet, avec un Electron et AXe obtenus ailleurs.
- Ces nouveautés, dans Réglages › À propos.

### Sécurité

- Les outils de Bobine ne sont autorisés d’office que si l’agent les nomme exactement.
- « Ouvrir » dans l’onglet Modifications ne lance plus un fichier exécutable écrit par l’agent :
  il est seulement montré dans le Finder.
- Electron 44.7.2 (correctifs de sécurité de Chromium).

### Corrections

- Les réponses de l’agent utilisent la police de l’app, avec des titres et des traits sobres.
- Dialogues et menus ne perdent plus de clics sous la barre de titre ; l’app reste cliquable après
  un menu.
- Une conversation vide abandonnée ne laisse plus de session chez l’agent.
- Réglages : en-tête fixe et fenêtre plus grande.
- Menu « / » : on voit avec quels agents une commande fonctionne.
- App plus légère d’environ 55 Mo.

## 0.1.1 — 14 octobre 2026

Première version publiée (`.dmg` sur GitHub), sous le nom Bob Desktop.

- Conversations avec IBM Bob et OpenCode par le protocole ACP : réponses en direct, réflexions,
  outils, autorisations, questions à choix, modes et options de session, consommation.
- Historique : recherche dans le contenu, épinglage, regroupement par dossier, archives,
  reprise des sessions commencées ailleurs, export en Markdown ou JSON, sauvegarde.
- Modifier un message et repartir de là, avec remise en état des fichiers ; récapitulatif des
  modifications, annulables fichier par fichier.
- Plan annoté : remarques sur les passages, versions comparées, exécution.
- Conversations en parallèle dans des worktrees git, côte à côte.
- Panneaux pilotés par l’agent : navigateur intégré, simulateur iOS, émulateur Android, terminal,
  serveurs de développement, liste de tâches.
- Commandes « / » de l’agent, de l’app, personnelles et du projet ; mentions `@` de fichiers.
- Serveurs MCP de Bob et d’OpenCode gérés depuis les réglages ; clés d’API chiffrées dans le
  trousseau.
- Notifications, thèmes (dont Sépia et Nuit noire), polices, raccourcis clavier.
