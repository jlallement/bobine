# 342 — Enregistrement vidéo du simulateur iOS (moteur natif)

- **Statut** : fait (ADR-0091 proposé)
- **Dépend de** : 337 (aide native), 339 (moteur natif par défaut), 075 (planche contact), 341
- **Agents** : les deux. Le bouton est dans le panneau ; l'outil `ios_record` est un outil de
  l'app, sans rien de propre à un agent (ADR-0011).
- **ADR** : [ADR-0091](../adr/0091-enregistrement-video-simulateur.md) (proposé)

## Pourquoi

On ne peut pas filmer le simulateur depuis Bobine : il faut lancer `simctl io recordVideo` à la
main, ou un outil d'écran. Pour montrer un bug, une animation saccadée ou un parcours à quelqu'un,
il faut une vraie vidéo, qu'on ouvre et qu'on envoie. L'agent, lui, n'a que la planche contact
(`ios_filmstrip`), qui exigeait encore AXe. Jérôme a accordé pour la 1.5 un enregistrement vidéo,
un bouton ⏺ dans le panneau et un outil pour l'agent, avec le moteur natif.

## Décisions

1. **Encodage dans l'aide native** (Swift), par `AVAssetWriter` : H.264 dans un MP4.
   - L'aide a déjà l'image de l'écran en mémoire (surface du simulateur). Elle la copie dans un
     tampon de la réserve de l'encodeur (≈ 12 Mo, ≈ 1 ms), puis l'encodeur matériel du Mac
     travaille. Côté main, il faudrait faire passer chaque image brute par un tube
     (≈ 90 Mo/s à 30 images/s) ou ré-encoder des JPEG déjà dégradés, sans encodeur H.264 dans
     Node : refusé.
   - **Cadence fixe de 30 images/s** (écart au plan, essai réel du 2026-12-09) : l'écran n'est
     copié que s'il a changé depuis l'image précédente ; sinon l'image précédente est répétée,
     sans copie (un écran immobile ne coûte presque rien, H.264 code une image identique en
     quelques octets). Un retard de l'encodeur se rattrape par des images répétées, jamais par un
     saut. Le plan disait « une image par image présentée, cadence variable » : avec des durées
     d'image inégales, l'écrivain d'un MP4 **fragmenté** échoue au bout de 2 à 3 s
     (AVFoundation -11800, cause -16341), sandbox ou non ; sans fragments, la cadence variable
     passe. Garder les fragments (fichier lisible après une panne) impose la cadence fixe.
   - **Pleine résolution** de l'appareil, arrondie au pair (exigence du H.264 4:2:0 : une colonne
     ou une ligne de bord au plus est coupée). Pas de réduction : elle coûterait du CPU (vImage)
     pour un gain de taille modeste.
   - **Débit** : 0,08 bit par pixel et par image à 30 images/s, plafonné à 10 Mbit/s (iPhone
     1179 × 2556 : ≈ 7,2 Mbit/s, ≈ 54 Mo par minute d'écran qui bouge sans arrêt).
   - **MP4 fragmenté** (un fragment par seconde) : un fichier interrompu reste lisible jusqu'au
     dernier fragment écrit.
2. **Où le fichier est écrit** : par l'aide elle-même, directement à sa place finale,
   `~/Movies/Bobine/` (`app.getPath('videos')`, « Vidéos » dans le Finder, dossier hors des
   protections TCC). Nom : `Bobine <appareil> <AAAA-MM-JJ HH.MM.SS>.mp4`. `BOBINE_RECORDINGS_DIR`
   le remplace (essais). Le dossier n'est créé qu'au premier enregistrement.
   - Pourquoi pas le dossier temporaire puis un déplacement : une aide ou une app qui tombe
     laisserait le fichier dans un dossier temporaire, introuvable. Écrit à sa place, le fichier
     interrompu est là où l'utilisateur le cherche.
3. **Bac à sable** (`sandbox.sb`), trois ajouts, mesurés (prototype du 2026-12-09) :
   - écriture dans **un** dossier de plus, passé en paramètre `REC` (le dossier des vidéos) ;
   - `mach-lookup` de `com.apple.coremedia.videoencoder` (le service d'encodage vidéo de macOS) et
     de `com.apple.trustd.agent`. Sans l'un ou l'autre, `AVAssetWriter` refuse de démarrer
     (« Cannot Encode : the encoder required for this media cannot be found ») ; avec les deux
     seuls, l'encodage marche. Trouvés par dichotomie sur les noms permis, puis vérifiés un par un.
   - Rien d'autre ne change : pas de réseau, pas d'autre service, pas d'autre écriture.
4. **Durée et taille** : 5 min au plus (bouton et outil) ; l'outil de l'agent s'arrête à 60 s par
   défaut (`max_seconds`, 1 à 300). À la limite, l'aide finit le fichier d'elle-même. Taille
   bornée par le débit : ≈ 270 Mo pour 5 min d'iPhone qui bouge sans arrêt, beaucoup moins en
   pratique (écran immobile : images répétées, presque gratuites). Refus de démarrer s'il reste moins de 1 Go sur le disque.
5. **Si l'aide tombe pendant l'enregistrement** :
   - arrêt demandé (SIGTERM du groupe, fermeture de stdin, simulateur arrêté, app quittée) :
     l'aide finit d'abord le fichier (2 s au plus), puis sort ;
   - plantage ou SIGKILL : le fichier fragmenté garde tout jusqu'au dernier fragment (≤ 1 s
     perdue). Le main lit la structure du MP4 (boîtes `moov`, `moof`, `mdat`) : s'il reste au
     moins un fragment complet, le fichier est gardé et dit « interrompu » ; sinon il est
     supprimé et l'échec est dit.
6. **Moteur AXe** : refus clair, pas de repli. Le bouton est grisé, avec une bulle qui dit
   pourquoi ; l'outil répond « needs the native engine (Xcode 27) » et dit comment le choisir.
   `simctl io recordVideo` aurait servi de repli, mais c'est un second chemin à tenir pour les
   seuls Mac sans Xcode 27 : noté en suite possible, pas fait.
7. **Outil de l'agent : `ios_record`, démarrer / arrêter** (`action: "start" | "stop"`), plutôt
   qu'un enregistrement autour d'actions (comme `ios_filmstrip`) :
   - l'agent veut filmer ce qu'aucune action de l'outil ne couvre : un lancement d'app
     (`ios_launch`), une attente, une compilation, plusieurs appels d'outils ; une version
     « autour d'actions » serait bornée à la durée d'un appel d'outil ;
   - c'est le même modèle que le bouton, et un seul enregistrement par appareil : l'utilisateur
     voit dans le panneau celui de l'agent et peut l'arrêter ;
   - un oubli de l'agent est borné par `max_seconds` ; `stop` rend alors le fichier déjà fini ;
   - `ios_filmstrip` garde le cas « voir pendant un geste », en images, sans fichier.
8. **`ios_filmstrip` avec le moteur natif** : le film passait déjà par le flux du moteur
   (`driver.video`) ; il marche donc avec le flux natif (30 images/s). Les textes qui disaient
   « Needs AXe » disent maintenant « needs a video stream (native engine or AXe) » ; un essai le
   prouve avec l'aide native simulée.

## Critères d'acceptation

- [x] Barre de l'onglet Simulateur : un bouton ⏺ « Enregistrer une vidéo ». Pendant
      l'enregistrement, il devient ■ « Arrêter », à côté d'une pastille ronde et d'un compteur
      « REC 0:12 » (forme + texte, jamais la couleur seule). Panneau étroit (largeur par défaut) :
      ■ seul, nommé « Arrêter l'enregistrement (0:12) » ; niveau de zoom, « 1:1 », « Agent » et
      « Natif » cèdent la place pendant l'enregistrement.
- [x] À la fin, un bandeau dit « Vidéo enregistrée (12 s, 4,1 Mo) » avec « Ouvrir » et
      « Afficher dans le Finder » ; interrompue : « Vidéo interrompue, gardée jusqu'à 0:09 ».
- [x] Un enregistrement lancé par l'agent se voit dans le panneau (compteur, « par l'agent ») et
      s'arrête au bouton.
- [x] Moteur AXe : bouton grisé avec la raison ; `ios_record` refuse en proposant le natif.
- [x] `ios_record start` / `stop` : chemin, durée, taille, images ; erreur claire sans
      enregistrement en cours, ou en double.
- [x] Aide qui tombe : fichier partiel gardé et dit, ou supprimé si vide.
- [x] `ios_filmstrip` marche avec le moteur natif (essai unitaire).
- [x] Essais : Swift (écrivain, cadence, fin), TS (moteur natif, gestionnaire, outil, lecture
      MP4), contrat des moteurs, e2e `simulator` clair et sombre (fausse aide).
- [x] Essai réel : 10 s pendant une animation et des gestes ; cadence, taille, CPU mesurés.

## Plan

Fichiers touchés :

1. **Aide** (`native/sim-helper/`) :
   - `Sources/BobineSimHelper/Recorder.swift` (nouveau) : `AVAssetWriter`, cadence fixe
     (battement à 30 Hz, copie si l'écran a changé), limite de durée, fin propre ;
   - `Sources/HelperCore/RecordingPlan.swift` (nouveau) : taille paire, débit, images dues
     (`FrameTimeline`, logique pure, essayée par `swift test`) ;
   - `Screen.swift` : plusieurs abonnés aux images présentées, copie de la surface dans un tampon ;
   - `main.swift` : `recordStart` / `recordStop`, message `recordEnded`, fin propre sur SIGTERM,
     stdin fermé, simulateur arrêté ; protocole 3 ;
   - `sandbox.sb` : les trois ajouts ci-dessus.
2. **Main** :
   - `driver.ts` : capacité facultative `record` du contrat ;
   - `native/protocol.ts`, `helper-process.ts` : protocole 3, `recordEnded` ;
   - `native/native-driver.ts` : `record`, pas d'arrêt pour inactivité pendant l'enregistrement,
     fin propre à `forget` / `dispose`, aide tombée → fichier partiel ;
   - `recording.ts` (nouveau) : enregistrements par conversation, nom du fichier, place sur le
     disque, lecture de la structure MP4 ;
   - `simulator-manager.ts` : état `recording` dans `SimulatorState`, événement de fin ;
   - `simulator-tools.ts` : `ios_record` ; textes d'`ios_filmstrip` ;
   - `simulator-setup.ts`, `index.ts`, `ipc.ts`, preload : canaux `simulator:record`,
     `simulator:recordingEnded`, ouvrir / afficher dans le Finder ;
   - `native-driver.ts` (`helperCommand`) : paramètre `REC` du bac à sable.
3. **Interface** : `SimulatorRecordButton.tsx` (nouveau, bouton, compteur, bandeau de fin),
   branché dans `SimulatorTab.tsx` ; clés `fr.json` / `en.json`.
4. **Essais** : `swift test` ; vitest (moteur natif + fausse aide, gestionnaire, outil, MP4) ;
   e2e `simulator` (fausse aide : bouton, compteur, bandeau ; captures clair et sombre).
5. **Clôture** : essai réel, relecture UI, `architecture.md`, changelogs, index.

Aucune nouvelle dépendance (AVFoundation, CoreVideo : cadriciels publics de macOS).

## Journal

- 2026-12-09 : prototype hors simulateur (`AVAssetWriter` 886 × 1920, H.264) sous le
  `sandbox.sb` actuel : refusé (« Cannot Encode »). Dichotomie sur les noms de services : il faut
  `com.apple.coremedia.videoencoder` **et** `com.apple.trustd.agent` (l'un sans l'autre :
  refusé). MP4 fragmenté arrêté net (sortie sans `finishWriting`) : 120 images sur 150 lisibles
  par `ffprobe` (seul le dernier fragment, < 1 s, est perdu).
- 2026-12-09 : livré (48425aa0 puis ce lot). Gardes de `verify` : canaux `simulator:record` et
  `simulator:openRecording` classés sûrs en lecture seule (le fichier va dans `~/Movies`, jamais
  dans le profil), « Afficher dans le Finder » rangé dans les textes Mac seulement (le simulateur
  iOS n'existe que sur Mac), pastille en `--radius-pill`. E2e : `pnpm e2e --changed --base
  origin/1.5` (258 passages, clair et sombre) : rouges seulement `simulator` (mes deux contrôles)
  et `perf` (« streaming : aucune tâche > 400 ms », vert seul, rouge sous charge en parallèle :
  sans lien avec ce lot). `simulator` : en barre étroite, l'indicateur débordait d'un bouton ;
  pendant l'enregistrement, niveau de zoom, « 1:1 » et nom du moteur cèdent la place (le nom
  revient à l'arrêt, contrôlé). Bandeau de fin : texte sur toute la première ligne en panneau
  étroit (il se coinçait sur quatre lignes sous « Ouvrir »). Captures renommées `28g2-`, `28g3-`
  (`28h-`, `28i-` étaient pris).
- 2026-12-09 : **essai réel** (iPhone 18 Pro déjà démarré, iOS 27.2, Xcode 27.2, sous le verrou
  e2e, aide sous `sandbox-exec`, 10 s de balayages entre pages d'accueil et Spotlight). Premier
  passage **rouge** : l'écrivain échouait au bout de 2 à 3 s (63 images gardées, 446 « perdues »
  sans le dire). Cause trouvée hors simulateur (`swiftc`, images synthétiques) : MP4 fragmenté +
  durées d'image inégales → AVFoundation -11800, cause -16341 ; ni la taille (1206 × 2622 passe),
  ni le bac à sable (même échec sans), ni l'échelle de temps. Correctif : cadence fixe de 30
  images/s (`FrameTimeline`), écran copié s'il a changé, sinon image précédente répétée ; un
  écrivain en échec est vu au battement suivant (`recordEnded` « error » aussitôt, plus d'images
  comptées perdues en silence) et l'erreur dit son domaine, son code et sa cause. Mesures après
  correctif, deux passages : 305 et 308 images, **30 images/s exactement** (`ffprobe`), 10,17 et
  10,27 s, 191 et 192 copies de l'écran, 0 retard ; **5,1 et 5,2 Mo** (≈ 4 Mbit/s,
  H.264 1206 × 2622) ; **CPU** de l'aide 7,0 % et 5,1 % en moyenne (pic 17,7 % et 16 %),
  service d'encodage 1,2 % en moyenne (pic 14 %), échantillons `ps` toutes les 250 ms. Image à
  4,5 s extraite par `ffmpeg` : Spotlight ouvert par le geste, nette. Aucun autre simulateur
  touché ; écran d'accueil remis à la fin.
- 2026-12-09 : **relecture UI indépendante** (sous-agent, captures avant/après clair et sombre) :
  5 majeurs et 2 mineurs, tous corrigés. Barre qui grandissait de 6 px avec ⏺ et sautait à chaque
  départ/arrêt : ⏺ prend la classe des boutons de zoom (26 px), pastille « REC » de 26 px
  (e2e : hauteur de barre égale au repos, pendant et après). Fond de survol de ⏺ trop grand :
  même cause. Nom de l'appareil coupé à « iPhon… » : au moins 96 px pendant l'enregistrement.
  Point gris « en direct » resté seul à côté de la pastille : masqué avec « Natif ». ⏺ en simple
  disque, indiscernable en protanopie du point d'état : anneau + disque plein. Pulsation trop
  pâle : 60 % au plus bas ; en barre étroite, la pastille de « REC » cède (« REC », durée et ■
  disent l'état). Bordure trop marquée : `--border`. Seconde passe : « prêt à montrer » ; restent
  deux mineurs déjà couverts (nom complet dans l'infobulle du sélecteur ; pastille masquée à la
  largeur par défaut, voulu). Captures : dossier de notes `342-captures/avant` (fiche 341,
  `28g-simulateur-natif`) et `apres` (`28g`, `28g2`, `28g3`).
- 2026-12-09 : **revue du tech lead** (aff83c40) : 3 majeurs et 6 mineurs corrigés, 4 notés.
  - M1, deux départs au même instant (bouton et agent) : le second supprimait le fichier du
    premier. Corrigé :
    - appareil et conversation réservés avant toute attente (`SimulatorRecordings.start`,
      `HelperRecordings.start`), chemin promis aussi, ce qui couvre m10 (deux appareils du même
      nom) ;
    - Bobine ne supprime plus rien sur un départ refusé : l'aide retire elle-même un fichier
      qu'elle a créé.
    - Essais : deux départs simultanés au niveau du gestionnaire, de l'aide et du contrat des
      moteurs ; chacun rouge sur le code d'avant (mutants).
  - M2, enregistrement de l'agent arrêté par l'utilisateur : l'agent perdait la vidéo. Corrigé :
    `stop(…, by)`, la vidéo reste due à l'agent. L'essai rejoue l'ordre réel (utilisateur, puis
    agent) ; rouge sur le code d'avant.
  - M3, fin perdue quand l'onglet était fermé ou sur une autre conversation. Corrigé :
    - la dernière fin est gardée par le main (`SimulatorState.lastRecording`), retirée par
      « Fermer » (`simulator:record` `dismiss`) ou par un nouveau départ ;
    - l'évènement `simulator:recordingEnded` est retiré ;
    - l'arrêt par le bouton n'avale plus ses erreurs.
  - m1, arrêt d'inactivité pendant un départ : couvert par la réservation, et l'inactivité est
    coupée avant.
  - m2, départ sans réponse à temps : `recordStop` est envoyé, rien n'est supprimé.
  - m3 : `BOBINE_RECORDINGS_DIR` n'est accepté que hors app installée, absolu et d'au moins deux
    niveaux.
  - m5 : sortie de l'aide une seule fois.
  - m6 : SIGTERM abrège toute attente de fin de fichier à 2 s, même un `recordStop` en cours ;
    l'arrêt normal attend 10 s au plus.
  - m9 : protocole `copies` / `late` ; commentaires de `catchUp` et `onEachFrame`.
  - m7 : la coupe d'une surface plus grande est dite une fois au journal.
  - m8 : une image présentée hors enregistrement ne passe plus par la file.
  - m4 : élargissement permanent du bac à sable, motivé dans l'ADR.
  - Écart corrigé au passage : une copie de `record?` traînait dans `AndroidController`.
- 2026-12-09 : **CI Windows** (beta.6, `verify (Windows)`) : trois essais supposaient `/` comme
  séparateur, corrigés avec `join` et le chemin réel. Au passage, la borne de
  `BOBINE_RECORDINGS_DIR` était fausse sous Windows : `C:\Users` et `\\serveur\partage` comptaient
  deux niveaux. Les niveaux se comptent maintenant sous la racine (`path.parse(…).root`) ; les
  essais emploient `path.posix` et `path.win32` sur tous les systèmes (mutant : `C:\Users`
  accepté).
- Incident de méthode : pendant la mise au point, un `pkill -f "log stream --style compact"` a
  arrêté mon propre `log stream` ; la consigne l'interdit, ce n'est pas répété.
