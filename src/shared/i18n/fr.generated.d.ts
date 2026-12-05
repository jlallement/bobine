// Généré par scripts/i18n-types.mts à partir de locales/fr.json : ne pas modifier.

export type FrResources = {
  readonly sidebar: {
    readonly status: {
      readonly idle: 'Arrêté'
      readonly starting: 'Démarrage…'
      readonly ready: 'Prêt'
      readonly busy: 'Répond…'
      readonly retrying: 'Nouvelle tentative…'
      readonly background: 'Travaille encore…'
      readonly error: 'Erreur'
      readonly exited: 'Arrêté (planté)'
      readonly 'needs-action': 'Action requise'
      readonly authExpired: 'Connexion expirée'
      readonly modelRefused: 'Modèle refusé'
      readonly 'read-only': 'Lecture seule'
    }
    readonly attention: {
      readonly request: 'Attend votre réponse'
      readonly done: 'Réponse à lire'
      readonly error: 'Erreur'
    }
    readonly agent: 'Agent'
    readonly hide: 'Masquer la barre latérale'
    readonly newConversation: 'Nouvelle conversation'
    readonly search: 'Rechercher'
    readonly pinned: 'Épinglées'
    readonly recent: 'Récents'
    readonly byFolder: 'Dossiers'
    readonly archived: 'Archivées'
    readonly settingsTip: 'Réglages (⌘,)'
    readonly settings: 'Réglages'
    readonly notifications: {
      readonly onTip: 'Notifications activées : cliquer pour les couper'
      readonly offTip: 'Notifications coupées : cliquer pour les activer'
      readonly turnOff: 'Couper les notifications'
      readonly turnOn: 'Activer les notifications'
      readonly blocked: 'Notifications bloquées par macOS'
      readonly blockedHint: 'macOS n’affiche pas les notifications d’une app sans signature de développeur (c’est le cas en développement, et de l’app construite sans certificat). Le badge du Dock et les pastilles restent actifs.'
      readonly openSettings: 'Ouvrir les réglages de notifications'
    }
    readonly worktree: 'Worktree {{branch}}'
    readonly branchOf: 'Branche de « {{title}} »'
    readonly options: 'Options'
    readonly grouping: {
      readonly label: 'Affichage de l’historique'
      readonly title: 'Afficher'
      readonly recent: 'Récents'
      readonly folder: 'Dossiers'
    }
    readonly resumeSession: 'Reprendre une session…'
    readonly childOf: 'Travail de « {{title}} » : {{state}}'
    readonly resize: 'Redimensionner la barre latérale'
    readonly yesterday: 'hier'
    readonly activity: 'Mon activité'
    readonly scheduled: 'Tâches planifiées'
    readonly scheduledTip: 'Exécution planifiée de « {{name}} »'
  }
  readonly toolGroup: {
    readonly saidSeparator: ' · '
    readonly running: 'en cours'
    readonly completed: 'terminé'
    readonly failed_one: '{{count}} échec'
    readonly failed_many: '{{count}} échecs'
    readonly failed_other: '{{count}} échecs'
    readonly refused_one: '{{count}} refusé'
    readonly refused_many: '{{count}} refusés'
    readonly refused_other: '{{count}} refusés'
    readonly cancelled_one: '{{count}} interrompu'
    readonly cancelled_many: '{{count}} interrompus'
    readonly cancelled_other: '{{count}} interrompus'
    readonly summary: {
      readonly app: {
        readonly browser_one: '{{count}} action dans le navigateur'
        readonly browser_other: '{{count}} actions dans le navigateur'
        readonly ios_one: '{{count}} action sur le simulateur iOS'
        readonly ios_other: '{{count}} actions sur le simulateur iOS'
        readonly android_one: '{{count}} action sur l’émulateur Android'
        readonly android_other: '{{count}} actions sur l’émulateur Android'
        readonly terminal_one: '{{count}} action dans le terminal'
        readonly terminal_other: '{{count}} actions dans le terminal'
        readonly preview_one: '{{count}} action sur les serveurs de dev'
        readonly preview_other: '{{count}} actions sur les serveurs de dev'
        readonly ask_one: '{{count}} action pour poser une question'
        readonly ask_other: '{{count}} actions pour poser une question'
        readonly browser_many: '{{count}} actions dans le navigateur'
        readonly ios_many: '{{count}} actions sur le simulateur iOS'
        readonly android_many: '{{count}} actions sur l’émulateur Android'
        readonly terminal_many: '{{count}} actions dans le terminal'
        readonly preview_many: '{{count}} actions sur les serveurs de dev'
        readonly ask_many: '{{count}} actions pour poser une question'
        readonly children_one: '{{count}} action sur les travaux'
        readonly children_many: '{{count}} actions sur les travaux'
        readonly children_other: '{{count}} actions sur les travaux'
        readonly memory_one: '{{count}} action sur la mémoire'
        readonly memory_many: '{{count}} actions sur la mémoire'
        readonly memory_other: '{{count}} actions sur la mémoire'
        readonly bobine_one: '{{count}} outil de Bobine'
        readonly bobine_many: '{{count}} outils de Bobine'
        readonly bobine_other: '{{count}} outils de Bobine'
      }
      readonly kind: {
        readonly read_one: '{{count}} lecture'
        readonly read_other: '{{count}} lectures'
        readonly edit_one: '{{count}} modification'
        readonly edit_other: '{{count}} modifications'
        readonly delete_one: '{{count}} suppression'
        readonly delete_other: '{{count}} suppressions'
        readonly move_one: '{{count}} déplacement'
        readonly move_other: '{{count}} déplacements'
        readonly search_one: '{{count}} recherche'
        readonly search_other: '{{count}} recherches'
        readonly execute_one: '{{count}} commande'
        readonly execute_other: '{{count}} commandes'
        readonly think_one: '{{count}} réflexion'
        readonly think_other: '{{count}} réflexions'
        readonly fetch_one: '{{count}} accès réseau'
        readonly fetch_other: '{{count}} accès réseau'
        readonly switch_mode_one: '{{count}} changement de mode'
        readonly switch_mode_other: '{{count}} changements de mode'
        readonly other_one: '{{count}} outil'
        readonly other_other: '{{count}} outils'
        readonly read_many: '{{count}} lectures'
        readonly edit_many: '{{count}} modifications'
        readonly delete_many: '{{count}} suppressions'
        readonly move_many: '{{count}} déplacements'
        readonly search_many: '{{count}} recherches'
        readonly execute_many: '{{count}} commandes'
        readonly think_many: '{{count}} réflexions'
        readonly fetch_many: '{{count}} accès réseau'
        readonly switch_mode_many: '{{count}} changements de mode'
        readonly other_many: '{{count}} outils'
      }
    }
    readonly separator: '·'
  }
  readonly transcript: {
    readonly branch: {
      readonly original: 'Voir l’original'
      readonly restored_one: '{{count}} fichier remis dans son état d’alors.'
      readonly restored_other: '{{count}} fichiers remis dans leur état d’alors.'
      readonly skipped_one: '{{count}} fichier modifié depuis, non touché.'
      readonly skipped_other: '{{count}} fichiers modifiés depuis, non touchés.'
      readonly banner: 'Nouvelle branche de « {{title}} » : l’échange ci-dessus est repris, l’agent l’a reçu en contexte.'
      readonly bannerFirst: 'Nouvelle branche de « {{title}} » : elle repart de son premier message.'
      readonly restored_many: '{{count}} fichiers remis dans leur état d’alors.'
      readonly skipped_many: '{{count}} fichiers modifiés depuis, non touchés.'
    }
    readonly edit: {
      readonly hint: 'Repart de ce message dans une nouvelle conversation'
      readonly send: 'Envoyer'
      readonly action: 'Modifier'
    }
    readonly retryBranch: 'Réessayer dans une conversation à part'
    readonly copyReply: 'Copier la réponse'
    readonly thought: 'Réflexion'
    readonly plan: 'Plan'
    readonly compaction: {
      readonly running: 'Résumé de la conversation en cours…'
      readonly done: 'Conversation résumée pour libérer du contexte'
      readonly failed: 'Résumé de la conversation échoué'
      readonly cancelled: 'Résumé de la conversation annulé'
    }
    readonly notice: {
      readonly cancelled: 'Réponse interrompue.'
      readonly continuedElsewhere_one: 'Conversation continuée ailleurs : {{count}} échange ajouté depuis l’agent.'
      readonly continuedElsewhere_other: 'Conversation continuée ailleurs : {{count}} échanges ajoutés depuis l’agent.'
      readonly continuedElsewhere_many: 'Conversation continuée ailleurs : {{count}} échanges ajoutés depuis l’agent.'
      readonly refusal: 'L’agent a refusé de répondre.'
      readonly maxTokens: 'Réponse tronquée : limite de tokens atteinte.'
      readonly maxTurnRequests: 'Arrêt : nombre maximal d’étapes atteint.'
      readonly error: 'L’agent a renvoyé une erreur : « {{message}} ». Réessayez ; si elle revient, le journal (Réglages › Diagnostic) en dit plus.'
      readonly stoppedUnresponsive: 'Vous avez arrêté la réponse ; l’agent ne répondait plus à « Arrêter », Bobine l’a arrêté.'
      readonly errorQuota: 'Budget ou quota épuisé chez le fournisseur du modèle : « {{message}} ». Rechargez-le, ou choisissez un autre modèle, puis renvoyez votre message.'
      readonly retry: 'Réessayer'
      readonly exited: 'L’agent s’est arrêté.'
      readonly exitedDetail: 'L’agent s’est arrêté. {{detail}}'
      readonly failed: 'L’agent n’a pas pu démarrer.'
      readonly failedDetail: 'L’agent n’a pas pu démarrer. {{detail}}'
      readonly diagnosticsLink: 'Diagnostic'
      readonly chooseModel: 'Choisir un autre modèle'
      readonly chooseModelWait: 'Disponible quand l’agent est prêt.'
      readonly chooseModelWaitTurn: 'Disponible à la fin de la réponse en cours.'
      readonly carriesOver: 'Le modèle choisi sera repris par les prochaines conversations.'
      readonly closed: {
        readonly notOfferedOnly: 'Le modèle « {{wanted}} » n’était plus proposé.'
        readonly missingOnly: 'Le modèle {{model}} n’était pas dans la liste de l’agent.'
        readonly settled: 'Modèle réglé.'
        readonly notOffered: 'Le modèle « {{wanted}} » n’était plus proposé. Modèle choisi : {{name}}.'
        readonly missing: 'Le modèle {{model}} n’était pas dans la liste de l’agent. Modèle choisi : {{name}}.'
      }
      readonly chooseModelNone: 'Choisir un modèle'
      readonly modelChosen: 'Modèle choisi : {{name}}'
      readonly appTools: {
        readonly iosPending: 'Projet Xcode trouvé dans ce dossier. L’agent n’aura les outils iOS de Bobine (compiler, simulateur) qu’après son redémarrage.'
        readonly iosLive: 'Projet Xcode trouvé : outils iOS de Bobine ajoutés à la conversation.'
        readonly iosSession: 'Agent redémarré : outils iOS de Bobine ajoutés à la conversation.'
        readonly androidPending: 'Projet Android trouvé dans ce dossier. L’agent n’aura les outils Android de Bobine (compiler, émulateur) qu’après son redémarrage.'
        readonly androidLive: 'Projet Android trouvé : outils Android de Bobine ajoutés à la conversation.'
        readonly androidSession: 'Agent redémarré : outils Android de Bobine ajoutés à la conversation.'
        readonly otherPending: 'De nouveaux outils de Bobine servent dans ce dossier. L’agent ne les aura qu’après son redémarrage.'
        readonly otherLive: 'Nouveaux outils de Bobine ajoutés à la conversation.'
        readonly otherSession: 'Agent redémarré : nouveaux outils de Bobine ajoutés à la conversation.'
        readonly restartAgent: 'Redémarrer l’agent'
      }
      readonly trashLink: 'Ouvrir la corbeille'
    }
    readonly copyMessage: 'Copier le message'
    readonly duration: {
      readonly underSecond: '< 1 s'
      readonly seconds: '{{seconds}} s'
      readonly minutes: '{{minutes}} min {{seconds}} s'
      readonly minutesOnly: '{{minutes}} min'
      readonly hours: '{{hours}} h {{minutes}} min'
      readonly title: 'Durée du tour : {{duration}}'
    }
  }
  readonly common: {
    readonly cancel: 'Annuler'
    readonly close: 'Fermer'
    readonly save: 'Enregistrer'
    readonly keep: 'Garder'
  }
  readonly composer: {
    readonly history: {
      readonly position: '{{index}}/{{count}}'
      readonly escape: 'Échap'
      readonly clear: 'vider'
      readonly announce: 'Message envoyé {{index}} sur {{count}} : ↑ ↓ pour parcourir, Échap pour vider'
      readonly hint: 'Messages précédents'
      readonly lost_one: '{{count}} pièce jointe non reprise'
      readonly lost_many: '{{count}} pièces jointes non reprises'
      readonly lost_other: '{{count}} pièces jointes non reprises'
    }
    readonly theAgent: 'L’agent'
    readonly readOnly: {
      readonly title: 'Conversation en lecture seule'
      readonly continue: 'Continuer dans une nouvelle conversation'
    }
    readonly agent: 'Agent'
    readonly attachment: {
      readonly annotateTitle: 'Annoter l’image'
      readonly annotate: 'Annoter {{name}}'
      readonly remove: 'Retirer {{name}}'
      readonly pastedLines_one: '{{name}} · {{count}} ligne'
      readonly openPasted: 'Voir {{name}}'
      readonly pastedLines_many: '{{name}} · {{count}} lignes'
      readonly pastedLines_other: '{{name}} · {{count}} lignes'
    }
    readonly placeholder: {
      readonly new: 'Que voulez-vous faire ?'
      readonly reply: 'Répondre à {{agent}}…'
      readonly default: 'Répondre à l’agent…'
      readonly starting: 'Démarrage de l’agent…'
      readonly busy: 'Ajouter une suite (envoyée à la fin de la réponse)…'
      readonly busyModelToChoose: 'Ajouter une suite (envoyée une fois le modèle choisi)…'
      readonly waiting: 'Répondez dans la carte ci-dessus (⇧⇥), ou ajoutez une suite…'
      readonly error: 'L’agent n’a pas pu démarrer : écrivez pour réessayer'
      readonly exited: 'Écrivez pour relancer l’agent…'
      readonly 'needs-action': 'Action requise avant de commencer'
      readonly authExpired: 'Reconnectez-vous pour continuer'
      readonly modelRefused: 'Choisissez un autre modèle ou connectez-vous'
      readonly needsFolder: 'Choisissez d’abord un dossier'
      readonly modelRefusedKey: 'Choisissez un autre modèle ou ajoutez une clé d’API'
      readonly modelRefusedOnly: 'Choisissez un autre modèle'
      readonly role: 'Votre demande à {{role}}…'
      readonly roles_one: 'Votre demande au rôle…'
      readonly roles_many: 'Votre demande aux {{count}} rôles…'
      readonly roles_other: 'Votre demande aux {{count}} rôles…'
      readonly modelChosen: 'Réessayez, ou écrivez un nouveau message'
    }
    readonly plan: {
      readonly placeholder: 'Explorer et planifier avec {{agent}}…'
      readonly placeholderDefault: 'Explorer et planifier avec l’agent…'
      readonly hint: 'Mode Plan : l’agent lit et propose, il ne modifie rien. Maj+Tab pour passer en {{mode}}.'
      readonly hintNoNext: 'Mode Plan : l’agent lit et propose, il ne modifie rien.'
    }
    readonly attach: {
      readonly tip: 'Joindre des fichiers (ou glissez-les, collez une image, tapez @)'
      readonly label: 'Joindre des fichiers'
      readonly menuTip: 'Joindre des fichiers ou capturer l’écran'
      readonly files: 'Joindre des fichiers…'
    }
    readonly capture: {
      readonly tip: 'Capture d’écran : choisissez une zone (Espace : une fenêtre, Échap : annuler)'
      readonly label: 'Capture d’écran'
      readonly item: 'Capturer une zone de l’écran'
      readonly unavailable: {
        readonly denied: 'Capture d’écran indisponible : macOS n’autorise pas Bobine à enregistrer l’écran. Cochez Bobine dans Réglages Système › Confidentialité et sécurité › Enregistrement de l’écran, puis relancez l’app.'
        readonly restricted: 'Capture d’écran indisponible : l’enregistrement de l’écran est bloqué sur ce Mac (profil de gestion ou contrôle parental).'
        readonly failed: 'La capture n’a rien donné : macOS a sans doute refusé l’image. Vérifiez que Bobine est coché dans Réglages Système › Confidentialité et sécurité › Enregistrement de l’écran, puis relancez l’app.'
        readonly openSettings: 'Ouvrir les Réglages Système'
      }
    }
    readonly stop: 'Arrêter (Échap)'
    readonly send: {
      readonly queued: 'Envoyer à la fin de la réponse (Entrée)'
      readonly now: 'Envoyer (Entrée)'
      readonly chooseModel: 'Choisir d’abord un modèle (Entrée)'
    }
    readonly failedToStart: 'L’agent n’a pas pu démarrer.'
    readonly startingReason: 'L’agent démarre : ce réglage se choisit dès qu’il est prêt.'
    readonly busyReason: 'Modifiable à la fin de la réponse.'
    readonly restart: 'Relancer'
    readonly pasted: {
      readonly size_one: '{{count}} ligne, {{chars}} caractères'
      readonly putBack: 'Remettre dans la saisie'
      readonly size_many: '{{count}} lignes, {{chars}} caractères'
      readonly size_other: '{{count}} lignes, {{chars}} caractères'
    }
    readonly excluded: {
      readonly one: '« {{names}} » est exclu par {{files}} : {{agent}} ne l’ouvrirait pas lui-même. Le joindre quand même ?'
      readonly many: '{{count}} fichiers sont exclus par {{files}} ({{names}}) : {{agent}} ne les ouvrirait pas lui-même. Les joindre quand même ?'
      readonly attach: 'Joindre quand même'
      readonly skip: 'Ne pas joindre'
      readonly unchecked: 'Impossible de vérifier les fichiers d’exclusion de {{agent}} pour « {{names}} ». Joindre quand même ?'
    }
  }
  readonly toolCall: {
    readonly state: {
      readonly waiting: 'autorisation requise'
      readonly running: 'en cours'
      readonly completed: 'terminé'
      readonly failed: 'échec'
      readonly refused: 'refusé'
      readonly cancelled: 'interrompu'
      readonly lost: 'suivi perdu'
    }
    readonly image: { readonly alt: 'Capture renvoyée par l’outil' }
    readonly subagent: {
      readonly duration: 'Durée du sous-agent'
      readonly cost: 'Coût du sous-agent'
      readonly prompt: 'Consigne'
      readonly answer: 'Réponse'
      readonly noWork: 'L’agent ne transmet pas le travail du sous-agent, seulement sa réponse.'
      readonly noAnswer: 'Fini sans rapport lisible : sa session n’avance plus et ne se termine pas par une réponse. Son travail reste consultable.'
      readonly followFailed: 'Suivi impossible : l’agent refuse de rouvrir la session de ce sous-agent, on ne sait pas comment il a fini. « Voir son travail » réessaie.'
      readonly work: 'Son travail'
      readonly nothingElse: 'Rien d’autre que sa réponse.'
      readonly loading: 'Relecture de sa session…'
      readonly showWork: 'Voir son travail'
      readonly details: 'Détails'
    }
    readonly subagents: {
      readonly title_one: 'Sous-agent'
      readonly title_many: 'Sous-agents'
      readonly title_other: 'Sous-agents'
      readonly running_one: '{{count}} en cours'
      readonly running_many: '{{count}} en cours'
      readonly running_other: '{{count}} en cours'
      readonly waiting_one: '{{count}} attend un accord'
      readonly waiting_many: '{{count}} attendent un accord'
      readonly waiting_other: '{{count}} attendent un accord'
      readonly done_one: '{{count}} fini'
      readonly done_many: '{{count}} finis'
      readonly done_other: '{{count}} finis'
      readonly failed_one: '{{count}} en échec'
      readonly failed_many: '{{count}} en échec'
      readonly failed_other: '{{count}} en échec'
      readonly refused_one: '{{count}} refusé'
      readonly refused_many: '{{count}} refusés'
      readonly refused_other: '{{count}} refusés'
      readonly cancelled_one: '{{count}} interrompu'
      readonly cancelled_many: '{{count}} interrompus'
      readonly cancelled_other: '{{count}} interrompus'
      readonly cost: 'Coût des sous-agents de cette carte'
      readonly lost_one: '{{count}} suivi perdu'
      readonly lost_many: '{{count}} suivis perdus'
      readonly lost_other: '{{count}} suivis perdus'
    }
    readonly permission: {
      readonly cancelled: 'Demande d’autorisation annulée'
      readonly question: {
        readonly subagent: 'Lancer ce sous-agent ?'
        readonly other: 'Autoriser cette action ?'
        readonly create: 'Autoriser la création de ce fichier ?'
        readonly edit: 'Autoriser cette modification ?'
        readonly delete: 'Autoriser cette suppression ?'
        readonly move: 'Autoriser ce déplacement ?'
        readonly execute: 'Autoriser cette commande ?'
        readonly fetch: 'Autoriser cet accès réseau ?'
        readonly todos: 'Autoriser la mise à jour de la liste de tâches ?'
      }
      readonly waiting: 'L’agent attend votre accord pour continuer.'
      readonly rememberNote: '« Toujours » vaut pour {{name}}, dans cette conversation et les prochaines avec {{agent}} (révocable dans Réglages › Confidentialité).'
      readonly rememberTodos: 'la liste de tâches'
      readonly theAgent: 'l’agent'
      readonly agentAlwaysNote: 'C’est l’agent qui décide ce que couvre « toujours ».'
      readonly alwaysConversation: 'Toujours dans cette conversation'
      readonly alwaysScope: {
        readonly execute: '{{agent}} : cette commande et chacune de ses parties, jusqu’à la fin de la conversation.'
        readonly edit: '{{agent}} : toutes les modifications de fichiers de cette conversation, pas seulement celle-ci.'
      }
      readonly args: 'Arguments envoyés à l’outil'
      readonly riskNoAlways: '« Toujours » n’est pas proposé pour une action signalée.'
      readonly risk: {
        readonly outside: 'Écrit hors du dossier de la conversation :'
        readonly dotfile: 'Modifie un fichier de configuration personnel :'
        readonly system: 'Touche un dossier système :'
        readonly sharedFile: 'Modifie aussi un autre fichier, peut-être hors du dossier (lien physique) :'
        readonly registry: 'Modifie le registre de Windows :'
        readonly unknownWrites: 'Bobine ne sait pas lire ce que cette commande modifie : relisez-la avant d’autoriser.'
        readonly privilege: 'Demande les droits d’administrateur ({{via}})'
      }
    }
    readonly label: {
      readonly read: 'Lecture de {{target}}'
      readonly create: 'Création de {{target}}'
      readonly edit: 'Modification de {{target}}'
      readonly delete: 'Suppression de {{target}}'
      readonly move: 'Déplacement de {{target}}'
      readonly search: 'Recherche « {{target}} »'
      readonly searchIn: 'Recherche dans {{target}}'
      readonly list: 'Liste de {{target}}'
      readonly fetch: 'Page {{target}}'
      readonly todos_one: 'Mise à jour de la liste de tâches ({{count}})'
      readonly todos_many: 'Mise à jour de la liste de tâches ({{count}})'
      readonly todos_other: 'Mise à jour de la liste de tâches ({{count}})'
      readonly others_one: '{{target}} et {{count}} autre'
      readonly others_many: '{{target}} et {{count}} autres'
      readonly others_other: '{{target}} et {{count}} autres'
      readonly preparing: {
        readonly edit: 'Prépare une modification…'
        readonly execute: 'Prépare une commande…'
        readonly read: 'Prépare une lecture…'
        readonly search: 'Prépare une recherche…'
        readonly other: 'Prépare un outil…'
      }
      readonly kindName: {
        readonly read: 'Lecture'
        readonly create: 'Création'
        readonly edit: 'Modification'
        readonly delete: 'Suppression'
        readonly move: 'Déplacement'
        readonly search: 'Recherche'
        readonly execute: 'Commande'
        readonly fetch: 'Page web'
      }
    }
    readonly calledTools: {
      readonly search: 'Cherche parmi les outils de <code>{{server}}</code>'
      readonly searchAny: 'Cherche parmi les outils'
      readonly more: '+{{n}}'
      readonly failed: '(échec)'
      readonly calls_one: '{{count}} appel'
      readonly calls_many: '{{count}} appels'
      readonly calls_other: '{{count}} appels'
    }
    readonly untitled: 'Outil'
    readonly todos: {
      readonly done: 'Faite :'
      readonly inProgress: 'En cours :'
      readonly pending: 'À faire :'
      readonly doneCount_one: '{{count}} faite'
      readonly doneCount_many: '{{count}} faites'
      readonly doneCount_other: '{{count}} faites'
      readonly doingCount_one: '{{count}} en cours'
      readonly doingCount_many: '{{count}} en cours'
      readonly doingCount_other: '{{count}} en cours'
      readonly todoCount_one: '{{count}} à faire'
      readonly todoCount_many: '{{count}} à faire'
      readonly todoCount_other: '{{count}} à faire'
    }
    readonly command: {
      readonly chipTitle: 'Dossier de la conversation : {{path}}'
      readonly label: 'Commande'
      readonly in: 'Dans'
      readonly outside: 'hors du dossier de la conversation'
      readonly scroll_one: '{{n}} ligne — faites défiler pour tout lire'
      readonly scroll_other: '{{n}} lignes — faites défiler pour tout lire'
      readonly scroll_many: '{{n}} lignes — faites défiler pour tout lire'
      readonly shownPart: 'Commande de {{size}} : seul le début ({{shown}}) est affiché. « Copier » copie toute la commande.'
      readonly keptPart: 'Commande de {{size}} : seul le début ({{shown}}) a été gardé. « Copier » copie ce début.'
      readonly invisible: 'contient des caractères invisibles'
      readonly announced: 'Titre annoncé par l’agent :'
      readonly shownLines_one: 'Commande de {{n}} ligne : seules les {{shown}} premières sont affichées. « Copier » copie toute la commande.'
      readonly shownLines_other: 'Commande de {{n}} lignes : seules les {{shown}} premières sont affichées. « Copier » copie toute la commande.'
      readonly shownLines_many: 'Commande de {{n}} lignes : seules les {{shown}} premières sont affichées. « Copier » copie toute la commande.'
      readonly hintMore: '… (ouvrir la ligne pour tout lire)'
    }
    readonly skill: 'skill · {{name}}'
    readonly skillWord: 'skill ·'
  }
  readonly usage: {
    readonly label: 'Consommation de la conversation'
    readonly compactTip: 'Contexte utilisé : {{percent}} % (détail au clic)'
    readonly compactTipEstimated: 'Contexte utilisé : ≈ {{percent}} %, estimé après le résumé (détail au clic)'
    readonly context: 'Contexte'
    readonly contextHint: 'Le contexte se remplit : l’agent risque de résumer l’échange ou de s’arrêter. Pensez à démarrer une nouvelle conversation.'
    readonly tokensHint: 'Entrée et sortie annoncées par l’agent. Le cache et la réflexion sont comptés à part, hors de ce total.'
    readonly lastTurn: 'Dernier échange'
    readonly cost: 'Coût de la conversation'
    readonly sessionCost: 'Cette session'
    readonly otherAgentCost: 'Avant, avec un autre agent'
    readonly spend: {
      readonly today: 'Aujourd’hui'
      readonly week: '7 derniers jours'
      readonly month: 'Ce mois-ci'
    }
    readonly tokens: {
      readonly input: 'Entrée'
      readonly output: 'Sortie'
      readonly cachedRead: 'Lus en cache'
      readonly cachedWrite: 'Écrits en cache'
      readonly thought: 'Réflexion'
      readonly total_one: 'Jetons traités ({{count}} échange)'
      readonly total_other: 'Jetons traités ({{count}} échanges)'
      readonly total_many: 'Jetons traités ({{count}} échanges)'
      readonly apart: 'Hors total'
    }
    readonly title: 'Consommation · {{agent}}'
    readonly contextValue: '{{used}} / {{size}} ({{percent}} %)'
    readonly contextValueEstimated: '≈ {{used}} / {{size}} (≈ {{percent}} %)'
    readonly contextEstimatedHint: 'Estimé après le résumé de la conversation : {{agent}} donnera le chiffre exact au prochain échange.'
    readonly summary: {
      readonly context: 'Contexte : {{used}} / {{size}} jetons'
      readonly contextPercent: 'Contexte : {{used}} / {{size}} jetons ({{percent}} %)'
      readonly contextPercentEstimated: 'Contexte : ≈ {{used}} / {{size}} jetons (≈ {{percent}} %), estimé après le résumé de la conversation'
      readonly tokens_one: 'Jetons traités : {{total}} sur {{count}} échange ({{input}} en entrée, {{output}} en sortie)'
      readonly tokens_other: 'Jetons traités : {{total}} sur {{count}} échanges ({{input}} en entrée, {{output}} en sortie)'
      readonly cost: 'Coût : {{cost}}'
      readonly none: '{{agent}} n’a encore rien indiqué sur sa consommation dans cette conversation.'
      readonly tokens_many: 'Jetons traités : {{total}} sur {{count}} échanges ({{input}} en entrée, {{output}} en sortie)'
      readonly contextUnknown: '{{agent}} ne transmet pas le remplissage de son contexte : Bobine ne peut pas dire quelle place il reste.'
      readonly compactHint: '{{command}} le résume si la conversation devient longue.'
      readonly cachedRead: '{{tokens}} relus en cache'
      readonly cachedWrite: '{{tokens}} écrits en cache'
      readonly thought: '{{tokens}} de réflexion'
      readonly extra: 'En plus : {{parts}}.'
      readonly costEstimate: 'Coût : {{cost}} (estimation annoncée par {{agent}})'
    }
    readonly tokensValue: '{{tokens}} jetons'
    readonly percent: '{{percent}} %'
    readonly percentEstimated: '≈ {{percent}} %'
    readonly average: 'Moyenne par échange'
    readonly averageHint: 'Ce que coûte en moyenne un échange de cette conversation : à peu près ce que coûtera le prochain.'
    readonly turns: {
      readonly title: 'Par échange, du plus récent au plus ancien'
      readonly older_one: 'et {{count}} plus ancien'
      readonly older_many: 'et {{count}} plus anciens'
      readonly older_other: 'et {{count}} plus anciens'
      readonly tokensTip: 'Jetons en entrée → en sortie'
      readonly tokens: '{{input}} → {{output}}'
    }
    readonly board: {
      readonly openAll: 'Toute mon activité…'
      readonly unknown: 'non communiqué'
      readonly modelUnknown: 'modèle non communiqué'
      readonly inOut: '{{input}} · {{output}}'
      readonly other: 'Autres'
      readonly otherHint: '« Autres » regroupe ce qui dépasse les trois couleurs du graphique.'
      readonly noFolder: 'sans dossier'
      readonly deleted: 'Conversation supprimée'
      readonly byModel: 'Par modèle'
      readonly byProject: 'Par projet'
      readonly topConversations: 'Conversations les plus actives'
      readonly columns: {
        readonly model: 'Modèle'
        readonly project: 'Projet'
        readonly conversation: 'Conversation'
        readonly turns: 'Échanges'
        readonly tokens: 'Jetons entrée · sortie'
        readonly cost: 'Coût'
        readonly perTurn: 'Par échange'
        readonly costEstimate: 'Coût estimé'
      }
      readonly agent: { readonly label: 'Agent'; readonly all: 'Tous les agents' }
      readonly export: {
        readonly action: 'Exporter…'
        readonly turns: 'Une ligne par échange (CSV)…'
        readonly days: 'Une ligne par jour (CSV)…'
        readonly done: 'Exporté : {{path}}'
      }
      readonly kpi: {
        readonly turns: 'Échanges'
        readonly conversations_one: 'dans {{count}} conversation'
        readonly conversations_many: 'dans {{count}} conversations'
        readonly conversations_other: 'dans {{count}} conversations'
        readonly tokens: 'Jetons traités'
        readonly tokensOf: 'Jetons traités · {{agents}}'
        readonly inOut: 'entrée {{input}} · sortie {{output}}'
        readonly tokensUnknown: 'l’agent ne les communique pas'
        readonly time: 'Temps de travail'
        readonly perTurn: '{{duration}} par échange'
        readonly cost: 'Coût'
        readonly andCost: 'et {{cost}} ({{agents}})'
        readonly costPerTurn: '{{cost}} par échange'
        readonly withoutCost_one: '{{count}} échange sans coût communiqué'
        readonly withoutCost_many: '{{count}} échanges sans coût communiqué'
        readonly withoutCost_other: '{{count}} échanges sans coût communiqué'
        readonly costEstimate: 'Coût estimé'
        readonly cached: 'et {{tokens}} relus en cache'
      }
      readonly chart: { readonly empty: 'Aucun échange sur cette période' }
      readonly grouping: {
        readonly label: 'Regrouper par'
        readonly agent: 'Agents'
        readonly model: 'Modèles'
      }
      readonly metric: {
        readonly label: 'Mesure'
        readonly turns: 'Échanges'
        readonly time: 'Temps'
        readonly tokens: 'Jetons'
        readonly cost: 'Coût'
        readonly costIn: 'Coût ({{unit}})'
      }
      readonly coverage: {
        readonly tokens_one: 'Jetons : {{covered}} seulement. {{missing}} ne communique pas ses jetons.'
        readonly tokens_many: 'Jetons : {{covered}} seulement. {{missing}} ne communiquent pas leurs jetons.'
        readonly tokens_other: 'Jetons : {{covered}} seulement. {{missing}} ne communiquent pas leurs jetons.'
        readonly metric: '{{metric}} : {{covered}} seulement.'
      }
      readonly account: {
        readonly title: '{{agent}} sur ce Mac'
        readonly quota: 'Quota du mois'
        readonly quotaHint: 'D’après le serveur de {{agent}}, toutes machines confondues, travail hors Bobine compris.'
        readonly quotaValue: '{{used}} sur {{limit}} · {{percent}} %'
        readonly spend: 'Dépense sur ce Mac'
        readonly spendHint: 'D’après la base de {{agent}} sur ce Mac, Bobine et terminal compris. Une conversation utilisée dans la période compte en entier. Les sessions que Bobine a supprimées chez {{agent}} (message de commit rédigé, apartés, conversations supprimées avec leur session) n’y sont plus : Mon activité les compte, cette ligne non.'
      }
      readonly reset: {
        readonly title: 'Historique'
        readonly label: 'Remettre à zéro'
        readonly hint: 'Efface toute la consommation enregistrée par Bobine, après confirmation. Exportez-la d’abord (Mon activité › Exporter… › Tout l’historique) pour la garder. Le quota des agents, comme celui d’IBM Bob, n’est pas concerné.'
        readonly action: 'Remettre à zéro…'
        readonly confirm: 'Effacer toute la consommation enregistrée ? C’est définitif.'
        readonly confirmAction: 'Remettre à zéro'
        readonly done: 'Consommation remise à zéro. Les prochains échanges seront comptés.'
      }
      readonly discussions: 'Discussions'
    }
    readonly estimate: '≈ {{cost}}'
    readonly free: 'gratuit'
    readonly costNotReported: 'coût inconnu'
    readonly costNotReportedHint: '{{agent}} annonce un coût nul, mais le modèle ne se dit pas gratuit (abonnement, tarif inconnu de l’agent) : le coût réel est inconnu. Le plafond de coût ne peut pas se déclencher sur ce montant.'
    readonly costEstimate: 'Coût de la conversation (estimation)'
    readonly freeHint: '{{agent}} annonce un coût nul : modèle gratuit.'
    readonly costHint: 'Montant annoncé par {{agent}} d’après ses tarifs : ce qui est facturé peut différer (abonnement, remises).'
    readonly capTokensValue: '{{tokens}} jetons, cache compris'
    readonly costPartial: '{{cost}} + coût inconnu'
    readonly costPartialTip_one: 'Sans le coût de {{count}} travail'
    readonly costPartialTip_other: 'Sans le coût de {{count}} travaux'
    readonly costPartialTip_many: 'Sans le coût de {{count}} travaux'
    readonly asideCost: 'dont messages de commit et apartés'
    readonly asideOnlyTip: 'Coût d’une rédaction à côté de la conversation (message de commit, aparté) : aucun message encore.'
  }
  readonly elicitation: {
    readonly decline: 'Refuser'
    readonly url: {
      readonly open: 'Ouvrir dans le navigateur'
      readonly ask: 'L’agent vous demande d’ouvrir une page sur <strong>{{host}}</strong>.'
    }
    readonly answer: {
      readonly cancelled: 'Annulé'
      readonly empty: 'Sans réponse'
      readonly skipped: 'Passé'
    }
    readonly result: {
      readonly opened: 'Page ouverte'
      readonly sent: 'Informations envoyées'
      readonly declined: 'Demande refusée'
      readonly cancelled: 'Demande annulée'
    }
    readonly form: {
      readonly hint: 'L’agent a besoin de ces informations pour continuer.'
      readonly send: 'Envoyer'
      readonly choose: 'Choisir…'
    }
    readonly check: {
      readonly text: 'Texte attendu'
      readonly choice: 'Choix non proposé'
      readonly minLength: 'Au moins {{min}} caractères'
      readonly maxLength: 'Au plus {{max}} caractères'
      readonly pattern: 'Format invalide'
      readonly email: 'Adresse e-mail invalide'
      readonly uri: 'URL invalide'
      readonly date: 'Date invalide'
      readonly dateTime: 'Date et heure invalides'
      readonly number: 'Nombre attendu'
      readonly integer: 'Nombre entier attendu'
      readonly minimum: 'Minimum {{min}}'
      readonly maximum: 'Maximum {{max}}'
      readonly list: 'Liste attendue'
      readonly minItems: 'Au moins {{min}} choix'
      readonly maxItems: 'Au plus {{max}} choix'
      readonly boolean: 'Oui / non attendu'
      readonly unsupported: 'Type de champ non pris en charge'
      readonly invalid: 'Réponse invalide'
      readonly unknown: 'Champ inconnu'
      readonly required: 'Champ requis'
    }
  }
  readonly question: {
    readonly tab: 'Question {{number}}'
    readonly multi: 'Plusieurs choix possibles.'
    readonly other: {
      readonly multi: 'Autre réponse…'
      readonly single: 'Autre… (ou une précision)'
    }
    readonly hint: {
      readonly multi: '1–9 ou Espace : cocher · Entrée : valider'
      readonly single: '1–9 ou Entrée : choisir · ↑↓'
    }
    readonly skip: 'Passer'
    readonly send: 'Envoyer'
    readonly next: 'Suivant'
    readonly customAnswer: '« {{text}} »'
  }
  readonly planApproval: {
    readonly proposed: 'Plan proposé'
    readonly cancelled: 'Demande annulée'
    readonly title: 'Plan prêt : on passe à l’action ?'
    readonly hint: 'Relisez le plan. Pour le faire modifier, continuez à planifier puis écrivez vos remarques.'
    readonly keys: '1–9 ou Entrée : choisir · ↑↓'
  }
  readonly queued: {
    readonly interrupted: 'Réponse interrompue : messages en attente'
    readonly waitingForModel: 'En attente d’un modèle : choisissez-en un, ces messages partiront ensuite.'
    readonly chooseModelFirst: 'Choisissez d’abord un modèle : rien ne partirait, la réponse en cours continue'
    readonly sendNowTip: 'Interrompre et envoyer maintenant'
    readonly send: 'Envoyer'
    readonly sendNow: 'Envoyer maintenant'
    readonly editTip: 'Modifier (↑)'
    readonly edit: 'Modifier'
    readonly remove: 'Retirer'
    readonly willSend_one: 'Partira à la fin de la réponse'
    readonly willSend_other: '{{count}} messages partiront à la fin de la réponse'
    readonly willSend_many: '{{count}} messages partiront à la fin de la réponse'
  }
  readonly agentRetry: {
    readonly title: '{{agent}} n’arrive pas à joindre son modèle'
    readonly detail: 'Il réessaie de lui-même : tentative {{attempt}}, la prochaine dans {{seconds}} s. Votre message est gardé.'
    readonly detailNow: 'Il réessaie de lui-même : tentative {{attempt}} en cours. Votre message est gardé.'
    readonly proxy: 'Un proxy est défini pour les agents ({{proxy}}) : vérifiez son adresse dans Réglages › Agents › Avancé.'
    readonly noProxy: 'Vérifiez la connexion (Wi-Fi, VPN) ; derrière un proxy d’entreprise, renseignez-le dans Réglages › Agents › Avancé.'
    readonly agentMessage: 'Message de l’agent'
    readonly settings: 'Réglages réseau'
    readonly stop: 'Arrêter'
    readonly networkStale: 'Les réglages réseau ont changé depuis le lancement de {{agent}} : relancez-le pour les appliquer. La conversation est gardée.'
    readonly restart: 'Relancer l’agent'
  }
  readonly turnRetry: {
    readonly network: 'Connexion perdue'
    readonly rateLimit: 'Limite de débit atteinte'
    readonly countdown: 'Nouvelle tentative dans {{seconds}} s ({{attempt}} sur {{max}}). Votre message reste en attente.'
    readonly exhausted: 'Connexion impossible'
    readonly rateLimitExhausted: 'Limite de débit toujours atteinte'
    readonly exhaustedDetail: '{{max}} tentatives sans succès. Votre message reste en attente.'
    readonly retryNow: 'Réessayer maintenant'
    readonly retry: 'Réessayer'
  }
  readonly planDocument: {
    readonly title: 'Plan proposé'
    readonly showPlan: 'Voir le plan'
    readonly showDiff: 'Voir ce qui a changé'
    readonly comment: 'Commenter'
    readonly notePlaceholder: 'Votre remarque sur ce passage…'
    readonly addNote: 'Ajouter la remarque'
    readonly note: 'Remarque {{number}}'
    readonly deleteNote: 'Supprimer la remarque {{number}}'
    readonly selectHint: 'Sélectionnez un passage pour le commenter.'
    readonly agentWorking: 'L’agent travaille…'
    readonly executed: 'Plan déjà exécuté'
    readonly sendNotes: 'Envoyer mes remarques'
    readonly execute: 'Exécuter le plan'
    readonly notes_one: '{{count}} remarque'
    readonly notes_other: '{{count}} remarques'
    readonly notes_many: '{{count}} remarques'
    readonly version: 'version {{version}}'
  }
  readonly blocker: {
    readonly trust: {
      readonly title: 'Dossier non approuvé'
      readonly approveInAgent: 'Approuvez ce dossier dans l’agent, puis réessayez.'
      readonly agentMessage: 'Message de l’agent'
      readonly rememberedHint: '{{agent}} ajoutera ce dossier à ses dossiers approuvés : il s’en souviendra pour les prochaines fois.'
      readonly sessionHint: 'L’agent pourra travailler dans ce dossier sans l’avoir approuvé. Ce choix n’est pas mémorisé : à réserver aux dossiers jetables.'
      readonly remembered: 'Faire confiance à ce dossier'
      readonly session: 'Faire confiance pour cette session'
      readonly notApproved: '{{agent}} n’a pas encore approuvé « {{folder}} ».'
      readonly approveWithCommand: 'Pour l’approuver durablement : ouvrez un terminal dans ce dossier, lancez <code>{{command}}</code> et faites confiance au dossier, puis réessayez.'
    }
    readonly workspace: {
      readonly title: 'Choisissez le dossier de votre projet'
      readonly subtitle: 'L’agent y lira et modifiera des fichiers. Vous pourrez en changer à chaque conversation.'
      readonly choose: 'Choisir un dossier…'
    }
    readonly openTerminal: 'Ouvrir un terminal ici'
    readonly retry: 'Réessayer'
    readonly auth: {
      readonly title: 'Connexion requise'
      readonly expiredTitle: 'Connexion expirée'
      readonly expiredSubtitle: '{{agent}} doit se reconnecter avant de continuer.'
      readonly expiredHow: 'Lancez <code>{{command}}</code> dans le terminal de Bobine.'
      readonly expiredRetry: 'Une fois connecté, « Réessayer » renvoie votre dernier message, une seule fois.'
      readonly modelTitle: 'Le modèle {{model}} n’a pas répondu'
      readonly modelSubtitle: 'L’agent n’est pas connecté au fournisseur de ce modèle.'
      readonly modelUnavailableSubtitle: 'L’agent dit que ce modèle n’est pas disponible.'
      readonly chooseModel: 'Choisir un autre modèle'
      readonly confirmToolsRan: 'Des outils ont déjà tourné pour ce message ; les relancer ?'
      readonly rerun: 'Relancer'
      readonly waitBrowser: 'Terminez la connexion dans votre navigateur…'
      readonly stuck: 'Connecté dans le navigateur, mais rien ne se passe ici ?'
      readonly useApiKey: 'Utiliser une clé d’API'
      readonly finishInTerminal: 'Terminez la connexion dans le terminal, puis réessayez.'
      readonly keyPlaceholder: 'Collez la clé ici'
      readonly signIn: 'Se connecter'
      readonly keyHint: 'Enregistrée chiffrée dans le trousseau macOS ; modifiable dans Réglages → Agents.'
      readonly subtitle: '{{agent}} demande une connexion avant de commencer.'
      readonly failed: 'La connexion a échoué : {{error}}'
      readonly modelQuotaSubtitle: 'Son quota gratuit est épuisé : choisissez un autre modèle, ou connectez un fournisseur.'
      readonly modelRetry: 'Après avoir changé de modèle ou de connexion, « Réessayer » renvoie votre dernier message, une seule fois.'
      readonly modelChosen: 'Modèle choisi : {{model}}'
      readonly modelChosenSubtitle: '{{model}} n’a pas répondu. Réessayez pour renvoyer votre message avec ce modèle.'
      readonly changeModel: 'Changer de modèle'
    }
    readonly runInTerminal: 'Lance « {{command}} » dans le terminal'
    readonly license: {
      readonly title: 'Licence à accepter'
      readonly hint: 'Lisez-la, puis acceptez-la vous-même dans le terminal en suivant le message ci-dessous : Bobine ne l’accepte jamais à votre place. Réessayez ensuite.'
      readonly subtitle: '{{agent}} demande d’accepter sa licence avant de commencer.'
    }
  }
  readonly mermaid: {
    readonly unknownError: 'erreur inconnue'
    readonly showDiagram: 'Voir le diagramme'
    readonly showCode: 'Voir le code'
    readonly copyCode: 'Copier le code'
    readonly enlarge: 'Agrandir'
    readonly enlargeLabel: 'Agrandir le diagramme'
    readonly dialogTitle: 'Diagramme'
    readonly dialogDescription: 'Diagramme Mermaid agrandi.'
    readonly invalid: 'Diagramme Mermaid invalide : {{error}}'
  }
  readonly diff: {
    readonly newFile: 'nouveau fichier'
    readonly empty: 'Aucune modification.'
    readonly unchanged_one: '{{n}} ligne inchangée'
    readonly unchanged_other: '{{n}} lignes inchangées'
    readonly unchanged_many: '{{n}} lignes inchangées'
    readonly simplified: 'Fichier trop modifié pour une comparaison ligne à ligne : l’ancienne version est affichée, puis la nouvelle.'
    readonly wholeLine: 'Afficher la ligne entière ({{n}} caractères)'
    readonly sr: {
      readonly removed: 'Retirée, ligne {{line}} :'
      readonly added: 'Ajoutée, ligne {{line}} :'
      readonly unchanged: 'Ligne {{line}} :'
    }
    readonly oldLine: 'Ligne {{line}} de l’ancienne version'
    readonly notHighlighted: {
      readonly many: 'Changement non surligné dans la ligne : plus de 5 000 paires dans ce fichier.'
      readonly long: 'Changement non surligné dans la ligne : ligne de plus de 2 000 caractères.'
    }
    readonly layoutOnly: {
      readonly crlf: 'Seules les fins de ligne changent (CRLF → LF).'
      readonly blanks: 'Seuls des blancs changent (espaces, tabulations).'
      readonly show: 'Afficher le détail'
    }
  }
  readonly terminalView: {
    readonly truncated: '… début de la sortie omis'
    readonly running: 'En cours…'
    readonly interrupted: 'Interrompue ({{signal}})'
    readonly exitCode: 'Code de sortie {{code}}'
  }
  readonly commandMenu: {
    readonly title: 'Commandes'
    readonly empty: 'Aucune commande ne correspond.'
    readonly appCommand: 'Commande de l’app, avec tous les agents'
    readonly source: { readonly user: 'Vous'; readonly project: 'Projet' }
    readonly keys: '↑↓ choisir · Tab compléter · Entrée valider · Échap fermer'
  }
  readonly fileMenu: {
    readonly empty: 'Aucun fichier ne correspond.'
    readonly context: 'Contexte'
    readonly keys: '↑↓ choisir · Tab ou Entrée joindre · Échap fermer'
    readonly title: 'Fichiers · {{workspace}}'
  }
  readonly markdown: { readonly copyCode: 'Copier le code' }
  readonly outline: { readonly label: 'Sommaire de la conversation' }
  readonly dropOverlay: { readonly hint: 'Déposez pour joindre au message' }
  readonly attachments: {
    readonly readFailed: 'Lecture impossible'
    readonly tooMany: 'Au plus {{max}} pièces jointes par message.'
    readonly unsupportedImage: 'Format d’image non pris en charge : {{type}}'
    readonly imageTooLarge: 'Image trop lourde (5 Mo au plus) : {{name}}'
    readonly pastedImage: 'image collée'
    readonly failed: 'Impossible de joindre « {{name}} ».'
    readonly noImages: '{{agent}} n’accepte pas les images.'
    readonly check: {
      readonly list: 'Pièces jointes invalides'
      readonly tooMany: 'Au plus {{max}} pièces jointes par message'
      readonly item: 'Pièce jointe invalide'
      readonly image: 'Image invalide'
      readonly imageType: 'Format d’image non pris en charge : {{type}}'
      readonly imageData: 'Image illisible'
      readonly imageSize: 'Image trop lourde : {{name}}'
      readonly path: 'Chemin de fichier invalide'
      readonly mention: 'Mention inconnue'
      readonly kind: 'Pièce jointe inconnue'
      readonly text: 'Texte joint invalide'
      readonly textSize: 'Texte collé trop long (un million de caractères au plus)'
    }
    readonly pastedText: 'Texte collé'
  }
  readonly conversations: {
    readonly none: 'Aucune conversation'
    readonly exported: 'Conversation exportée : {{path}}'
    readonly error: {
      readonly timeout: 'délai dépassé'
      readonly noProfile: 'Aucun profil d’agent disponible'
      readonly unknownStep: 'Étape inconnue : {{step}}'
      readonly unknownKey: 'Clé inconnue pour cet agent : {{env}}'
      readonly noApiKeys: 'Clés d’API indisponibles'
      readonly folderMissing: 'Dossier introuvable : {{folder}}'
      readonly noFolder: 'Choisissez d’abord un dossier'
      readonly noWorktrees: 'Worktrees indisponibles'
      readonly unknownAgent: 'Agent inconnu : {{agent}}'
      readonly noSubagentWork: 'Le travail de ce sous-agent ne peut pas être rejoué.'
      readonly messageMissing: 'Message introuvable'
      readonly busyBranch: 'L’agent répond encore : arrêtez-le avant de repartir d’un message'
      readonly emptyMessage: 'Message vide'
      readonly queuedMissing: 'Message en attente introuvable'
      readonly noChange: 'Aucune modification de ce fichier dans cette conversation'
      readonly noLiveAgent: 'Aucun agent actif pour cette conversation'
      readonly emptyTitle: 'Titre vide'
      readonly busyArchive: 'L’agent répond encore : arrêtez-le avant d’archiver la conversation'
      readonly busyArchiveChild: '« {{title}} », un travail lancé ici, est encore en cours : arrêtez-le avant d’archiver sa conversation d’origine'
      readonly unknown: 'Conversation inconnue : {{id}}'
      readonly busyFolders: 'L’agent répond encore : changez les dossiers de la conversation après sa réponse'
      readonly startingFolders: 'L’agent démarre : réessayez quand il est prêt.'
      readonly folderGoneAtSend: 'Le dossier de cette conversation n’existe plus : {{folder}}. Rien n’est parti. Remettez-le à sa place, ou continuez dans une nouvelle conversation.'
      readonly turnChanged: 'Un nouveau tour a commencé : rien n’a été annulé. Relisez « Ce tour », puis réessayez.'
      readonly turnRunningRevert: 'L’agent travaille encore : « Annuler » sous « Ce tour » attend la fin du tour. Rien n’a été annulé.'
    }
    readonly newTitle: 'Nouvelle conversation'
    readonly retired: {
      readonly detail: 'L’agent « {{agent}} » n’est plus proposé par l’app : conversation en lecture seule.'
      readonly error: 'L’agent « {{agent}} » n’est plus proposé par l’app'
    }
    readonly untitled: 'Conversation'
    readonly saveFailed: 'Impossible d’enregistrer {{what}} : {{error}}'
    readonly saved: {
      readonly index: 'l’historique'
      readonly settings: 'les réglages'
      readonly transcript: 'la conversation'
    }
    readonly notice: {
      readonly resetKeptOutsideTrash: 'Bobine a été réinitialisée, mais la Corbeille de Windows n’a pas accepté ses anciennes données : elles sont restées dans « {{folder}} ». Supprimez ce dossier vous-même quand vous n’en aurez plus besoin.'
      readonly resetFailed: 'La réinitialisation de Bobine n’a pas pu se faire : rien n’a été supprimé, vos données sont restées en place. Détail : {{detail}}'
      readonly folderGone: 'Le dossier « {{folder}} » n’existe plus.'
      readonly historyDamaged_one: 'Une partie de l’historique était illisible : le fichier a été mis de côté ({{files}}).'
      readonly historyDamaged_other: 'Une partie de l’historique était illisible : les fichiers ont été mis de côté ({{files}}).'
      readonly revertedCreated: 'Modification annulée : {{file}}, créé par l’agent, a été supprimé.'
      readonly reverted: 'Modification annulée : {{file}} est revenu à son état d’avant la conversation.'
      readonly revertFailed: 'Impossible de remettre {{file}} dans son état d’avant.'
      readonly untouched: '{{file}} n’a pas été touché : {{why}}.'
      readonly why: {
        readonly conflict: 'il a changé depuis la modification de l’agent (ou a été supprimé)'
        readonly outside: 'il est hors du dossier de la conversation'
        readonly unchanged: 'il est déjà dans son état d’avant la conversation'
      }
      readonly transcriptDamaged: 'Le fil de cette conversation était illisible : il a été mis de côté ({{files}}) et la conversation repart vide.'
      readonly historyDamaged_many: 'Une partie de l’historique était illisible : les fichiers ont été mis de côté ({{files}}).'
      readonly folderFallback: 'Le dossier « {{folder}} » n’existe plus : la conversation part de « {{fallback}} ».'
      readonly worktreeKept: '« {{title}} » est à la corbeille, mais son worktree est gardé : il a changé depuis votre choix, ou il sert encore. Pour le relire : Réglages › Données › Corbeille › Restaurer.'
      readonly worktreeKeptRunning: '« {{title}} » est à la corbeille, mais son worktree est gardé : son agent ne s’est pas arrêté à temps, et aurait pu y écrire encore. Pour le relire : Réglages › Données › Corbeille › Restaurer.'
      readonly leftNotArchived: 'Le worktree est nettoyé, mais la conversation n’est pas archivée : {{reason}}'
      readonly revertedTurn: 'Modification annulée : {{file}} est revenu à son état d’avant ce tour.'
      readonly revertedCreatedTurn: 'Modification annulée : {{file}}, créé par l’agent pendant ce tour, a été supprimé.'
      readonly reopenFolderGone: '« {{title}} » n’a pas été rouverte : son dossier « {{folder}} » est introuvable. Elle reste dans l’historique.'
    }
    readonly branchSuffix: 'branche'
    readonly saveFailedDiskFull: 'Impossible d’enregistrer {{what}} : le disque est plein. Libérez de la place : Bobine réessaie à la prochaine écriture, et en quittant.'
    readonly newDiscussionTitle: 'Nouvelle discussion'
  }
  readonly copy: {
    readonly action: 'Copier'
    readonly done: 'Copié'
    readonly failed: 'Copie impossible'
  }
  readonly fileLink: {
    readonly title: '{{location}} — ⌥-clic : montrer dans le Finder'
    readonly withLine: '{{path}}, ligne {{line}}'
    readonly missing: 'Fichier introuvable : {{path}}'
    readonly gone: 'Fichier introuvable'
    readonly executable: '« {{file}} » peut s’exécuter : montré dans le Finder plutôt qu’ouvert.'
    readonly outside: '« {{file}} » est hors du dossier de la conversation : montré dans le Finder.'
    readonly invalid: 'Lien de fichier invalide : {{href}}'
    readonly pathOutside: 'Chemin hors du dossier de la conversation : {{path}}'
    readonly documentOutside: 'Hors du dossier de la conversation : {{path}}'
    readonly notMarkdown: 'Pas un document Markdown : {{path}}'
  }
  readonly conversationTitle: {
    readonly label: 'Titre de la conversation'
    readonly from: '↳ depuis « {{title}} »'
    readonly fromTitle: 'Afficher la conversation d’origine'
    readonly branchFrom: '↳ branche de « {{title}} »'
    readonly branchFromTitle: 'Afficher la conversation d’origine'
    readonly branchMarkTitle: 'Branche de « {{title}} »'
  }
  readonly conversationMenu: {
    readonly unpin: 'Désépingler'
    readonly pin: 'Épingler'
    readonly openBeside: 'Ouvrir à côté'
    readonly rename: 'Renommer'
    readonly exportMarkdown: 'Exporter en Markdown…'
    readonly exportJson: 'Exporter en JSON…'
    readonly unarchive: 'Désarchiver'
    readonly archive: 'Archiver'
    readonly delete: 'Supprimer'
    readonly launchChild: 'Lancer en parallèle…'
  }
  readonly deleteDialog: {
    readonly description: 'La conversation va dans la corbeille : vous pouvez la restaurer pendant 30 jours depuis Réglages › Données.'
    readonly confirm: 'Mettre à la corbeille'
    readonly loss: {
      readonly dirty_one: '{{count}} fichier modifié non commité'
      readonly dirty_other: '{{count}} fichiers modifiés non commités'
      readonly ahead_one: '{{count}} commit gardé nulle part ailleurs'
      readonly ahead_other: '{{count}} commits gardés nulle part ailleurs'
      readonly dirty_many: '{{count}} fichiers modifiés non commités'
      readonly ahead_many: '{{count}} commits gardés nulle part ailleurs'
      readonly ignored_one: '{{count}} élément ignoré ({{files}})'
      readonly ignored_many: '{{count}} éléments ignorés ({{files}})'
      readonly ignored_other: '{{count}} éléments ignorés ({{files}})'
      readonly offBranch_one: '{{count}} commit hors de toute branche'
      readonly offBranch_other: '{{count}} commits hors de toute branche'
      readonly offBranch_many: '{{count}} commits hors de toute branche'
      readonly regenerable: 'régénérables effacés aussi ({{names}})'
    }
    readonly title: 'Supprimer « {{title}} » ?'
    readonly fromAgent: 'Supprimer aussi chez {{agent}} <muted>(définitif : la conversation ne pourra plus être reprise)</muted>'
    readonly worktree: 'Supprimer aussi le worktree et la branche <code>{{branch}}</code>'
    readonly losses: '— perdus : {{losses}}'
    readonly children_one: 'Supprimer aussi son travail'
    readonly children_other: 'Supprimer aussi ses {{count}} travaux'
    readonly children_many: 'Supprimer aussi ses {{count}} travaux'
    readonly childBusy: 'en cours'
    readonly childBusyStop: 'en cours, sera arrêté'
    readonly childrenDelete_one: 'Il va aussi à la corbeille. Son worktree est gardé.'
    readonly childrenDelete_other: 'Ils vont aussi à la corbeille. Leurs worktrees sont gardés.'
    readonly childrenDelete_many: 'Ils vont aussi à la corbeille. Leurs worktrees sont gardés.'
    readonly childrenTrash_one: 'Il va aussi à la corbeille.'
    readonly childrenTrash_many: 'Ils vont aussi à la corbeille.'
    readonly childrenTrash_other: 'Ils vont aussi à la corbeille.'
    readonly childrenKeep_one: 'Il deviendra une conversation ordinaire ; son fil le dira.'
    readonly childrenKeep_other: 'Ils deviendront des conversations ordinaires ; leur fil le dira.'
    readonly childrenKeep_many: 'Ils deviendront des conversations ordinaires ; leur fil le dira.'
    readonly fromAgents: 'Supprimer aussi chez {{agent}} <muted>(définitif : ces conversations ne pourront plus être reprises)</muted>'
    readonly fromAgentKeeping_one: '{{agents}} ne sait pas supprimer une session : celles de ses conversations y restent.'
    readonly fromAgentKeeping_other: '{{agents}} ne savent pas supprimer une session : celles de leurs conversations y restent.'
    readonly fromAgentKeeping_many: '{{agents}} ne savent pas supprimer une session : celles de leurs conversations y restent.'
    readonly worktreeNoBranch: 'Supprimer aussi le worktree (aucune branche supprimée : celle de Bobine a été renommée)'
  }
  readonly modelMenu: {
    readonly search: 'Rechercher un modèle…'
    readonly none: 'Aucun modèle trouvé'
    readonly authRequired: 'connexion à faire'
    readonly authRequiredTip: 'Refusé faute de connexion à son fournisseur : choisissable, mais connectez-vous d’abord.'
    readonly authLikely: 'sans doute'
    readonly authLikelyTip: 'Connexion sans doute à faire : un modèle de ce fournisseur a été refusé'
    readonly unavailable: 'indisponible'
    readonly quota: 'quota épuisé'
  }
  readonly agentMenu: {
    readonly tip: 'Agent : {{agent}}'
    readonly title: 'Agent'
    readonly none: 'Aucun agent installé'
    readonly noneHint: 'Installez Bob Shell (commande bob) ou OpenCode, puis Réglages › Diagnostic › Relire le PATH.'
  }
  readonly workspaceMenu: {
    readonly worktreeTip: 'Worktree {{branch}} — {{workspace}}'
    readonly title: 'Dossier de travail'
    readonly none: 'Choisir un dossier'
    readonly choose: 'Choisir un dossier…'
    readonly worktree: 'Nouvelle conversation dans un worktree'
    readonly worktreeHint: 'Sa propre branche et son propre dossier, pour travailler en parallèle'
    readonly revealFinder: 'Afficher dans le Finder'
    readonly revealFiles: 'Afficher dans le gestionnaire de fichiers'
    readonly revealExplorer: 'Afficher dans l’Explorateur de fichiers'
    readonly copyPath: 'Copier le chemin'
    readonly openTerminal: 'Ouvrir un terminal ici'
  }
  readonly launch: {
    readonly folderMissing: 'La commande bobine demande le dossier « {{folder}} », qui n’existe pas ou n’est pas un dossier.'
  }
  readonly branchChip: {
    readonly branch: 'Branche {{name}}'
    readonly dirtyDot: 'modifications non commitées'
    readonly dirty_one: '{{count}} fichier modifié'
    readonly dirty_other: '{{count}} fichiers modifiés'
    readonly ahead_one: '{{count}} commit à pousser'
    readonly ahead_other: '{{count}} commits à pousser'
    readonly behind_one: '{{count}} commit à récupérer'
    readonly behind_other: '{{count}} commits à récupérer'
    readonly dirty_many: '{{count}} fichiers modifiés'
    readonly ahead_many: '{{count}} commits à pousser'
    readonly behind_many: '{{count}} commits à récupérer'
    readonly detached: 'HEAD détachée'
  }
  readonly sessionSettings: {
    readonly on: 'Activé'
    readonly off: 'Désactivé'
    readonly modeTip: '{{name}} : {{value}} (Maj+Tab : mode suivant)'
    readonly modelTip: '{{name}} : {{value}}'
    readonly modelToChoose: 'Modèle à choisir'
    readonly modelToChooseTip: '{{value}} n’est pas dans la liste de l’agent : choisissez un modèle'
    readonly label: 'Réglages de la session'
    readonly none: 'Cet agent n’expose aucun réglage.'
    readonly mcp: {
      readonly title: 'Serveurs MCP'
      readonly none: 'Aucun autre serveur MCP'
      readonly noneHint: 'En ajouter dans les Réglages'
      readonly toolsTip: 'Outils : {{tools}}'
      readonly disabled: 'désactivé'
      readonly testing: 'test…'
      readonly error: 'en erreur'
      readonly global: 'tous les dossiers'
      readonly folder: 'ce dossier'
      readonly tools_one: '{{count}} outil'
      readonly tools_other: '{{count}} outils'
      readonly tools_many: '{{count}} outils'
      readonly builtIn: 'intégré'
      readonly appTools_one: '{{count}} outil dans cette conversation'
      readonly appTools_many: '{{count}} outils dans cette conversation'
      readonly appTools_other: '{{count}} outils dans cette conversation'
      readonly appToolsShow: 'Voir les outils'
      readonly appToolsNext_one: 'Au prochain démarrage de l’agent : {{count}} outil'
      readonly appToolsNext_many: 'Au prochain démarrage de l’agent : {{count}} outils'
      readonly appToolsNext_other: 'Au prochain démarrage de l’agent : {{count}} outils'
      readonly appToolsRestart: 'Les réglages ont changé · Redémarrer l’agent pour les appliquer'
      readonly agentAuth: 'connexion par {{agent}}'
      readonly connectedNew: 'connecté, outils dans les nouvelles conversations'
    }
    readonly title: 'Réglages · {{agent}}'
  }
  readonly rules: {
    readonly scope: { readonly project: 'projet'; readonly personal: 'personnelle' }
    readonly scopeWithMode: '{{scope}} · mode {{mode}}'
    readonly title: 'Règles actives'
    readonly unreadable: 'Règles illisibles.'
    readonly none: 'Aucun fichier de règles'
    readonly noneHint: 'Un AGENTS.md dans le dossier donne des consignes à l’agent.'
    readonly online: 'Consigne en ligne : {{path}}'
  }
  readonly search: {
    readonly title: 'Rechercher une conversation'
    readonly hint: 'Tapez un mot du titre, du dossier ou de l’agent ; ↑ ↓ pour choisir, Entrée pour ouvrir.'
    readonly placeholder: 'Rechercher une conversation…'
    readonly escape: 'Échap'
    readonly empty: 'Aucune conversation.'
    readonly shown: 'affichée'
  }
  readonly resume: {
    readonly yesterday: 'hier'
    readonly title: 'Où en était-on ?'
    readonly description: 'Une session commencée ailleurs (terminal, Bob IDE…) s’ouvre comme une conversation : l’agent rejoue l’échange, et vous continuez ici.'
    readonly noAgent: 'Aucun agent installé ne sait lister ses sessions.'
    readonly agent: 'Agent'
    readonly scope: {
      readonly label: 'Dossiers'
      readonly folder: 'Ce dossier'
      readonly all: 'Tous les dossiers'
    }
    readonly filter: 'Filtrer'
    readonly filterLabel: 'Filtrer les sessions'
    readonly sessions: 'Sessions'
    readonly noMatch: 'Aucune session ne correspond.'
    readonly noneInFolder: 'Aucune autre session de {{agent}} dans ce dossier.'
    readonly none: 'Aucune autre session de {{agent}}.'
    readonly showAll: 'Voir tous les dossiers'
    readonly untitled: 'Session sans titre'
    readonly resuming: 'Reprise…'
    readonly resume: 'Reprendre'
    readonly loading: 'Sessions de {{agent}}…'
    readonly lastActivity: 'dernière activité : {{when}}'
    readonly request: 'Dernière demande'
    readonly done: 'Fait'
    readonly todo: 'En cours et à faire'
    readonly reply: 'Dernière réponse'
    readonly files_one: '{{count}} fichier modifié, non commité'
    readonly files_many: '{{count}} fichiers modifiés, non commités'
    readonly files_other: '{{count}} fichiers modifiés, non commités'
    readonly more_one: 'et {{count}} autre'
    readonly more_many: 'et {{count}} autres'
    readonly more_other: 'et {{count}} autres'
    readonly note: 'Résumé construit par Bobine depuis le fil, le plan et git ; rien n’a été envoyé à l’agent.'
  }
  readonly branchDialog: {
    readonly title: 'Repartir de ce message ?'
    readonly description: 'Une nouvelle conversation reprend l’échange jusqu’à ce message. L’originale reste dans l’historique, telle quelle.'
    readonly createdSince: '— créé depuis : supprimé'
    readonly confirm: 'Repartir de ce message'
    readonly restore_one: 'Remettre {{count}} fichier dans son état d’alors'
    readonly restore_other: 'Remettre {{count}} fichiers dans leur état d’alors'
    readonly untouched: 'Non touchés, modifiés depuis par quelqu’un d’autre : {{files}}.'
    readonly commands_one: '{{count}} commande lancée depuis ce message : ses effets restent.'
    readonly commands_other: '{{count}} commandes lancées depuis ce message : leurs effets restent.'
    readonly restore_many: 'Remettre {{count}} fichiers dans leur état d’alors'
    readonly commands_many: '{{count}} commandes lancées depuis ce message : leurs effets restent.'
    readonly committedFile: '— commité depuis'
    readonly committedSince_one: '{{count}} de ces fichiers a été commité depuis ce message : le remettre déferait ce commit dans le dossier, en modifications non commitées.'
    readonly committedSince_many: '{{count}} de ces fichiers ont été commités depuis ce message : les remettre déferait ces commits dans le dossier, en modifications non commitées.'
    readonly committedSince_other: '{{count}} de ces fichiers ont été commités depuis ce message : les remettre déferait ces commits dans le dossier, en modifications non commitées.'
    readonly changedFile: '— modifié depuis : ces changements seraient écrasés'
    readonly shared: 'Ce worktree sert aussi à « {{title}} » : remettre ces fichiers écraserait son travail non commité sur eux. Laissé décoché, rien n’est touché.'
    readonly changedSince_one: '{{count}} de ces fichiers a changé depuis la dernière réponse : le remettre écraserait ces changements. Laissé décoché, rien n’est touché.'
    readonly changedSince_many: '{{count}} de ces fichiers ont changé depuis la dernière réponse : les remettre écraserait ces changements. Laissé décoché, rien n’est touché.'
    readonly changedSince_other: '{{count}} de ces fichiers ont changé depuis la dernière réponse : les remettre écraserait ces changements. Laissé décoché, rien n’est touché.'
  }
  readonly beside: {
    readonly makeMain: 'En faire la conversation principale'
    readonly close: 'Fermer la vue côte à côte'
    readonly appCommandsWarning: 'Les commandes de l’app se lancent depuis la conversation principale.'
  }
  readonly settings: {
    readonly nav: { readonly label: 'Sections des réglages' }
    readonly title: 'Réglages'
    readonly search: {
      readonly placeholder: 'Rechercher'
      readonly label: 'Rechercher dans les réglages'
      readonly heading: 'Recherche'
      readonly empty: 'Aucun réglage pour « {{query}} »'
      readonly emptyHint: 'Essayez un autre mot, ou un mot plus court.'
    }
    readonly close: 'Fermer les réglages'
    readonly description: 'Apparence, terminal, agents et raccourcis clavier de Bobine.'
    readonly general: {
      readonly you: 'Vous'
      readonly mac: 'Mac'
      readonly firstName: {
        readonly label: 'Votre prénom'
        readonly hint: 'Pour l’accueil : « Bonsoir Camille, on s’y met ? »'
        readonly placeholder: 'Facultatif'
      }
      readonly language: {
        readonly label: 'Langue'
        readonly hint: 'La langue de l’interface ; « Système » suit celle de macOS.'
        readonly system: 'Système'
        readonly native: 'Menus et fenêtres de macOS (Ouvrir, Enregistrer…) : dans cette langue au prochain lancement.'
        readonly relaunch: 'Relancer'
      }
      readonly keepAwake: {
        readonly label: 'Empêcher la mise en veille'
        readonly hint: 'Le Mac reste éveillé tant qu’un agent travaille (l’écran peut s’éteindre).'
      }
      readonly quickEntry: {
        readonly label: 'Fenêtre rapide'
        readonly hint: 'Depuis n’importe quelle app : une petite fenêtre qui ouvre une nouvelle conversation.'
        readonly refused: '{{shortcut}} est déjà utilisé par une autre app : choisissez-en un autre. La fenêtre rapide reste dans le menu Fichier.'
      }
      readonly command: {
        readonly label: 'Commande bobine'
        readonly hint: 'Dans le terminal, « bobine . » ouvre une conversation dans ce dossier.'
        readonly install: 'Installer la commande bobine'
        readonly reinstall: 'Réinstaller'
        readonly uninstall: 'Désinstaller'
        readonly installed: 'Installée dans {{path}}.'
        readonly outdated: 'Installée dans {{path}}, mais pour une autre copie de Bobine : réinstallez-la.'
        readonly target: 'S’installera dans {{dir}}.'
        readonly notInPath: '{{dir}} n’est pas dans votre PATH : ajoutez-le pour taper « bobine » tel quel.'
      }
      readonly editor: {
        readonly label: 'Éditeur'
        readonly hint: 'Pour « Ouvrir dans… » sur les fichiers du fil, à la bonne ligne.'
        readonly none: 'Aucun éditeur reconnu n’est installé (VS Code, Cursor, Zed, IntelliJ IDEA…).'
      }
      readonly tips: {
        readonly label: 'Astuces de Bobine'
        readonly hint: 'Au plus une par jour, au bon moment.'
        readonly hidden_one: '{{count}} astuce masquée'
        readonly hidden_other: '{{count}} astuces masquées'
        readonly reset: 'Tout réafficher'
        readonly hidden_many: '{{count}} astuces masquées'
      }
      readonly commitDraft: {
        readonly label: 'Rédigé par l’agent'
        readonly hint: 'Une session à part, à chaque commit ; sa réponse remplace la proposition non retouchée.'
      }
      readonly commitMessage: {
        readonly title: 'Message de commit'
        readonly conventional: {
          readonly label: 'Conventional Commits'
          readonly hint: 'Un type et une portée devant le sujet (feat(composer): …) ; sinon, une phrase simple.'
        }
        readonly gitmoji: {
          readonly label: 'Gitmoji'
          readonly hintAfterType: 'Un émoji d’après le type, après les deux-points : accepté par commitlint.'
          readonly hintFirst: 'Un émoji d’après le type, en tête du message.'
        }
        readonly preview: 'Aperçu, pour un nouveau fichier dans composer/ :'
      }
    }
    readonly fontSize: { readonly smaller: 'Plus petit'; readonly larger: 'Plus grand' }
    readonly conversation: {
      readonly newConversation: { readonly label: 'Nouvelle conversation' }
      readonly agent: { readonly label: 'Agent' }
      readonly sameAsCurrent: 'Comme maintenant'
      readonly folder: { readonly label: 'Dossier' }
      readonly chooseFolder: 'Choisir un dossier…'
      readonly mode: {
        readonly label: 'Mode'
        readonly hint: 'Plan : l’agent prépare un plan sans rien modifier (Maj+Tab change en cours de route).'
        readonly aria: 'Mode de départ'
        readonly last: 'Comme la dernière fois'
        readonly execute: 'Exécution'
        readonly plan: 'Plan'
      }
      readonly children: 'Travaux délégués'
      readonly maxLive: {
        readonly label: 'Conversations gardées actives'
        readonly hint: 'Au-delà, les plus anciennes sont mises en veille, puis rechargées à votre retour.'
        readonly less: 'Garder moins de conversations actives'
        readonly more: 'Garder plus de conversations actives'
      }
      readonly maxChildren: {
        readonly label: 'Travaux en même temps, au plus'
        readonly hint: 'Par conversation. Au-delà, « Lancer en parallèle… » est grisé.'
        readonly less: 'Moins'
        readonly more: 'Plus'
      }
      readonly childProposals: {
        readonly label: 'Proposer des travaux'
        readonly hint: 'L’agent peut proposer de confier des travaux ; rien ne démarre sans votre accord.'
        readonly never: 'Jamais'
        readonly whenFitting: 'Quand ça s’y prête'
        readonly always: 'Toujours demander'
      }
      readonly discussion: 'Discussion'
      readonly officeSkills: {
        readonly label: 'Skills Office'
        readonly hint: 'Des documents Office propres : les skills publiés par Anthropic sous licence Apache 2.0.'
        readonly turnOn: 'Activer les skills Office'
        readonly off: 'Word, Excel, PowerPoint et PDF · posés dans chaque discussion ; leurs outils s’installent à part'
        readonly ready: 'Prêts · Python {{version}} et bibliothèques trouvés'
        readonly readyTitle: 'Skills du {{date}} ({{commit}}) · outils dans {{path}}'
        readonly missing: 'Outils manquants : {{names}}'
        readonly commandLabel: 'Commande à coller dans Terminal'
        readonly copy: 'Copier'
        readonly copied: 'Commande copiée : collez-la dans Terminal, puis vérifiez.'
        readonly copyFailed: 'Copie impossible : sélectionnez la commande et copiez-la.'
        readonly check: 'Vérifier'
        readonly noPython: 'Le python3 du Terminal est absent ou plus ancien que 3.10'
        readonly pythonOrg: 'python.org'
        readonly noLibreOffice: 'Sans LibreOffice : ni aperçu PDF, ni recalcul des formules'
        readonly noNode: 'Sans Node : Word et PowerPoint neufs faits sans leur bibliothèque'
        readonly why: 'Pourquoi ?'
        readonly whyLibreOffice: 'Les skills se servent de LibreOffice pour convertir un document en PDF ou en image et pour recalculer les formules d’un classeur. Sans lui, l’agent produit le document mais ne peut pas le relire ainsi. Bobine ne l’installe pas ; quand il est là et que les outils Python sont prêts, l’agent reçoit son chemin.'
        readonly whyNode: 'Les skills Word et PowerPoint créent un document neuf avec une bibliothèque de Node (docx, pptxgenjs). Sans Node, l’agent le fait autrement, et retouche les documents existants en Python. La commande ajoute ces bibliothèques quand Node est là.'
        readonly sameName: 'Un skill « {{name}} » existe déjà dans {{place}} : l’agent pourrait prendre le vôtre'
        readonly turnedOff: 'Plus posés dans les discussions · les outils restent dans {{path}}'
        readonly licenses: 'Licences'
        readonly unsupported: 'Pas encore disponible sur Linux et Windows'
        readonly pythonNote: 'La commande utilise le python3 que trouve le Terminal.'
      }
    }
    readonly apiKeys: {
      readonly state: {
        readonly unreadable: 'Illisible, à saisir de nouveau'
        readonly stored: 'Enregistrée'
        readonly fromEnv: 'Fournie par l’environnement ({{env}})'
        readonly none: 'Aucune'
      }
      readonly replace: 'Remplacer'
      readonly set: 'Définir'
      readonly removeLabel: 'Supprimer {{name}}'
      readonly remove: 'Supprimer la clé'
      readonly placeholder: 'Collez la clé ici'
      readonly removeAsk: 'Supprimer la clé enregistrée pour {{name}} ? Il faudra la saisir de nouveau.'
      readonly removeAction: 'Supprimer'
      readonly saving: 'Enregistrement…'
      readonly retry: 'Réessayer'
      readonly keychainWaitTitle: 'En attente du trousseau macOS…'
      readonly keychainWaitText: 'Une fenêtre de macOS demande d’autoriser Bobine (« Bobine Safe Storage ») : saisissez le mot de passe de votre session, puis « Toujours autoriser ». Elle peut être cachée derrière cette fenêtre.'
      readonly plaintextState: 'Enregistrée en clair'
      readonly plaintextNotice: 'Pas de trousseau de session (GNOME Keyring, KWallet) : cette clé est gardée en clair, dans un fichier que vous seul pouvez lire (droits 600), comme les agents gardent les leurs. Pour la chiffrer, installez un trousseau (Ubuntu : sudo apt install gnome-keyring) puis rouvrez votre session : Bobine la chiffrera à son prochain usage. Ou supprimez-la ici et posez {{env}} vous-même dans votre environnement.'
    }
    readonly agents: {
      readonly agents: { readonly label: 'Agents' }
      readonly none: 'Aucun agent installé.'
      readonly ready: 'Installé'
      readonly signInNeeded: 'Connexion requise'
      readonly missing: 'Non installés : {{list}}.'
      readonly missingDiagnostics: 'Voir le Diagnostic'
      readonly capabilities: {
        readonly seenAt: 'Relevé le {{date}}'
        readonly yes: 'oui'
        readonly no: 'non'
        readonly notStarted: 'Pas encore démarré dans l’app : ce qu’il annonce s’affichera après sa première conversation.'
        readonly noSpecific: 'Rien : tout passe par le protocole ACP, sans réglage particulier.'
        readonly specific: 'Propre à {{agent}}'
        readonly title: 'Ce qu’il annonce'
      }
      readonly page: {
        readonly back: 'Agents'
        readonly backLabel: 'Revenir à la liste des agents'
        readonly open: 'Ouvrir la page de {{agent}}'
        readonly restart: 'Relancer'
        readonly restartTip: 'Relance l’agent de la conversation en cours'
        readonly connection: 'Connexion'
        readonly keysHint: 'À la place de la connexion de l’agent. Chiffrées dans le trousseau macOS.'
      }
      readonly notFound: 'introuvable'
    }
    readonly shortcuts: {
      readonly hint: 'Les raccourcis du menu marchent aussi dans le terminal et le navigateur intégré.'
    }
    readonly about: {
      readonly version: 'Version {{version}}'
      readonly description: 'Application de bureau pour les agents de code ACP : IBM Bob en tête, OpenCode.'
    }
    readonly section: {
      readonly general: 'Général'
      readonly appearance: 'Apparence'
      readonly notifications: 'Notifications'
      readonly shortcuts: 'Raccourcis clavier'
      readonly conversation: 'Conversations'
      readonly agents: 'Agents'
      readonly memory: 'Mémoire'
      readonly mcp: 'Serveurs MCP'
      readonly commands: 'Commandes'
      readonly privacy: 'Confidentialité'
      readonly data: 'Données'
      readonly diagnostics: 'Diagnostic'
      readonly about: 'Nouveautés'
      readonly roles: 'Rôles'
    }
    readonly commands: {
      readonly project: {
        readonly title: 'Commandes du projet'
        readonly none: 'Aucune commande dans ce dossier.'
        readonly badge: 'Projet'
        readonly intro: 'Un fichier Markdown par commande dans <path>{{dir}}</path> (<code>revue.md</code> → <code>/revue</code>) : en-tête <code>description:</code> / <code>hint:</code> entre <code>---</code> facultatif, le reste est la consigne. Partagées avec l’équipe via git.'
      }
      readonly none: 'Aucune commande personnelle.'
      readonly editLabel: 'Modifier {{name}}'
      readonly edit: 'Modifier'
      readonly removeLabel: 'Supprimer {{name}}'
      readonly remove: 'Supprimer'
      readonly form: {
        readonly editTitle: 'Modifier « /{{name}} »'
        readonly newTitle: 'Nouvelle commande'
        readonly name: 'Nom'
        readonly namePlaceholder: 'revue'
        readonly nameRule: 'Lettres, chiffres, tirets et soulignés ; 40 au plus.'
        readonly description: 'Description'
        readonly descriptionPlaceholder: 'Revue du fichier'
        readonly hint: 'Argument attendu'
        readonly hintPlaceholder: '<fichier> (facultatif)'
        readonly prompt: 'Consigne'
        readonly promptPlaceholder: 'Fais une revue de {{placeholder}} : bugs, lisibilité, tests manquants.'
        readonly taken: 'Vous avez déjà une commande « /{{name}} ».'
      }
      readonly add: 'Ajouter une commande'
      readonly intro: 'Une commande personnelle est une consigne envoyée à l’agent quand vous tapez <code>/nom</code>. <code>{{placeholder}}</code> y est remplacé par ce qui suit le nom (sinon c’est ajouté à la fin). Une commande de l’agent garde la priorité sur la vôtre, la vôtre sur celle de l’app du même nom.'
      readonly removeAsk: 'Supprimer la commande /{{name}} ?'
    }
    readonly providers: {
      readonly label: 'Fournisseurs de modèles'
      readonly hint: 'Points d’accès compatibles OpenAI (modèles internes…). Clé gardée dans le trousseau macOS.'
      readonly file: 'Fichier de {{agent}} : <code>{{file}}</code>'
      readonly none: 'Aucun fournisseur pour {{agent}} : ses modèles viennent de ses propres fournisseurs (connexion dans son terminal).'
      readonly add: 'Ajouter un fournisseur'
      readonly only: {
        readonly label: 'Seulement ces fournisseurs'
        readonly hint: '{{agent}} ne propose plus que les modèles des fournisseurs activés ici.'
      }
      readonly enable: 'Activer'
      readonly disable: 'Désactiver'
      readonly enabledLabel: '{{name}} activé'
      readonly models_one: '{{count}} modèle'
      readonly models_other: '{{count}} modèles'
      readonly models_many: '{{count}} modèles'
      readonly npm: 'autre paquet'
      readonly key: {
        readonly label: 'clé'
        readonly stored: 'enregistrée'
        readonly unreadable: 'illisible, à saisir de nouveau'
        readonly fromEnv: 'fournie par l’environnement ({{env}})'
        readonly none: 'aucune ({{env}})'
        readonly plain: 'en clair dans le fichier'
        readonly file: 'lue dans {{path}}'
        readonly missing: 'aucune'
        readonly set: 'Définir la clé'
        readonly replace: 'Remplacer la clé'
        readonly remove: 'Supprimer la clé'
        readonly setLabel: 'Clé de {{name}}'
        readonly help: 'Chiffrée dans le trousseau macOS, posée dans {{env}} au lancement de l’agent ; une clé en clair du fichier est remplacée par {env:{{env}}}.'
      }
      readonly test: 'Tester'
      readonly testLabel: 'Tester {{name}}'
      readonly testing: 'test…'
      readonly reachable: 'Répond · {{models}} · {{seconds}}'
      readonly edit: 'Modifier'
      readonly editLabel: 'Modifier {{name}}'
      readonly remove: 'Supprimer'
      readonly removeLabel: 'Supprimer {{name}}'
      readonly form: {
        readonly newTitle: 'Nouveau fournisseur pour {{agent}}'
        readonly editTitle: 'Modifier « {{name}} »'
        readonly id: 'Identifiant'
        readonly idPlaceholder: 'llmaas'
        readonly idHint: 'Préfixe des modèles chez l’agent, par exemple llmaas/qwen3-32b.'
        readonly name: 'Nom affiché'
        readonly namePlaceholder: 'LLMaaS interne'
        readonly url: 'Adresse de base'
        readonly urlPlaceholder: 'https://llm.interne.exemple/v1'
        readonly urlHint: 'Celle de l’API compatible OpenAI, /v1 compris, sans /chat/completions.'
        readonly models: 'Modèles'
        readonly modelsPlaceholder: 'qwen3-32b = Qwen 3 32B\nmistral-small'
        readonly modelsHint: 'Un par ligne : l’identifiant chez le fournisseur, puis « = libellé » (facultatif).'
      }
      readonly removeAsk: 'Supprimer le fournisseur « {{name}} » ?'
    }
    readonly network: {
      readonly label: 'Réseau d’entreprise'
      readonly hint: 'Transmis aux agents à leur prochain lancement. Vide : ce que donne le shell de connexion.'
      readonly proxy: {
        readonly label: 'Proxy'
        readonly hint: 'Adresse du proxy de l’entreprise, identifiants compris s’il en faut.'
      }
      readonly noProxy: {
        readonly label: 'Sans proxy'
        readonly hint: 'Hôtes joints en direct, séparés par des virgules (localhost par défaut).'
      }
      readonly caCerts: {
        readonly label: 'Certificats de l’entreprise'
        readonly hint: 'Fichier PEM des autorités de l’entreprise (proxy qui ré-chiffre, services internes).'
      }
      readonly fromShell: '{{value}} (shell)'
      readonly empty: 'aucun'
      readonly saved: 'Enregistré : pris en compte au prochain lancement d’un agent.'
      readonly summary: {
        readonly set: 'réseau d’entreprise : {{list}}'
        readonly none: 'réseau d’entreprise : rien de défini'
        readonly proxy: 'proxy'
        readonly noProxy: 'sans proxy'
        readonly caCerts: 'certificats'
      }
    }
    readonly advanced: 'Avancé'
    readonly appearance: {
      readonly interface: 'Interface'
      readonly thread: 'Fil'
      readonly code: 'Code et terminal'
      readonly theme: {
        readonly label: 'Thème'
        readonly hint: 'Système : Clair le jour, Sombre la nuit, comme le Mac.'
        readonly system: 'Système'
        readonly light: 'Clair'
        readonly dark: 'Sombre'
        readonly black: 'Nuit noire'
        readonly fjord: 'Fjord'
        readonly fjordNight: 'Fjord nuit'
        readonly aurora: 'Aurore'
        readonly auroraNight: 'Aurore nuit'
        readonly new: 'Nouveau'
        readonly newName: '{{name}}, nouveau'
      }
      readonly accent: {
        readonly label: 'Couleur d’accent'
        readonly orange: 'Orange'
        readonly blue: 'Bleu'
        readonly violet: 'Violet'
        readonly pink: 'Rose'
        readonly green: 'Vert'
        readonly graphite: 'Graphite'
      }
      readonly conversationFont: {
        readonly label: 'Police des réponses'
        readonly hint: 'Inter (livrée avec Bobine), une police du système ou une police installée.'
        readonly inter: 'Inter'
        readonly systemSans: 'Système (sans serif)'
        readonly serif: 'Serif du système'
        readonly installed: 'Polices installées'
      }
      readonly conversationSize: {
        readonly label: 'Taille des réponses'
        readonly hint: 'Vos messages sont un peu plus petits.'
      }
      readonly density: {
        readonly label: 'Densité'
        readonly hint: 'Compacte : moins d’espace entre les messages, les outils et les lignes de la liste.'
        readonly normal: 'Normale'
        readonly compact: 'Compacte'
      }
      readonly presentation: {
        readonly title: 'Présentation'
        readonly label: 'Mode présentation'
        readonly hint: 'Démo ou partage d’écran : texte agrandi, coûts masqués, chemins en ~, silence.'
      }
      readonly width: {
        readonly label: 'Largeur du fil'
        readonly narrow: 'Étroite'
        readonly normal: 'Normale'
        readonly wide: 'Large'
      }
      readonly codeFont: {
        readonly label: 'Police du code'
        readonly hint: 'Blocs de code, diffs et sorties de commandes.'
        readonly jetbrains: 'JetBrains Mono'
        readonly systemMono: 'Chasse fixe du système'
        readonly installed: 'Polices à chasse fixe installées'
      }
      readonly codeSize: { readonly label: 'Taille du code' }
      readonly codeLigatures: {
        readonly label: 'Ligatures du code'
        readonly hint: 'Dessine != en ≠ et => en flèche, si la police du code en a.'
      }
      readonly terminalFont: {
        readonly label: 'Police du terminal'
        readonly hint: 'Automatique : une « Nerd Font » installée, sinon SF Mono.'
        readonly auto: 'Automatique'
      }
      readonly terminalSize: { readonly label: 'Taille du terminal' }
      readonly preview: {
        readonly label: 'Aperçu'
        readonly answer: 'Voici la réponse de l’agent : le fichier <code>README.md</code> est à jour et les tests passent.'
        readonly greeting: 'Bonjour'
        readonly comment: 'accueil'
        readonly result: '312 tests en 4,1 s'
      }
      readonly fonts: { readonly current: '{{font}} (non installée)' }
    }
    readonly notifications: {
      readonly whenDone: 'Quand un agent a fini ou attend'
      readonly sound: 'Son'
      readonly notifications: {
        readonly label: 'Notifications'
        readonly hint: 'Une bannière quand la fenêtre est en arrière-plan.'
        readonly blocked: 'macOS bloque les bannières de Bobine. Le son et le Dock marchent quand même.'
        readonly openSettings: 'Ouvrir les réglages du Mac'
      }
      readonly dockBounce: {
        readonly label: 'Faire rebondir l’icône du Dock'
        readonly hint: 'Une fois pour une réponse finie, jusqu’à votre retour s’il attend.'
      }
      readonly dockBadge: {
        readonly label: 'Compteur sur l’icône du Dock'
        readonly hint: 'Le nombre de conversations qui attendent votre attention.'
      }
      readonly attentionSound: {
        readonly label: 'Son quand un agent attend'
        readonly hint: 'Même sans notifications.'
        readonly none: 'Aucun'
        readonly play: 'Écouter'
        readonly playLabel: 'Écouter le son'
      }
    }
    readonly privacy: {
      readonly allowed: 'Autorisé sans demander'
      readonly allowedHint: '« Toujours autoriser » d’un agent, et les certificats acceptés, se rangent ici.'
      readonly tools: {
        readonly label: 'Outils'
        readonly revokeLabel: 'Ne plus autoriser d’office {{tool}}'
        readonly revokeAsk: 'Ne plus autoriser {{tool}} d’office ? L’agent redemandera.'
        readonly known: { readonly todoList: 'Mise à jour de la liste de tâches' }
      }
      readonly sites: {
        readonly label: 'Sites'
        readonly revokeLabel: 'Ne plus autoriser d’office {{site}}'
        readonly revokeAsk: 'Ne plus autoriser {{site}} d’office ? L’agent redemandera.'
      }
      readonly commands: {
        readonly label: 'Commandes · {{folder}}'
        readonly revokeLabel: 'Ne plus lancer d’office {{command}}'
        readonly revokeAsk: 'Ne plus lancer « {{command}} » d’office ? L’agent redemandera.'
      }
      readonly none: 'Rien pour l’instant.'
      readonly revoke: 'Révoquer'
      readonly browser: 'Navigateur intégré'
      readonly commandsTitle: 'Commandes de Bobine'
      readonly askEveryCommand: {
        readonly label: 'Toujours demander avant que Bobine lance une commande'
        readonly hint: 'Terminal, serveur, compilation, même autorisés ; l’agent, lui, suit ses propres réglages.'
      }
      readonly keepCookies: {
        readonly label: 'Garder les connexions'
        readonly hint: 'Cookies et connexions du navigateur intégré, d’un lancement à l’autre.'
      }
      readonly browserData: {
        readonly cleared: 'Données effacées : il faudra se reconnecter aux sites.'
        readonly label: 'Données du navigateur'
        readonly hint: 'Cookies, connexions, stockage des sites et cache du navigateur intégré.'
        readonly clearing: 'Effacement…'
        readonly clear: 'Effacer'
      }
      readonly worktreeSetups: {
        readonly label: 'Préparation des worktrees · {{folder}}'
        readonly revokeLabel: 'Ne plus lancer d’office la préparation de {{folder}}'
        readonly revokeAsk: 'Ne plus lancer d’office « {{command}} » dans les worktrees de {{folder}} ? Bobine redemandera.'
      }
      readonly certificates: {
        readonly label: 'Certificats acceptés'
        readonly session: 'jusqu’à la fermeture'
        readonly remembered: 'toujours'
        readonly stale: '(ancien)'
        readonly revokeLabel: 'Ne plus accepter le certificat de {{site}}'
        readonly revokeAsk: 'Ne plus accepter ce certificat de {{site}} ? Ses pages afficheront de nouveau l’avertissement.'
      }
    }
    readonly data: {
      readonly backupTitle: 'Historique'
      readonly backup: {
        readonly done: 'Sauvegardé dans {{folder}}'
        readonly label: 'Sauvegarde de l’historique'
        readonly hint: 'Copie datée de tout le profil (conversations, réglages, tâches…), sans les clés d’API.'
        readonly running: 'Copie…'
        readonly action: 'Sauvegarder…'
      }
      readonly recentFolders: {
        readonly label: 'Dossiers récents'
        readonly none: 'Aucun.'
        readonly forget: 'Oublier {{folder}}'
      }
      readonly orphans: {
        readonly label: 'Worktrees orphelins'
        readonly hint: 'Sans conversation, même dans la corbeille. « Nettoyer » les efface avec leur contenu.'
        readonly none: 'Aucun.'
        readonly clean: 'Nettoyer'
        readonly cleanLabel: 'Nettoyer {{path}}'
        readonly detail_dirty_one: '{{count}} fichier non commité'
        readonly detail_dirty_other: '{{count}} fichiers non commités'
        readonly detail_dirty_many: '{{count}} fichiers non commités'
        readonly detail_ahead_one: '{{count}} commit non fusionné'
        readonly detail_ahead_other: '{{count}} commits non fusionnés'
        readonly detail_ahead_many: '{{count}} commits non fusionnés'
        readonly refresh: 'Rechercher'
        readonly cleanAsk: 'Supprimer le worktree {{branch}} et sa branche ?'
        readonly detail_ignored_one: '{{count}} élément ignoré'
        readonly detail_ignored_many: '{{count}} éléments ignorés'
        readonly detail_ignored_other: '{{count}} éléments ignorés'
        readonly detail_unreadable: 'contenu illisible : Bobine refuse de le nettoyer'
        readonly keep: 'Garder'
        readonly ignoredNamed_one: '{{count}} élément ignoré par git : {{files}}'
        readonly ignoredNamed_other: '{{count}} éléments ignorés par git : {{files}}'
        readonly ignoredNamed_many: '{{count}} éléments ignorés par git : {{files}}'
        readonly cleanAskNoBranch: 'Supprimer le worktree {{path}} ? Aucune branche n’est supprimée.'
        readonly purge: 'Effacement interrompu : un worktree déjà nettoyé, pas encore entièrement effacé (l’app a été quittée pendant l’effacement).'
        readonly resume: 'Reprendre'
        readonly resumeLabel: 'Reprendre l’effacement de {{path}}'
        readonly purgeFailed: 'L’effacement n’a pas pu reprendre : le dossier ne ressemble plus à un worktree mis de côté par Bobine (lien, ou worktree encore connu de git). Rien n’a été effacé.'
        readonly purgeBlocked: {
          readonly name: 'Ce dossier ne porte pas le nom d’un worktree mis de côté par Bobine : il n’est pas effacé.'
          readonly link: 'C’est un lien, pas un dossier mis de côté : Bobine ne le suit pas et n’efface rien.'
          readonly outside: 'Ce dossier n’est pas dans le dossier des worktrees du dépôt : rien n’est effacé.'
          readonly registered: 'git connaît encore ce worktree (verrouillé, ou pas encore oublié) : rien n’est effacé.'
          readonly unreadable: 'Illisible pour git : rien n’est effacé.'
        }
        readonly homeFree: 'Verrouillé, mis de côté : rien n’est effacé.'
        readonly homeTaken: 'Verrouillé, mis de côté, sa place est prise : rien n’est effacé.'
        readonly restore: 'Remettre à sa place'
        readonly restoreLabel: 'Remettre {{path}} à sa place, {{home}}'
        readonly reveal: 'Ouvrir le dossier'
        readonly revealLabel: 'Ouvrir le dossier {{path}}'
        readonly restoreTaken: 'Sa place est prise : le worktree reste mis de côté, rien n’a été effacé ni déplacé.'
        readonly restoreFailed: 'Le worktree n’a pas pu revenir à sa place : git ne l’attend plus là, ou le dossier a changé. Rien n’a été effacé.'
        readonly setAside: 'Ce worktree est mis de côté : remettez-le à sa place d’abord. Rien n’a été effacé.'
        readonly erasing: 'Effacement en cours (un gros dossier peut prendre quelques minutes) : rien d’autre n’attend.'
      }
      readonly fresh: {
        readonly title: 'Recommencer à neuf'
        readonly tryLabel: 'Essayer Bobine comme neuve'
        readonly tryHint: 'Une seconde Bobine sur un profil vide, effacé à sa fermeture ; la vôtre n’est pas touchée.'
        readonly tryAction: 'Ouvrir'
        readonly tryDone: 'Seconde Bobine ouverte sur un profil temporaire.'
        readonly agentsLabel: 'Agents comme sur un Mac neuf'
        readonly agentsHint: 'Les agents y redemandent connexion et confiance des dossiers ; les vraies restent.'
        readonly resetLabel: 'Réinitialiser Bobine'
        readonly resetHint: 'Tout ce que Bobine garde ici part à la corbeille ; projets et agents ne bougent pas.'
        readonly resetAction: 'Réinitialiser…'
        readonly confirmTitle: 'Réinitialiser Bobine ?'
        readonly lead: 'Bobine se ferme, met ses données à la corbeille (récupérables tant qu’elle n’est pas vidée), puis redémarre comme au premier lancement.'
        readonly leadUninstall: 'Bobine se ferme, met ses données à la corbeille (récupérables tant qu’elle n’est pas vidée), puis part elle aussi à la corbeille.'
        readonly leadClose: 'Bobine se ferme et met ses données à la corbeille (récupérables tant qu’elle n’est pas vidée) ; relancez-la ensuite.'
        readonly trashHead: 'Part à la corbeille'
        readonly keepHead: 'Reste en place'
        readonly kind: {
          readonly conversations: 'Conversations'
          readonly settings: 'Réglages, clés d’API, sites autorisés'
          readonly usage: 'Journal de consommation'
          readonly browser: 'Cookies et données du navigateur'
          readonly other: 'Journaux, cache et le reste'
        }
        readonly countSize: '{{count}} · {{size}}'
        readonly keychain: 'Sauf la clé « Bobine Safe Storage » du trousseau, qui chiffre les clés d’API : elle est supprimée définitivement. Les clés d’API enregistrées dans Bobine seront à recoller, même si vous remettez ses données.'
        readonly officeTools: 'Et les outils des skills Office que vous avez installés (dossier office-tools) : il faudra recoller leur commande.'
        readonly keepProjects: 'Vos projets et leurs worktrees'
        readonly keepAgents: 'Les agents : leurs connexions, réglages et sessions'
        readonly app: 'L’app Bobine'
        readonly uninstall: 'Mettre aussi l’app à la corbeille (désinstaller)'
        readonly confirmAction: 'Tout effacer et redémarrer'
        readonly confirmUninstall: 'Tout effacer et désinstaller'
        readonly confirmClose: 'Tout effacer et fermer'
        readonly loading: 'Calcul des tailles…'
        readonly chip: 'Profil temporaire · effacé à la fermeture'
        readonly chipTip: 'Seconde Bobine sur un profil vide : rien n’en est gardé à sa fermeture.'
        readonly temporaryNoReset: 'Un profil temporaire ne se réinitialise pas : fermez-le, il est effacé.'
        readonly trashFolder: 'Bobine — données du'
        readonly readmeName: 'LISEZ-MOI.txt'
        readonly readme: 'Données de Bobine mises à la corbeille par « Réinitialiser Bobine ». Pour les récupérer, quittez Bobine et remettez chaque élément à l’endroit indiqué (« nom  <-  d’où il vient »). Une ligne « - Bobine Safe Storage » en fin de liste : la clé du trousseau qui chiffrait les clés d’API a été supprimée ; recollez vos clés d’API dans Réglages.'
      }
      readonly restore: {
        readonly label: 'Restaurer une sauvegarde'
        readonly hint: 'Remplace historique et réglages ; l’état actuel est gardé à côté. Bobine redémarre.'
        readonly action: 'Restaurer…'
        readonly confirmTitle_one: 'Restaurer la sauvegarde du {{date}} ({{count}} conversation) ?'
        readonly confirmTitle_many: 'Restaurer la sauvegarde du {{date}} ({{count}} conversations) ?'
        readonly confirmTitle_other: 'Restaurer la sauvegarde du {{date}} ({{count}} conversations) ?'
        readonly confirmText_one: 'Votre conversation et vos réglages actuels seront remplacés. Ils sont d’abord gardés à côté, dans le dossier de données de Bobine, d’où ils se restaurent de la même façon. Bobine redémarre.'
        readonly confirmText_many: 'Vos {{count}} conversations et vos réglages actuels seront remplacés. Ils sont d’abord gardés à côté, dans le dossier de données de Bobine, d’où ils se restaurent de la même façon. Bobine redémarre.'
        readonly confirmText_other: 'Vos {{count}} conversations et vos réglages actuels seront remplacés. Ils sont d’abord gardés à côté, dans le dossier de données de Bobine, d’où ils se restaurent de la même façon. Bobine redémarre.'
        readonly confirm: 'Restaurer et redémarrer'
        readonly notBackup: 'Ce dossier n’est pas une sauvegarde de Bobine. Choisissez le dossier créé par « Sauvegarder… » (son nom commence par bobine-sauvegarde).'
        readonly newer: 'Sauvegarde d’une version plus récente de Bobine : celle-ci ne peut pas la restaurer.'
        readonly keys: 'Les clés d’API saisies pour les agents déclarés (Réglages › Agents) ne sont pas dans une sauvegarde : il faudra les ressaisir.'
      }
      readonly trash: {
        readonly title: 'Corbeille'
        readonly hint: 'Conversations supprimées, effacées pour de bon 30 jours après.'
        readonly empty: 'La corbeille est vide.'
        readonly deletedOn: 'supprimée le {{date}}'
        readonly erasedIn_one: 'effacée dans {{count}} jour'
        readonly erasedIn_many: 'effacée dans {{count}} jours'
        readonly erasedIn_other: 'effacée dans {{count}} jours'
        readonly erasedToday: 'effacée aujourd’hui'
        readonly noFolder: 'Sans dossier'
        readonly children_one: 'avec son travail'
        readonly children_other: 'avec ses {{count}} travaux'
        readonly children_many: 'avec ses {{count}} travaux'
        readonly restore: 'Restaurer'
        readonly erase: 'Effacer définitivement'
        readonly eraseConfirm: 'Effacer définitivement ?'
        readonly eraseAction: 'Effacer'
      }
    }
    readonly memory: {
      readonly enabled: {
        readonly label: 'Mémoire activée'
        readonly hint: 'Les agents proposent, vous décidez : rien n’est gardé sans votre accord.'
        readonly hintOff: 'Désactivée : les agents ne reçoivent ni souvenirs ni outil ; les vôtres restent ici.'
      }
      readonly entries: 'Souvenirs'
      readonly picker: 'Mémoire affichée'
      readonly you: 'Vous · tous les projets'
      readonly projects: 'Projets'
      readonly thisProject: 'Ce projet'
      readonly missing: 'Projets introuvables'
      readonly missingHint: 'Le dossier de ce projet est introuvable (déplacé ou supprimé).'
      readonly attach: 'Rattacher à un dossier…'
      readonly attached_one: '{{count}} souvenir rattaché.'
      readonly attached_other: '{{count}} souvenirs rattachés.'
      readonly empty: 'Aucun souvenir ici pour l’instant.'
      readonly broken: 'Un souvenir illisible a été mis de côté ({{file}}) ; « Tout effacer » le supprime.'
      readonly export: 'Exporter…'
      readonly exported: 'Exporté dans {{file}}'
      readonly reveal: 'Afficher dans le Finder'
      readonly clear: 'Tout effacer…'
      readonly clearAction: 'Tout effacer'
      readonly clearConfirm_one: 'Effacer {{count}} souvenir ? Les agents ne le recevront plus.'
      readonly clearConfirm_other: 'Effacer les {{count}} souvenirs ? Les agents ne les recevront plus.'
      readonly external: 'contenu externe'
      readonly byYou: 'vous'
      readonly proposedBy: 'Proposé par'
      readonly updated: 'Retenu le'
      readonly file: 'Fichier'
      readonly edit: 'Modifier'
      readonly moveToYou: 'Déplacer vers Vous'
      readonly moveToProject: 'Déplacer vers ce projet'
      readonly moveError: {
        readonly changed: 'Ce souvenir a changé entre-temps : rouvrez-le.'
        readonly exists: 'Un souvenir du même nom existe déjà de l’autre côté.'
        readonly full: 'L’autre mémoire est pleine.'
      }
      readonly delete: 'Supprimer'
      readonly deleteConfirm: 'Supprimer « {{description}} » ?'
      readonly changedAside: 'Ce souvenir a changé entre-temps : rouvrez-le.'
      readonly description: 'Description'
      readonly type: 'Type'
      readonly text: 'Texte'
      readonly save: 'Enregistrer'
      readonly secret: 'Ressemble à un secret (clé, jeton, mot de passe) : notez plutôt où il est rangé.'
      readonly invalid: {
        readonly description: 'Une seule ligne, {{description}} caractères au plus.'
        readonly body: 'Entre 1 et {{body}} caractères.'
        readonly other: 'Ce souvenir n’est pas valide.'
      }
      readonly changedWhileEditing: 'Ce souvenir a été modifié entre-temps.'
      readonly reload: 'Recharger (vos modifications seront perdues)'
      readonly attached_many: '{{count}} souvenirs rattachés.'
      readonly clearConfirm_many: 'Effacer les {{count}} souvenirs ? Les agents ne les recevront plus.'
      readonly where: 'Commune à tous les agents, en clair sur ce Mac.'
      readonly outside: 'Modifié hors de Bobine'
      readonly outsideNotice: 'Ce fichier a été modifié hors de Bobine (éditeur, ou un agent par ses propres outils) : il n’est plus donné aux agents tant que vous ne l’avez pas relu.'
      readonly keepChanges: 'Garder ces modifications'
      readonly byUnknown: 'inconnu'
      readonly keyLocked: 'Bobine ne peut pas lire sa clé dans le trousseau : les souvenirs ne sont pas donnés aux agents, et rien ne peut être validé. Autorisez l’accès au trousseau, puis relancez Bobine.'
      readonly keyRecreated: 'Clé de la mémoire recréée : revalidez vos souvenirs (« Garder ces modifications ») pour qu’ils soient de nouveau donnés aux agents.'
    }
  }
  readonly settingsSearch: {
    readonly firstName: 'nom accueil salutation bonjour'
    readonly language: 'langue language interface anglais english français traduction'
    readonly theme: 'apparence thème mode clair sombre système aurore nuit noire noir oled fjord couleurs'
    readonly accent: 'couleur orange bleu violet rose vert graphite boutons'
    readonly keepAwake: 'veille sommeil éveillé écran batterie'
    readonly askEveryCommand: 'commande demander toujours accord autorisation terminal serveur compilation sécurité'
    readonly keepCookies: 'navigateur intégré cookies connexion session garder'
    readonly browserData: 'navigateur intégré effacer cookies cache connexions vider'
    readonly quickEntry: 'raccourci global option commande b espace capture écran barre flottante'
    readonly command: 'bobine terminal ligne de commande shell code installer path ouvrir dossier'
    readonly notifications: 'alerte bannière badge dock son'
    readonly dockBounce: 'rebond rebondir icône dock alerte arrière-plan attention réponse finie'
    readonly dockBadge: 'badge compteur nombre pastille icône dock à traiter attente'
    readonly attentionSound: 'son alerte autorisation question arrière-plan premier plan bip'
    readonly backup: 'sauvegarder copie backup conversations'
    readonly conversationFont: 'typographie serif sans serif empattements caractères polices installées'
    readonly codeFont: 'monospace chasse fixe menlo jetbrains fira cascadia blocs diffs'
    readonly width: 'colonne étroite large écran'
    readonly density: 'densité compacte espace interligne serré'
    readonly presentation: 'présentation démo partage d’écran projeter silence'
    readonly conversationFontSize: 'zoom grandeur caractères lisibilité'
    readonly terminalFont: 'terminal typographie famille monospace'
    readonly terminalFontSize: 'terminal zoom caractères'
    readonly newConversation: 'défaut départ démarrage'
    readonly agent: 'bob opencode profil défaut'
    readonly folder: 'répertoire projet espace de travail workspace'
    readonly mode: 'plan exécution agent départ'
    readonly agents: 'bob opencode installés disponibles capacités version fonctions propres annoncé protocole'
    readonly recentFolders: 'répertoires projets oublier'
    readonly mcp: 'mcp outils serveur extension'
    readonly commands: 'commandes slash / personnelles prompt'
    readonly projectCommands: 'commandes slash dossier .bobine'
    readonly shortcut: 'raccourci clavier touche'
    readonly diagnostics: 'problème panne vérifier installation agents version electron système path connexion licence dossier approuvé rapport signaler issue github'
    readonly environment: 'path shell variables'
    readonly ios: 'xcode axe simctl iphone'
    readonly android: 'sdk adb android studio'
    readonly about: 'application nouveautés'
    readonly log: 'journal log logs trace débogage détaillé main.log agents.log console finder ouvrir'
    readonly maxChildren: 'plafond limite nombre maximum travaux délégués parallèle lancer en parallèle conversations filles sous-tâches'
    readonly childProposals: 'proposer travaux délégués découper chantiers parallèle worktree agent contexte conversations filles sous-tâches'
    readonly maxLive: 'conversations actives ouvertes agents vivants mémoire ram rechargement recharger plafond limite nombre maximum'
    readonly providers: 'fournisseur modèle llmaas openai compatible point d’accès interne entreprise opencode'
    readonly network: 'réseau entreprise proxy certificat https_proxy no_proxy node_extra_ca_certs'
    readonly proxy: 'proxy https_proxy http_proxy entreprise réseau'
    readonly noProxy: 'no_proxy sans proxy hôtes direct'
    readonly caCerts: 'certificat ca pem node_extra_ca_certs autorité tls ssl entreprise'
    readonly providersGroup: 'fournisseur modèle llmaas point d’accès joint'
    readonly orphans: 'worktree orphelin branche nettoyer git'
    readonly you: 'prénom langue personnel'
    readonly mac: 'veille fenêtre rapide raccourci global'
    readonly interface: 'apparence thème accent mode couleurs'
    readonly thread: 'fil réponses police taille largeur'
    readonly codeAndTerminal: 'code terminal police monospace taille'
    readonly codeFontSize: 'code taille blocs diffs sorties zoom'
    readonly codeLigatures: 'ligatures != ≠ flèche => police code jetbrains fira'
    readonly whenDone: 'notifications dock bannière fini attend'
    readonly sound: 'son alerte bip'
    readonly children: 'travaux délégués parallèle conversations filles sous-tâches'
    readonly allowed: 'permissions autorisations autorisés autorisées outils sites commandes toujours révoquer dossier'
    readonly browser: 'navigateur intégré cookies connexions données'
    readonly backupTitle: 'historique sauvegarde copie'
    readonly connection: 'connexion clé api jeton'
    readonly apiKey: 'clé api jeton connexion trousseau'
    readonly announced: 'annoncé capacités protocole version'
    readonly specific: 'propre fonctions particulier'
    readonly agentPage: 'agent page version commande relancer'
    readonly usage: 'consommation coût coûts jetons quota dépense bobcoins dollars échanges statistiques tableau graphique'
    readonly usageByModel: 'modèle modèles coût jetons par échange'
    readonly usageByProject: 'projet projets dépôt dossier worktree'
    readonly usageConversations: 'conversations plus consommé longues'
    readonly quota: 'quota bobcoins budget plafond mois serveur'
    readonly spend: 'dépense bobcoins ce mac aujourd’hui semaine mois'
    readonly usageHistory: 'historique effacer remettre à zéro réinitialiser'
    readonly usageReset: 'effacer remettre à zéro réinitialiser supprimer historique consommation journal'
    readonly customAgent: 'ajouter déclarer agent acp personnalisé autre commande arguments variables environnement'
    readonly freshTitle: 'recommencer neuf zéro nouveau'
    readonly freshTry: 'essayer profil temporaire tester neuve seconde'
    readonly freshAgents: 'agents neufs connexion sso confiance'
    readonly freshReset: 'réinitialiser reset effacer désinstaller supprimer corbeille'
    readonly editor: 'éditeur ouvrir fichier ligne vs code visual studio cursor zed intellij jetbrains ide'
    readonly tips: 'astuce conseil aide suggestion languette'
    readonly memory: 'mémoire souvenirs retenir oublier agents index Claude'
    readonly restore: 'restaurer sauvegarde revenir remplacer annuler'
    readonly trash: 'corbeille supprimées effacer définitivement récupérer restaurer'
    readonly roles: 'rôles équipe expert spécialiste reviewer tech lead agents sous-agents modes @'
    readonly commitDraft: 'commit message git agent rédaction conventional commits mémoire'
    readonly updates: 'mise à jour version nouvelle version github vérifier'
    readonly discussion: 'discussion chat espace documents'
    readonly officeSkills: 'skills office word excel powerpoint pdf docx xlsx pptx documents python libreoffice outils anthropic'
    readonly commitMessage: 'commit message git conventional commits gitmoji émoji type portée format'
  }
  readonly diagnostics: {
    readonly group: {
      readonly environment: 'Environnement'
      readonly ios: 'Simulateur iOS'
      readonly android: 'Émulateur Android'
      readonly mcp: 'Serveurs MCP'
      readonly providers: 'Fournisseurs de modèles'
    }
    readonly view: {
      readonly trial: 'Essai'
      readonly checks: 'Vérifications'
      readonly starting: 'Démarrage'
      readonly trialRunning: 'essai en cours…'
      readonly version: 'Version'
      readonly checking: 'vérification…'
    }
    readonly rerun: 'Relancer'
    readonly copyReport: 'Copier le rapport'
    readonly reportIssue: 'Signaler un problème'
    readonly reportIssueHint: 'Ouvre une issue GitHub dans le navigateur, préremplie avec la version et ce rapport. Rien n’est envoyé avant que vous ne la validiez sur GitHub.'
    readonly reportIssueTruncated: '[Rapport coupé pour tenir dans l’adresse : coller le reste depuis « Copier le rapport ».]'
    readonly privacy: 'Rien n’est envoyé à un modèle. Chaque agent est lancé hors conversation, dans le dossier courant. Bobine n’ouvre d’office une session d’essai que chez un agent qui sait la supprimer, et la supprime ensuite.'
    readonly log: {
      readonly label: 'Journal'
      readonly level: 'Niveau du journal'
      readonly levels: {
        readonly normal: 'Normal'
        readonly detailed: 'Détaillé'
        readonly trace: 'Trace'
      }
      readonly hint: {
        readonly normal: 'Seul main.log est écrit.'
        readonly detailed: 'En plus, chaque échange avec les agents (messages, outils de l’app, sortie d’erreur), sans leur contenu, dans agents.log.'
        readonly trace: 'En plus, des extraits du contenu (messages, fichiers, résultats), secrets masqués. Jusqu’au prochain lancement.'
      }
      readonly imposed: 'Imposé par BOBINE_LOG.'
      readonly open: 'Ouvrir'
      readonly openLabel: 'Ouvrir {{file}}'
      readonly reveal: 'Afficher dans le Finder'
      readonly revealLabel: 'Afficher {{file}} dans le Finder'
      readonly empty: 'vide'
      readonly fileHint: {
        readonly main: 'Démarrage, erreurs, agents lancés et arrêtés, durée des tours, agent silencieux.'
        readonly agents: 'Les échanges avec les agents, aux niveaux Détaillé et Trace.'
      }
    }
    readonly copyCommand: 'Copier la commande'
    readonly mcp: {
      readonly servers: 'Serveurs'
      readonly reading: 'lecture…'
      readonly unreadable: 'configuration illisible'
      readonly file: 'Fichier de {{agent}}'
      readonly fileFix: 'Rien n’y est écrit tant qu’il est illisible : corrigez-le.'
      readonly disabled: 'désactivé'
      readonly byAgent: 'connexion par {{agent}} : état dans Réglages › Serveurs MCP'
      readonly testing: 'test…'
      readonly errorFix: 'Vérifiez sa commande ou son adresse dans Réglages › Serveurs MCP.'
      readonly none: 'aucun serveur configuré'
      readonly serverFolder: '{{name}} ({{agent}}, ce dossier)'
      readonly serverGlobal: '{{name}} ({{agent}}, global)'
      readonly tools_one: '{{count}} outil'
      readonly tools_other: '{{count}} outils'
      readonly tools_many: '{{count}} outils'
    }
    readonly level: {
      readonly ok: 'bon'
      readonly warning: 'à regarder'
      readonly error: 'en erreur'
      readonly optional: 'facultatif'
      readonly pending: 'en cours'
    }
    readonly action: {
      readonly 'reload-shell-env': 'Relire le PATH'
      readonly 'try-session': 'Essayer une session'
      readonly 'open-agents-settings': 'Réglages › Agents'
      readonly 'open-mcp-settings': 'Réglages › Serveurs MCP'
    }
    readonly report: {
      readonly title: 'Diagnostic de Bobine — {{date}}'
      readonly check: '{{label}} : {{detail}}'
    }
    readonly summary: {
      readonly errors_one: '{{count}} problème'
      readonly errors_other: '{{count}} problèmes'
      readonly warnings_one: '{{count}} point à regarder'
      readonly warnings_other: '{{count}} points à regarder'
      readonly pending_one: '{{count}} vérification en cours'
      readonly pending_other: '{{count}} vérifications en cours'
      readonly ok: 'Tout va bien.'
      readonly errors_many: '{{count}} problèmes'
      readonly warnings_many: '{{count}} points à regarder'
      readonly pending_many: '{{count}} vérifications en cours'
    }
    readonly check: {
      readonly version: 'Version'
      readonly workspace: 'Dossier de travail'
      readonly workspaceMissing: '{{folder}} introuvable'
      readonly noWorkspace: 'Aucun dossier choisi'
      readonly workspaceFix: 'Choisissez un autre dossier dans la zone de saisie.'
      readonly shellPath: 'PATH du shell'
      readonly shellPathFix: 'Sans lui, l’app peut ne pas trouver les agents installés hors des dossiers habituels. Corrigez les fichiers de démarrage du shell, puis relisez le PATH.'
      readonly shellPathFrom: 'lu depuis {{path}}'
      readonly screen: 'Enregistrement de l’écran'
      readonly screenGranted: 'autorisé (captures d’écran)'
      readonly screenNotDetermined: 'pas encore demandé : macOS le demandera à la première capture'
      readonly screenDenied: 'refusé : une capture ne montrerait que le fond d’écran'
      readonly screenFix: 'Réglages Système › Confidentialité et sécurité › Enregistrement de l’écran : cochez Bobine, puis relancez l’app.'
      readonly xcodeMissing: 'pas installé'
      readonly xcodeMissingFix: 'Seulement pour les apps iOS : installez Xcode depuis l’App Store.'
      readonly xcodeCltOnly: 'seuls les outils en ligne de commande sont sélectionnés ({{path}})'
      readonly xcodeCltOnlyFix: 'Le simulateur demande Xcode complet : installez-le, puis sélectionnez-le (droits administrateur).'
      readonly simulators: 'Simulateurs'
      readonly noSimulator: 'aucun simulateur disponible'
      readonly noSimulatorFix: 'Installez un runtime iOS dans Xcode (Réglages › Components), puis créez un simulateur (Window › Devices and Simulators).'
      readonly simulatorsFix: 'Ouvrez Xcode une fois (il finit d’installer ses composants), puis relancez le diagnostic.'
      readonly axe: 'AXe (touchers, vidéo)'
      readonly axeMissing: 'pas trouvé : touchers et vidéo du simulateur indisponibles'
      readonly axeMissingFix: 'AXe est livré avec l’app : réinstallez-la, ou installez AXe (github.com/cameroncooke/AXe).'
      readonly axeTooOld: 'version {{version}} trop ancienne'
      readonly axeTooOldFix: 'Réinstallez l’app, ou mettez AXe à jour (github.com/cameroncooke/AXe).'
      readonly axeQuarantine: '{{version}}{{where}}, en quarantaine'
      readonly axeQuarantineFix: 'macOS peut le bloquer. Retirez l’attribut (sans droits administrateur pour vos fichiers), puis relancez l’app.'
      readonly androidSdk: 'SDK Android'
      readonly androidSdkMissing: 'pas trouvé'
      readonly androidSdkMissingFix: 'Seulement pour les apps Android : installez Android Studio (l’app trouve son SDK même hors du PATH).'
      readonly versionDetail: '{{version}} ({{kind}}) · Electron {{electron}} · {{os}}'
      readonly packaged: 'app installée'
      readonly development: 'développement'
      readonly simulatorsAvailable_one: '{{count}} disponible'
      readonly simulatorsAvailable_other: '{{count}} disponibles'
      readonly simulatorsBooted_one: '{{count}} disponible, {{booted}}'
      readonly simulatorsBooted_other: '{{count}} disponibles, {{booted}}'
      readonly booted_one: '{{count}} démarré'
      readonly booted_other: '{{count}} démarrés'
      readonly axeSilent: 'ne répond pas'
      readonly axeSilentDetail: 'ne répond pas ({{detail}})'
      readonly simulatorsAvailable_many: '{{count}} disponibles'
      readonly simulatorsBooted_many: '{{count}} disponibles, {{booted}}'
      readonly booted_many: '{{count}} démarrés'
      readonly logHint: 'Le journal (Aide › Afficher le journal) en dit plus.'
    }
    readonly agent: {
      readonly command: 'Commande'
      readonly commandMissing: '« {{command}} » introuvable'
      readonly start: 'Démarrage'
      readonly noAnswer: 'pas de réponse'
      readonly noVersion: '{{name}}, version non annoncée'
      readonly version: 'Version'
      readonly untestedVersion: 'Bobine a été vérifié avec {{versions}}'
      readonly untestedVersionFix: 'Les fonctions propres à {{agent}} peuvent ne pas marcher avec cette version. Si quelque chose cloche, signalez-le avec le journal.'
      readonly session: 'Session'
      readonly sessionSkipped: 'pas essayée : {{agent}} ne sait pas supprimer une session, celle d’essai resterait dans son historique'
      readonly sessionSkippedTrial: 'pas essayée d’office sur ce profil d’essai, pour ne rien laisser chez {{agent}}'
      readonly models: 'Modèles'
      readonly noModels: 'aucun modèle proposé'
      readonly noModelsFix: 'Configurez un fournisseur de modèles pour {{agent}}.'
      readonly folder: 'Dossier'
      readonly untrusted: '{{where}} n’est pas approuvé par {{agent}}'
      readonly quotedMethod: '« {{name}} »'
      readonly authTerminal: 'lancez la commande ci-dessous dans un terminal'
      readonly authApiKey: 'enregistrez une clé d’API dans Réglages › Agents'
      readonly auth: 'Connexion'
      readonly notSignedIn: 'non connecté'
      readonly license: 'Licence'
      readonly licenseToAccept: 'à accepter'
      readonly licenseFix: 'Lisez-la et acceptez-la vous-même dans un terminal : l’app ne l’accepte jamais à votre place.'
      readonly alreadyInstalled: 'Déjà installé ? Relisez le PATH.'
      readonly sessionReady: 'prête dans {{where}}'
      readonly sessionReadyKept: 'prête dans {{where}} (session d’essai gardée dans son historique)'
      readonly modelsCount_one: '{{count}} proposé'
      readonly modelsCount_other: '{{count}} proposés'
      readonly modelsDefault_one: '{{count}} proposé, {{current}} par défaut'
      readonly modelsDefault_other: '{{count}} proposés, {{current}} par défaut'
      readonly untrustedFix: 'Ouvrez une conversation dans ce dossier et choisissez « {{choice}} ». Le reste (connexion, licence) se vérifie une fois le dossier approuvé.'
      readonly authInApp: 'ouvrez une conversation et choisissez {{methods}}'
      readonly or: 'ou'
      readonly authFix: 'Pour vous connecter : {{ways}}.'
      readonly sessionFailed: 'ne s’ouvre pas dans {{where}}'
      readonly sessionFailedDetail: 'ne s’ouvre pas dans {{where}} : {{detail}}'
      readonly modelsCount_many: '{{count}} proposés'
      readonly modelsDefault_many: '{{count}} proposés, {{current}} par défaut'
    }
    readonly providers: {
      readonly label: 'Fournisseurs'
      readonly none: 'aucun fournisseur de modèles configuré'
      readonly file: 'Fichier de {{agent}}'
      readonly fileFix: 'Rien n’y est écrit tant qu’il est illisible : corrigez-le.'
      readonly provider: '{{name}} ({{agent}})'
      readonly disabled: 'désactivé'
      readonly models_one: '{{count}} modèle'
      readonly models_other: '{{count}} modèles'
      readonly models_many: '{{count}} modèles'
    }
  }
  readonly mcp: {
    readonly test: {
      readonly connecting: 'Connexion au serveur…'
      readonly toolsTip: 'Outils : {{tools}}'
      readonly tools_one: '{{count}} outil'
      readonly tools_other: '{{count}} outils'
      readonly resources_one: '{{count}} ressource'
      readonly resources_other: '{{count}} ressources'
      readonly prompts_one: '{{count}} prompt'
      readonly prompts_other: '{{count}} prompts'
      readonly reachable: 'Joignable · {{details}}'
      readonly tools_many: '{{count}} outils'
      readonly resources_many: '{{count}} ressources'
      readonly prompts_many: '{{count}} prompts'
    }
    readonly loading: 'Chargement…'
    readonly noAgent: 'Aucun agent installé ne déclare de serveurs MCP.'
    readonly tabsLabel: 'Outils de Bobine et serveurs des agents'
    readonly server: {
      readonly disable: 'Désactiver'
      readonly enable: 'Activer'
      readonly enabledLabel: '{{name}} activé'
      readonly global: 'tous les dossiers'
      readonly folder: 'ce dossier'
      readonly web: 'web'
      readonly testLabel: 'Tester {{name}}'
      readonly test: 'Tester : se connecter au serveur et lister ses outils'
      readonly editLabel: 'Modifier {{name}}'
      readonly edit: 'Modifier'
      readonly copyLabel: 'Copier {{name}} vers {{agent}}'
      readonly copy: 'Copier vers {{agent}}'
      readonly copyMenu: 'Copier vers un autre agent'
      readonly copyMenuLabel: 'Copier {{name}} vers un autre agent'
      readonly copyExists: '{{agent}} a déjà un serveur « {{name}} ».'
      readonly removeLabel: 'Supprimer {{name}}'
      readonly remove: 'Supprimer'
      readonly variables: '{{n}} variable(s)'
      readonly headers: '{{n}} en-tête(s)'
      readonly removeAsk: 'Supprimer le serveur « {{name}} » ?'
    }
    readonly add: 'Ajouter un serveur'
    readonly testAll: 'Tout tester'
    readonly form: {
      readonly editTitle: 'Modifier « {{name}} »'
      readonly newTitle: 'Nouveau serveur pour {{agent}}'
      readonly name: 'Nom'
      readonly namePlaceholder: 'recherche-web'
      readonly transport: 'Type de serveur'
      readonly stdio: 'Commande locale'
      readonly http: 'Adresse web'
      readonly url: 'Adresse'
      readonly urlPlaceholder: 'https://exemple.com/mcp'
      readonly command: 'Commande'
      readonly commandPlaceholder: 'npx -y @exemple/serveur-mcp'
      readonly headers: 'En-têtes (un par ligne, « Nom: valeur »)'
      readonly env: 'Variables (une par ligne, « CLÉ=valeur »)'
      readonly plainText: 'Enregistrées en clair dans le fichier de l’agent, comme si vous l’écriviez à la main.'
      readonly scope: 'Portée'
      readonly scopeGlobal: 'Tous les dossiers'
      readonly scopeProject: 'Ce dossier ({{folder}})'
    }
    readonly state: {
      readonly off: 'désactivé'
      readonly unknown: 'pas encore testé'
      readonly testing: 'test en cours'
      readonly ok: 'joignable'
      readonly error: 'en erreur'
      readonly toConnect: 'à connecter'
      readonly connecting: 'connexion en cours'
      readonly connected: 'connecté'
      readonly expired: 'connexion expirée'
      readonly authUnknown: 'état de la connexion inconnu'
      readonly authError: 'connexion en erreur'
    }
    readonly files: {
      readonly global: 'Déclarés dans les fichiers de {{agent}} : <code>{{global}}</code> (tous les dossiers). Ils valent aussi quand vous utilisez {{agent}} dans un terminal. Un changement compte pour les nouvelles conversations ; relancez une conversation ouverte pour qu’elle en tienne compte.'
      readonly both: 'Déclarés dans les fichiers de {{agent}} : <code>{{global}}</code> (tous les dossiers) et <code>{{project}}</code> (ce dossier). Ils valent aussi quand vous utilisez {{agent}} dans un terminal. Un changement compte pour les nouvelles conversations ; relancez une conversation ouverte pour qu’elle en tienne compte.'
      readonly summary: 'Fichiers de {{agent}}'
    }
    readonly none: 'Aucun serveur MCP pour {{agent}}.'
    readonly check: {
      readonly name: 'Nom invalide : lettres, chiffres, « - », « _ » ou « . », sans espace.'
      readonly url: 'Adresse invalide : elle commence par https://'
      readonly command: 'Commande manquante.'
    }
    readonly bobine: {
      readonly tab: 'Outils de Bobine'
      readonly intro: 'Bobine donne ces outils à tous les agents, par son propre serveur MCP <code>bobine</code> : rien à installer ni à régler. Chaque conversation ne reçoit que ceux qui servent dans son dossier.'
      readonly count_one: '{{count}} outil'
      readonly count_many: '{{count}} outils'
      readonly count_other: '{{count}} outils'
      readonly conditionTip: 'Quand une conversation reçoit ces outils'
      readonly approvalTip: 'Quand l’agent attend votre accord'
      readonly error: 'Outils de Bobine illisibles : {{error}}'
      readonly weight: 'Poids estimé dans le contexte de l’agent, à chaque échange : au plus ≈ {{tokens}} jetons pour les familles activées (≈ {{total}} pour toutes).'
      readonly applies: 'S’applique aux prochaines sessions : les conversations ouvertes gardent leurs outils jusqu’au redémarrage de leur agent (menu ⚙ de la conversation).'
      readonly tokens: '≈ {{tokens}} jetons'
      readonly tokensTip: 'Estimation : environ 4 caractères par jeton, sur les définitions que l’agent reçoit (nom, description, paramètres)'
      readonly off: 'Coupée'
      readonly required: 'Toujours fournie : c’est par elle que l’agent vous pose ses questions'
      readonly disable: 'Ne plus proposer ces outils aux agents'
      readonly enable: 'Proposer ces outils aux agents'
      readonly enabledLabel: '{{name}} : proposés aux agents'
      readonly always: 'Toujours fournie'
      readonly settingOn: 'Activée'
      readonly settingOff: 'Désactivée'
      readonly settingPath: { readonly memory: 'Réglages › Mémoire' }
    }
    readonly preset: {
      readonly figma: {
        readonly name: 'Figma'
        readonly summary: 'Serveur officiel de Figma. La connexion se fait dans votre navigateur, avec {{agent}}.'
      }
      readonly connect: 'Connecter {{name}}'
      readonly notOffered: '{{name}} : pas proposé pour {{agent}}. {{name}} n’accepte que les applications de sa liste ; Bobine ne sait le connecter que par {{agents}}.'
      readonly listLink: 'Liste de {{name}}'
      readonly listLinkTip: 'Ouvre la liste de {{name}} dans votre navigateur'
    }
    readonly auth: {
      readonly toConnect: 'À connecter'
      readonly byAgent: 'Connexion par {{agent}}'
      readonly toConnectTip: 'La connexion se fait dans votre navigateur, avec {{agent}}.'
      readonly connect: 'Se connecter'
      readonly pending: 'Connexion en cours ({{host}})'
      readonly pendingTip: 'Page de connexion ouverte dans votre navigateur : autorisez l’accès, puis revenez ici. Sans réponse, abandon au bout de {{minutes}} min.'
      readonly reopen: 'Rouvrir la page'
      readonly connected: 'Connecté par {{agent}}'
      readonly connectedTip: 'Le jeton reste chez {{agent}} : Bobine ne le voit jamais.'
      readonly connectedNew: 'Les outils de {{name}} sont disponibles dans les nouvelles conversations.'
      readonly disconnect: 'Se déconnecter'
      readonly disconnectAsk: 'Se déconnecter de {{name}} ? {{agent}} oubliera l’accès ; il faudra vous reconnecter.'
      readonly expired: 'Connexion expirée'
      readonly expiredTip: '{{agent}} demande une nouvelle connexion.'
      readonly reconnect: 'Se reconnecter'
      readonly failedTip: 'La connexion n’a pas abouti : {{detail}}'
      readonly reason: {
        readonly timeout: 'Pas de réponse en {{minutes}} min'
        readonly unexpectedPage: 'Page inattendue (<host>{{host}}</host>)'
        readonly stopped: '{{agent}} s’est arrêté'
        readonly failed: 'La connexion n’a pas abouti'
      }
      readonly reasonTip: {
        readonly timeout: '{{agent}} n’a pas reçu l’accord en {{minutes}} min ; la commande a été arrêtée.'
        readonly unexpectedPage: 'la page proposée n’était pas sur {{expected}} ; rien n’a été ouvert, la commande a été arrêtée.'
        readonly stopped: '{{agent}} s’est arrêté sans dire si la connexion avait abouti.'
        readonly failed: '{{agent}} a signalé un échec.'
      }
      readonly retry: 'Réessayer'
      readonly noPage: 'Pas de page de connexion'
      readonly noPageTip: '{{agent}} n’a pas proposé de page de connexion.'
      readonly inTerminal: 'Dans un terminal'
      readonly inTerminalTip: 'Copie « {{command}} » ; dans un terminal, {{agent}} ouvre lui-même la page.'
      readonly copied: 'Copiée : <code>{{command}}</code>'
      readonly copiedLines: 'Copiée ({{lines}} lignes) : <code>{{command}}</code>'
      readonly copiedTip: 'À coller dans un terminal : {{agent}} y ouvre lui-même la page de {{name}}.'
      readonly copyFailed: 'Copie impossible'
      readonly retryHere: 'Réessayer ici'
      readonly unknown: 'État de la connexion inconnu'
      readonly unknownTip: 'L’état n’a pas pu être relu chez {{agent}}.'
      readonly busy: 'Une connexion est déjà en cours.'
      readonly agentMissing: '{{agent}} n’est pas installé.'
      readonly disabled: 'Serveur désactivé : activez-le pour vous connecter.'
      readonly notOffered: '{{agent}} ne sait pas connecter ce serveur.'
      readonly removeAskConnected: 'Supprimer le serveur « {{name}} » ? {{agent}} garde l’accès tant que vous ne vous déconnectez pas.'
      readonly signOut: {
        readonly timeout: 'Pas de réponse de {{agent}} pour la déconnexion'
        readonly failed: 'Déconnexion impossible : {{agent}} n’a pas pu être lancé'
        readonly stillConnected: 'Toujours connecté selon {{agent}}'
        readonly unconfirmed: 'Déconnexion non confirmée : état illisible'
      }
    }
  }
  readonly app: {
    readonly noConversation: 'Aucune conversation affichée.'
    readonly noBeside: 'Aucune conversation à côté.'
    readonly theAgent: 'L’agent'
    readonly showSidebar: 'Afficher la barre latérale'
    readonly newConversation: 'Nouvelle conversation'
    readonly hideChanges: 'Masquer les modifications'
    readonly showChanges: 'Modifications de l’agent'
    readonly tasks: 'Tâches de l’agent'
    readonly hidePanel: 'Masquer le panneau'
    readonly showPanel: 'Afficher le panneau'
    readonly scrollDown: 'Aller en bas'
    readonly scrollDownNew_one: '{{count}} nouveau'
    readonly scrollDownNew_many: '{{count}} nouveaux'
    readonly scrollDownNew_other: '{{count}} nouveaux'
    readonly scrollDownMany: '99+ nouveaux'
    readonly scrollDownSinceLast: 'Aller en bas : du nouveau depuis votre dernière lecture'
  }
  readonly presentation: {
    readonly pill: 'Présentation'
    readonly tip: 'Mode présentation actif : cliquer pour le quitter'
  }
  readonly changes: {
    readonly badge: {
      readonly created: 'créé'
      readonly modified: 'modifié'
      readonly added: 'ajouté'
      readonly untracked: 'nouveau, pas encore suivi par git'
      readonly deleted: 'supprimé'
      readonly renamed: 'renommé'
    }
    readonly view: {
      readonly conversation: 'Conversation'
      readonly git: 'Git'
      readonly children: 'Travaux'
    }
    readonly refresh: 'Actualiser'
    readonly empty: {
      readonly conversation: 'L’agent n’a encore modifié aucun fichier dans cette conversation.'
      readonly conversationNoGit: 'L’agent n’a encore modifié aucun fichier dans cette conversation. (Le dossier n’est pas un dépôt git.)'
      readonly git: 'Aucune modification depuis le dernier commit.'
      readonly discussion: 'L’agent n’a encore modifié aucun document de cette discussion.'
    }
    readonly sinceLastCommit: '· depuis le dernier commit'
    readonly reverted: 'remis'
    readonly revertedNote: 'Remis dans son état d’avant la conversation : ce changement n’est plus dans le fichier.'
    readonly revert: 'Annuler cette modification'
    readonly revertLabel: 'Annuler la modification de {{path}}'
    readonly open: 'Ouvrir avec l’app par défaut'
    readonly openLabel: 'Ouvrir {{path}}'
    readonly reveal: 'Afficher dans le Finder'
    readonly revealLabel: 'Afficher {{path}} dans le Finder'
    readonly revertConfirm: 'Remettre'
    readonly keep: 'Garder'
    readonly loading: 'Chargement…'
    readonly binary: 'Fichier binaire : pas de diff.'
    readonly tooLarge: 'Fichier trop gros pour être affiché.'
    readonly revertFailed: {
      readonly conflict: '{{file}} a changé depuis la modification de l’agent (ou a été supprimé) : Bobine ne l’a pas remis.'
      readonly outside: '{{file}} est hors du dossier de la conversation : Bobine ne l’a pas remis.'
      readonly failed: 'Impossible de remettre le fichier dans son état d’avant.'
    }
    readonly files_one: '{{count}} fichier'
    readonly files_other: '{{count}} fichiers'
    readonly revertAsk: 'Remettre <strong>{{name}}</strong> dans son état d’avant la conversation ?'
    readonly revertCreated: 'Créé par l’agent : il sera supprimé.'
    readonly files_many: '{{count}} fichiers'
    readonly binaryBadge: 'binaire'
    readonly unknownBadge: 'modifié'
    readonly changeOf: 'Modification {{index}} sur {{total}}'
    readonly unknownDiff: 'L’agent a écrit ce fichier sans envoyer son contenu : le diff n’est pas connu. La vue Git montre l’état réel du fichier.'
    readonly children: {
      readonly revealLabel: 'Afficher le worktree de « {{title}} » dans le Finder'
      readonly editorLabel: 'Ouvrir le worktree de « {{title}} » dans {{editor}}'
    }
    readonly noTotals: 'sans compte de lignes'
    readonly someNoTotals_one: '{{count}} sans compte de lignes'
    readonly someNoTotals_many: '{{count}} sans compte de lignes'
    readonly someNoTotals_other: '{{count}} sans compte de lignes'
    readonly someBinary_one: '{{count}} binaire'
    readonly someBinary_many: '{{count}} binaires'
    readonly someBinary_other: '{{count}} binaires'
    readonly push: {
      readonly error: {
        readonly nothing: 'Plus rien à pousser : la branche n’est plus suivie, ou elle est déjà à jour.'
        readonly changed: 'La branche ou ses dépôts distants ont changé : rien n’a été publié. Actualisez la vue.'
        readonly confirm: '{{branch}} est une branche principale : la publication demande une confirmation.'
        readonly worktree: 'Dans un worktree, la barre du cycle pousse la branche avec sa PR.'
        readonly redirected: 'Cette branche ne se pousse pas d’ici : elle suit une autre branche que la sienne, ou un dépôt réglé à part. Rien n’a été envoyé. Actualisez la vue pour la commande à copier.'
      }
      readonly button: 'Pousser'
      readonly ahead_one: '{{count}} commit à pousser vers <mono>{{upstream}}</mono>'
      readonly ahead_many: '{{count}} commits à pousser vers <mono>{{upstream}}</mono>'
      readonly ahead_other: '{{count}} commits à pousser vers <mono>{{upstream}}</mono>'
      readonly busy: 'Envoi vers <mono>{{upstream}}</mono>…'
      readonly pushed: 'Poussé vers <mono>{{upstream}}</mono>'
      readonly published: 'Publiée : <mono>{{upstream}}</mono>, suivie désormais'
      readonly noUndo: 'Après la poussée, « Défaire » n’est plus possible.'
      readonly behind_one: 'En retard d’un commit sur {{upstream}} au dernier fetch : la poussée sera sans doute refusée.'
      readonly behind_many: 'En retard de {{count}} commits sur {{upstream}} au dernier fetch : la poussée sera sans doute refusée.'
      readonly behind_other: 'En retard de {{count}} commits sur {{upstream}} au dernier fetch : la poussée sera sans doute refusée.'
      readonly copy: 'Copier'
      readonly openTerminal: 'Ouvrir le terminal'
      readonly manual: 'Pas de branche suivie, et plusieurs dépôts distants : publiez au terminal, sur celui que vous choisissez.'
      readonly publish: {
        readonly untracked: '<mono>{{branch}}</mono> n’est suivie sur aucun dépôt distant'
        readonly existing: '<mono>{{remote}}/{{branch}}</mono> existe, mais n’est pas suivie'
        readonly button: 'Publier sur {{remote}}'
        readonly follow: 'Suivre {{remote}}/{{branch}} et pousser'
        readonly note: 'Envoie <mono>{{branch}}</mono> sur <mono>{{remote}}</mono> et la suit (<code/>).'
        readonly noteExisting: '<code/>.'
        readonly confirm: '<strong>Publier <mono>{{branch}}</mono> sur <mono>{{remote}}</mono> ?</strong> C’est une branche principale : tous ceux qui utilisent ce dépôt la verront.'
        readonly confirmButton: 'Publier {{branch}}'
        readonly confirmExisting: '<strong>Pousser <mono>{{branch}}</mono> vers <mono>{{remote}}/{{branch}}</mono> ?</strong> C’est une branche principale : tous ceux qui utilisent ce dépôt verront vos commits.'
        readonly confirmButtonExisting: 'Pousser {{branch}}'
        readonly noUndoPublish: 'Après la publication, « Défaire » n’est plus possible.'
        readonly noUndoLater: '« Défaire » ne sera plus possible.'
      }
      readonly what: { readonly push: 'Poussée'; readonly publish: 'Publication' }
      readonly refusal: {
        readonly behind: '<strong>{{what}} refusée</strong> : <mono>{{upstream}}</mono> a des commits que ce dossier n’a pas. Récupérez-les dans votre éditeur ou au terminal, réglez les conflits s’il y en a, puis poussez à nouveau.'
        readonly remote: '<strong>{{what}} refusée</strong> par le serveur (branche protégée, règle du dépôt). Sa réponse, en entier :'
        readonly auth: '<strong>{{what}} refusée</strong> : git n’a pas pu s’authentifier. Bobine ne demande jamais d’identifiants ; poussez une fois depuis votre éditeur ou un terminal connecté.'
        readonly ssh: '<strong>{{what}} refusée</strong> : le serveur a refusé la clé SSH. Poussez une fois depuis votre éditeur ou un terminal où la clé est chargée.'
        readonly hook: '<strong>{{what}} arrêtée</strong> par le crochet <code>pre-push</code> du dépôt. Sa sortie, telle quelle :'
        readonly network: '<strong>{{what}} impossible</strong> : le dépôt distant ne répond pas. Vérifiez la connexion, puis réessayez.'
        readonly timeout: '<strong>{{what}} arrêtée</strong> au bout de 3 minutes, sans réponse du dépôt distant.'
        readonly other: '<strong>{{what}} refusée</strong>. La réponse de git, en entier :'
        readonly local: '<strong>{{what}} refusée</strong> par git avant tout envoi. Sa réponse, en entier :'
      }
      readonly redirected: 'Votre configuration de git envoie cette branche ailleurs que sa branche suivie : poussez au terminal, avec la commande qui la reprend, écrite en entier.'
      readonly redirectedPublish: 'Votre configuration de git dit où publier cette branche : publiez au terminal, avec la commande qui la reprend, écrite en entier.'
      readonly configUnsafe: 'Votre configuration de git (<code>{{key}}</code>) forcerait cette poussée ou l’enverrait ailleurs : Bobine ne la suit pas. Pour envoyer cette branche seule :'
      readonly configUnsafeAny: 'Votre configuration de git forcerait cette poussée ou l’enverrait ailleurs : Bobine ne la suit pas.'
      readonly configProgram: 'Votre configuration de git (<code>{{key}}</code>) lance un programme à chaque poussée : Bobine ne pousse pas ainsi. Si vous lui faites confiance, poussez au terminal :'
      readonly configElsewhere: 'Votre configuration de git (<code>{{key}}</code>) envoie cette poussée à une autre adresse que celle du dépôt distant : Bobine ne pousse pas ainsi. Toute commande `git push` la suivrait aussi : vérifiez ce réglage avant de pousser.'
      readonly rawSummary_one: 'Sortie de git ({{count}} ligne)'
      readonly rawSummary_many: 'Sortie de git ({{count}} lignes)'
      readonly rawSummary_other: 'Sortie de git ({{count}} lignes)'
    }
    readonly git: {
      readonly mode: {
        readonly label: 'Ranger par'
        readonly state: 'État'
        readonly folder: 'Dossier'
      }
      readonly picked_one: '<b>{{checked}}</b> sur {{total}} coché'
      readonly picked_many: '<b>{{checked}}</b> sur {{total}} cochés'
      readonly picked_other: '<b>{{checked}}</b> sur {{total}} cochés'
      readonly nothingPicked: 'rien de coché'
      readonly since_one: '{{count}} changement depuis le dernier commit'
      readonly since_many: '{{count}} changements depuis le dernier commit'
      readonly since_other: '{{count}} changements depuis le dernier commit'
      readonly news_one: 'dont {{count}} nouveau'
      readonly news_many: 'dont {{count}} nouveaux'
      readonly news_other: 'dont {{count}} nouveaux'
      readonly section: {
        readonly modified: 'Modifiés'
        readonly new: 'Nouveaux'
        readonly deleted: 'Supprimés'
        readonly conflict: 'En conflit'
      }
      readonly root: '(racine)'
      readonly uncheckAll: 'tout décocher'
      readonly unfoldToCheck: 'Dépliez pour cocher'
      readonly noAll: 'Au-delà de 500 fichiers, cochez un à un, ou committez depuis un terminal.'
      readonly checkSection: 'Cocher toute la section {{name}}'
      readonly showDiff: 'Afficher le diff de {{path}}'
      readonly word: {
        readonly new: 'nouveau'
        readonly deleted: 'supprimé'
        readonly renamed: 'renommé'
      }
      readonly appeared: 'apparu depuis'
      readonly appearedHint: 'Apparu pendant votre relecture : jamais coché d’office.'
      readonly appearedNote_one: '{{count}} fichier est apparu pendant votre relecture : il n’est pas coché, et les gestes groupés (« cocher les N », « Tout cocher ») le laissent de côté. Cochez-le à la main.'
      readonly appearedNote_many: '{{count}} fichiers sont apparus pendant votre relecture : ils ne sont pas cochés, et les gestes groupés (« cocher les N », « Tout cocher ») les laissent de côté. Cochez-les à la main.'
      readonly appearedNote_other: '{{count}} fichiers sont apparus pendant votre relecture : ils ne sont pas cochés, et les gestes groupés (« cocher les N », « Tout cocher ») les laissent de côté. Cochez-les à la main.'
      readonly truncated: '{{shown}} premiers fichiers sur {{total}} : committez le reste depuis un terminal.'
      readonly turn: '{{name}} écrit encore dans ce dossier : la liste peut changer.'
      readonly keys: {
        readonly browse: 'parcourir'
        readonly space: 'Espace'
        readonly check: 'cocher'
        readonly diff: 'diff'
        readonly close: 'Ne plus montrer la légende du clavier'
      }
      readonly openTerminal: 'Ouvrir le terminal'
      readonly checkShown: 'Tout cocher'
      readonly uncheckShown: 'Tout décocher'
      readonly rowLabel: 'Committer {{path}} : {{state}}, {{stats}}, {{marks}}'
      readonly diffShown: 'diff déplié'
      readonly diffHidden: 'diff replié'
      readonly diffShownOf: 'Diff de {{name}} déplié'
      readonly diffHiddenOf: 'Diff de {{name}} replié'
      readonly rawLabel: 'Réponse de git'
      readonly allAppearedHint: 'Apparus pendant votre relecture : à cocher un par un.'
      readonly dropped_one: '{{names}} n’a plus de modification : décoché.'
      readonly dropped_many: '{{names}} n’ont plus de modification : décochés.'
      readonly dropped_other: '{{names}} n’ont plus de modification : décochés.'
      readonly droppedConflict_one: '{{names}} est en conflit : décoché.'
      readonly droppedConflict_many: '{{names}} sont en conflit : décochés.'
      readonly droppedConflict_other: '{{names}} sont en conflit : décochés.'
      readonly conflict: 'en conflit'
      readonly lockLabel: '{{path}} : en conflit, ne se committe pas, {{marks}}'
      readonly lockOpen: 'Entrée l’ouvre dans l’éditeur'
      readonly renamedFrom: '← {{name}}'
      readonly conflictHint: 'Fichier non fusionné : résolvez le conflit dans votre éditeur, puis « Actualiser ».'
      readonly checkAll_one: 'cocher le fichier'
      readonly checkAll_many: 'cocher les {{count}}'
      readonly checkAll_other: 'cocher les {{count}}'
      readonly markers: 'marqueurs ?'
      readonly markersHint: 'Ce fichier contient des marqueurs de conflit (<<<<<<<, =======, >>>>>>>) : un reste de fusion ? Committer demandera une confirmation.'
      readonly expand: 'Agrandir le panneau ({{keys}})'
    }
    readonly dock: {
      readonly empty: 'Cochez les fichiers à committer : Bobine proposera le message.'
      readonly commit_one: 'Committer {{count}} fichier'
      readonly commit_many: 'Committer {{count}} fichiers'
      readonly commit_other: 'Committer {{count}} fichiers'
      readonly secret_one: '{{names}} est coché et pourrait contenir un secret. Rien n’est bloqué : vérifiez avant de committer.'
      readonly secret_many: '{{names}} sont cochés et pourraient contenir des secrets. Rien n’est bloqué : vérifiez avant de committer.'
      readonly secret_other: '{{names}} sont cochés et pourraient contenir des secrets. Rien n’est bloqué : vérifiez avant de committer.'
      readonly turnCommit: '{{name}} travaille encore dans ce dossier : committez à la fin de son tour.'
      readonly turnPush: '{{name}} travaille encore dans ce dossier : poussez à la fin de son tour.'
      readonly format: {
        readonly title: 'Format : {{format}} — Réglages › Général'
        readonly conventional: 'Conventional Commits'
        readonly gitmoji: 'gitmoji'
        readonly plain: 'phrase simple'
      }
      readonly extra_one: 'Le crochet pre-commit du dépôt a aussi committé {{files}}, que vous n’aviez pas coché.'
      readonly extra_many: 'Le crochet pre-commit du dépôt a aussi committé {{files}}, que vous n’aviez pas cochés.'
      readonly extra_other: 'Le crochet pre-commit du dépôt a aussi committé {{files}}, que vous n’aviez pas cochés.'
      readonly conflict_one: '{{names}} est en conflit : rien ne peut être committé tant qu’il n’est pas résolu.'
      readonly conflict_many: '{{names}} sont en conflit : rien ne peut être committé tant qu’ils ne sont pas résolus.'
      readonly conflict_other: '{{names}} sont en conflit : rien ne peut être committé tant qu’ils ne sont pas résolus.'
      readonly markersAt: '{{name}} (ligne {{lines}})'
      readonly markers_one: '{{where}} : marqueurs de conflit.'
      readonly markers_many: '{{where}} : marqueurs de conflit.'
      readonly markers_other: '{{where}} : marqueurs de conflit.'
      readonly commitAnyway: 'Committer quand même'
      readonly detached: 'HEAD détachée : ce commit ne sera sur aucune branche.'
      readonly detachedAnyway: 'Committer quand même'
      readonly editedStale: 'Les fichiers cochés ont changé depuis votre retouche : le message peut ne plus leur correspondre.'
      readonly useProposal: 'Reprendre la proposition'
      readonly why: {
        readonly conflict: 'Un fichier est en conflit : résolvez-le d’abord.'
        readonly markers: 'Des marqueurs de conflit : confirmez par « Committer quand même ».'
        readonly detached: 'HEAD détachée : confirmez par « Committer quand même ».'
      }
    }
    readonly revertAskTurn: 'Remettre <strong>{{name}}</strong> dans son état d’avant ce tour ? Les modifications des tours précédents restent.'
    readonly revertCreatedTurn: 'Créé par l’agent pendant ce tour : il sera supprimé.'
    readonly revertedNoteTurn: 'Remis dans son état d’avant ce tour : ce changement n’est plus dans le fichier.'
    readonly turn: {
      readonly scope: {
        readonly label: 'Modifications montrées'
        readonly all: 'Toute la conversation'
        readonly turn: 'Ce tour'
      }
      readonly since: 'depuis {{time}}'
      readonly sinceLast: 'depuis le dernier message'
      readonly yesterday: 'hier, {{time}}'
      readonly fromYou: 'Depuis votre dernier message'
      readonly fromBobine: 'Depuis la dernière consigne de Bobine'
      readonly fromOther: 'Depuis le dernier message de « {{title}} »'
      readonly running: 'Tour en cours'
      readonly commands_one: 'Ce qu’une commande a écrit n’apparaît pas ici.'
      readonly commands_many: 'Ce que {{count}} commandes ont écrit n’apparaît pas ici.'
      readonly commands_other: 'Ce que {{count}} commandes ont écrit n’apparaît pas ici.'
      readonly seeGit: 'Voir la vue Git'
      readonly waiting: 'L’agent n’a encore modifié aucun fichier dans ce tour.'
      readonly none: 'Ce tour n’a modifié aucun fichier par un outil d’édition.'
      readonly seeAll: 'Voir toute la conversation'
    }
    readonly allReverted: 'Tout est remis : plus aucune modification de l’agent dans les fichiers.'
    readonly tooLargeDiff_one: 'Gros changement ({{size}}, {{lines}} ligne) : pas affiché d’office, pour garder la vue rapide.'
    readonly tooLargeDiff_many: 'Gros changement ({{size}}, {{lines}} lignes) : pas affiché d’office, pour garder la vue rapide.'
    readonly tooLargeDiff_other: 'Gros changement ({{size}}, {{lines}} lignes) : pas affiché d’office, pour garder la vue rapide.'
    readonly tooLargeFile: 'Gros fichier ({{size}}) : pas affiché d’office, pour garder la vue rapide.'
    readonly tooLargeHard: 'Fichier de {{size}} : trop gros pour être affiché ici (16 Mo au plus). Ouvrez-le dans votre éditeur.'
    readonly showWhole: 'Afficher quand même'
    readonly dismissRefusal: 'Fermer'
  }
  readonly install: {
    readonly title: 'Installer Bobine'
    readonly fromDmg: 'Elle s’exécute depuis le disque image. Installée, elle s’ouvrira comme vos autres apps, et le disque image sera éjecté.'
    readonly elsewhere: 'Installée, elle s’ouvrira comme vos autres apps.'
    readonly never: 'Ne plus proposer'
    readonly later: 'Plus tard'
    readonly installing: 'Installation…'
    readonly install: 'Installer'
    readonly replaces: 'La version déjà installée là ira à la corbeille.'
    readonly scope: {
      readonly everyone: {
        readonly title: 'Pour tous les utilisateurs de ce Mac'
        readonly where: 'Dans le dossier Applications.'
        readonly denied: 'Demande les droits d’administrateur : glissez Bobine sur Applications, le Finder demandera le mot de passe.'
      }
      readonly me: {
        readonly title: 'Pour moi seulement'
        readonly where: 'Dans le dossier Applications de votre dossier personnel. Aucun droit d’administrateur.'
        readonly denied: 'Impossible d’écrire dans le dossier Applications de votre dossier personnel.'
      }
    }
    readonly error: {
      readonly alreadyInstalled: 'Rien à installer : Bobine est déjà dans Applications.'
      readonly needsAdmin: 'Il faut les droits d’administrateur pour installer Bobine pour tous les utilisateurs.'
    }
  }
  readonly panel: {
    readonly device: {
      readonly streamInterrupted: 'Flux vidéo interrompu ({{reason}}) : captures successives.'
      readonly live: 'en direct'
      readonly attach: 'Joindre cet écran au message'
      readonly home: 'Accueil'
      readonly screen: 'Écran de {{name}}'
      readonly emptyCapture: 'Capture vide'
      readonly fps: '{{fps}} fps'
      readonly controls: 'Commandes de l’appareil'
      readonly zoom: {
        readonly label: 'Zoom de l’appareil'
        readonly out: 'Dézoomer'
        readonly fit: 'Ajuster au panneau'
        readonly actual: 'Taille réelle'
        readonly in: 'Zoomer'
      }
    }
    readonly tab: {
      readonly browser: 'Navigateur'
      readonly simulator: 'iOS'
      readonly android: 'Android'
      readonly terminal: 'Terminal'
      readonly tasks: 'Tâches'
      readonly changes: 'Modifications'
      readonly document: 'Aperçu'
      readonly acp: 'Échanges ACP'
      readonly session: 'Session'
      readonly documents: 'Documents'
      readonly files: 'Fichiers'
    }
  }
  readonly android: {
    readonly noSdk: 'SDK Android introuvable (installé avec Android Studio, ou indiqué par ANDROID_HOME).'
    readonly notReady: '« {{name}} » n’est pas prêt ({{state}}).'
    readonly none: 'Aucun appareil Android démarré. L’agent peut lancer un émulateur (android_boot).'
    readonly title: 'Émulateur {{name}}'
    readonly back: 'Retour'
    readonly recents: 'Apps récentes'
    readonly fps: 'Images reçues de l’émulateur par seconde (il n’en envoie que quand l’écran change)'
    readonly power: 'Marche/arrêt'
    readonly volumeUp: 'Volume +'
    readonly volumeDown: 'Volume −'
    readonly sdkMissing: 'SDK Android introuvable'
    readonly unknownSize: 'Taille de l’écran inconnue'
    readonly readFailed: 'Lecture de l’écran impossible : {{error}}'
  }
  readonly browser: {
    readonly newTab: 'Nouvel onglet'
    readonly closeTab: 'Fermer l’onglet'
    readonly back: 'Précédent'
    readonly forward: 'Suivant'
    readonly stop: 'Arrêter'
    readonly reload: 'Recharger'
    readonly addressPlaceholder: 'localhost:3000'
    readonly addressLabel: 'Adresse de la page (ex. localhost:3000)'
    readonly attach: 'Joindre cette page au message'
    readonly empty: 'Les pages ouvertes par l’agent s’affichent ici. Vous pouvez aussi saisir une adresse.'
    readonly emptyTitle: 'Aucune page ouverte'
    readonly url: {
      readonly empty: 'Adresse vide'
      readonly invalid: 'Adresse invalide : {{input}}'
      readonly protocol: 'Seules les adresses http et https sont ouvertes (reçu : {{protocol}})'
    }
    readonly capture: { readonly titled: 'Page {{title}}'; readonly untitled: 'Page' }
    readonly download: {
      readonly title: 'Enregistrer le fichier'
      readonly byPage: 'Fichier proposé par {{site}}.'
      readonly byAgent: 'Téléchargement lancé par l’agent depuis {{site}}.'
      readonly byAgentIn: 'Téléchargement lancé par l’agent de « {{title}} » depuis {{site}}.'
      readonly saved: 'Fichier enregistré : {{name}}'
      readonly failed: 'Échec du téléchargement : {{name}}'
      readonly show: 'Afficher dans le Finder'
    }
    readonly zoom: {
      readonly chip: '{{percent}} %'
      readonly reset: 'Zoom de la page : {{percent}} %. Cliquer pour revenir à 100 %'
    }
    readonly emulation: {
      readonly chip: '{{width}} × {{height}}'
      readonly tip: 'Essai de l’agent jusqu’à la fin de son tour, affiché à {{percent}} % pour tenir. Cliquer pour l’effacer'
      readonly tipTheme: 'Thème essayé par l’agent jusqu’à la fin de son tour. Cliquer pour l’effacer'
      readonly chipTheme: '{{size}} · {{theme}}'
      readonly dark: 'sombre'
      readonly light: 'clair'
      readonly unapplied: 'Taille d’écran non appliquée à la page. Cliquer pour réessayer'
    }
    readonly device: {
      readonly button: 'Taille d’écran et thème'
      readonly bar: 'Appareil'
      readonly menu: 'Appareil : {{name}}'
      readonly responsive: 'Adaptatif'
      readonly responsiveHint: 'largeur du panneau'
      readonly custom: 'Taille libre'
      readonly landscape: '{{name}}, paysage'
      readonly laptop: 'Portable'
      readonly desktop: 'Bureau'
      readonly size: '{{width}} × {{height}}'
      readonly width: 'Largeur (px)'
      readonly height: 'Hauteur (px)'
      readonly times: '×'
      readonly rotate: 'Tourner l’écran'
      readonly invalid: 'Entre {{min}} et {{max}} px.'
      readonly scale: '{{percent}} %'
      readonly scaleTip: 'Affichée à {{percent}} % pour tenir dans le panneau'
      readonly theme: 'Thème de la page'
      readonly themeCurrent: 'Thème de la page : {{theme}}'
      readonly themeAuto: 'Auto'
      readonly themeLight: 'Clair'
      readonly themeDark: 'Sombre'
      readonly themeTip: 'Seules les pages qui suivent le thème du système changent'
      readonly honest: 'Seule la taille de l’écran est imitée, en tactile. Ce n’est pas le vrai appareil : même navigateur, densité de l’écran du Mac.'
      readonly reload: 'Une page qui cherche le tactile en se chargeant ne le voit qu’une fois rechargée.'
      readonly agent: 'L’agent essaie {{what}}'
      readonly agentTip: 'L’agent essaie {{what}} jusqu’à la fin de son tour'
      readonly agentDropped: '{{sentence}}. Votre saisie en cours est abandonnée.'
      readonly agentScale: 'affichée à {{percent}} %'
      readonly agentThemeDark: 'le thème sombre'
      readonly agentThemeLight: 'le thème clair'
      readonly agentThemeAuto: 'le thème du système'
      readonly agentIcon: 'L’agent essaie'
      readonly agentPanel: 'la largeur du panneau'
      readonly agentDark: '{{what}} en sombre'
      readonly agentLight: '{{what}} en clair'
      readonly agentAuto: '{{what}} avec le thème du système'
      readonly takeBack: 'Reprendre la main'
      readonly unapplied: 'Réglage non appliqué à la page'
      readonly refused: 'Réglage refusé : réessayez'
      readonly retry: 'Réessayer'
      readonly announce: '{{name}}, {{size}}'
    }
    readonly annotate: {
      readonly button: 'Annoter la page : une remarque là où vous cliquez'
      readonly hint: 'Cliquez là où vous voulez laisser une remarque. La page défile et zoome comme d’habitude.'
      readonly esc: 'Échap'
      readonly finish: 'pour finir'
      readonly frozen: 'Page figée : cliquez pour laisser une remarque'
      readonly pin: 'Remarque {{n}}'
      readonly image: 'Page annotée'
      readonly imageN: 'Page annotée {{n}}'
    }
    readonly certificate: {
      readonly title: 'Votre connexion n’est pas privée'
      readonly lead: 'Bobine n’a pas ouvert {{site}} : son certificat n’est pas reconnu. Quelqu’un pourrait tenter de lire ou de modifier ce que vous échangez avec ce site.'
      readonly reason: {
        readonly authority: 'Le certificat n’est signé par aucune autorité reconnue. C’est le cas d’un certificat auto-signé, comme celui d’un serveur de développement.'
        readonly authorityPublic: 'Le certificat n’est signé par aucune autorité reconnue.'
        readonly name: 'Le certificat a été émis pour un autre nom que cette adresse.'
        readonly date: 'Le certificat a expiré ou n’est pas encore valable.'
        readonly other: 'Le certificat a été refusé.'
      }
      readonly back: 'Revenir en lieu sûr'
      readonly advanced: 'Avancé'
      readonly details: 'Détails'
      readonly openExternal: 'Ouvrir dans le navigateur'
      readonly field: {
        readonly address: 'Adresse'
        readonly subject: 'Émis pour'
        readonly issuer: 'Émis par'
        readonly fingerprint: 'Empreinte SHA-256'
        readonly error: 'Code'
        readonly unreadable: 'illisible'
      }
      readonly devHint: 'S’il s’agit de votre serveur de développement (Vite, Webpack…), vous pouvez continuer. Bobine n’acceptera que ce certificat, et seulement pour {{site}}.'
      readonly remember: 'Se souvenir de ce certificat'
      readonly rememberHint: 'Sinon, l’exception s’arrête à la fermeture de Bobine. Vous pouvez la retirer à tout moment dans Réglages › Confidentialité.'
      readonly rememberReadOnly: 'Profil en lecture seule : rien n’est enregistré, l’exception s’arrête à la fermeture de Bobine.'
      readonly proceed: 'Continuer vers {{host}} (non sécurisé)'
      readonly checking: 'Vérification de l’adresse de {{host}}…'
      readonly refusal: {
        readonly public: 'Bobine ne permet de continuer que vers une adresse locale ou privée, comme un serveur de développement. Pour ce site, utilisez votre navigateur habituel.'
        readonly error: 'Ce certificat est refusé pour une raison qu’un serveur de développement n’explique pas (révoqué, clé trop faible…) : Bobine ne permet pas de continuer.'
        readonly address: '{{host}} mène à une adresse IP publique : Bobine ne permet de continuer que vers une adresse locale ou privée.'
        readonly unreadable: 'Ce certificat est illisible : Bobine ne peut pas l’accepter.'
      }
      readonly popupTitle: 'Page refusée'
      readonly popupRefused: 'Bobine n’a pas ouvert {{site}} dans cette fenêtre : son certificat n’est pas reconnu, et le navigateur intégré n’accepte aucune exception dans une fenêtre ouverte par une page. Ouvrez l’adresse dans l’onglet Navigateur du panneau.'
    }
    readonly insecure: {
      readonly chip: 'Non sécurisé'
      readonly tip: 'Vous avez accepté le certificat de {{site}} : la connexion n’est pas vérifiée.'
      readonly menuLabel: 'Certificat accepté pour {{site}}'
      readonly revoke: 'Ne plus accepter'
    }
  }
  readonly devServers: {
    readonly hideLog: 'Masquer le journal'
    readonly showLog: 'Journal du serveur'
    readonly stop: 'Arrêter le serveur'
    readonly noLines: '(aucune ligne)'
    readonly status: {
      readonly starting: 'démarre…'
      readonly running: 'en marche'
      readonly attached: 'déjà lancé'
      readonly exited: 'arrêté'
      readonly failed: 'échec'
    }
    readonly unknown: 'Aucun serveur « {{name}} » lancé pour ce dossier'
  }
  readonly deviceStart: {
    readonly screenUnreadable: 'L’écran ne répond pas encore.'
    readonly loading: 'Lecture de l’appareil…'
    readonly noSimulator: 'Aucun simulateur démarré'
    readonly noAndroid: 'Aucun appareil Android prêt'
    readonly agentCanToo: 'L’agent peut aussi en démarrer un quand il en a besoin.'
    readonly agentCanIt: 'L’agent peut aussi le démarrer quand il en a besoin.'
    readonly stopped: '« {{name}} » est arrêté'
    readonly start: 'Démarrer'
    readonly pickSimulator: 'Simulateur à démarrer :'
    readonly pickAndroid: 'Appareil Android à démarrer :'
    readonly booting: 'Démarrage de « {{name}} »…'
    readonly agentBooting: 'L’agent démarre « {{name}} »…'
    readonly elsewhere: '« {{name}} » est en train de démarrer'
    readonly slow: 'Un premier démarrage peut prendre plusieurs minutes.'
    readonly stop: 'Arrêter'
    readonly announce: {
      readonly booting: 'Démarrage de « {{name}} »'
      readonly ready: '« {{name}} » est prêt'
      readonly stopped: '« {{name}} » arrêté'
    }
    readonly reason: { readonly closed: 'Il a été fermé avant d’être prêt.' }
    readonly notReady: '« {{name}} » n’est toujours pas prêt'
    readonly notReadyText_one: 'Démarrage en cours depuis {{count}} min. Il peut encore aboutir.'
    readonly notReadyText_other: 'Démarrage en cours depuis {{count}} min. Il peut encore aboutir.'
    readonly notReadyText_many: 'Démarrage en cours depuis {{count}} min. Il peut encore aboutir.'
    readonly waitMore: 'Attendre encore'
    readonly running: 'Démarrés'
    readonly startOther: 'Démarrer un autre appareil'
    readonly stopDevice: 'Arrêter « {{name}} »'
    readonly dismiss: 'Masquer'
    readonly selectFailed: '« {{name}} » ne répond plus. Choisissez un autre appareil.'
    readonly stopFailed: '« {{name}} » ne s’est pas arrêté. Réessayez depuis ce menu.'
    readonly seenFor: 'En démarrage depuis au moins {{duration}}.'
    readonly other: 'Choisir un autre appareil'
    readonly unresponsive: '« {{name}} » ne répond pas'
    readonly unresponsiveText: 'adb le voit sans pouvoir lui parler. Fermez-le, puis relancez-le.'
    readonly failed: '« {{name}} » n’a pas démarré'
    readonly xcodeSaid: 'Xcode a répondu :'
    readonly emulatorSaid: 'L’émulateur a répondu :'
    readonly retry: 'Réessayer'
    readonly details: 'Détails'
    readonly copyOutput: 'Copier la sortie'
    readonly unauthorized: '« {{name}} » attend votre accord'
    readonly unauthorizedText: 'Acceptez le débogage USB sur le téléphone.'
    readonly tools: {
      readonly noXcode: 'Xcode n’est pas installé'
      readonly noXcodeText: 'Le simulateur iOS est fourni avec Xcode. Une fois Xcode installé et ouvert, cet onglet le verra seul.'
      readonly getXcode: 'Obtenir Xcode (App Store)'
      readonly notSelected: 'Xcode n’est pas sélectionné'
      readonly notSelectedText: 'Choisissez-le dans Xcode › Settings › Locations, ou collez cette commande dans le Terminal (mot de passe demandé) :'
      readonly openXcode: 'Ouvrir Xcode'
      readonly copyCommand: 'Copier la commande'
      readonly unresponsive: 'Les simulateurs ne répondent pas'
      readonly noPlatform: 'Plateforme iOS absente'
      readonly noPlatformText: 'Ajoutez-la dans Xcode › Settings › Components.'
      readonly noSimulators: 'Aucun simulateur iOS'
      readonly noSimulatorsText: 'Créez-en un dans Xcode › Window › Devices and Simulators.'
      readonly noSdk: 'SDK Android introuvable'
      readonly noSdkText: 'Il est installé avec Android Studio. Installé ailleurs ? Indiquez son dossier dans <code>ANDROID_HOME</code> (fichier de votre shell), puis relancez Bobine.'
      readonly noSdkTextWindows: 'Il est installé avec Android Studio. Installé ailleurs ? Indiquez son dossier dans <code>ANDROID_HOME</code> (variables d’environnement de Windows), puis relancez Bobine.'
      readonly getStudio: 'Obtenir Android Studio'
      readonly noEmulator: 'Émulateur Android absent'
      readonly noEmulatorText: 'Ajoutez « Android Emulator » dans Android Studio › SDK Manager › SDK Tools.'
      readonly noAvd: 'Aucun appareil virtuel'
      readonly noAvdText: 'Créez-en un dans Android Studio › Device Manager.'
      readonly openStudio: 'Ouvrir Android Studio'
    }
  }
  readonly simulator: {
    readonly shutdown: '« {{name}} » est arrêté. L’agent peut le démarrer (ios_boot).'
    readonly none: 'Aucun simulateur démarré. L’agent peut en démarrer un, ou ouvrez-en un dans Xcode.'
    readonly title: 'Simulateur {{name}}'
    readonly lock: 'Verrouiller'
    readonly noAxe: 'Touchers et vidéo indisponibles : installez AXe (github.com/cameroncooke/AXe).'
    readonly fps: 'Images dessinées par seconde'
    readonly fpsWithAxe: 'Images dessinées par seconde (AXe {{version}})'
    readonly axeVersion: 'Version d’AXe (touchers, lecture, vidéo)'
    readonly axeVersionAt: 'Version d’AXe (touchers, lecture, vidéo) : {{path}}'
    readonly axe: 'AXe {{version}}'
    readonly axeInstallHint: 'Lancez « pnpm fetch-axe » dans le dépôt (sans réseau : archive versionnée), puis relancez l’app.'
    readonly streamStopped: 'flux arrêté (code {{code}})'
  }
  readonly annotator: {
    readonly textPlaceholder: 'Texte…'
    readonly textHint: 'Entrée pour valider, Maj+Entrée pour aller à la ligne'
    readonly title: 'Annoter l’image'
    readonly description: 'Rectangle, flèche, crayon ou texte par-dessus l’image, puis Appliquer.'
    readonly tool: 'Outil'
    readonly color: {
      readonly label: 'Couleur'
      readonly red: 'Rouge'
      readonly yellow: 'Jaune'
      readonly blue: 'Bleu'
      readonly black: 'Noir'
    }
    readonly undoTip: 'Annuler le dernier (⌘Z)'
    readonly undo: 'Annuler le dernier'
    readonly clear: 'Tout effacer'
    readonly apply: 'Appliquer'
    readonly tools: {
      readonly rect: 'Rectangle'
      readonly arrow: 'Flèche'
      readonly pen: 'Crayon'
      readonly text: 'Texte'
    }
  }
  readonly quick: {
    readonly placeholderAgent: 'Demander à {{agent}}…'
    readonly placeholder: 'Demander à l’agent…'
    readonly message: 'Message'
    readonly target: 'Nouvelle conversation · {{agent}} · {{folder}}'
    readonly send: 'Envoyer'
    readonly shortcut: {
      readonly off: 'Désactivé'
      readonly altSpace: '⌥Espace'
      readonly shiftAltSpace: '⇧⌥Espace'
    }
    readonly targetNoFolder: 'Nouvelle conversation · {{agent}}'
  }
  readonly document: {
    readonly reload: 'Relire'
    readonly open: 'Ouvrir avec l’app par défaut'
    readonly reveal: 'Montrer dans le Finder'
    readonly close: 'Fermer l’aperçu'
    readonly truncated: 'Document trop long : seul le début est montré. « Ouvrir avec l’app par défaut » pour la suite.'
  }
  readonly files: {
    readonly tab: 'Fichiers'
    readonly error: {
      readonly outside: 'Hors des dossiers de la conversation : {{path}}'
      readonly notFolder: 'Pas un dossier : {{path}}'
      readonly notFile: 'Pas un fichier : {{path}}'
      readonly denied: 'Accès refusé par le système.'
      readonly gone: 'Ce fichier ou ce dossier n’existe plus.'
      readonly stale: 'Ce dossier ne fait plus partie de la conversation.'
    }
    readonly filter: 'Filtrer'
    readonly filterLabel: 'Filtrer les fichiers'
    readonly collapseAll: 'Réduire tous les dossiers'
    readonly showTree: 'Voir l’arborescence'
    readonly reload: 'Relire le dossier'
    readonly wrap: 'Retour à la ligne automatique'
    readonly side: {
      readonly label: 'Côté de l’arborescence'
      readonly auto: 'Automatique'
      readonly left: 'Gauche'
      readonly right: 'Droite'
    }
    readonly treeLabel: 'Fichiers de la conversation'
    readonly moreEntries_one: '{{n}} de plus : filtrer pour le trouver'
    readonly moreEntries_other: '{{n}} de plus : filtrer pour les trouver'
    readonly moreEntries_many: '{{n}} de plus : filtrer pour les trouver'
    readonly moreIgnored_one: '{{n}} de plus, dans un dossier ignoré : le filtre ne le cherche pas'
    readonly moreIgnored_other: '{{n}} de plus, dans un dossier ignoré : le filtre ne les cherche pas'
    readonly moreIgnored_many: '{{n}} de plus, dans un dossier ignoré : le filtre ne les cherche pas'
    readonly empty: 'Dossier vide'
    readonly noMatch: 'Aucun fichier ne correspond.'
    readonly ignoredNotSearched: 'Les fichiers ignorés par git ne sont pas cherchés : les parcourir dans l’arbre.'
    readonly ignored: 'Ignoré par git'
    readonly excluded: 'Invisible pour l’agent ({{name}})'
    readonly excludedPlain: 'Invisible pour l’agent'
    readonly modified: 'Modifié dans cette conversation'
    readonly special: 'Fichier spécial (tube, socket ou périphérique) : il ne s’ouvre pas ici'
    readonly linkOutside: 'Lien vers l’extérieur des dossiers de la conversation : non suivi'
    readonly chooseFolder: 'Choisir un dossier…'
    readonly folderMissing: 'Ce dossier n’existe plus.'
    readonly readOnly: 'Lecture seule'
    readonly back: 'Revenir à l’arborescence'
    readonly previous: 'Fichier précédent'
    readonly next: 'Fichier suivant'
    readonly truncated: 'Fichier tronqué ({{size}}) : seul le premier Mo est montré.'
    readonly plain: 'Fichier long : affiché sans coloration.'
    readonly binary: 'Fichier binaire · {{size}}'
    readonly missing: 'Ce fichier n’existe plus.'
    readonly changed: 'Modifié à {{time}}'
    readonly source: 'Source'
    readonly rendered: 'Rendu'
    readonly openInBrowser: 'Ouvrir dans le navigateur'
    readonly goToLine: 'Aller à la ligne…'
    readonly goToLinePrompt: 'Numéro de ligne'
    readonly openDefault: 'Ouvrir avec l’app par défaut'
    readonly reveal: 'Afficher dans le Finder'
    readonly mention: 'Mentionner dans la zone de saisie'
    readonly copyRelative: 'Copier le chemin relatif'
    readonly copyAbsolute: 'Copier le chemin absolu'
    readonly showDiff: 'Voir le diff'
    readonly browse: 'Parcourir les fichiers'
    readonly actions: 'Actions sur {{name}}'
    readonly fileLabel: '{{name}}, {{lines}} lignes, lecture seule'
    readonly loading: 'Lecture…'
    readonly otherFolder: 'Autre dossier, non transmis à l’agent'
    readonly clearFilter: 'Effacer le filtre'
    readonly dismiss: 'Fermer l’avis'
    readonly noteChanged: 'le code a changé'
    readonly find: 'Chercher dans le fichier'
    readonly findCount: '{{at}} sur {{count}}'
    readonly collapse: 'Réduire'
    readonly viewMenu: 'Options d’affichage'
    readonly notesHere_one: '{{n}} sur ce fichier'
    readonly notesHere_other: '{{n}} sur ce fichier'
    readonly notesHere_many: '{{n}} sur ce fichier'
    readonly notesOther_one: '{{n}} sur un autre fichier'
    readonly notesOther_other: '{{n}} sur d’autres fichiers'
    readonly notesOther_many: '{{n}} sur d’autres fichiers'
    readonly notesDiff_one: '{{n}} sur un diff'
    readonly notesDiff_other: '{{n}} sur des diffs'
    readonly notesDiff_many: '{{n}} sur des diffs'
    readonly notesOrphan_one: '{{n}} sur un dossier retiré'
    readonly notesOrphan_other: '{{n}} sur des dossiers retirés'
    readonly notesOrphan_many: '{{n}} sur des dossiers retirés'
    readonly notesElsewhereList: 'Remarques sur d’autres fichiers'
    readonly notesOnFiles: 'Remarques sur des fichiers'
    readonly notesFolderGone: 'dossier retiré'
    readonly notesShow: 'Voir'
    readonly notesShowTip: 'Voir les remarques dans Modifications'
    readonly notesCleared_one: '{{n}} remarque effacée'
    readonly notesCleared_other: '{{n}} remarques effacées'
    readonly notesCleared_many: '{{n}} remarques effacées'
    readonly undo: 'Annuler'
    readonly findPrevious: 'Résultat précédent'
    readonly findNext: 'Résultat suivant'
    readonly findClose: 'Fermer la recherche'
    readonly findNone: 'Aucun résultat'
    readonly hiddenDirs: 'Dossiers masqués : {{path}}'
  }
  readonly sidePanel: {
    readonly resize: 'Redimensionner le panneau'
    readonly resizeHint: 'Glisser pour régler la largeur · double-clic : largeur par défaut'
    readonly close: 'Fermer le panneau'
    readonly closeTab: 'Fermer l’onglet {{tab}}'
    readonly maximize: 'Agrandir le panneau (⇧⌘J)'
    readonly restore: 'Réduire le panneau (⇧⌘J)'
    readonly more: 'Autres outils'
    readonly moreTitle: 'Ouvrir un outil'
    readonly openTabs: 'Onglets ouverts'
    readonly moreTabs_one: '{{count}} onglet de plus · {{more}}'
    readonly moreTabs_many: '{{count}} onglets de plus · {{more}}'
    readonly moreTabs_other: '{{count}} onglets de plus · {{more}}'
    readonly agent: {
      readonly busy: 'L’agent répond…'
      readonly request: 'Attend votre réponse'
      readonly back: 'Revenir à la conversation'
    }
    readonly attached: {
      readonly page: 'Page jointe au message'
      readonly screen: 'Écran joint au message'
    }
    readonly noTasks: 'L’agent n’a pas encore de liste de tâches dans cette conversation.'
    readonly noTasksTitle: 'Pas encore de tâches'
    readonly progress_one: '{{done}} / {{count}} tâche faite'
    readonly progress_other: '{{done}} / {{count}} tâches faites'
    readonly progress_many: '{{done}} / {{count}} tâches faites'
  }
  readonly pinnedPlan: { readonly title: 'Tâches'; readonly label: 'Tâches de l’agent' }
  readonly terminal: {
    readonly busy: 'occupé'
    readonly closeLabel: 'Fermer le terminal {{id}}'
    readonly new: 'Nouveau terminal'
    readonly addToMessage: 'Ajouter au message'
    readonly none: 'Aucun terminal ouvert.'
    readonly ended: 'terminé'
  }
  readonly errorBoundary: {
    readonly title: 'L’interface a rencontré une erreur'
    readonly description: 'Vos conversations ne sont pas perdues : elles continuent dans l’app.'
    readonly reload: 'Recharger l’interface'
    readonly showLog: 'Afficher le journal'
    readonly item: {
      readonly message: 'Ce message ne peut pas être affiché.'
      readonly tool: 'Cette action de l’agent ne peut pas être affichée.'
      readonly diff: 'Ces modifications ne peuvent pas être affichées.'
      readonly other: 'Cet élément de la conversation ne peut pas être affiché.'
      readonly rest: 'Le reste de la conversation n’est pas touché.'
    }
    readonly details: 'Détails techniques'
    readonly panel: {
      readonly title: 'Ce panneau n’a pas pu s’afficher.'
      readonly rest: 'Le reste de Bobine fonctionne normalement.'
    }
    readonly page: { readonly title: 'Cette page n’a pas pu s’afficher.' }
    readonly retry: 'Réessayer'
  }
  readonly home: {
    readonly hello: {
      readonly morning: 'Bonjour'
      readonly afternoon: 'Bon après-midi'
      readonly evening: 'Bonsoir'
    }
    readonly greeting: '{{hello}}, on s’y met ?'
    readonly greetingWithName: '{{hello}} {{name}}, on s’y met ?'
    readonly suggestions: {
      readonly explain: {
        readonly label: 'Explique ce projet'
        readonly text: 'Explique-moi ce projet : à quoi il sert, comment il est organisé et comment le lancer.'
      }
      readonly bugs: {
        readonly label: 'Trouve des bugs'
        readonly text: 'Relis le code de ce projet et signale les bugs probables, du plus grave au moins grave.'
      }
      readonly tests: {
        readonly label: 'Écris des tests'
        readonly text: 'Écris des tests pour la partie la moins bien couverte de ce projet.'
      }
      readonly plan: { readonly label: 'Prépare un plan'; readonly text: 'Propose un plan pour ' }
    }
  }
  readonly appCommands: {
    readonly model: {
      readonly none: '{{agent}} ne propose pas de choix de modèle.'
      readonly noMatch: 'Aucun modèle unique ne correspond à « {{args}} ».'
    }
    readonly mode: {
      readonly none: '{{agent}} ne propose pas de choix de mode.'
      readonly noMatch: 'Aucun mode unique ne correspond à « {{args}} ».'
    }
    readonly choices: '{{name}} :\n{{list}}'
    readonly chosen: '{{name}} : {{value}}'
    readonly cannotCompact: '{{agent}} ne sait pas compacter sa conversation.'
    readonly splitEmpty: 'Écrivez après /split ce qu’il faut découper, par exemple : /split Trois chantiers : l’import, l’export, la page d’aide.'
    readonly list: {
      readonly clear: 'Nouvelle conversation, même agent et même dossier'
      readonly compact: 'Résumer la conversation pour libérer du contexte'
      readonly context: 'Contexte utilisé'
      readonly cost: 'Coût de la conversation'
      readonly model: 'Voir ou changer le modèle'
      readonly mode: 'Voir ou changer le mode (agent, plan…)'
      readonly init: 'Créer ou compléter AGENTS.md pour ce projet'
      readonly review: 'Revue des modifications en cours'
      readonly split: 'Découper le message en travaux, un par chantier'
      readonly help: 'Liste des commandes'
      readonly agentCompact: 'Résumer la conversation pour libérer du contexte (commande de {{agent}} ; /compact y mène aussi)'
      readonly btw: 'Aparté : une question à côté, répondue hors du fil'
    }
    readonly hint: {
      readonly name: '[nom]'
      readonly message: '[message]'
      readonly question: '[question]'
    }
    readonly report: {
      readonly context: 'Contexte de la conversation'
      readonly cost: 'Coût de la conversation'
    }
  }
  readonly appTools: {
    readonly browser_navigate: {
      readonly value: 'Ouvre {{value}}'
      readonly default: 'Ouvre une page'
    }
    readonly browser_screenshot: { readonly default: 'Capture la page' }
    readonly browser_read_page: { readonly default: 'Lit la structure de la page' }
    readonly browser_get_page_text: { readonly default: 'Lit le texte de la page' }
    readonly browser_find: {
      readonly value: 'Cherche « {{value}} » dans la page'
      readonly default: 'Cherche dans la page'
    }
    readonly browser_click: {
      readonly default: 'Clique dans la page'
      readonly double: 'Double-clic dans la page'
    }
    readonly browser_hover: { readonly default: 'Survole un élément de la page' }
    readonly browser_type: { readonly value: 'Saisit « {{value}} »'; readonly default: 'Saisit' }
    readonly browser_key: {
      readonly value: 'Appuie sur {{value}}'
      readonly default: 'Appuie sur une touche'
    }
    readonly browser_scroll: {
      readonly default: 'Fait défiler la page'
      readonly up: 'Fait défiler la page vers le haut'
      readonly down: 'Fait défiler la page vers le bas'
      readonly left: 'Fait défiler la page vers la gauche'
      readonly right: 'Fait défiler la page vers la droite'
    }
    readonly browser_drag: { readonly default: 'Fait glisser un élément de la page' }
    readonly browser_form_input: {
      readonly value: 'Remplit un champ avec « {{value}} »'
      readonly default: 'Remplit un champ avec'
    }
    readonly browser_console: { readonly default: 'Lit la console de la page' }
    readonly browser_network: { readonly default: 'Lit les requêtes réseau de la page' }
    readonly browser_javascript: { readonly default: 'Exécute du JavaScript dans la page' }
    readonly browser_resize: {
      readonly mobile: {
        readonly none: 'Affiche la page en taille mobile'
        readonly dark: 'Affiche la page en taille mobile en sombre'
        readonly light: 'Affiche la page en taille mobile en clair'
      }
      readonly tablet: {
        readonly none: 'Affiche la page en taille tablette'
        readonly dark: 'Affiche la page en taille tablette en sombre'
        readonly light: 'Affiche la page en taille tablette en clair'
      }
      readonly desktop: {
        readonly none: 'Affiche la page en taille bureau'
        readonly dark: 'Affiche la page en taille bureau en sombre'
        readonly light: 'Affiche la page en taille bureau en clair'
      }
      readonly none: {
        readonly none: 'Change la taille de la page'
        readonly dark: 'Affiche la page en sombre'
        readonly light: 'Affiche la page en clair'
      }
    }
    readonly browser_tabs: {
      readonly newValue: 'Ouvre un onglet {{value}}'
      readonly new: 'Ouvre un onglet'
      readonly select: 'Change d’onglet'
      readonly close: 'Ferme un onglet'
      readonly list: 'Liste les onglets'
    }
    readonly browser_batch: { readonly default: 'Enchaîne des actions dans la page' }
    readonly browser_filmstrip: { readonly default: 'Filme la page pendant un geste' }
    readonly ios_devices: { readonly default: 'Liste les simulateurs iOS' }
    readonly ios_boot: {
      readonly value: 'Démarre le simulateur {{value}}'
      readonly default: 'Démarre le simulateur'
    }
    readonly ios_build: {
      readonly value: 'Compile l’app iOS {{value}}'
      readonly default: 'Compile l’app iOS'
    }
    readonly ios_launch: { readonly value: 'Lance {{value}}'; readonly default: 'Lance l’app' }
    readonly ios_screenshot: { readonly default: 'Capture le simulateur' }
    readonly ios_describe: { readonly default: 'Lit l’écran du simulateur' }
    readonly ios_tap: { readonly value: 'Touche « {{value}} »'; readonly default: 'Touche l’écran' }
    readonly ios_swipe: { readonly default: 'Balaie l’écran du simulateur' }
    readonly ios_filmstrip: { readonly default: 'Filme le simulateur pendant un geste' }
    readonly ios_type: {
      readonly value: 'Saisit « {{value}} »'
      readonly default: 'Saisit au clavier'
    }
    readonly ios_button: {
      readonly value: 'Appuie sur le bouton {{value}}'
      readonly default: 'Appuie sur le bouton'
    }
    readonly ios_open_url: { readonly value: 'Ouvre {{value}}'; readonly default: 'Ouvre un lien' }
    readonly android_devices: { readonly default: 'Liste les émulateurs Android' }
    readonly android_boot: {
      readonly value: 'Démarre l’émulateur {{value}}'
      readonly default: 'Démarre l’émulateur'
    }
    readonly android_build: {
      readonly value: 'Compile l’app Android {{value}}'
      readonly default: 'Compile l’app Android'
    }
    readonly android_launch: { readonly value: 'Lance {{value}}'; readonly default: 'Lance l’app' }
    readonly android_screenshot: { readonly default: 'Capture l’émulateur' }
    readonly android_describe: { readonly default: 'Lit l’écran de l’émulateur' }
    readonly android_tap: { readonly default: 'Touche l’écran' }
    readonly android_swipe: { readonly default: 'Balaie l’écran de l’émulateur' }
    readonly android_filmstrip: { readonly default: 'Filme l’émulateur pendant un geste' }
    readonly android_type: { readonly value: 'Saisit « {{value}} »'; readonly default: 'Saisit' }
    readonly android_key: {
      readonly value: 'Appuie sur {{value}}'
      readonly default: 'Appuie sur une touche'
    }
    readonly android_open_url: {
      readonly value: 'Ouvre {{value}}'
      readonly default: 'Ouvre un lien'
    }
    readonly android_logcat: { readonly default: 'Lit le journal de l’émulateur' }
    readonly terminal_list: { readonly default: 'Liste les terminaux' }
    readonly terminal_read: { readonly default: 'Lit le terminal' }
    readonly terminal_run: {
      readonly value: 'Lance « {{value}} » dans le terminal'
      readonly lines_one: 'Lance « {{value}} » (+{{count}} ligne) dans le terminal'
      readonly lines_other: 'Lance « {{value}} » (+{{count}} lignes) dans le terminal'
      readonly lines_many: 'Lance « {{value}} » (+{{count}} lignes) dans le terminal'
      readonly default: 'Lance dans le terminal'
    }
    readonly terminal_stop: { readonly default: 'Arrête la commande du terminal' }
    readonly preview_list: { readonly default: 'Liste les serveurs de dev' }
    readonly preview_start: {
      readonly value: 'Lance le serveur {{value}}'
      readonly default: 'Lance le serveur'
    }
    readonly preview_logs: {
      readonly value: 'Lit le journal du serveur {{value}}'
      readonly default: 'Lit le journal du serveur'
    }
    readonly preview_stop: {
      readonly value: 'Arrête le serveur {{value}}'
      readonly default: 'Arrête le serveur'
    }
    readonly ask_user: {
      readonly value: 'Pose une question : {{value}}'
      readonly default: 'Pose une question :'
    }
    readonly start_child: {
      readonly value: 'Lance un travail : {{value}}'
      readonly default: 'Lance un travail'
    }
    readonly message_child: {
      readonly value: 'Écrit à un travail : {{value}}'
      readonly to: 'Écrit à « {{title}} » : {{value}}'
      readonly default: 'Écrit à un travail'
    }
    readonly child_status: {
      readonly one: 'Regarde où en est « {{value}} »'
      readonly default: 'Regarde où en sont ses travaux'
    }
    readonly recommend_merge: {
      readonly ready: 'Recommande de fusionner « {{value}} »'
      readonly notReady: 'Ne recommande pas encore de fusionner « {{value}} »'
      readonly default: 'Donne son avis sur une fusion'
    }
    readonly message_parent: {
      readonly value: 'Écrit à sa conversation d’origine : {{value}}'
      readonly default: 'Écrit à sa conversation d’origine'
    }
    readonly report_findings: {
      readonly count_one: 'Rend {{count}} remarque de relecture'
      readonly count_many: 'Rend {{count}} remarques de relecture'
      readonly count_other: 'Rend {{count}} remarques de relecture'
    }
    readonly remember: {
      readonly value: 'Propose de retenir : {{value}}'
      readonly default: 'Propose un souvenir'
    }
    readonly recall: {
      readonly count_one: 'Relit {{count}} souvenir'
      readonly count_many: 'Relit {{count}} souvenirs'
      readonly count_other: 'Relit {{count}} souvenirs'
      readonly default: 'Relit des souvenirs'
    }
    readonly forget: {
      readonly value: 'Propose d’oublier {{value}}'
      readonly default: 'Propose d’oublier un souvenir'
    }
    readonly generic: 'Outil de Bobine : {{name}}'
    readonly serverDown: 'Les outils de Bobine (questions, navigateur, simulateur…) ne sont pas disponibles pour l’agent : leur serveur n’a pas démarré. Quittez et rouvrez Bobine ; si cela recommence, le journal dit pourquoi.'
  }
  readonly appToolFamilies: {
    readonly always: 'Toujours'
    readonly 'ask-user': {
      readonly title: 'Questions'
      readonly summary: 'Poser une question à choix, en carte dans le fil.'
    }
    readonly browser: {
      readonly title: 'Navigateur intégré'
      readonly summary: 'Ouvrir les pages de votre app, cliquer, saisir, lire la page, sa console et son réseau, prendre des captures.'
      readonly approval: 'Accord pour un site hors de ce Mac'
    }
    readonly preview: {
      readonly title: 'Lancer l’app'
      readonly summary: 'Démarrer le serveur de dev du projet, l’ouvrir dans le navigateur intégré et lire son journal.'
      readonly approval: 'Accord avant de lancer une commande'
    }
    readonly terminal: {
      readonly title: 'Terminal'
      readonly summary: 'Lancer des commandes dans le terminal de la conversation, lire ce qui s’y affiche, les arrêter.'
      readonly approval: 'Accord pour chaque nouvelle commande, et pour arrêter un programme dans vos onglets'
    }
    readonly 'ios-simulator': {
      readonly title: 'Simulateur iOS'
      readonly summary: 'Compiler, installer et lancer l’app sur un simulateur, lire l’écran, toucher, glisser, taper, prendre des captures.'
      readonly condition: 'Projet Xcode ou Swift dans le dossier'
      readonly approval: 'Accord avant de compiler'
    }
    readonly 'android-emulator': {
      readonly title: 'Émulateur Android'
      readonly summary: 'Compiler avec Gradle, installer et lancer l’app sur un émulateur, lire l’écran et les journaux, toucher, glisser, taper.'
      readonly condition: 'Projet Android (Gradle) dans le dossier'
      readonly approval: 'Accord avant de compiler'
    }
    readonly children: {
      readonly title: 'Travaux délégués'
      readonly summary: 'Confier des travaux à d’autres agents en parallèle, chacun dans son worktree git, leur écrire et suivre leur état ; un travail écrit à sa conversation d’origine. Une relecture rend ses remarques.'
      readonly condition: 'Dossier dans un dépôt git'
      readonly approval: 'Accord pour chaque travail'
    }
    readonly memory: {
      readonly title: 'Mémoire'
      readonly summary: 'Proposer de retenir ou d’oublier un souvenir commun à tous les agents, relire les souvenirs.'
      readonly condition: 'Mémoire activée dans les réglages'
      readonly approval: 'Votre accord pour chaque souvenir retenu ou oublié'
    }
  }
  readonly shortcuts: {
    readonly menu: {
      readonly 'new-conversation': 'Nouvelle conversation'
      readonly search: 'Rechercher une conversation'
      readonly 'resume-session': 'Reprendre une session…'
      readonly settings: 'Réglages'
      readonly 'focus-composer': 'Aller à la zone de saisie'
      readonly stop: 'Arrêter la réponse'
      readonly 'previous-conversation': 'Conversation précédente'
      readonly 'next-conversation': 'Conversation suivante'
      readonly 'toggle-sidebar': 'Barre latérale'
      readonly 'toggle-panel': 'Panneau de droite'
      readonly find: 'Rechercher…'
      readonly 'find-next': 'Rechercher le suivant'
      readonly 'find-previous': 'Rechercher le précédent'
      readonly 'maximize-panel': 'Agrandir le panneau'
      readonly 'toggle-terminal': 'Terminal'
      readonly 'show-changes': 'Modifications'
      readonly shortcuts: 'Raccourcis clavier'
      readonly activity: 'Mon activité'
      readonly aside: 'Aparté…'
      readonly help: 'Aide de Bobine'
      readonly 'space-code': 'Espace Code'
      readonly 'space-discussion': 'Espace Discussion'
      readonly files: 'Filtrer les fichiers'
      readonly 'files-tree': 'Voir l’arborescence'
    }
    readonly interface: {
      readonly send: { readonly label: 'Envoyer le message' }
      readonly newline: { readonly label: 'Nouvelle ligne' }
      readonly mode: { readonly label: 'Changer de mode (agent, plan…)' }
      readonly escape: {
        readonly label: 'Arrêter la réponse, fermer un menu'
        readonly keys: 'Échap'
      }
      readonly commands: { readonly label: 'Commandes (en début de message)' }
      readonly mention: { readonly label: 'Joindre un fichier du dossier' }
      readonly choice: {
        readonly label: 'Choisir une réponse dans une question'
        readonly keys: '1 à 9'
      }
      readonly recall: {
        readonly label: 'Dans une zone vide, reprendre le dernier message en attente'
      }
      readonly gitBrowse: { readonly label: 'Vue Git : parcourir les fichiers' }
      readonly gitCheck: { readonly keys: 'Espace'; readonly label: 'Vue Git : cocher le fichier' }
      readonly gitDiff: { readonly label: 'Vue Git : déplier ou replier le diff' }
      readonly gitCheckShown: { readonly label: 'Vue Git : cocher les fichiers affichés' }
      readonly gitCommit: { readonly label: 'Vue Git : committer les fichiers cochés' }
    }
  }
  readonly activity: {
    readonly subagent: 'Sous-agent : {{task}}'
    readonly thinking: 'Réfléchit…'
    readonly writing: 'Écrit…'
    readonly permission: 'Attend votre accord'
    readonly question: 'Attend votre réponse'
    readonly background: 'Travaille après le tour…'
    readonly turnStarted: 'Tour commencé il y a {{elapsed}}'
    readonly title: 'Mon activité'
    readonly scope: {
      readonly label: 'Période'
      readonly week: 'Semaine'
      readonly month: 'Mois'
      readonly year: 'Année'
    }
    readonly nav: { readonly previous: 'Période précédente'; readonly next: 'Période suivante' }
    readonly day: { readonly back: 'Revenir à la semaine' }
    readonly heat: {
      readonly label: 'Grille d’activité : échanges par jour'
      readonly total_one: '{{total}} échange'
      readonly total_many: '{{total}} échanges'
      readonly total_other: '{{total}} échanges'
      readonly last12: 'ces 12 derniers mois'
      readonly inYear: 'en {{year}}'
      readonly range: 'Étendue de la grille'
      readonly rangeLast12: '12 derniers mois'
      readonly hint: 'Un clic sur un jour affiche ce jour.'
      readonly less: 'Moins'
      readonly more: 'Plus'
      readonly tip_one: '{{count}} échange · {{day}}'
      readonly tip_many: '{{count}} échanges · {{day}}'
      readonly tip_other: '{{count}} échanges · {{day}}'
      readonly agent: '{{agent}} {{count}}'
    }
    readonly delta: {
      readonly percent: '{{percent}} %'
      readonly stable: 'stable'
      readonly week: '{{delta}} vs semaine précédente'
      readonly weekToDate: '{{delta}} vs semaine précédente à date égale'
      readonly month: '{{delta}} vs {{month}}'
      readonly monthToDate: '{{delta}} vs {{month}} à date égale'
      readonly weekday: '{{ratio}} × la moyenne d’un {{weekday}}'
      readonly tip: 'Avant : {{value}}'
    }
    readonly export: { readonly all: 'Tout l’historique, une ligne par échange (CSV)…' }
    readonly chart: {
      readonly label: 'Consommation de la période'
      readonly title: {
        readonly hour: {
          readonly turns: 'Échanges par heure'
          readonly time: 'Temps de travail par heure'
          readonly tokens: 'Jetons par heure'
          readonly cost: 'Coût par heure ({{unit}})'
        }
        readonly day: {
          readonly turns: 'Échanges par jour'
          readonly time: 'Temps de travail par jour'
          readonly tokens: 'Jetons par jour'
          readonly cost: 'Coût par jour ({{unit}})'
        }
        readonly month: {
          readonly turns: 'Échanges par mois'
          readonly time: 'Temps de travail par mois'
          readonly tokens: 'Jetons par mois'
          readonly cost: 'Coût par mois ({{unit}})'
        }
      }
    }
    readonly empty: {
      readonly title: 'Votre activité s’affichera ici'
      readonly text: 'Échanges, temps de travail et coût, jour par jour, dès votre première conversation.'
      readonly action: 'Nouvelle conversation'
    }
    readonly readOnly: {
      readonly title: 'Consommation non lue'
      readonly text: 'Ce profil est en lecture seule : la consommation n’y est pas lue. Mettez Bobine à jour pour la retrouver.'
    }
    readonly step: 'étape {{elapsed}}'
    readonly stepStarted: 'Étape en cours depuis {{elapsed}}'
    readonly silent: 'Réponse en cours'
    readonly nothingSince: 'Rien reçu de l’agent depuis {{elapsed}}'
  }
  readonly mentions: {
    readonly gitChanges: {
      readonly label: 'Modifications git'
      readonly description: 'État et diff du dossier depuis le dernier commit'
    }
    readonly terminal: {
      readonly label: 'Terminal'
      readonly description: 'Dernières lignes du terminal de la conversation'
    }
  }
  readonly export: {
    readonly agent: 'Agent : {{agent}}'
    readonly folder: 'Dossier : {{folder}}'
    readonly updatedAt: 'Dernière activité : {{date}}'
    readonly exportedAt: 'Exporté le {{date}} par Bobine'
    readonly omitted: '[… {{count}} caractères omis]'
    readonly you: 'Vous'
    readonly roleRequest: 'Vous, à {{roles}}'
    readonly attachments: 'Pièces jointes : {{files}}'
    readonly thought: 'Réflexion'
    readonly tool: 'Outil'
    readonly changedFile: 'Fichier modifié : {{path}}'
    readonly tasks: 'Tâches'
    readonly notice: '{{level}} : {{text}}'
    readonly answer: 'réponse : {{answer}}'
    readonly question: 'Question de l’agent'
    readonly branch: 'Branche de « {{title}} » ({{n}} fichier(s) remis en état)'
    readonly summary: 'Résumé de l’échange'
    readonly childStarted: 'Travail lancé : « {{title}} »'
    readonly childReport: 'Réponse de « {{title}} » : {{files}}'
    readonly childRecommended: 'L’agent recommande de fusionner « {{title}} »'
    readonly childNotRecommended: 'L’agent ne recommande pas encore de fusionner « {{title}} »'
    readonly handover: 'Suite avec {{agent}}'
    readonly worktreeStart: 'Worktree parti de {{branch}} au commit {{hash}}'
    readonly worktreeStartDetached: 'Worktree parti du commit {{hash}}'
    readonly childrenMerge_one: 'Fusion des travaux dans {{base}} : {{count}} fusionné'
    readonly childrenMerge_other: 'Fusion des travaux dans {{base}} : {{count}} fusionnés'
    readonly childrenMerge_many: 'Fusion des travaux dans {{base}} : {{count}} fusionnés'
  }
  readonly menu: {
    readonly about: 'À propos de {{app}}'
    readonly settings: 'Réglages…'
    readonly services: 'Services'
    readonly hide: 'Masquer {{app}}'
    readonly hideOthers: 'Masquer les autres'
    readonly unhide: 'Tout afficher'
    readonly quit: 'Quitter {{app}}'
    readonly file: 'Fichier'
    readonly quickEntry: 'Fenêtre rapide'
    readonly close: 'Fermer la fenêtre'
    readonly edit: 'Édition'
    readonly undo: 'Annuler'
    readonly redo: 'Rétablir'
    readonly cut: 'Couper'
    readonly copy: 'Copier'
    readonly paste: 'Coller'
    readonly pasteAndMatchStyle: 'Coller et adapter le style'
    readonly delete: 'Supprimer'
    readonly selectAll: 'Tout sélectionner'
    readonly copyLink: 'Copier l’adresse du lien'
    readonly copyImage: 'Copier l’image'
    readonly view: 'Affichage'
    readonly resetZoom: 'Taille réelle'
    readonly zoomIn: 'Zoom avant'
    readonly zoomOut: 'Zoom arrière'
    readonly reload: 'Recharger'
    readonly devTools: 'Outils de développement'
    readonly conversation: 'Conversation'
    readonly window: 'Fenêtre'
    readonly minimize: 'Minimiser'
    readonly zoom: 'Réduire/agrandir'
    readonly front: 'Tout ramener au premier plan'
    readonly help: 'Aide'
    readonly diagnostics: 'Diagnostic…'
    readonly showLog: 'Afficher le journal'
    readonly exitFullscreen: 'Quitter le plein écran'
    readonly fullscreen: 'Plein écran'
    readonly presentation: 'Mode présentation'
  }
  readonly dialogs: {
    readonly attach: { readonly title: 'Joindre des fichiers'; readonly button: 'Joindre' }
    readonly workspace: {
      readonly title: 'Dossier de travail de l’agent'
      readonly button: 'Choisir'
    }
    readonly export: { readonly title: 'Exporter la conversation'; readonly button: 'Exporter' }
    readonly oldApp: {
      readonly title: 'Bob Desktop est encore ouvert'
      readonly message: 'Quittez Bob Desktop (l’ancien nom de Bobine), puis relancez Bobine : elle reprendra son historique et ses réglages.'
    }
    readonly startFailed: {
      readonly title: 'Bobine n’a pas pu démarrer'
      readonly message: '{{error}}\n\nJournal : {{log}}'
    }
    readonly backup: {
      readonly title: 'Dossier de la sauvegarde'
      readonly button: 'Sauvegarder ici'
    }
    readonly usageExport: { readonly title: 'Exporter la consommation' }
    readonly extraFolder: {
      readonly title: 'Ajouter un dossier à la conversation'
      readonly button: 'Ajouter'
    }
    readonly rendererCrashed: {
      readonly title: 'L’interface de Bobine s’est arrêtée plusieurs fois'
      readonly message: 'Elle a été rechargée trois fois en une minute. Vos conversations sont gardées. Relancez Bobine : elle repartira de l’accueil. Si cela recommence, le journal aide à comprendre.'
      readonly relaunch: 'Relancer Bobine'
      readonly showLog: 'Afficher le journal'
      readonly quit: 'Quitter'
    }
    readonly restore: { readonly title: 'Sauvegarde à restaurer'; readonly button: 'Choisir' }
    readonly saveDocument: {
      readonly title: 'Enregistrer une copie du document'
      readonly button: 'Enregistrer ici'
    }
    readonly continueInProject: {
      readonly title: 'Continuer la discussion dans un projet'
      readonly button: 'Continuer ici'
    }
  }
  readonly quit: {
    readonly title_one: 'Un agent travaille encore'
    readonly title_other: 'Des agents travaillent encore'
    readonly detail_one: '« {{first}} » est en train de répondre. Quitter arrêtera l’agent.'
    readonly detail_other: '{{count}} conversations sont en train de répondre. Quitter arrêtera leurs agents.'
    readonly confirm: 'Quitter'
    readonly cancel: 'Annuler'
    readonly title_many: 'Des agents travaillent encore'
    readonly detail_many: '{{count}} conversations sont en train de répondre. Quitter arrêtera leurs agents.'
  }
  readonly notifications: {
    readonly permission: 'Demande une autorisation : {{tool}}'
    readonly tool: 'outil'
    readonly question: 'Pose une question : {{question}}'
    readonly auth: 'Attend que vous vous connectiez.'
    readonly trust: 'Attend que vous approuviez le dossier de travail.'
    readonly done: 'A terminé.'
    readonly error: 'Erreur : {{message}}'
    readonly saveDialog: 'Un téléchargement attend votre réponse (« Enregistrer sous »).'
    readonly pageDialog: 'Une page du navigateur attend votre réponse.'
    readonly group: {
      readonly permission_one: '{{count}} conversation attend votre accord'
      readonly permission_many: '{{count}} conversations attendent votre accord'
      readonly permission_other: '{{count}} conversations attendent votre accord'
      readonly request_one: '{{count}} conversation attend votre réponse'
      readonly request_many: '{{count}} conversations attendent votre réponse'
      readonly request_other: '{{count}} conversations attendent votre réponse'
      readonly childrenDone_one: '{{count}} travail a répondu'
      readonly childrenDone_many: '{{count}} travaux ont répondu'
      readonly childrenDone_other: '{{count}} travaux ont répondu'
      readonly done_one: '{{count}} conversation a fini'
      readonly done_many: '{{count}} conversations ont fini'
      readonly done_other: '{{count}} conversations ont fini'
      readonly withError: '{{title}} (erreur)'
    }
  }
  readonly shellEnv: {
    readonly timeout: '{{shell}} n’a pas répondu en {{seconds}} s (fichiers de démarrage du shell lents ?)'
    readonly failed: 'échec'
    readonly noPath: '{{shell}} n’a pas rendu son PATH'
  }
  readonly capture: {
    readonly fileName: 'Capture d’écran {{date}} à {{time}}.{{extension}}'
    readonly tooLarge: 'Capture trop lourde, même réduite : choisissez une zone plus petite.'
  }
  readonly htmlPreview: {
    readonly outside: 'Hors du dossier de la page : {{file}}'
    readonly notFound: 'Introuvable'
    readonly forbidden: 'Refusé'
  }
  readonly agentHost: {
    readonly version: {
      readonly newer: '{{named}} est plus récent que les versions essayées avec Bobine (jusqu’à {{newest}}).'
      readonly older: '{{named}} est plus ancien que les versions essayées avec Bobine (à partir de {{oldest}}). Il devrait fonctionner ; en cas de problème, mettez {{agent}} à jour.'
      readonly belowFloor: '{{named}} est trop ancien pour cette version de Bobine (il faut au moins la {{floor}}). Mettez {{agent}} à jour, puis Relancer.'
    }
    readonly protocol: {
      readonly tooNew: '{{named}} est trop récent pour cette version de Bobine (protocole ACP {{announced}}, Bobine connaît le {{supported}}). Mettez Bobine à jour, puis Relancer.'
      readonly tooOld: '{{named}} est trop ancien pour cette version de Bobine (protocole ACP {{announced}}, Bobine connaît le {{supported}}). Mettez {{agent}} à jour, puis Relancer.'
    }
    readonly control: {
      readonly unavailable: 'Réglage impossible maintenant (statut : {{status}})'
      readonly unknown: 'Réglage inconnu : {{id}}'
      readonly badValue: 'Valeur non proposée pour « {{name}} » : {{value}}'
    }
    readonly busy: 'L’agent répond encore : réessayez à la fin de sa réponse'
    readonly notReady: 'Agent non prêt (statut : {{status}})'
    readonly authExpired: '{{agent}} n’a pas répondu : connexion expirée.'
    readonly modelAuthRefused: 'Le modèle {{model}} n’a pas répondu : {{agent}} n’est pas connecté à son fournisseur.'
    readonly modelUnavailable: 'Le modèle {{model}} n’a pas répondu : {{agent}} le dit indisponible.'
    readonly modelMissing: '{{agent}} a pris le modèle {{model}}, qui n’est pas dans sa liste de modèles : aucun message ne part avant le choix d’un modèle.'
    readonly modelMissingMidTurn: '{{agent}} a pris le modèle {{model}}, qui n’est pas dans sa liste de modèles : le prochain message attendra le choix d’un modèle.'
    readonly modelToChoose: 'Choisissez d’abord un modèle : {{model}} n’est pas dans la liste de l’agent.'
    readonly licenseAtPrompt: '{{name}} demande d’accepter sa licence : renvoyez votre message, puis acceptez-la dans le formulaire qui s’affiche.'
    readonly workspaceMissing: 'Dossier de travail introuvable : {{folder}}'
    readonly exit: {
      readonly unresponsive: 'L’agent ne répondait plus à « Arrêter » : il a été arrêté.'
      readonly ended: 'processus terminé ({{status}})'
      readonly code: 'code {{code}}'
      readonly killed: 'arrêt forcé par le système ou un autre programme (SIGKILL)'
      readonly status: 'Sortie : {{status}}.{{hint}}'
      readonly connectionLost: 'L’agent ne répond plus : sa connexion avec Bobine s’est coupée, et Bobine l’a arrêté. « Relancer » le redémarre ; la conversation est gardée.'
    }
    readonly timeout: {
      readonly initialize: 'L’agent n’a pas répondu au démarrage'
      readonly resume: 'L’agent n’a pas rouvert la conversation'
      readonly session: 'L’agent n’a pas ouvert la session'
      readonly control: 'L’agent n’a pas appliqué « {{name}} »'
    }
    readonly resumeFailed: 'La conversation n’a pas pu être reprise : {{error}}'
    readonly auth: {
      readonly none: 'Aucune connexion n’est demandée'
      readonly unknownMethod: 'Méthode de connexion inconnue : {{method}}'
      readonly inTerminal: 'Cette connexion se fait dans le terminal'
    }
    readonly noBlocker: 'Aucune action n’est en attente'
    readonly noSessionTrust: 'Pas de confiance ponctuelle possible ici'
    readonly notice: {
      readonly controlFailed: 'Réglage « {{name}} » non appliqué ({{value}}) : {{error}}'
      readonly controlFailedKept: 'Réglage « {{name}} » non appliqué (« {{value}} ») : cette conversation garde « {{current}} ».'
      readonly modelNotOffered: 'Le modèle « {{wanted}} » n’est plus proposé par {{agent}} : cette conversation utilise « {{current}} ».'
      readonly modelNotOfferedNone: 'Le modèle « {{wanted}} » n’est plus proposé par {{agent}}.'
      readonly controlNotOffered: '« {{name}} » : « {{wanted}} » n’est plus proposé par {{agent}} ; cette conversation utilise « {{current}} ».'
      readonly controlNotOfferedNone: '« {{name}} » : « {{wanted}} » n’est plus proposé par {{agent}} ; cette conversation garde le réglage de l’agent.'
      readonly modeFailed: 'Mode de départ non appliqué : {{error}}'
      readonly elicitationUnsupported: 'Demande d’information de l’agent non prise en charge (« {{message}} ») : déclinée.'
      readonly modelFailedKept: '{{agent}} n’a pas pu passer au modèle « {{wanted}} » : cette conversation garde « {{current}} ».'
      readonly controlLate: '{{agent}} a finalement appliqué « {{name}} » : « {{value}} ».'
    }
    readonly turnLimit: {
      readonly noReload: 'L’agent ne sait pas recharger sa session : ouvrez une nouvelle session avec le résumé.'
    }
    readonly modelQuota: 'Le modèle {{model}} n’a pas répondu : son quota gratuit chez {{agent}} est épuisé.'
    readonly modelChangedResent: 'Modèle changé : {{model}}. Message renvoyé.'
    readonly modelChanged: 'Modèle changé : {{model}}.'
  }
  readonly ipc: {
    readonly unavailable: {
      readonly mcp: 'Serveurs MCP indisponibles'
      readonly quick: 'Fenêtre rapide indisponible'
      readonly approvals: 'Autorisations retenues indisponibles'
      readonly diagnostics: 'Diagnostic indisponible'
      readonly capture: 'Capture d’écran indisponible'
      readonly install: 'Installation indisponible'
      readonly backup: 'Sauvegarde indisponible'
      readonly browser: 'Navigateur indisponible'
      readonly pageCapture: 'Capture de la page indisponible'
      readonly children: 'Les travaux délégués ne sont pas disponibles ici.'
      readonly providers: 'Fournisseurs de modèles indisponibles.'
      readonly worktree: 'Le cycle des worktrees n’est pas disponible.'
      readonly about: 'Fenêtre À propos indisponible'
      readonly childrenMerge: 'La fusion des travaux n’est pas disponible.'
      readonly commandLine: 'Commande bobine indisponible'
      readonly commandExists: '{{path}} existe déjà et n’a pas été installé par Bobine.'
      readonly freshStart: 'Recommencer à neuf indisponible'
      readonly aside: 'L’aparté n’est pas disponible ici.'
      readonly help: 'Aide indisponible'
      readonly onboarding: 'Accueil du premier lancement indisponible'
      readonly roles: 'Les rôles ne sont pas disponibles ici.'
      readonly commitDraft: 'La rédaction du message de commit n’est pas disponible ici.'
      readonly updates: 'Avis de nouvelle version indisponible'
    }
    readonly emptyMessage: 'Message vide'
    readonly emptyPrompt: 'Prompt vide'
  }
  readonly capabilities: {
    readonly reopen: {
      readonly label: 'Reprendre une conversation de l’historique'
      readonly load: 'L’agent rejoue la conversation (`session/load`).'
      readonly resume: 'L’agent reprend la session sans la rejouer (`session/resume`).'
      readonly none: 'Une ancienne conversation continue dans une session neuve, qui reçoit l’échange d’avant en texte.'
    }
    readonly list: {
      readonly label: 'Reprendre une session commencée ailleurs'
      readonly yes: 'Ses sessions (terminal, autre éditeur) se reprennent par « Reprendre une session… ».'
      readonly no: 'L’agent ne liste pas ses sessions (`session/list`).'
    }
    readonly delete: {
      readonly label: 'Supprimer la session chez l’agent'
      readonly yes: 'Supprimer une conversation la supprime aussi chez l’agent.'
      readonly no: 'La session reste chez l’agent quand on supprime la conversation.'
    }
    readonly images: {
      readonly label: 'Images dans les messages'
      readonly no: 'Une image collée est refusée ; un fichier image est envoyé par son chemin.'
    }
    readonly embeddedFiles: {
      readonly label: 'Contenu des fichiers joints'
      readonly yes: 'Le contenu d’un fichier texte joint est envoyé avec le message.'
      readonly no: 'Seul le chemin du fichier est envoyé ; l’agent le lit lui-même.'
    }
    readonly appTools: {
      readonly label: 'Outils de l’app (navigateur, simulateur, questions…)'
      readonly no: 'L’agent n’accepte pas de serveur MCP par HTTP.'
    }
    readonly quotaBobStatus: {
      readonly label: 'Quota de Bobcoins'
      readonly detail: 'Plafond et consommation du mois selon le serveur de Bob, toutes machines confondues : lus dès que Bob est prêt par la commande `/status` de Bob Shell (`bob chat` en tâche de fond, 0 Bobcoin), la tâche vide qu’elle crée étant aussitôt supprimée ; le dernier relevé du mois s’affiche dès le lancement, avec son heure. Bob ne l’envoie pas par ACP.'
    }
    readonly costBobDb: {
      readonly label: 'Consommation en Bobcoins'
      readonly detail: 'Lue en lecture seule dans la base locale de Bob (`~/.bob/db/bob.db`), sous-agents compris : Bob ne l’envoie pas par ACP.'
    }
    readonly subagentCost: {
      readonly label: 'Coût de chaque sous-agent, en direct'
      readonly detail: 'Relu dans la même base toutes les 2 s pendant qu’un sous-agent travaille, affiché sur sa carte.'
    }
    readonly subagentCalls: {
      readonly label: 'Sous-agents reconnus'
      readonly bob: 'outil `spawn_subagent` (titre « Running subagent: … »), montré comme un sous-agent'
      readonly opencode: 'outil `subagent` (2), `task` (1.19), montré comme un sous-agent'
    }
    readonly testedVersions: {
      readonly label: 'Versions vérifiées'
      readonly detail: '{{versions}} ; une version plus récente ou plus ancienne est signalée une fois dans la conversation, toute autre dans le Diagnostic.'
    }
    readonly subagentReplay: {
      readonly label: 'Travail des sous-agents'
      readonly detail: '{{agent}} garde la session de chaque sous-agent : « Voir son travail » la rejoue à part (`session/load`), sans appel au modèle.'
    }
    readonly subagentLive: {
      readonly label: 'Travail des sous-agents en direct'
      readonly detail: '{{agent}} relaie le travail de ses sous-agents dans le flux de la conversation (`_meta["opencode/child-session"]`, depuis OpenCode 2) : l’app le range sous la carte du sous-agent, au lieu de le mêler au fil.'
    }
    readonly subagentBackground: {
      readonly label: 'Sous-agents en arrière-plan suivis jusqu’à leur fin'
      readonly detail: 'Quand {{agent}} lance un sous-agent en arrière-plan, son outil rend la main tout de suite (`metadata.status: "running"`) : l’app le garde « en cours », relit sa session de temps en temps, et le dit fini avec sa réponse quand elle se termine.'
    }
    readonly modelRefused: {
      readonly label: 'Modèle refusé au message'
      readonly detail: 'Quand {{agent}} refuse un message parce que le modèle choisi n’est pas servi (fournisseur connecté qui ne le propose pas, compte qui ne le permet pas, quota gratuit épuisé), l’app reconnaît ses messages d’erreur et montre la carte « Le modèle … n’a pas répondu » avec « Choisir un autre modèle », au lieu de l’erreur brute.'
    }
    readonly modelRetry: {
      readonly label: 'Modèle injoignable'
      readonly detail: 'Quand {{agent}} ne joint pas son modèle (proxy, réseau), il réessaie sans fin sans le dire au fil ; l’app lit ses reprises (`_meta["opencode/retry"]`) et le montre : tentative, prochaine tentative, son message.'
    }
    readonly executeErrors: {
      readonly label: 'Erreurs des outils appelés par du code'
      readonly detail: 'Quand {{agent}} appelle des outils par son outil `execute`, il dit la carte finie même si l’un d’eux a échoué ; l’app lit l’erreur qu’il note à part (`rawOutput.metadata.toolCalls`) et met la carte en échec.'
    }
    readonly executeToolNames: {
      readonly label: 'Nom des outils appelés par du code'
      readonly detail: 'Quand {{agent}} appelle des outils par son outil `execute`, la carte ne dit que « execute » ; à sa fin, l’app lit les outils qu’il nomme (`rawOutput.metadata.toolCalls[].tool`) et titre la carte d’après eux (« figma · whoami »).'
    }
    readonly agentLog: {
      readonly label: 'Journal de l’agent'
      readonly detail: '{{agent}} écrit son propre journal dans `{{path}}` (un fichier par lancement). Avec Réglages › Diagnostic › Journal sur Trace, il le tient au plus détaillé.'
    }
    readonly startMode: {
      readonly label: 'Mode de départ à l’ouverture'
      readonly detail: 'Une nouvelle conversation demande son mode de départ (Plan…) dès l’ouverture de la session, dans `{{key}}` : {{agent}} commence directement dans ce mode, sans changement de mode juste après.'
    }
    readonly replayDiffs: {
      readonly label: 'Modifications retrouvées à la reprise'
      readonly detail: 'Quand {{agent}} rouvre une conversation, il ne joint plus le diff d’une modification si le fichier a changé depuis : l’app le refait depuis le patch que l’outil a gardé (`rawOutput.metadata.files`), pour que l’onglet Modifications reste complet.'
    }
    readonly childModel: {
      readonly label: 'Modèle d’un travail'
      readonly detail: 'L’agent peut suggérer un modèle de {{agent}} pour un travail, avec sa raison ; vous le confirmez ou le changez avant le lancement.'
    }
    readonly hiddenEmptySessions: {
      readonly label: 'Sessions vides masquées'
      readonly detail: '« Reprendre une session… » ne montre pas les sessions jamais écrites, que {{agent}} garde sous un titre par défaut.'
    }
    readonly alwaysScope: {
      readonly label: 'Portée de « Toujours »'
      readonly detail: 'Sur une carte d’autorisation, « Toujours dans cette conversation » dit que {{agent}} retient le choix jusqu’à la fin de la conversation (une commande et chacune de ses parties, toutes les modifications de fichiers). Sans cette déclaration, la carte dit seulement que l’agent décide.'
    }
    readonly compactCommand: {
      readonly label: 'Compaction'
      readonly detail: '`{{command}}` figure dans la liste « / » même si l’agent ne l’annonce pas ; `/compact` y mène aussi.'
    }
    readonly rulesFiles: {
      readonly label: 'Règles actives listées'
      readonly bob: '`AGENTS.md` du dossier, `.bob/rules/` et `.bob/rules-<mode>/` du dossier et de `~/.bob` (greffons compris), comme les lit Bob.'
      readonly opencode: '`~/.config/opencode/AGENTS.md`, les `AGENTS.md` du dossier jusqu’au dossier personnel (hors de celui-ci : jusqu’à la racine du dépôt) et la clé `instructions`, comme les lit OpenCode 2 ; avec OpenCode 1, jusqu’à la racine du dépôt, avec repli sur `CLAUDE.md`.'
    }
    readonly approvalRules: {
      readonly label: 'Règles d’approbation de Bob IDE et Bob Shell'
      readonly bob: '`~/.bob/settings/settings.json` (section `approval`) : commandes autorisées et refusées partout, groupes approuvés pour toutes les tâches, accès hors du dossier. Lues et écrites comme Bob IDE, seulement quand vous le demandez ; elles valent dans Bob IDE et Bob Shell, et à la conversation suivante.'
    }
    readonly mcpFiles: {
      readonly label: 'Serveurs MCP modifiables dans les Réglages'
      readonly bob: '`.bob/mcp.json` du dossier, `~/.bob/settings/mcp.json` pour tous les dossiers'
      readonly opencode: '`opencode.json` du projet, `~/.config/opencode/opencode.json` pour tous les dossiers (formats d’OpenCode 1 et 2)'
      readonly detail: 'Dans les fichiers de l’agent : {{files}}.'
    }
    readonly mcpOAuth: {
      readonly label: 'Connexion des serveurs MCP distants'
      readonly detail: 'Par `{{command}}` ; le jeton reste chez {{agent}}.'
    }
    readonly apiKey: {
      readonly label: 'Clé d’API à la place de la connexion'
      readonly detail: '`{{env}}`, chiffrée dans le trousseau macOS.'
    }
    readonly terminalLogin: { readonly label: 'Connexion dans le terminal de l’app' }
    readonly authMethodLabels: {
      readonly label: 'Méthodes de connexion traduites'
      readonly detail: '{{agent}} nomme ses méthodes de connexion en anglais ; Bobine les libelle dans sa langue ({{methods}}).'
    }
    readonly license: {
      readonly label: 'Licence à accepter'
      readonly inTerminal: 'À lire dans le terminal de l’app (`{{command}}`) ; l’app ne l’accepte jamais à votre place.'
      readonly detail: 'l’app ne l’accepte jamais à votre place.'
    }
    readonly folderTrust: {
      readonly label: 'Confiance du dossier'
      readonly remembered: 'Proposée quand {{agent}} refuse un dossier (`{{flag}}`) ; {{agent}} la retient pour ce dossier.'
      readonly session: 'Proposée quand {{agent}} refuse un dossier (`{{flag}}`) ; valable pour la session.'
    }
    readonly modelProviders: {
      readonly label: 'Fournisseurs de modèles modifiables dans les Réglages'
      readonly detail: 'Points d’accès compatibles OpenAI (modèles internes) dans `~/.config/opencode/opencode.json` ; clé chiffrée dans le trousseau, posée au lancement.'
    }
    readonly ignoreFiles: {
      readonly label: 'Fichiers d’exclusion respectés'
      readonly bob: '`.bobignore` et `.gitignore` de chaque dossier, et `.env`, comme les lit Bob : ces fichiers ne sont pas proposés aux mentions `@`, `@git-changes` les saute, et les joindre demande confirmation.'
    }
    readonly additionalDirectories: {
      readonly label: 'Autres dossiers dans une conversation'
      readonly yes: 'Les dossiers ajoutés dans l’onglet Session lui sont donnés avec le dossier de travail (`additionalDirectories`).'
      readonly no: 'L’agent ne voit que le dossier de travail : rien à ajouter dans l’onglet Session.'
    }
    readonly roleExport: {
      readonly label: 'Rôles installés dans l’agent'
      readonly bob: '« Installer dans… » d’un rôle l’écrit comme mode personnalisé de Bob, dans `~/.bob/settings/custom_modes.yaml` (partagé avec Bob IDE) ou `.bob/custom_modes.yaml` du projet ; seul ce mode est ajouté, le reste du fichier est gardé, copié avant d’écrire.'
      readonly opencode: '« Installer dans… » d’un rôle l’écrit comme agent d’OpenCode, dans `~/.config/opencode/agents/` ou `.opencode/agents/` du projet (un fichier par agent, copié avant d’être remplacé).'
    }
    readonly writesWithoutAsking: {
      readonly label: 'Écrit sans demander'
      readonly detail: '{{agent}} modifie les fichiers sans demander d’autorisation (réglage par défaut) : la lecture seule d’un rôle n’y est que demandée, même dans un mode natif ; Bobine signale tout changement du dossier.'
    }
    readonly skillNames: {
      readonly label: 'Nom du skill ouvert'
      readonly detail: 'Quand {{agent}} ouvre un skill, sa carte s’appelle seulement « skill » ; l’app lit le nom dans l’entrée de l’outil (`rawInput.id`) et titre la carte « skill · xlsx ».'
    }
  }
  readonly permissionOption: {
    readonly allow_once: 'Autoriser une fois'
    readonly allow_always: 'Toujours autoriser'
    readonly reject_once: 'Refuser'
    readonly reject_always: 'Toujours refuser'
  }
  readonly approvals: {
    readonly alwaysInProject: 'Toujours cette commande ici'
    readonly alwaysInProjectDescription: 'Sans redemander pour cette commande exacte dans ce dossier ; révocable dans Réglages › Confidentialité.'
    readonly ruleUnsure: 'Bobine ne peut pas lire cette commande en entier, donc pas la comparer à vos commandes refusées. Elle vous la montre à chaque fois, sans « Toujours ».'
    readonly ruleTooLong: 'Commande trop longue pour que Bobine la compare à vos commandes refusées. Elle vous la montre à chaque fois, sans « Toujours ».'
    readonly ruleUnsurePart: 'Bobine ne peut pas lire <code>{{part}}</code> en entier, donc pas comparer la commande à vos commandes refusées. Elle vous la montre à chaque fois, sans « Toujours ».'
    readonly askEveryNote: '« Toujours » n’est pas proposé : le réglage « Toujours demander » est activé (Réglages › Confidentialité).'
    readonly refuse: 'Refuser'
    readonly site: {
      readonly allow: 'Autoriser'
      readonly always: 'Toujours autoriser'
      readonly question: 'L’agent veut ouvrir {{site}} dans le navigateur intégré. L’autoriser ?'
      readonly questionShown: 'La page affichée est sur {{site}}. L’agent veut la lire et y agir. L’autoriser ?'
      readonly header: 'Site web'
      readonly allowDescription: 'Pour cette conversation : l’agent pourra lire et utiliser {{site}}.'
      readonly alwaysDescription: 'Retenu sur ce Mac ; révocable dans Réglages › Confidentialité.'
    }
    readonly terminal: {
      readonly question: 'L’agent veut lancer dans le terminal : {{command}}'
      readonly header: 'Terminal'
      readonly allow: 'Lancer'
      readonly allowDescription: 'La commande s’exécute dans un onglet du terminal, visible ici.'
      readonly questionLines: 'L’agent veut taper dans le terminal ces {{number}} lignes, chacune validée par Entrée :\n{{lines}}'
      readonly inUserTab: 'Dans votre onglet « {{title}} ».'
      readonly inUserTabBusy: 'Dans votre onglet où tourne « {{program}} » : c’est ce programme qui recevra ce texte, pas le shell.'
      readonly stopQuestion: 'L’agent veut envoyer Ctrl+C dans votre onglet « {{title}} » (ce que vous y tapez serait effacé).'
      readonly stopQuestionBusy: 'L’agent veut arrêter « {{program}} » (Ctrl+C) dans votre onglet.'
      readonly stopAllow: 'Arrêter'
      readonly stopAllowDescription: 'Ctrl+C est envoyé dans cet onglet, une fois.'
    }
    readonly android: {
      readonly question: 'L’agent veut compiler l’app Android ({{where}}) : {{command}}'
      readonly header: 'Compiler pour Android'
      readonly allow: 'Compiler'
      readonly allowDescription: 'Lance Gradle (scripts de compilation du projet compris).'
    }
    readonly ios: {
      readonly question: 'L’agent veut compiler l’app iOS dans {{folder}} : {{command}}'
      readonly header: 'Compiler pour iOS'
      readonly allow: 'Compiler'
      readonly allowDescription: 'Lance xcodebuild (scripts de compilation du projet compris).'
    }
    readonly preview: {
      readonly question: 'L’agent veut lancer « {{name}} » dans {{folder}} : {{command}}'
      readonly header: 'Lancer l’app'
      readonly allow: 'Lancer'
      readonly allowDescription: 'Démarre la commande ; arrêtée avec l’app.'
      readonly allowDescriptionPort: 'Démarre la commande (port {{port}}) ; arrêtée avec l’app.'
    }
  }
  readonly profiles: {
    readonly mock: {
      readonly label: 'Agent factice'
      readonly showcaseLabel: 'Agent de démo'
      readonly apiKey: 'Clé d’API factice'
      readonly welcomeHint: 'Agent factice : tapez `/scenario` pour voir les scénarios.'
      readonly destination: 'cet ordinateur (agent factice, aucun réseau)'
    }
    readonly bob: {
      readonly apiKey: 'Clé d’API Bob Shell'
      readonly apiKeyHelp: 'Générée depuis votre compte Bob. Clé personnelle : une clé « générale » demande un identifiant d’équipe, que Bob ne prend pas en ACP.'
      readonly installHint: 'Installez Bob Shell (commande `bob`).'
      readonly destination: 'le service en ligne d’IBM Bob, facturé en Bobcoins'
    }
    readonly step: {
      readonly login: 'Se connecter dans le terminal'
      readonly license: 'Lire la licence'
    }
    readonly authMethod: { readonly sso: 'Se connecter par SSO' }
    readonly commandMissing: 'Commande « {{command}} » introuvable.'
    readonly opencode: { readonly installHint: 'Installez OpenCode (commande `opencode`).' }
    readonly mockPeer: { readonly label: 'Agent factice B' }
  }
  readonly mcpProbe: {
    readonly timeout: 'Pas de réponse à temps.'
    readonly noCommand: 'Aucune commande à lancer.'
    readonly exited: 'Le serveur s’est arrêté ({{status}}).'
    readonly closed: 'Fermé.'
    readonly noAnswer: '{{step}} : pas de réponse.'
  }
  readonly axe: {
    readonly missingHint: 'Touchers et vidéo indisponibles : AXe n’est pas installé. {{hint}}'
    readonly missing: 'Touchers et vidéo indisponibles : AXe n’est pas installé (github.com/cameroncooke/AXe).'
    readonly tooOld: 'Touchers et vidéo indisponibles : AXe {{version}} est trop ancien, version {{minimum}} au moins (github.com/cameroncooke/AXe).'
    readonly silent: 'Touchers et vidéo indisponibles : AXe ne répond pas à « --version »{{detail}}.'
  }
  readonly requests: {
    readonly unknownPermission: 'Demande de permission inconnue ou déjà traitée'
    readonly unknownOption: 'Option non proposée par l’agent : {{option}}'
    readonly unknownElicitation: 'Demande d’information inconnue ou déjà traitée'
    readonly badLink: 'Lien refusé : seuls les liens https sont ouverts'
  }
  readonly worktrees: {
    readonly gitFailed: 'git {{command}} a échoué'
    readonly removeTimedOut: 'La suppression du worktree « {{name}} » a pris trop de temps et s’est arrêtée en route : il est peut-être à moitié effacé. Rien d’autre n’a été touché ; relancez « Nettoyer » pour finir.'
    readonly notRepo: 'Ce dossier n’est pas dans un dépôt git.'
    readonly noCommit: 'Le dépôt n’a pas encore de commit : un worktree part d’un commit.'
    readonly outside: 'Worktree hors de {{root}} : {{path}}'
    readonly orphanHeld: 'Ce worktree sert encore à une conversation (de l’historique ou de la corbeille) : il n’est pas supprimé. {{path}}'
    readonly lockedWindows: 'Un programme garde des fichiers du worktree ouverts (serveur de développement, éditeur, antivirus) : fermez-le, puis réessayez.\n{{error}}'
    readonly notice: {
      readonly start: 'Worktree créé depuis {{branch}} au commit {{hash}} ({{date}}) : « {{subject}} ».'
      readonly startDetached: 'Worktree créé depuis le commit {{hash}} ({{date}}) : « {{subject}} ».'
      readonly dirty_one: '{{count}} modification non commitée du dossier d’origine n’est pas dans ce worktree.'
      readonly dirty_other: '{{count}} modifications non commitées du dossier d’origine ne sont pas dans ce worktree.'
      readonly dirty_many: '{{count}} modifications non commitées du dossier d’origine ne sont pas dans ce worktree.'
    }
    readonly start: {
      readonly from: 'Parti de <code>{{branch}}</code> · <code>{{hash}}</code>'
      readonly fromDetached: 'Parti du commit <code>{{hash}}</code>'
      readonly subject: '« {{subject}} »'
      readonly gitView: 'Vue Git'
      readonly gitViewTitle: 'Ouvrir l’onglet Modifications en vue Git'
    }
    readonly folderGone: 'Le dossier « {{folder}} » n’existe plus : impossible d’y créer un worktree. Choisissez un autre dossier.'
    readonly lostCommits_one: '{{count}} commit de la branche {{branch}} serait perdu : il n’est gardé par aucune autre branche. Rien n’a été supprimé.'
    readonly lostCommits_many: '{{count}} commits de la branche {{branch}} seraient perdus : ils ne sont gardés par aucune autre branche. Rien n’a été supprimé.'
    readonly lostCommits_other: '{{count}} commits de la branche {{branch}} seraient perdus : ils ne sont gardés par aucune autre branche. Rien n’a été supprimé.'
    readonly nested_one: 'Ce worktree contient celui d’un travail lancé depuis ici : nettoyez-le ou supprimez-le d’abord. Rien n’a été supprimé.'
    readonly nested_many: 'Ce worktree contient ceux de {{count}} travaux lancés depuis ici : nettoyez-les ou supprimez-les d’abord. Rien n’a été supprimé.'
    readonly nested_other: 'Ce worktree contient ceux de {{count}} travaux lancés depuis ici : nettoyez-les ou supprimez-les d’abord. Rien n’a été supprimé.'
    readonly notCommitted: 'Le dossier « {{folder}} » n’est pas encore dans un commit : le worktree partirait sans lui. Committez-le d’abord, ou travaillez sans worktree. Rien n’a été créé.'
    readonly stillHeld: 'Ce worktree sert encore à une autre conversation : il n’est pas supprimé. {{path}}'
    readonly baseOfOthers_one: 'La branche {{branch}} sert de départ à un travail encore là (lancé depuis ici) : fusionnez-le ou nettoyez-le d’abord. Rien n’a été supprimé.'
    readonly baseOfOthers_many: 'La branche {{branch}} sert de départ à {{count}} travaux encore là (lancés depuis ici) : fusionnez-les ou nettoyez-les d’abord. Rien n’a été supprimé.'
    readonly baseOfOthers_other: 'La branche {{branch}} sert de départ à {{count}} travaux encore là (lancés depuis ici) : fusionnez-les ou nettoyez-les d’abord. Rien n’a été supprimé.'
    readonly lostCommitsHere_one: '{{count}} commit de ce worktree serait perdu : il n’est gardé par aucune branche. Rien n’a été supprimé.'
    readonly lostCommitsHere_many: '{{count}} commits de ce worktree seraient perdus : ils ne sont gardés par aucune branche. Rien n’a été supprimé.'
    readonly lostCommitsHere_other: '{{count}} commits de ce worktree seraient perdus : ils ne sont gardés par aucune branche. Rien n’a été supprimé.'
    readonly dirtyUnseen_one: '{{count}} modification non commitée serait perdue, plus que ce qui était affiché (l’agent a peut-être écrit depuis). Rien n’a été supprimé : relisez, puis recommencez.'
    readonly dirtyUnseen_many: '{{count}} modifications non commitées seraient perdues, plus que ce qui était affiché (l’agent a peut-être écrit depuis). Rien n’a été supprimé : relisez, puis recommencez.'
    readonly dirtyUnseen_other: '{{count}} modifications non commitées seraient perdues, plus que ce qui était affiché (l’agent a peut-être écrit depuis). Rien n’a été supprimé : relisez, puis recommencez.'
    readonly ignoredUnseen_one: '{{count}} fichier ignoré par git serait effacé ({{files}}), plus que ce qui était affiché. Rien n’a été supprimé : relisez, puis recommencez.'
    readonly ignoredUnseen_many: '{{count}} fichiers ignorés par git seraient effacés ({{files}}), plus que ce qui était affiché. Rien n’a été supprimé : relisez, puis recommencez.'
    readonly ignoredUnseen_other: '{{count}} fichiers ignorés par git seraient effacés ({{files}}), plus que ce qui était affiché. Rien n’a été supprimé : relisez, puis recommencez.'
    readonly changedSinceSeen: 'Le worktree a changé depuis ce qui vous a été montré, ou il reste quelque chose à perdre que vous n’avez pas vu : rien n’a été supprimé. Relisez, puis recommencez.'
    readonly lossCommits_one: '{{count}} commit gardé nulle part ailleurs'
    readonly lossCommits_other: '{{count}} commits gardés nulle part ailleurs'
    readonly lossCommits_many: '{{count}} commits gardés nulle part ailleurs'
    readonly lossDirty_one: '{{count}} modification non commitée'
    readonly lossDirty_other: '{{count}} modifications non commitées'
    readonly lossDirty_many: '{{count}} modifications non commitées'
    readonly lossIgnored_one: '{{count}} élément ignoré : {{files}}'
    readonly lossIgnored_other: '{{count}} éléments ignorés : {{files}}'
    readonly lossIgnored_many: '{{count}} éléments ignorés : {{files}}'
    readonly lossAbandoned_one: '{{count}} commit abandonné, retenu seulement par le journal du worktree'
    readonly lossAbandoned_other: '{{count}} commits abandonnés, retenus seulement par le journal du worktree'
    readonly lossAbandoned_many: '{{count}} commits abandonnés, retenus seulement par le journal du worktree'
    readonly lossPrOnly_one: '{{count}} commit de la PR fusionnée, gardé seulement par la PR'
    readonly lossPrOnly_other: '{{count}} commits de la PR fusionnée, gardés seulement par la PR'
    readonly lossPrOnly_many: '{{count}} commits de la PR fusionnée, gardés seulement par la PR'
    readonly lossSubmodule_one: '{{count}} commit dans le sous-module {{path}}'
    readonly lossSubmodule_other: '{{count}} commits dans le sous-module {{path}}'
    readonly lossSubmodule_many: '{{count}} commits dans le sous-module {{path}}'
    readonly lossSubmoduleFiles_one: '{{count}} fichier modifié ou ignoré dans le sous-module {{path}}, effacé avec lui'
    readonly lossSubmoduleFiles_other: '{{count}} fichiers modifiés ou ignorés dans le sous-module {{path}}, effacés avec lui'
    readonly lossSubmoduleFiles_many: '{{count}} fichiers modifiés ou ignorés dans le sous-module {{path}}, effacés avec lui'
    readonly lossRepo_one: 'Le dépôt git {{path}} (non déclaré) et son commit, effacés avec lui'
    readonly lossRepo_other: 'Le dépôt git {{path}} (non déclaré) et ses {{count}} commits, effacés avec lui'
    readonly lossRepo_many: 'Le dépôt git {{path}} (non déclaré) et ses {{count}} commits, effacés avec lui'
    readonly lossUnseen: 'Rien n’a été supprimé : ceci serait perdu sans vous avoir été montré.'
    readonly stillWriting_one: 'Ce fichier vient d’être modifié, un programme l’écrit peut-être encore (arrêtez-le, puis relisez) : {{files}}'
    readonly stillWriting_other: 'Ces fichiers viennent d’être modifiés, un programme les écrit peut-être encore (arrêtez-le, puis relisez) : {{files}}'
    readonly stillWriting_many: 'Ces fichiers viennent d’être modifiés, un programme les écrit peut-être encore (arrêtez-le, puis relisez) : {{files}}'
    readonly leftAside: 'Le worktree « {{name}} » est verrouillé et n’a pas pu revenir à sa place : il est resté mis de côté, rien n’a été effacé. Réglages › Données le montre.'
    readonly locked: 'Worktree verrouillé (git worktree lock) : rien n’est effacé.'
  }
  readonly sessionList: {
    readonly exited: 'L’agent s’est arrêté ({{status}}).'
    readonly cannotList: '{{agent}} ne sait pas lister ses sessions.'
    readonly noSessions: 'L’agent n’a pas donné ses sessions'
    readonly cannotDelete: '{{agent}} ne sait pas supprimer ses sessions.'
    readonly deleteTimeout: 'L’agent n’a pas confirmé la suppression'
  }
  readonly apiKeys: {
    readonly empty: 'Clé vide.'
    readonly invalid: 'Clé invalide.'
    readonly noKeychainWindows: 'Le chiffrement de Windows (DPAPI) n’est pas disponible pour ce compte : la clé ne peut pas être enregistrée. Elle reste utilisable par la variable d’environnement de l’agent.'
    readonly noKeychain: 'Le trousseau macOS n’est pas disponible : la clé ne peut pas être enregistrée.'
    readonly keychainTimeout: 'Le trousseau macOS n’a pas répondu en {{seconds}} s : la clé n’est pas enregistrée. Autorisez Bobine dans la fenêtre du trousseau, puis réessayez.'
  }
  readonly process: {
    readonly commandMissing: 'Commande introuvable : {{command}}. Est-elle installée et dans le PATH ?'
    readonly notExecutable: 'Commande non exécutable : {{command}}'
    readonly timeout: '{{what}} en {{duration}}.'
  }
  readonly subagentWork: {
    readonly timeout: 'L’agent n’a pas rouvert la session à temps.'
    readonly notReopened: 'L’agent n’a pas rouvert la session.'
    readonly empty: 'L’agent n’a rien rejoué de cette session.'
  }
  readonly git: {
    readonly missingWindows: 'git est introuvable sur ce PC. Installez Git for Windows (git-scm.com/install/windows), puis relancez Bobine. Déjà installé ? Réglages › Diagnostic › Relire le PATH.'
    readonly missing: 'git est introuvable sur ce Mac. Installez les outils de développement d’Apple : dans le Terminal, tapez `xcode-select --install`. Déjà installé ? Réglages › Diagnostic › Relire le PATH.'
    readonly folderMissing: 'Le dossier n’existe plus : {{folder}}. A-t-il été déplacé ou supprimé ?'
    readonly failed: 'git a échoué'
    readonly statusFailed: 'git status a échoué'
  }
  readonly mcpOAuth: {
    readonly error: {
      readonly notOffered: '{{agent}} ne sait pas connecter lui-même un serveur MCP distant.'
      readonly namesTaken: 'Les noms « {{first}} » à « {{last}} » sont déjà pris : renommez un serveur.'
      readonly unavailable: 'La connexion des serveurs MCP n’est pas disponible.'
      readonly noTest: '« {{name}} » se connecte par {{agent}} : pas de test par Bobine, son état vient de {{agent}}.'
    }
  }
  readonly mcpFiles: {
    readonly invalidJson: '{{file}} : JSON invalide{{where}} — corrigez-le à la main, l’app n’y touche pas.'
    readonly exists: 'Un serveur « {{name}} » existe déjà.'
  }
  readonly queue: { readonly tooMany: 'Au plus {{max}} messages en attente' }
  readonly diffNotes: {
    readonly count_one: '{{count}} remarque'
    readonly count_other: '{{count}} remarques'
    readonly count_many: '{{count}} remarques'
    readonly send: 'Envoyer à l’agent'
    readonly clear: 'Effacer les remarques'
    readonly comment: 'Commenter la ligne {{line}}'
    readonly line: 'Ligne {{line}}'
    readonly lines: 'Lignes {{from}} à {{to}}'
    readonly placeholder: 'Votre remarque… (⌘↩ pour ajouter)'
    readonly add: 'Ajouter'
    readonly update: 'Enregistrer'
    readonly cancel: 'Annuler'
    readonly edit: 'Modifier la remarque'
    readonly delete: 'Supprimer la remarque'
    readonly sendFix: 'Demander de corriger'
  }
  readonly find: {
    readonly placeholder: 'Rechercher dans la conversation'
    readonly count: '{{current}} / {{total}}'
    readonly none: 'Aucun résultat'
    readonly previous: 'Précédent (⇧⌘G)'
    readonly next: 'Suivant (⌘G)'
    readonly close: 'Fermer (Échap)'
  }
  readonly quota: {
    readonly label: 'Quota de {{agent}}'
    readonly short: '{{percent}} % du quota'
    readonly usedShort: '{{used}} ce mois-ci'
    readonly withStatus: '{{status}} · {{quota}}'
    readonly title: 'Quota · {{agent}}'
    readonly month: 'Quota du mois'
    readonly value: '{{used}} / {{limit}}'
    readonly amount: '{{amount}} {{currency}}'
    readonly limit: 'Plafond'
    readonly unlimited: 'Illimité'
    readonly left: 'Reste'
    readonly over: 'Dépassé de'
    readonly source: 'Selon le serveur de {{agent}}, toutes machines confondues · lu à {{time}}'
    readonly sourceEarlier: 'Selon le serveur de {{agent}}, toutes machines confondues · lu le {{date}} à {{time}}'
    readonly refresh: 'Actualiser'
    readonly reading: 'Lecture…'
  }
  readonly children: {
    readonly recommendation: {
      readonly ready: 'Recommandé'
      readonly notReady: 'Pas encore recommandé'
      readonly stale: 'À revoir'
      readonly staleHint: 'Le travail a refait un tour depuis cette recommandation.'
      readonly itemReady: 'L’agent recommande de fusionner « {{title}} »'
      readonly itemNotReady: 'L’agent ne recommande pas encore de fusionner « {{title}} »'
    }
    readonly preparing: 'Création du worktree…'
    readonly openState: 'Ouvrir « {{title}} » : {{state}}'
    readonly instructionFor: 'Consigne pour « {{title}} »'
    readonly dialog: {
      readonly title: 'Lancer en parallèle'
      readonly description: 'Un travail se fait de son côté, dans son propre worktree, sur une nouvelle branche. À la fin de chacun de ses tours, sa réponse revient à « {{title}} ».'
      readonly prompt: 'Consigne'
      readonly placeholder: 'Ce que ce travail doit faire…'
      readonly agent: 'Agent'
      readonly model: 'Modèle'
      readonly modelOther: 'Le dernier modèle choisi avec cet agent.'
      readonly modelAgent: 'L’agent choisit son modèle.'
      readonly launch: 'Lancer'
      readonly launching: 'Lancement…'
    }
    readonly notRepo: 'Le dossier de cette conversation n’est pas dans un dépôt git : un travail délégué se fait dans un worktree.'
    readonly started: 'Travail lancé : « {{title}} »'
    readonly card: {
      readonly title: 'Travaux'
      readonly running_one: '{{count}} en cours'
      readonly running_many: '{{count}} en cours'
      readonly running_other: '{{count}} en cours'
      readonly waiting_one: '{{count}} attend un accord'
      readonly waiting_many: '{{count}} attendent un accord'
      readonly waiting_other: '{{count}} attendent un accord'
      readonly done_one: '{{count}} a répondu'
      readonly done_many: '{{count}} ont répondu'
      readonly done_other: '{{count}} ont répondu'
      readonly stopped_one: '{{count}} arrêté'
      readonly stopped_many: '{{count}} arrêtés'
      readonly stopped_other: '{{count}} arrêtés'
      readonly error_one: '{{count}} en erreur'
      readonly error_many: '{{count}} en erreur'
      readonly error_other: '{{count}} en erreur'
    }
    readonly cost: {
      readonly tokens: '{{tokens}} jetons'
      readonly title: 'Consommation de ce travail'
      readonly total: 'Coût total des travaux de cette carte'
    }
    readonly state: {
      readonly running: 'En cours'
      readonly waiting: 'Attend un accord'
      readonly unread: 'A répondu, à lire'
      readonly stopped: 'Arrêté'
      readonly error: 'En erreur'
      readonly done: 'A répondu'
    }
    readonly open: 'Ouvrir'
    readonly files_one: '{{count}} fichier'
    readonly files_many: '{{count}} fichiers'
    readonly files_other: '{{count}} fichiers'
    readonly report: {
      readonly done: '« {{title}} » a répondu'
      readonly stopped: '« {{title}} » a été arrêté'
      readonly error: '« {{title}} » est en erreur'
      readonly noFiles: 'rien modifié'
      readonly expand: 'Afficher le détail'
      readonly collapse: 'Masquer le détail'
      readonly pending: 'Sera transmise à l’agent avec votre prochain message.'
      readonly gone: 'Conversation supprimée'
      readonly pendingWake: 'Sera transmise à l’agent quand ses travaux auront tous répondu.'
      readonly turns_one: '{{count}} échange'
      readonly turns_many: '{{count}} échanges'
      readonly turns_other: '{{count}} échanges'
      readonly usage: 'Consommation du travail à cette réponse'
    }
    readonly error: {
      readonly emptyPrompt: 'Écrivez une consigne pour ce travail.'
      readonly draft: 'Écrivez d’abord dans cette conversation : un travail se rattache à une conversation de l’historique.'
      readonly modelNotAllowed: 'Cet agent ne permet pas de choisir le modèle d’un travail : il prend le sien.'
      readonly oneLevel: 'Un travail ne lance pas d’autre travail : il n’y a qu’un niveau.'
      readonly archived: 'Désarchivez d’abord cette conversation.'
      readonly needsAction: 'Son agent attend une action de votre part (connexion, dossier à approuver) : ouvrez sa conversation.'
      readonly agentFailed: 'Son agent n’a pas démarré : {{detail}}'
      readonly noStartChild: 'Pas de travail délégué possible ici : il faut un dossier dans un dépôt git, une conversation qui n’est pas elle-même un travail, et la famille d’outils « Travaux délégués » active (Réglages › Serveurs MCP).'
      readonly uncommitted_one: 'Ce dossier a {{count}} modification non commitée : choisissez « Committer d’abord » ou « Partir sans elles » dans « Changer… ».'
      readonly uncommitted_many: 'Ce dossier a {{count}} modifications non commitées : choisissez « Committer d’abord » ou « Partir sans elles » dans « Changer… ».'
      readonly uncommitted_other: 'Ce dossier a {{count}} modifications non commitées : choisissez « Committer d’abord » ou « Partir sans elles » dans « Changer… ».'
    }
    readonly notice: {
      readonly promptFailed: 'La consigne n’a pas pu partir ({{error}}). La voici, à renvoyer : {{prompt}}'
      readonly messageFailed: 'Le message d’une autre conversation n’a pas pu partir ({{error}}).'
      readonly motherDeleted: 'Conversation d’origine « {{title}} » supprimée : cette conversation continue seule, ses réponses restent ici.'
    }
    readonly startedByAgent: 'L’agent a lancé le travail « {{title}} »'
    readonly limit_one: '{{count}} travail est déjà en cours : c’est le plafond réglé dans Réglages › Conversations.'
    readonly limit_many: '{{count}} travaux sont déjà en cours : c’est le plafond réglé dans Réglages › Conversations.'
    readonly limit_other: '{{count}} travaux sont déjà en cours : c’est le plafond réglé dans Réglages › Conversations.'
    readonly proposals: {
      readonly here_one: '{{count}} fait ici'
      readonly here_many: '{{count}} faits ici'
      readonly here_other: '{{count}} faits ici'
      readonly start: 'Lancer'
      readonly here: 'Faire ici'
      readonly refuse: 'Refuser'
      readonly options: 'Agent et modèle'
      readonly loadingChoice: 'Lecture de la suggestion de l’agent…'
      readonly proposed: 'Suggéré par l’agent, à confirmer : {{choice}}'
    }
    readonly from: {
      readonly parent: 'De la conversation d’origine « {{title}} »'
      readonly child: 'Du travail « {{title}} »'
      readonly wake: 'Tous les travaux ont répondu : l’agent reprend avec leurs réponses.'
      readonly merge: 'Consigne de la fusion lancée depuis « {{title}} »'
      readonly roundtable: 'Tour de table · {{title}}'
      readonly mergeShow: 'Voir la consigne envoyée à l’agent (en anglais)'
    }
    readonly leftBehind: {
      readonly tag_one: 'Sans {{count}} modification non commitée'
      readonly tag_many: 'Sans {{count}} modifications non commitées'
      readonly tag_other: 'Sans {{count}} modifications non commitées'
      readonly line_one: 'Parti du commit <code>{{commit}}</code> sans la modification non commitée de ce dossier : son travail ne l’a pas vue.'
      readonly line_many: 'Parti du commit <code>{{commit}}</code> sans les {{count}} modifications non commitées de ce dossier : son travail ne les a pas vues.'
      readonly line_other: 'Parti du commit <code>{{commit}}</code> sans les {{count}} modifications non commitées de ce dossier : son travail ne les a pas vues.'
      readonly tagHint_one: 'Parti du commit {{commit}} : la modification non commitée de ce dossier n’était pas dans son worktree.'
      readonly tagHint_many: 'Parti du commit {{commit}} : les {{count}} modifications non commitées de ce dossier n’étaient pas dans son worktree.'
      readonly tagHint_other: 'Parti du commit {{commit}} : les {{count}} modifications non commitées de ce dossier n’étaient pas dans son worktree.'
    }
  }
  readonly providers: {
    readonly check: {
      readonly id: 'Identifiant du fournisseur : lettres minuscules, chiffres, « - » ou « _ » (ex. llmaas).'
      readonly url: 'Adresse de base invalide : elle commence par http:// ou https:// (ex. https://llm.interne/v1).'
      readonly model: 'Identifiant de modèle invalide : « {{id}} ».'
      readonly noModel: 'Au moins un modèle, un par ligne : identifiant = libellé.'
    }
    readonly exists: 'Un fournisseur « {{id}} » existe déjà.'
    readonly unknown: 'Fournisseur introuvable : {{id}}.'
    readonly noAgent: 'Pas de fournisseurs de modèles modifiables pour l’agent « {{agent}} ».'
    readonly fix: {
      readonly refused: 'Rien n’écoute à cette adresse : vérifiez l’adresse et le port, ou si le service a besoin du proxy (Réseau d’entreprise ci-dessous).'
      readonly dns: 'Le nom d’hôte n’existe pas d’ici : vérifiez l’adresse, le VPN, ou renseignez le proxy de l’entreprise (Réseau d’entreprise ci-dessous).'
      readonly timeout: 'Pas de réponse : service arrêté, pare-feu, ou proxy manquant (Réseau d’entreprise ci-dessous).'
      readonly proxy: 'Le proxy n’a pas laissé passer : vérifiez son adresse, ses identifiants (http://utilisateur:mot@proxy:port), ou ajoutez l’hôte à « Sans proxy ».'
      readonly certificate: 'Le certificat du service n’est pas reconnu : renseignez le fichier des certificats de l’entreprise (PEM) dans Réseau d’entreprise ci-dessous.'
      readonly unauthorized: 'Le service refuse la clé : définissez-la ou remplacez-la pour ce fournisseur.'
      readonly 'not-found': 'L’adresse de base doit être celle de l’API, /v1 compris, sans /chat/completions.'
      readonly http: 'Le service ne répond pas comme un point d’accès compatible OpenAI : vérifiez l’adresse de base.'
      readonly other: 'Vérifiez l’adresse, le proxy et les certificats (Réseau d’entreprise ci-dessous).'
    }
  }
  readonly providerProbe: {
    readonly badUrl: 'Adresse invalide : {{url}}'
    readonly badProxy: 'Adresse du proxy invalide : {{proxy}}'
    readonly caCertsUnreadable: 'Fichier de certificats illisible : {{file}} ({{detail}})'
    readonly proxyAuth: 'Le proxy {{proxy}} demande des identifiants (407).'
    readonly proxyRefused: 'Le proxy {{proxy}} refuse la connexion ({{status}}).'
    readonly proxyUnreachable: 'Proxy {{proxy}} injoignable : {{detail}}'
    readonly unauthorized: 'Clé refusée (HTTP {{status}}).'
    readonly notFound: '{{url}} introuvable (404) : l’adresse de base finit-elle par /v1 ?'
    readonly http: 'Réponse inattendue : HTTP {{status}}.'
    readonly notJson: 'Réponse qui n’est pas du JSON : est-ce bien un point d’accès compatible OpenAI ?'
    readonly notModels: 'Réponse sans liste de modèles (data[]) : est-ce bien un point d’accès compatible OpenAI ?'
    readonly timeout: 'Pas de réponse en 10 s.'
    readonly refused: 'Connexion refusée : {{detail}}'
    readonly dns: 'Nom d’hôte inconnu : {{detail}}'
    readonly certificate: 'Certificat non reconnu : {{detail}}'
    readonly proxy: 'Proxy : {{detail}}'
    readonly other: '{{detail}}'
  }
  readonly worktreeCycle: {
    readonly error: {
      readonly emptyMessage: 'Le message de commit est vide.'
      readonly noFile: 'Aucun fichier coché.'
      readonly notLast: 'Ce commit n’est plus le dernier : rien n’a été défait.'
      readonly alreadyMerged: 'Ce commit est déjà dans la branche de base : rien n’a été défait.'
      readonly mainDirty: 'La branche de base n’a pas pu avancer dans le dépôt principal : {{detail}}'
      readonly baseElsewhere: 'La branche de base est extraite dans un autre worktree ({{path}}) : fusionnez-la de là.'
      readonly emptyTitle: 'Le titre de la PR est vide.'
      readonly noWorktree: 'Cette conversation n’est pas dans un worktree.'
      readonly pushed: 'Ce commit est déjà poussé : il ne peut plus être défait ici.'
      readonly emptyTitle_mr: 'Le titre de la MR est vide.'
      readonly turnRunning: '« {{title}} » répond encore : rien n’a été commité ni fusionné. Réessayez à la fin de son tour.'
      readonly mainChanged_one: 'Le dossier principal a changé depuis votre choix : {{count}} autre fichier modifié ({{files}}). Rien n’a été commité : relisez la liste, puis recommencez.'
      readonly mainChanged_other: 'Le dossier principal a changé depuis votre choix : {{count}} autres fichiers modifiés ({{files}}). Rien n’a été commité : relisez la liste, puis recommencez.'
      readonly mainChanged_many: 'Le dossier principal a changé depuis votre choix : {{count}} autres fichiers modifiés ({{files}}). Rien n’a été commité : relisez la liste, puis recommencez.'
      readonly notInConflict: '« {{file}} » n’est pas (ou plus) en conflit : rien n’a été changé.'
      readonly sideChanged: '« {{file}} » a changé sur le disque depuis l’affichage du conflit : rien n’a été écrasé. Relisez-le, puis choisissez à nouveau.'
      readonly baseMissing: 'La branche de base « {{base}} » est introuvable (renommée ou supprimée) : rien n’a été fusionné. Les commits de la branche sont toujours là.'
      readonly baseMoved: 'La branche « {{base}} » a reçu d’autres commits pendant la fusion : rien n’a été écrasé. Relancez la fusion.'
      readonly detachedStart: 'Ce worktree est parti du commit {{hash}}, sur une HEAD détachée : il n’y a pas de branche où fusionner. Rien n’a été fusionné ni poussé ; les commits de la branche sont toujours là.'
      readonly headDetached: 'La tête de ce worktree n’est plus sur une branche : rien n’a été fusionné ni poussé. Demandez à l’agent de ramener ces commits sur {{branch}} (et d’y revenir).'
      readonly prMoved: 'L’agent travaille sur la branche {{branch}}, pas sur {{from}} que Bobine a créée : Bobine n’ouvre de PR que depuis la sienne. Fusionnez ici, ou demandez à l’agent de revenir sur {{from}}.'
      readonly abortResolution: 'La résolution de cette fusion a commencé : « Abandonner » la perdrait. Confirmez pour abandonner quand même.'
      readonly ignoredInTheWay: 'La fusion écraserait des fichiers ignorés par git du dossier principal ({{files}}) : rien n’a été fusionné. Déplacez-les ou renommez-les, puis recommencez.'
      readonly ignoredInWorktree: 'La fusion écraserait des fichiers ignorés par git de ce worktree ({{files}}) : rien n’a été fusionné. Demandez à l’agent de les déplacer ou de les renommer, puis recommencez.'
      readonly rootCommit: 'C’est le tout premier commit du dépôt : il ne peut pas être défait ici.'
      readonly mergeCommit: 'C’est un commit de fusion : le défaire perdrait la branche fusionnée. Rien n’a été défait.'
    }
    readonly pr: {
      readonly merging: 'Une fusion est arrêtée sur des conflits : terminez-la ou abandonnez-la avant d’ouvrir une PR.'
      readonly elsewhere: 'Votre configuration de git ({{key}}) enverrait cette poussée à une autre adresse que celle du dépôt distant : Bobine n’a rien poussé. Toute commande `git push` la suivrait aussi : vérifiez ce réglage avant de pousser.'
      readonly redirected: 'Votre configuration de git ({{key}}) lancerait un programme du dépôt pendant la poussée : Bobine n’a rien poussé. Si vous lui faites confiance, poussez au terminal : {{command}}'
      readonly noGh: '« gh » (GitHub CLI) est introuvable : installez-le (brew install gh) pour ouvrir une PR depuis l’app.'
      readonly notLogged: '« gh » n’est pas connecté à GitHub : lancez « gh auth login » dans un terminal.'
      readonly noRemote: 'Le dépôt n’a pas de dépôt distant : rien où pousser la branche.'
      readonly nothing: 'Rien à pousser : aucun commit sur la branche.'
      readonly failed: 'gh pr create a échoué'
      readonly open: 'Ouvrir une PR'
      readonly title: 'Titre'
      readonly body: 'Description'
      readonly confirm: 'Pousser et ouvrir la PR'
      readonly working: 'Poussée de la branche et création de la PR…'
      readonly created: 'PR ouverte : <anchor>{{name}}</anchor>'
      readonly existed: 'Une PR existe déjà : <anchor>{{name}}</anchor>'
      readonly pushToPr: 'Pousser vers la PR'
      readonly noTool: 'L’outil de la forge est introuvable : installez-le pour ouvrir une demande de fusion depuis l’app.'
      readonly noTool_mr: '« glab » (GitLab CLI) est introuvable : installez-le (brew install glab) pour ouvrir une MR depuis l’app.'
      readonly notLogged_mr: '« glab » n’est pas connecté à {{host}} : lancez « glab auth login --hostname {{host}} » dans un terminal.'
      readonly unreachable: '{{host}} ne répond pas : vérifiez le réseau ou le VPN, puis Actualiser.'
      readonly unreachable_mr: '{{host}} ne répond pas : vérifiez le réseau ou le VPN de l’entreprise, puis Actualiser.'
      readonly certificate: 'Le certificat de {{host}} est refusé : installez le certificat de l’entreprise dans le trousseau, puis Actualiser.'
      readonly certificate_mr: '« glab » refuse le certificat de {{host}} : installez le certificat de l’entreprise dans le trousseau (ou « glab config set ca_cert <fichier> --host {{host}} »), puis Actualiser.'
      readonly unknownForge: 'Pas de PR depuis l’app : {{host}} n’est ni GitHub ni GitLab. Si c’est un GitLab : <code>glab auth login --hostname {{host}}</code>, puis Actualiser.'
      readonly failed_mr: 'glab mr create a échoué'
      readonly open_mr: 'Ouvrir une MR'
      readonly confirm_mr: 'Pousser et ouvrir la MR'
      readonly working_mr: 'Poussée de la branche et création de la MR…'
      readonly created_mr: 'MR ouverte : <anchor>{{name}}</anchor>'
      readonly existed_mr: 'Une MR existe déjà : <anchor>{{name}}</anchor>'
      readonly pushToPr_mr: 'Pousser vers la MR'
      readonly checking: 'Vérification de la forge du dépôt distant…'
      readonly unknownForge_nohost: 'Pas de PR depuis l’app : ce dépôt distant n’est ni GitHub ni GitLab. Si c’est un GitLab, connectez « glab » à son hôte, puis Actualiser.'
      readonly notFound: '« glab » ne trouve pas GitLab sur {{host}}. S’il est installé sous un sous-chemin (https://hôte/gitlab/…), déclarez-le : glab config set subfolder <chemin> --host {{host}}, puis Actualiser.'
      readonly notFound_mr: '« glab » ne trouve pas GitLab sur {{host}}. S’il est installé sous un sous-chemin (https://hôte/gitlab/…), déclarez-le : glab config set subfolder <chemin> --host {{host}}, puis Actualiser.'
      readonly detachedStart: 'Parti d’une HEAD détachée : pas de branche de base pour une PR.'
      readonly headDetached: 'Tête du worktree hors de toute branche : demandez à l’agent de ramener ces commits sur {{branch}} (et d’y revenir) avant d’ouvrir une PR.'
      readonly moved: 'L’agent travaille sur une autre branche que celle de Bobine : la PR ne part que de la branche de Bobine.'
      readonly renamed: 'La branche de Bobine n’existe plus (renommée par l’agent) : pas de PR depuis l’app.'
    }
    readonly start: {
      readonly from: 'Départ : {{branch}} à {{hash}} · {{date}}'
      readonly fromDetached: 'Départ : commit {{hash}} · {{date}}'
      readonly subject: '« {{subject}} »'
      readonly dirty_one: '{{count}} modification non commitée du dossier d’origine n’est pas ici.'
      readonly dirty_other: '{{count}} modifications non commitées du dossier d’origine ne sont pas ici.'
      readonly dirty_many: '{{count}} modifications non commitées du dossier d’origine ne sont pas ici.'
      readonly detachedHead: 'HEAD détachée (depuis <code>{{branch}}</code>)'
      readonly noBranch: 'Sans branche : pas de fusion ni de PR depuis l’app.'
    }
    readonly state: {
      readonly ahead_one: '{{count}} commit sur la branche'
      readonly ahead_other: '{{count}} commits sur la branche'
      readonly ahead_many: '{{count}} commits sur la branche'
      readonly behind_one: '{{count}} commit en retard sur {{base}}'
      readonly behind_other: '{{count}} commits en retard sur {{base}}'
      readonly behind_many: '{{count}} commits en retard sur {{base}}'
      readonly dirty_one: '{{count}} fichier à committer'
      readonly dirty_other: '{{count}} fichiers à committer'
      readonly dirty_many: '{{count}} fichiers à committer'
      readonly merged: 'Fusionné dans {{base}}.'
      readonly merging_one: 'Fusion arrêtée : {{count}} fichier en conflit.'
      readonly merging_other: 'Fusion arrêtée : {{count}} fichiers en conflit.'
      readonly merging_many: 'Fusion arrêtée : {{count}} fichiers en conflit.'
      readonly baseMissing: 'Branche de base « {{base}} » introuvable (renommée ou supprimée)'
      readonly headDetachedCommits_one: '{{count}} commit hors de toute branche'
      readonly headDetachedCommits_other: '{{count}} commits hors de toute branche'
      readonly headDetachedCommits_many: '{{count}} commits hors de toute branche'
    }
    readonly commit: {
      readonly action: 'Committer'
      readonly actionCount: 'Committer ({{count}})'
      readonly message: 'Message du commit'
      readonly confirm: 'Committer'
      readonly cancel: 'Annuler'
      readonly select: 'Committer {{path}}'
      readonly done: 'Commit {{hash}} fait.'
      readonly undo: 'Défaire'
      readonly undone: 'Commit défait : ses modifications sont de nouveau à committer.'
      readonly draft: {
        readonly drafting: 'Rédaction par {{agent}}…'
        readonly seconds: '{{count}} s'
        readonly stop: 'Arrêter'
        readonly received_one: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichier et la mémoire du projet'
        readonly received_many: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichiers et la mémoire du projet'
        readonly received_other: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichiers et la mémoire du projet'
        readonly receivedNoMemory_one: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichier'
        readonly receivedNoMemory_many: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichiers'
        readonly receivedNoMemory_other: 'Rédigé par {{agent}} en {{seconds}} s, d’après {{count}} fichiers'
        readonly again: 'Rédiger à nouveau'
        readonly retry: 'Réessayer'
        readonly changed: 'Les fichiers cochés ont changé depuis la rédaction.'
        readonly theAgent: 'L’agent'
        readonly reason: {
          readonly timeout: '{{agent}} n’a pas répondu en {{seconds}} s : message déduit des fichiers.'
          readonly stopped: 'Rédaction arrêtée : message déduit des fichiers.'
          readonly refused: '{{agent}} a refusé de rédiger le message : message déduit des fichiers.'
          readonly failed: '{{agent}} n’a pas pu rédiger le message : message déduit des fichiers.'
          readonly failedDetail: '{{agent}} n’a pas pu rédiger le message ({{detail}}) : message déduit des fichiers.'
          readonly needsAction: '{{agent}} demande une action (connexion, licence ou confiance) : ouvrez la conversation, puis réessayez. Message déduit des fichiers.'
          readonly empty: '{{agent}} n’a rien répondu : message déduit des fichiers.'
          readonly tooLong: 'La réponse de {{agent}} n’est pas un message de commit : message déduit des fichiers.'
        }
        readonly keptYours: '{{agent}} a proposé un message ; le vôtre est gardé.'
        readonly useAgent: 'Utiliser sa proposition'
        readonly changedFollows: 'Les fichiers cochés ont changé : le message est celui de Bobine pour cette sélection.'
      }
    }
    readonly merge: {
      readonly stopped: 'Une fusion est arrêtée sur des conflits : terminez-la (« Réessayer ») ou abandonnez-la, ci-dessous.'
      readonly action: 'Fusionner dans {{base}}'
      readonly working: 'Fusion en cours…'
      readonly dirty_one: 'Committez d’abord : {{count}} modification non commitée.'
      readonly dirty_other: 'Committez d’abord : {{count}} modifications non commitées.'
      readonly dirty_many: 'Committez d’abord : {{count}} modifications non commitées.'
      readonly nothing: 'Rien à fusionner : {{base}} a déjà tout.'
      readonly fastForward: 'Fusionné dans {{base}} (fast-forward).'
      readonly merge: 'Fusionné dans {{base}} (commit de fusion).'
      readonly conflicts_one: 'Conflit dans {{count}} fichier :'
      readonly conflicts_other: 'Conflits dans {{count}} fichiers :'
      readonly conflicts_many: 'Conflits dans {{count}} fichiers :'
      readonly resolve: 'Laisser l’agent résoudre'
      readonly resolving: 'L’agent résout les conflits…'
      readonly retry: 'Réessayer'
      readonly abort: 'Abandonner'
      readonly aborted: 'Fusion abandonnée : la branche est comme avant.'
      readonly resolved: 'Conflit dans {{files}} résolu et commité dans la branche ; rien n’est entré dans {{base}}. Relisez la résolution (onglet Conversation, « Faire relire… ») avant de fusionner.'
      readonly turn: 'Son agent travaille encore : la fusion attend la fin de son tour.'
      readonly baseMissing: 'La branche de base « {{base}} » est introuvable (renommée ou supprimée) : impossible d’y fusionner.'
      readonly undecided: 'Pas de marqueurs à retirer (fichier binaire, ou supprimé d’un côté) : choisissez la version à garder.'
      readonly keepBranch: 'Garder celle de la branche'
      readonly keepBase: 'Garder celle de {{base}}'
      readonly keepBranchFile: 'Garder la version de la branche pour {{file}}'
      readonly keepBaseFile: 'Garder la version de {{base}} pour {{file}}'
      readonly detachedStart: 'Parti d’une HEAD détachée : pas de branche où fusionner.'
      readonly headDetached: 'Tête du worktree hors de toute branche : demandez à l’agent de ramener ces commits sur {{branch}} (et d’y revenir) avant de fusionner.'
      readonly actionDetached: 'Fusionner'
      readonly abortAsk: 'Abandonner la fusion ?'
      readonly abortConfirm: 'Abandonner la fusion'
      readonly abortKeep: 'Continuer la résolution'
      readonly turnOther: 'L’agent de « {{title}} » travaille dans ce worktree : la fusion attend la fin de son tour.'
      readonly abortLoss: 'Les fichiers en conflit reviennent à leur état d’avant la fusion : ce qui a été résolu (à la main ou par l’agent) est perdu.'
    }
    readonly cleanup: {
      readonly action: 'Nettoyer'
      readonly ask: 'Archiver la conversation, puis supprimer le worktree et la branche <code>{{branch}}</code> ? Si vous la ressortez des archives, elle reprend dans le dossier principal.'
      readonly confirm: 'Nettoyer'
      readonly loss_one: '{{count}} fichier non commité serait perdu : committez-le d’abord pour le garder.'
      readonly loss_other: '{{count}} fichiers non commités seraient perdus : committez-les d’abord pour les garder.'
      readonly loss_many: '{{count}} fichiers non commités seraient perdus : committez-les d’abord pour les garder.'
      readonly keep: 'Garder'
      readonly askRemote: 'Archiver la conversation, puis supprimer le worktree et la branche <code>{{branch}}</code> ici ? La branche reste sur GitHub (GitHub peut la supprimer lui-même, selon le réglage du dépôt). Si vous la ressortez des archives, elle reprend dans le dossier principal.'
      readonly done: 'Worktree nettoyé.'
      readonly lost_one: '{{count}} commit de la branche n’est gardé par aucune autre branche : il serait perdu. Fusionnez ou poussez-le d’abord pour le garder.'
      readonly lost_many: '{{count}} commits de la branche ne sont gardés par aucune autre branche : ils seraient perdus. Fusionnez ou poussez-les d’abord pour les garder.'
      readonly lost_other: '{{count}} commits de la branche ne sont gardés par aucune autre branche : ils seraient perdus. Fusionnez ou poussez-les d’abord pour les garder.'
      readonly shared: 'Archive cette conversation ; le worktree reste à « {{title}} ».'
      readonly askShared: '<b>Archiver la conversation ?</b> Le worktree et la branche <code>{{branch}}</code> restent à « {{title}} », qui y travaille aussi.'
      readonly ignored_one: '{{count}} élément ignoré par git serait effacé : {{files}}'
      readonly ignored_many: '{{count}} éléments ignorés par git seraient effacés : {{files}}'
      readonly ignored_other: '{{count}} éléments ignorés par git seraient effacés : {{files}}'
      readonly lostDetached_one: '{{count}} commit n’est gardé par aucune autre branche : il serait perdu. Demandez à l’agent de le fusionner dans la branche voulue, ou poussez-le d’abord.'
      readonly lostDetached_other: '{{count}} commits ne sont gardés par aucune autre branche : ils seraient perdus. Demandez à l’agent de les fusionner dans la branche voulue, ou poussez-les d’abord.'
      readonly lostDetached_many: '{{count}} commits ne sont gardés par aucune autre branche : ils seraient perdus. Demandez à l’agent de les fusionner dans la branche voulue, ou poussez-les d’abord.'
      readonly archive: 'Archiver'
      readonly sharedDone: '« {{title}} » est archivée ; son worktree, partagé, reste ici.'
      readonly keepShared: 'Annuler'
      readonly dependents: 'La branche sert de départ à {{titles}} : fusionnez-la ou nettoyez-la d’abord.'
      readonly regenerable: 'Effacés aussi, régénérables : {{names}}.'
      readonly changed: 'Ce qui serait effacé a changé depuis l’ouverture de cette question : relisez avant de confirmer.'
      readonly reread: 'Relire'
      readonly quoted: '« {{title}} »'
      readonly already: 'Le nettoyage de ce worktree est déjà en cours.'
    }
    readonly mainDirty: {
      readonly title_one: 'Fusion refusée : le dossier principal a une modification non commitée.'
      readonly title_other: 'Fusion refusée : le dossier principal a {{count}} modifications non commitées.'
      readonly title_many: 'Fusion refusée : le dossier principal a {{count}} modifications non commitées.'
      readonly why_one: 'La fusion dans {{base}} pourrait l’écraser. Committez-la d’abord, ou mettez-la de côté : elle reviendra après la fusion.'
      readonly why_other: 'La fusion dans {{base}} pourrait les écraser. Committez-les d’abord, ou mettez-les de côté : elles reviendront après la fusion.'
      readonly why_many: 'La fusion dans {{base}} pourrait les écraser. Committez-les d’abord, ou mettez-les de côté : elles reviendront après la fusion.'
      readonly more_one: '… et {{count}} autre'
      readonly more_other: '… et {{count}} autres'
      readonly more_many: '… et {{count}} autres'
      readonly files: 'Fichiers non commités du dossier principal'
      readonly untouched_one: 'Reste en place, hors de la fusion : {{files}}.'
      readonly untouched_other: 'Restent en place, hors de la fusion : {{files}}.'
      readonly untouched_many: 'Restent en place, hors de la fusion : {{files}}.'
      readonly others_one: '{{count}} autre'
      readonly others_other: '{{count}} autres'
      readonly others_many: '{{count}} autres'
      readonly commit: 'Committer d’abord'
      readonly commitConfirm: 'Committer puis fusionner'
      readonly stash: 'Mettre de côté'
      readonly stashHint: 'git stash le temps de la fusion, puis remis'
      readonly stashRestored_one: 'Votre modification mise de côté est revenue.'
      readonly stashRestored_other: 'Vos {{count}} modifications mises de côté sont revenues.'
      readonly stashRestored_many: 'Vos {{count}} modifications mises de côté sont revenues.'
      readonly stashFailed: 'Mise de côté pas revenue ({{files}}) : intacte dans git stash. Pour la reprendre : {{command}}'
      readonly stashDirty: 'Mise de côté pas revenue ({{files}}), dossier à vérifier avant de committer : intacte dans git stash. Pour la reprendre : {{command}}'
      readonly stashKept: 'Mise de côté pas revenue : intacte dans git stash. Pour la reprendre : {{command}}'
      readonly left_one: '{{count}} fichier décoché reste non commité : mis de côté le temps de la fusion, puis remis.'
      readonly left_many: '{{count}} fichiers décochés restent non commités : mis de côté le temps de la fusion, puis remis.'
      readonly left_other: '{{count}} fichiers décochés restent non commités : mis de côté le temps de la fusion, puis remis.'
      readonly stillBlocking_one: 'Mise de côté remise : {{files}} refuse encore la fusion (dépôt imbriqué, ou fichier écrit entre-temps). Rien n’a été fusionné.'
      readonly stillBlocking_other: 'Mise de côté remise : {{files}} refusent encore la fusion (dépôt imbriqué, ou fichiers écrits entre-temps). Rien n’a été fusionné.'
      readonly stillBlocking_many: 'Mise de côté remise : {{files}} refusent encore la fusion (dépôt imbriqué, ou fichiers écrits entre-temps). Rien n’a été fusionné.'
    }
    readonly mr: {
      readonly error: {
        readonly 'not-logged': '{{host}} refuse la connexion de « glab » : relancez « glab auth login --hostname {{host}} » dans un terminal (jeton expiré ou révoqué ?).'
        readonly unreachable: '{{host}} ne répond pas : vérifiez le réseau ou le VPN de l’entreprise, puis réessayez.'
        readonly certificate: 'Le certificat de {{host}} est refusé : installez le certificat de l’entreprise dans le trousseau, puis réessayez.'
        readonly denied: 'Vous n’avez pas le droit de pousser sur ce projet de {{host}} : demandez le rôle Developer, ou poussez sur votre fork.'
        readonly protected: '{{branch}} n’a pas pu être poussée : cette branche est protégée sur {{host}}. Demandez l’accès, ou changez les règles de protection, puis réessayez.'
        readonly 'ssh-key': '{{host}} refuse la clé SSH : vérifiez-la (« ssh -T git@{{host}} ») ou ajoutez-la à votre compte, puis réessayez.'
        readonly 'not-found': '{{host}} ne trouve pas ce projet. Si GitLab est installé sous un sous-chemin (https://hôte/gitlab/…), déclarez-le : « glab config set subfolder <chemin> --host {{host}} », puis réessayez.'
      }
    }
    readonly choose: {
      readonly files: 'Fichiers à committer'
      readonly from: '← {{name}}'
      readonly fromHint: 'Renommé, ancien nom : {{path}}'
      readonly total_one: '{{count}} fichier'
      readonly total_many: '{{count}} fichiers'
      readonly total_other: '{{count}} fichiers'
      readonly allChecked_one: 'coché'
      readonly allChecked_many: 'tous cochés'
      readonly allChecked_other: 'tous cochés'
      readonly noneChecked: 'aucun coché'
      readonly someChecked: '{{checked}} sur {{count}} cochés'
      readonly toggleAll: 'Tout cocher ou tout décocher'
      readonly expand: 'Tout afficher'
      readonly collapse: 'Réduire'
      readonly none: 'Cochez au moins un fichier à committer.'
      readonly secret: 'secret ?'
      readonly secretHint: 'Ce nom ressemble à un fichier de secrets (clé, mot de passe) : vérifiez qu’il doit partir dans le commit.'
    }
    readonly warn: {
      readonly movedLead: 'L’agent travaille sur <code>{{branch}}</code>, pas sur la branche de Bobine.'
      readonly movedDetail: '« Fusionner » porte sur elle ; la PR ne part que de <code>{{from}}</code>, la branche de Bobine, et « Nettoyer » ne supprime qu’elle, ici.'
      readonly renamedLead: 'L’agent a renommé la branche en <code>{{branch}}</code>.'
      readonly renamedDetail: '« Fusionner » porte sur elle ; pas de PR depuis l’app (la branche de Bobine n’existe plus) ; « Nettoyer » ne supprime aucune branche.'
      readonly detachedLead: 'Tête du worktree hors de toute branche.'
      readonly detachedDetail: 'Demandez à l’agent de ramener ces commits sur <code>{{branch}}</code> (et d’y revenir) avant de fusionner.'
      readonly startLead: 'Parti du commit <code>{{hash}}</code>, sans branche : Bobine ne sait pas où fusionner.'
      readonly startDetail: 'Demandez à l’agent de fusionner ces commits dans la branche voulue ; « Nettoyer » range ensuite la conversation (ce qui serait perdu est dit avant).'
      readonly sharedLead: 'Ce worktree sert aussi à « {{title}} » (même dossier, même branche) : ce que fait l’une se voit dans l’autre.'
    }
  }
  readonly childrenMerge: {
    readonly recommended: {
      readonly action_one: 'Fusionner le travail recommandé dans {{base}}'
      readonly action_other: 'Fusionner les {{count}} travaux recommandés dans {{base}}'
      readonly action_many: 'Fusionner les {{count}} travaux recommandés dans {{base}}'
      readonly others_one: 'Inclure l’autre…'
      readonly others_other: 'Inclure les {{count}} autres…'
      readonly others_many: 'Inclure les {{count}} autres…'
      readonly confirm_one: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
      readonly confirm_other: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
      readonly confirm_many: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
      readonly confirmAction_one: 'Fusionner les {{count}} quand même'
      readonly confirmAction_other: 'Fusionner les {{count}} quand même'
      readonly confirmAction_many: 'Fusionner les {{count}} quand même'
      readonly cancel: 'Annuler'
      readonly only_one: 'L’agent recommande {{titles}} ; l’autre attend son avis.'
      readonly only_other: 'L’agent recommande {{titles}} ; les {{count}} autres attendent son avis.'
      readonly only_many: 'L’agent recommande {{titles}} ; les {{count}} autres attendent son avis.'
      readonly none: 'L’agent ne recommande encore aucun travail.'
    }
    readonly summary: {
      readonly all_one: 'Le travail à fusionner a répondu.'
      readonly all_other: 'Les {{count}} travaux à fusionner ont répondu.'
      readonly all_many: 'Les {{count}} travaux à fusionner ont répondu.'
      readonly disjoint_one: 'Le travail à fusionner a répondu.'
      readonly disjoint_other: 'Les {{count}} travaux à fusionner ont répondu et ne touchent pas les mêmes fichiers.'
      readonly disjoint_many: 'Les {{count}} travaux à fusionner ont répondu et ne touchent pas les mêmes fichiers.'
      readonly some_one: '{{count}} travail à fusionner a répondu ; {{first}}.'
      readonly some_other: '{{count}} travaux à fusionner ont répondu ; {{first}}.'
      readonly some_many: '{{count}} travaux à fusionner ont répondu ; {{first}}.'
      readonly someTwo_one: '{{count}} travail à fusionner a répondu ; {{first}}, {{second}}.'
      readonly someTwo_other: '{{count}} travaux à fusionner ont répondu ; {{first}}, {{second}}.'
      readonly someTwo_many: '{{count}} travaux à fusionner ont répondu ; {{first}}, {{second}}.'
      readonly working_one: '{{titles}} travaille encore'
      readonly working_other: '{{titles}} travaillent encore'
      readonly working_many: '{{titles}} travaillent encore'
      readonly waiting_one: '{{titles}} attend un accord'
      readonly waiting_other: '{{titles}} attendent un accord'
      readonly waiting_many: '{{titles}} attendent un accord'
      readonly overlap: 'Les branches {{titles}} touchent {{files}} toutes les deux : la seconde pourra entrer en conflit.'
      readonly dirty_one: '{{titles}} a des modifications non commitées : à committer depuis sa vue Git.'
      readonly dirty_other: '{{titles}} ont des modifications non commitées : à committer depuis leur vue Git.'
      readonly dirty_many: '{{titles}} ont des modifications non commitées : à committer depuis leur vue Git.'
      readonly baseElsewhere: 'La branche {{base}} est extraite dans un autre worktree ({{path}}) : fusionnez-la de là.'
    }
    readonly quote: '« {{title}} »'
    readonly action_one: 'Fusionner dans {{base}}'
    readonly action_other: 'Fusionner les {{count}} dans {{base}}'
    readonly action_many: 'Fusionner les {{count}} dans {{base}}'
    readonly cleanup: 'Puis nettoyer'
    readonly cleanupHint: 'Archiver la conversation de chaque travail fusionné, puis supprimer son dossier de travail et sa branche'
    readonly stop: 'Arrêter'
    readonly progress_one: 'Fusion dans {{base}}, l’un après l’autre : {{count}} sur {{total}} fait. Au premier conflit, le travail concerné le résout, puis la fusion s’arrête pour votre relecture.'
    readonly progress_other: 'Fusion dans {{base}}, l’un après l’autre : {{count}} sur {{total}} faits. Au premier conflit, le travail concerné le résout, puis la fusion s’arrête pour votre relecture.'
    readonly progress_many: 'Fusion dans {{base}}, l’un après l’autre : {{count}} sur {{total}} faits. Au premier conflit, le travail concerné le résout, puis la fusion s’arrête pour votre relecture.'
    readonly stopping: 'Arrêt après la fusion en cours…'
    readonly result: {
      readonly done_one: '{{count}} travail fusionné dans {{base}} en {{duration}}.'
      readonly done_other: '{{count}} travaux fusionnés dans {{base}} en {{duration}}.'
      readonly done_many: '{{count}} travaux fusionnés dans {{base}} en {{duration}}.'
      readonly upToDate_one: '{{count}} déjà à jour.'
      readonly upToDate_other: '{{count}} déjà à jour.'
      readonly upToDate_many: '{{count}} déjà à jour.'
      readonly cleaned_one: 'Conversation archivée, dossier de travail et branche supprimés.'
      readonly cleaned_other: 'Conversations archivées, dossiers de travail et branches supprimés.'
      readonly cleaned_many: 'Conversations archivées, dossiers de travail et branches supprimés.'
      readonly stopped_one: 'Fusion arrêtée : {{count}} travail fusionné dans {{base}}, les autres restent en attente.'
      readonly stopped_other: 'Fusion arrêtée : {{count}} travaux fusionnés dans {{base}}, les autres restent en attente.'
      readonly stopped_many: 'Fusion arrêtée : {{count}} travaux fusionnés dans {{base}}, les autres restent en attente.'
      readonly interrupted_one: 'Fusion interrompue par la fermeture de l’app : {{count}} travail fusionné dans {{base}}.'
      readonly interrupted_other: 'Fusion interrompue par la fermeture de l’app : {{count}} travaux fusionnés dans {{base}}.'
      readonly interrupted_many: 'Fusion interrompue par la fermeture de l’app : {{count}} travaux fusionnés dans {{base}}.'
      readonly conflict: 'Fusion arrêtée sur {{title}} : il reste des conflits dans {{files}}.'
      readonly failed: 'Fusion arrêtée sur {{title}} : {{error}}'
      readonly review: '{{title}} : conflit dans {{files}} résolu, à relire avant de fusionner. Rien n’en est entré dans {{base}}.'
      readonly reviewMerged_one: 'Déjà dans {{base}} : {{count}} travail fusionné ; les autres attendent.'
      readonly reviewMerged_other: 'Déjà dans {{base}} : {{count}} travaux fusionnés ; les autres attendent.'
      readonly reviewMerged_many: 'Déjà dans {{base}} : {{count}} travaux fusionnés ; les autres attendent.'
      readonly reviewGone: '{{title}} : son dossier de travail ou sa branche n’existe plus ; sa résolution ne peut plus être relue ni fusionnée.'
    }
    readonly retry: 'Réessayer'
    readonly abort: 'Abandonner'
    readonly showConflict: 'Voir le conflit'
    readonly row: {
      readonly pending: 'en attente'
      readonly merging: 'fusion en cours'
      readonly resolving: 'l’agent résout le conflit'
      readonly merged: 'fusionné'
      readonly upToDate: 'déjà à jour'
      readonly conflict: 'conflit'
      readonly dirty: 'non commité'
      readonly failed: 'échec'
      readonly cleaned: 'nettoyé'
      readonly resolved: 'conflit résolu · à relire'
    }
    readonly duration: {
      readonly seconds: '{{count}} s'
      readonly minutes: '{{minutes}} min {{seconds}} s'
    }
    readonly error: {
      readonly running: 'Une fusion des travaux est déjà en cours ici.'
      readonly none: 'Aucun travail à fusionner.'
      readonly gone: 'Un travail a été supprimé, archivé ou n’est plus dans son dossier de travail : relisez la carte des travaux.'
      readonly prompt: 'la consigne de résolution n’a pas pu partir ({{error}})'
      readonly mainDirty_one: 'Le dossier principal a une modification non commitée ({{files}}) : committez-la ou mettez-la de côté avant de fusionner.'
      readonly mainDirty_other: 'Le dossier principal a {{count}} modifications non commitées ({{files}}) : committez-les ou mettez-les de côté avant de fusionner.'
      readonly mainDirty_many: 'Le dossier principal a {{count}} modifications non commitées ({{files}}) : committez-les ou mettez-les de côté avant de fusionner.'
      readonly busy: '« {{title}} » travaille encore ou attend un accord : attendez sa réponse pour le fusionner.'
      readonly cleanupSkipped: 'Fusionné, mais pas nettoyé : « {{title}} » a changé depuis la fusion (nouveaux commits, modifications ou travail en cours) ; sa branche et son dossier restent.'
      readonly reviewing: '« {{title}} » est en cours de relecture : attendez la fin de la relecture pour le fusionner.'
      readonly notResolved: '« {{title}} » n’a plus de fusion en cours et sa branche n’a pas reçu {{base}} (fusion abandonnée ?) : rien n’a été fusionné.'
      readonly undone: '« {{title}} » : sa branche n’est plus celle que son agent devait résoudre (tête d’alors : {{head}}, à retrouver avec git branch <nom> {{head}}) ; rien n’a été fusionné. Un nouveau clic fusionne la branche telle qu’elle est.'
      readonly enteredBase: '« {{title}} » est entré dans {{base}} pendant la résolution de son conflit, hors de cette fusion : rien n’en a été relu. Vérifiez {{base}}.'
    }
    readonly stashKept_one: 'Votre modification est mise de côté le temps de la fusion.'
    readonly stashKept_other: 'Vos {{count}} modifications sont mises de côté le temps de la fusion.'
    readonly stashKept_many: 'Vos {{count}} modifications sont mises de côté le temps de la fusion.'
    readonly why: {
      readonly running: 'Une fusion est déjà en cours ici : celle-ci attend sa fin.'
      readonly baseElsewhere: '{{base}} est extraite dans un autre worktree ({{path}}) : fusionnez de là.'
      readonly working_one: '{{titles}} répond encore : la fusion attend la fin de son tour.'
      readonly working_other: '{{titles}} répondent encore : la fusion attend la fin de leur tour.'
      readonly working_many: '{{titles}} répondent encore : la fusion attend la fin de leur tour.'
      readonly waiting_one: '{{titles}} attend votre accord : la fusion attend sa réponse.'
      readonly waiting_other: '{{titles}} attendent votre accord : la fusion attend leur réponse.'
      readonly waiting_many: '{{titles}} attendent votre accord : la fusion attend leur réponse.'
      readonly dirty_one: '{{titles}} a des modifications non commitées : à committer depuis sa vue Git.'
      readonly dirty_other: '{{titles}} ont des modifications non commitées : à committer depuis leur vue Git.'
      readonly dirty_many: '{{titles}} ont des modifications non commitées : à committer depuis leur vue Git.'
      readonly nothing: 'Rien à fusionner : aucune branche n’a de commit que {{base}} n’a pas.'
    }
    readonly showResolution: 'Voir la résolution'
  }
  readonly handover: {
    readonly error: {
      readonly agent: 'Cet agent n’est pas disponible pour continuer la conversation.'
      readonly busy: 'Attendez la fin de la réponse, ou arrêtez-la, avant de changer d’agent.'
    }
    readonly notice: {
      readonly modelMissing: '{{agent}} ne propose pas le modèle « {{model}} » : il répond avec son modèle par défaut.'
    }
    readonly menu: {
      readonly continue: 'Continuer avec'
      readonly newConversation: 'Nouvelle conversation avec'
      readonly otherModel: '{{agent}} — autre modèle…'
      readonly choose: '{{agent}}…'
      readonly recent: 'récent'
      readonly recentWith: 'récent · {{provider}}'
    }
    readonly dialog: {
      readonly title: 'Continuer avec {{agent}}'
      readonly description: 'La conversation reste la même : une nouvelle session s’ouvre chez {{agent}}, le fil reste affiché.'
      readonly model: 'Modèle'
      readonly defaultModel: 'Modèle par défaut de {{agent}}'
      readonly whereTitle: 'Vos messages partiront à'
      readonly agent: 'Agent'
      readonly provider: 'Fournisseur'
      readonly address: 'Adresse'
      readonly service: 'Service'
      readonly prefix: '« {{provider}} », configuré dans {{agent}}'
      readonly unknownModel: 'celui que {{agent}} choisit'
      readonly sent_one: 'L’échange jusqu’ici ({{count}} message) partira en texte avec votre prochain message, pas avant. Les résultats complets des outils ne sont pas transmis : seulement leur titre et les fichiers touchés.'
      readonly sent_many: 'L’échange jusqu’ici ({{count}} messages) partira en texte avec votre prochain message, pas avant. Les résultats complets des outils ne sont pas transmis : seulement leur titre et les fichiers touchés.'
      readonly sent_other: 'L’échange jusqu’ici ({{count}} messages) partira en texte avec votre prochain message, pas avant. Les résultats complets des outils ne sont pas transmis : seulement leur titre et les fichiers touchés.'
      readonly stops: '{{agent}} ne recevra plus rien de cette conversation ; sa session reste chez lui.'
      readonly confirm: 'Continuer avec {{agent}}'
      readonly switching: 'Démarrage de {{agent}}…'
    }
    readonly thread: {
      readonly title: 'Suite avec {{agent}}'
      readonly detail: 'Avant : {{from}}. L’échange précédent lui est transmis en texte avec le premier message.'
      readonly renewTitle: 'Nouvelle session avec {{agent}}'
      readonly renewDetailNoResume: '{{agent}} ne sait pas reprendre sa session précédente. L’échange précédent lui est transmis en texte avec le premier message.'
      readonly renewDetailLost: '{{agent}} a perdu sa session précédente. L’échange précédent lui est transmis en texte avec le premier message.'
      readonly renewDetailTurnLimit: '{{agent}} refusait de continuer dans sa session précédente, dont la limite d’étapes était atteinte. L’échange précédent lui est transmis en texte avec votre message.'
      readonly discussionTitle: 'Suite d’une discussion'
      readonly discussionDetail: 'L’échange de la discussion est transmis en texte à {{agent}} avec votre premier message. La discussion reste telle quelle dans l’espace Discussion.'
    }
  }
  readonly aboutWindow: {
    readonly version: 'Version {{version}} · {{date}}'
    readonly whatsNew: 'Nouveautés'
    readonly windowsPreview: 'Préversion Windows'
    readonly github: 'GitHub'
    readonly license: 'Licence Apache 2.0'
    readonly copyInfo: 'Copier les infos techniques'
    readonly copyInfoHint: 'Version, commit, Electron, macOS et agents installés, pour un signalement'
    readonly copied: 'Copié'
    readonly reportIssueHint: 'Ouvre dans le navigateur une issue GitHub préremplie avec la version et les infos techniques'
    readonly notAffiliated: 'Projet indépendant, non affilié à IBM.'
  }
  readonly inbox: {
    readonly title: 'À traiter'
    readonly count_one: '{{count}} conversation à traiter'
    readonly count_many: '{{count}} conversations à traiter'
    readonly count_other: '{{count}} conversations à traiter'
    readonly reason: {
      readonly permission: 'Autorisation : {{detail}}'
      readonly question: 'Question : {{detail}}'
      readonly permissionPlain: 'Autorisation'
      readonly questionPlain: 'Question'
      readonly authPlain: 'Connexion à faire'
      readonly trustPlain: 'Dossier à approuver'
      readonly savePlain: '« Enregistrer sous » en attente'
      readonly pageDialogPlain: 'Boîte d’une page en attente'
      readonly requestPlain: 'Attend votre réponse'
      readonly donePlain: 'Réponse à lire'
      readonly report: 'Réponse d’un travail à lire'
      readonly errorPlain: 'Erreur de l’agent'
    }
    readonly ago: {
      readonly now: 'à l’instant'
      readonly minutes_one: '{{count}} min'
      readonly minutes_many: '{{count}} min'
      readonly minutes_other: '{{count}} min'
      readonly hours_one: '{{count}} h'
      readonly hours_many: '{{count}} h'
      readonly hours_other: '{{count}} h'
      readonly days_one: '{{count}} j'
      readonly days_many: '{{count}} j'
      readonly days_other: '{{count}} j'
    }
  }
  readonly acpTab: {
    readonly filter: 'Filtrer : méthode, outil, texte'
    readonly group: 'Regrouper les morceaux'
    readonly pause: 'Mettre en pause'
    readonly resume: 'Reprendre'
    readonly waiting: '{{count}} en attente'
    readonly copyAll: 'Copier tout (NDJSON)'
    readonly copySelection: 'Copier la sélection (NDJSON)'
    readonly openLog: 'Ouvrir agents.log'
    readonly openLogEmpty: 'agents.log est vide : passez le journal à Détaillé (Réglages › Diagnostic)'
    readonly foot: 'Clés et jetons masqués · {{max}} derniers messages de cette conversation, en mémoire seulement'
    readonly empty: 'Aucun échange pour l’instant : ils s’affichent dès que l’agent démarre.'
    readonly noMatch: 'Aucun message ne correspond au filtre.'
    readonly list: 'Messages échangés avec l’agent'
    readonly response: 'réponse #{{id}}'
    readonly error: 'erreur #{{id}}'
    readonly grouped: 'regroupés'
    readonly after: '{{time}} après'
    readonly notJson: 'ligne non JSON'
    readonly truncatedLine: 'ligne tronquée'
    readonly truncated: 'Message tronqué : seul le début est gardé ({{size}} au total).'
    readonly out: 'Vers l’agent'
    readonly in: 'De l’agent'
  }
  readonly customAgents: {
    readonly apiKey: 'Clé d’API ({{name}})'
    readonly error: { readonly unknown: 'Cet agent déclaré n’existe plus.' }
    readonly problem: {
      readonly labelMissing: 'Donnez-lui un nom.'
      readonly labelLong: '{{max}} caractères au plus.'
      readonly commandMissing: 'Écrivez la commande qui le lance.'
      readonly quote: 'Un guillemet n’est pas refermé.'
      readonly commandLong: 'Commande trop longue.'
      readonly envLine: 'Ligne {{line}} : `NOM=valeur` attendu (« {{text}} »).'
      readonly envMany: '{{max}} variables au plus.'
      readonly apiKeyName: 'Lettres, chiffres et `_`, sans commencer par un chiffre.'
      readonly apiKeyInEnv: '{{name}} est aussi dans les variables : retirez-la de là, l’app y pose la clé.'
      readonly compact: 'Une commande « / » sans espace, comme `/compact`.'
    }
    readonly form: {
      readonly newTitle: 'Nouvel agent ACP'
      readonly editTitle: 'Modifier {{agent}}'
      readonly intro: 'Tout agent qui parle ACP sur son entrée et sa sortie standard. Ce qu’il sait faire est lu à son démarrage.'
      readonly label: 'Nom'
      readonly labelHint: 'Celui qu’on voit dans la liste et dans le menu des agents.'
      readonly command: 'Commande'
      readonly commandHint: 'Comme dans un terminal : la commande, puis ses arguments. Des guillemets autour d’un chemin qui contient des espaces.'
      readonly env: 'Variables d’environnement'
      readonly envHint: 'Une par ligne : `NOM=valeur`. Pas de secret ici : la clé d’API se déclare plus bas.'
      readonly optional: 'Facultatif'
      readonly apiKeyEnv: 'Variable de la clé d’API'
      readonly apiKeyEnvHint: 'La clé se saisit ensuite sur la page de l’agent, chiffrée dans le trousseau macOS.'
      readonly compact: 'Commande de compaction'
      readonly compactHint: 'Seulement si l’agent ne l’annonce pas parmi ses commandes (ex. `/compact`).'
      readonly add: 'Ajouter'
      readonly save: 'Enregistrer'
      readonly nextStart: 'Pris en compte au prochain démarrage de l’agent.'
    }
    readonly add: 'Ajouter un agent ACP…'
    readonly edit: 'Modifier…'
    readonly commandMissing: 'Commande introuvable'
    readonly declared: 'Déclaré dans Bobine'
    readonly remove: 'Supprimer cet agent'
    readonly removeHint: 'Ses conversations restent consultables, en lecture seule.'
    readonly removeButton: 'Supprimer…'
    readonly removeConfirm: 'Supprimer {{agent}} ? Sa clé d’API est aussi oubliée.'
    readonly removeAction: 'Supprimer'
  }
  readonly imageZoom: {
    readonly open: 'Voir en grand'
    readonly description: 'L’image en grand ; glissez-la vers le Finder pour l’enregistrer.'
    readonly play: 'Voir en grand et lire l’animation'
  }
  readonly editor: {
    readonly open: 'Ouvrir dans {{editor}}'
    readonly openAtLine: 'Ouvrir dans {{editor}}, ligne {{line}}'
    readonly missing: 'Fichier introuvable : {{path}}'
    readonly outside: 'Hors du dossier de la conversation, non ouvert : {{path}}'
    readonly none: 'Aucun éditeur installé : réglez-le dans Réglages › Général.'
  }
  readonly turnGuards: {
    readonly stalled: {
      readonly notice_one: 'Aucune sortie depuis {{count}} min'
      readonly notice_many: 'Aucune sortie depuis {{count}} min'
      readonly notice_other: 'Aucune sortie depuis {{count}} min'
      readonly hint: 'La commande ne rend plus rien : elle attend peut-être une saisie ou le réseau.'
      readonly interrupt: 'Interrompre'
      readonly interruptTip: 'Arrêter la réponse de l’agent, comme ■'
    }
    readonly compact: {
      readonly button: 'Compacter'
      readonly tip: 'Contexte presque plein : résumer la conversation ({{command}})'
    }
    readonly cap: {
      readonly title: 'Plafond atteint'
      readonly interrupted: 'La conversation a coûté {{spent}}, au-delà de son plafond de {{limit}} : Bobine a interrompu la réponse à la fin de l’outil en cours.'
      readonly ended: 'La conversation a coûté {{spent}}, au-delà de son plafond de {{limit}}.'
      readonly continue: 'Continuer (plafond + {{step}})'
      readonly stop: 'Arrêter'
      readonly continued: 'Plafond relevé à {{limit}}.'
      readonly stopped: 'Arrêté au plafond.'
      readonly row: 'Plafond'
      readonly none: 'Aucun'
      readonly noneTip: 'Pas de plafond pour cette conversation'
      readonly default: 'Par défaut'
      readonly defaultTip: 'Les montants des réglages'
      readonly input: 'Plafond de cette conversation'
      readonly tokensUnit: 'jetons, cache compris'
      readonly fromSettings: '{{limit}} (réglages)'
      readonly notReported: 'Coût inconnu : l’agent annonce un coût nul pour un modèle qui n’est pas gratuit. Ce plafond ne peut donc pas se déclencher.'
      readonly export: 'Plafond atteint : {{limit}}'
      readonly held: 'Votre message attend votre accord :'
      readonly heldSent: 'Votre message est parti :'
      readonly heldDropped: 'Message non envoyé : arrêté au plafond.'
      readonly heldWake: 'Bobine relance l’agent : tous les travaux ont répondu.'
      readonly heldApp: 'En attente de votre accord :'
      readonly heldAppSent: 'Envoyé à l’agent :'
      readonly heldAppDropped: 'Non envoyé : arrêté au plafond.'
      readonly heldQuote: '« {{text}} »'
    }
    readonly settings: {
      readonly title: 'Pendant la réponse'
      readonly stalled: {
        readonly label: 'Commande sans sortie'
        readonly hint: 'Signaler une commande qui ne rend plus rien depuis ce nombre de minutes, quand l’agent envoie la sortie de ses commandes.'
        readonly less: 'Signaler plus tôt'
        readonly more: 'Signaler plus tard'
      }
      readonly cap: {
        readonly label: 'Plafond par conversation'
        readonly hint: 'Pour les nouvelles conversations : au-delà, Bobine interrompt la réponse à la fin de l’outil en cours et demande s’il faut continuer ; un nouveau message attend votre accord. Modifiable dans le détail de la consommation de chaque conversation.'
        readonly notReported: 'Si l’agent annonce un coût nul pour un modèle payant (connexion par abonnement, par exemple), Bobine ne voit aucune dépense : ce plafond ne se déclenche pas. Le coût s’affiche alors « coût inconnu ».'
      }
      readonly capAmount: {
        readonly label: 'Montant'
        readonly hint: 'Un seul montant, compté dans l’unité de l’agent : Bobcoins pour Bob, dollars pour les autres.'
        readonly unit: '$'
      }
      readonly capTokens: {
        readonly label: 'Agent sans montant connu'
        readonly hint: 'Pour un agent qui ne donne pas son coût, le plafond porte sur tous les jetons qu’il compte, cache compris, relevés à la fin de chaque échange.'
        readonly unit: 'jetons'
      }
    }
    readonly search: {
      readonly stalled: 'commande bloquée sortie silencieuse terminal attente minutes interrompre'
      readonly cap: 'plafond budget dépense limite bobcoins dollars interrompre'
    }
    readonly limit: {
      readonly title: 'L’agent s’est arrêté avant la fin'
      readonly detail: 'Il a atteint son nombre maximal d’étapes pour ce tour.'
      readonly continue: 'Continuer'
      readonly refusedTitle: 'L’agent refuse de continuer ici'
      readonly refusedDetail: 'Il a refusé votre message sans rien faire : sa limite vaut pour toute la session.'
      readonly reopen: 'Rouvrir la session et continuer'
      readonly renew: 'Nouvelle session avec le résumé'
      readonly continued: 'Vous lui avez demandé de continuer.'
      readonly reopened: 'Session rouverte : votre message lui a été renvoyé.'
      readonly renewed: 'Nouvelle session ouverte : votre message lui a été renvoyé avec le résumé de l’échange.'
      readonly export: 'Arrêt : nombre maximal d’étapes de l’agent atteint.'
      readonly exportRefused: 'L’agent a refusé de continuer : sa limite d’étapes vaut pour toute la session.'
    }
  }
  readonly sessionTab: {
    readonly environment: 'Environnement'
    readonly agent: 'Agent'
    readonly model: 'Modèle'
    readonly mode: 'Mode'
    readonly folder: 'Dossier'
    readonly branch: 'Branche'
    readonly worktree: 'Worktree'
    readonly branchTip: 'Voir l’état git dans l’onglet Modifications'
    readonly context: 'Contexte'
    readonly contextTotal: '{{used}} sur {{size}} ({{percent}})'
    readonly contextTotalEstimated: '≈ {{used}} sur {{size}} (≈ {{percent}})'
    readonly contextUsed: '≈ {{used}} utilisés'
    readonly noTotal: '{{agent}} ne donne pas le remplissage de son contexte : seul ce qui est connu est compté, sans le prompt système ni les outils intégrés.'
    readonly estimateHint: '≈ : estimé'
    readonly estimateTip: 'Environ 4 caractères par jeton'
    readonly approx: '≈ {{tokens}}'
    readonly measuring: 'mesure…'
    readonly measure: 'Mesurer'
    readonly measureTip: 'Mesurer : lancer les serveurs MCP de l’agent pour lire leurs outils, comme « Tester »'
    readonly measuredOf_one: '{{count}} sur {{total}} mesuré'
    readonly measuredOf_many: '{{count}} sur {{total}} mesurés'
    readonly measuredOf_other: '{{count}} sur {{total}} mesurés'
    readonly line: {
      readonly messages: 'Messages'
      readonly bobine: 'Outils de Bobine'
      readonly mcp: 'Autres serveurs MCP'
      readonly agent: 'Agent (non détaillé)'
      readonly free: 'Libre'
      readonly memory: 'Mémoire'
    }
    readonly lineTip: {
      readonly messages: 'Texte du fil et résultats d’outils depuis la dernière compaction'
      readonly bobine: 'Définitions des outils que Bobine donne à l’agent'
      readonly mcp: 'Définitions des outils des autres serveurs MCP de l’agent, mesurées sur demande'
      readonly agent: 'Le reste du total donné par l’agent : prompt système, outils intégrés, skills, mémoire…'
      readonly free: 'Place encore libre dans la fenêtre de contexte'
      readonly memory: 'Index de la mémoire commune joint au début de la session (souvenirs « Vous » et du projet). Cliquer pour les voir.'
    }
    readonly changes: 'Modifications'
    readonly changesFiles_one: '{{count}} fichier'
    readonly changesFiles_many: '{{count}} fichiers'
    readonly changesFiles_other: '{{count}} fichiers'
    readonly changesTip: 'Ouvrir l’onglet Modifications'
    readonly changesConversation: 'Conversation'
    readonly changesConversationTip: 'Voir ce que cette conversation a modifié'
    readonly changesFolder: 'Dossier'
    readonly changesNone: 'Aucune'
    readonly changesUncommitted_one: '{{count}} fichier non commité'
    readonly changesUncommitted_many: '{{count}} fichiers non commités'
    readonly changesUncommitted_other: '{{count}} fichiers non commités'
    readonly running: 'En cours'
    readonly nothingRunning: 'Rien en arrière-plan pour cette conversation.'
    readonly kind: {
      readonly terminal: 'Terminal'
      readonly server: 'Serveur de dev'
      readonly subagent: 'Sous-agent'
      readonly child: 'Travail'
    }
    readonly stop: 'Arrêter « {{label}} »'
    readonly openChild: 'Ouvrir « {{label}} »'
    readonly finished: 'Finis : {{count}}'
    readonly noStop: 'Bobine ne sait pas arrêter un sous-agent seul : l’arrêt du tour l’arrête.'
    readonly pr: 'Pull request'
    readonly prTip: 'Voir la PR dans la vue Git'
    readonly extraFolders: 'Autres dossiers'
    readonly removeFolder: 'Retirer {{name}} de la conversation'
    readonly foldersBusy: 'L’agent répond : un dossier s’ajoute ou se retire une fois son tour fini.'
    readonly foldersStarting: 'L’agent démarre : un dossier s’ajoute ou se retire une fois qu’il est prêt.'
    readonly foldersUnsupported: 'Non transmis : {{agent}} ne prend pas d’autres dossiers que le dossier de travail.'
    readonly folderRefusal: {
      readonly empty: 'Saisissez le chemin d’un dossier.'
      readonly tooLong: 'Chemin trop long.'
      readonly invalid: 'Un seul chemin à la fois, sur une ligne.'
      readonly notAbsolute: 'Chemin incomplet : partez de la racine, ou de ~ pour votre dossier personnel.'
      readonly notLocal: 'Seul un dossier de cet ordinateur peut être ajouté.'
      readonly tooBroad: 'Trop large : l’agent aurait accès à tout {{folder}}. Choisissez le dossier d’un projet.'
      readonly notFound: 'Aucun dossier à cet endroit : {{folder}}'
      readonly notDirectory: 'C’est un fichier, pas un dossier : {{folder}}'
      readonly unreadable: 'Bobine ne peut pas lire ce dossier : {{folder}}'
      readonly privacy: 'macOS refuse à Bobine l’accès à {{folder}}. Autorisez-le dans Réglages Système › Confidentialité et sécurité › Fichiers et dossiers.'
      readonly timeout: 'Ce dossier ne répond pas (partage réseau ?) : {{folder}}'
      readonly isWorkspace: 'C’est déjà le dossier de travail de la conversation.'
      readonly insideWorkspace: 'Ce dossier est dans le dossier de travail : l’agent y a déjà accès.'
      readonly alreadyAdded: 'Ce dossier est déjà dans la liste.'
      readonly busy: 'L’agent répond : réessayez à la fin de son tour.'
      readonly starting: 'L’agent démarre : réessayez quand il est prêt.'
    }
    readonly folderPlaceholder: 'Chemin d’un dossier…'
    readonly folderField: 'Chemin d’un autre dossier'
    readonly chooseFolder: 'Choisir un dossier…'
    readonly addThisFolder: 'Ajouter ce dossier'
    readonly dropFolder: 'Déposer pour ajouter'
    readonly folderAdded: 'Ajouté.'
    readonly folderRestarting: 'La session de l’agent repart avec la nouvelle liste…'
    readonly oneFolder: 'Un seul dossier à la fois.'
    readonly documents: 'Documents'
    readonly discussionDocuments: 'Documents de la discussion'
    readonly thisDiscussion: 'Cette discussion'
    readonly blocked: 'bloqué'
    readonly lost: 'Suivi perdu : {{count}}'
    readonly followLost: 'suivi perdu'
  }
  readonly prTrack: {
    readonly title: '#{{number}} {{title}}'
    readonly refresh: 'Actualiser'
    readonly error: 'Suivi de la PR impossible : {{message}}'
    readonly state: {
      readonly open: 'Ouverte'
      readonly draft: 'Brouillon'
      readonly merged: 'Fusionnée'
      readonly closed: 'Fermée'
    }
    readonly checks: {
      readonly none: 'Aucun contrôle de CI'
      readonly failed_one: '{{count}} en échec'
      readonly failed_many: '{{count}} en échec'
      readonly failed_other: '{{count}} en échec'
      readonly pending_one: '{{count}} en cours'
      readonly pending_many: '{{count}} en cours'
      readonly pending_other: '{{count}} en cours'
      readonly passed_one: '{{count}} réussi'
      readonly passed_many: '{{count}} réussis'
      readonly passed_other: '{{count}} réussis'
      readonly skipped_one: '{{count}} ignoré'
      readonly skipped_many: '{{count}} ignorés'
      readonly skipped_other: '{{count}} ignorés'
    }
    readonly checkState: {
      readonly passed: 'Réussi'
      readonly failed: 'En échec'
      readonly pending: 'En cours'
      readonly skipped: 'Ignoré'
    }
    readonly comments_one: '{{count}} commentaire'
    readonly comments_many: '{{count}} commentaires'
    readonly comments_other: '{{count}} commentaires'
    readonly review: {
      readonly approved: 'Approuvée'
      readonly 'changes-requested': 'Changements demandés'
      readonly 'review-required': 'Relecture demandée'
    }
    readonly mergeable: {
      readonly mergeable: 'Fusionnable'
      readonly conflicting: 'En conflit avec la base'
    }
    readonly fix: 'Corriger les contrôles en échec'
    readonly autoFix: 'Corriger d’office'
    readonly autoMerge: 'Fusionner quand tout est vert'
    readonly event: {
      readonly fixSent_one: 'Contrôle en échec envoyé à l’agent.'
      readonly fixSent_many: '{{count}} contrôles en échec envoyés à l’agent.'
      readonly fixSent_other: '{{count}} contrôles en échec envoyés à l’agent.'
      readonly fixSentAuto_one: 'Contrôle en échec envoyé d’office à l’agent.'
      readonly fixSentAuto_many: '{{count}} contrôles en échec envoyés d’office à l’agent.'
      readonly fixSentAuto_other: '{{count}} contrôles en échec envoyés d’office à l’agent.'
      readonly merged: 'PR fusionnée par l’app ({{method}}) : tout était vert.'
      readonly mergeFailed: 'La fusion de la PR a échoué : {{message}}'
      readonly fixFailed: 'La consigne n’a pas pu partir à l’agent : {{message}}'
      readonly noMergeMethod: 'Le dépôt ne permet aucune méthode de fusion à l’app.'
      readonly mergedNoCi: 'PR fusionnée ({{method}}), sans CI détectée.'
    }
    readonly method: {
      readonly merge: 'commit de fusion'
      readonly squash: 'squash'
      readonly rebase: 'rebase'
    }
    readonly autoMergeWith: 'Fusionner quand tout est vert ({{method}})'
    readonly wait: {
      readonly draft: 'Fusion en attente : la PR est un brouillon (à marquer prête sur GitHub).'
      readonly conflicting: 'Fusion en attente : conflit avec {{base}} à résoudre (« Fusionner dans {{base}} », puis pousser).'
      readonly 'changes-requested': 'Fusion en attente : un relecteur demande des modifications.'
      readonly 'review-required': 'Fusion en attente : la PR doit être approuvée par un relecteur.'
      readonly failed: 'Fusion en attente : des contrôles sont en échec.'
      readonly pending: 'Fusion dès que les contrôles seront verts.'
      readonly behind: 'Fusion en attente : la branche doit d’abord reprendre {{base}} (règle de la branche sur GitHub).'
      readonly blocked: 'Fusion en attente : bloquée par les règles de {{base}} sur GitHub (contrôle ou relecture requis).'
      readonly awaited: 'Fusion en attente : GitHub n’a pas encore signalé les contrôles.'
      readonly silent: 'Fusion en attente : aucun contrôle signalé depuis 5 min. La CI du dépôt se lance-t-elle sur les pull requests ?'
      readonly 'no-ci': 'Aucune CI détectée : rien ne sera fusionné d’office. Fusionnez quand vous voulez.'
      readonly mergeability: 'Fusion en attente : GitHub calcule si la PR est fusionnable.'
    }
    readonly checksAwaited: 'Contrôles en attente'
    readonly checksSilent: 'Aucun contrôle signalé'
    readonly checksNoCi: 'Aucune CI détectée'
    readonly mergeNow: 'Fusionner maintenant'
    readonly mergingNow: 'Fusion…'
    readonly rulesUnreadable: 'Règles de la branche illisibles sur GitHub : une CI est supposée.'
    readonly mergeabilityUnreported: 'Fusion en attente : GitHub ne dit pas si la PR est fusionnable (rien depuis 10 min). Rien ne sera fusionné d’office ; fusionnez depuis GitHub.'
    readonly deletesBranch: 'Ce dépôt est réglé pour que GitHub supprime la branche de la PR à sa fusion. Bobine ne la supprime jamais ; vos commits restent dans la base et dans la PR.'
  }
  readonly worktreeSetup: {
    readonly title: 'Préparation du worktree'
    readonly copied_one: '{{count}} fichier copié depuis le dossier d’origine'
    readonly copied_many: '{{count}} fichiers copiés depuis le dossier d’origine'
    readonly copied_other: '{{count}} fichiers copiés depuis le dossier d’origine'
    readonly copiedNone: 'Aucun fichier de .worktreeinclude à copier'
    readonly skipped_one: '{{count}} ignoré (lien, hors du dépôt ou déjà présent)'
    readonly skipped_many: '{{count}} ignorés (liens, hors du dépôt ou déjà présents)'
    readonly skipped_other: '{{count}} ignorés (liens, hors du dépôt ou déjà présents)'
    readonly truncated_one: '{{count}} non copié (plafond de 5 000 fichiers ou 500 Mo)'
    readonly truncated_many: '{{count}} non copiés (plafond de 5 000 fichiers ou 500 Mo)'
    readonly truncated_other: '{{count}} non copiés (plafond de 5 000 fichiers ou 500 Mo)'
    readonly copyError: 'Copie interrompue : {{error}}'
    readonly running: 'En cours…'
    readonly copying: 'Copie des fichiers…'
    readonly done: 'Réussie en {{seconds}} s'
    readonly doneShort: 'Réussie'
    readonly failed: 'Échec (code {{code}})'
    readonly timedOut: 'Arrêtée au bout de 15 min'
    readonly notStarted: 'Impossible à lancer : {{error}}'
    readonly failedHint: 'La conversation continue ; l’agent sait que la préparation a échoué.'
    readonly approval: 'Ce dépôt propose cette commande (.bobine/worktree.json). Bobine ne la lance qu’avec votre accord.'
    readonly approve: 'Autoriser et lancer'
    readonly approveTitle: 'Lancer la commande dans ce worktree. L’accord couvre les commandes montrées (à la création et à la suppression) pour ce dépôt, tant que .bobine/worktree.json ne change pas'
    readonly output: 'Sortie'
    readonly waiting: 'Message envoyé à l’agent à la fin de la préparation du worktree.'
    readonly export: 'Préparation du worktree : {{command}} — {{state}}'
    readonly exportCopied: 'Préparation du worktree : {{count}} fichier(s) copié(s)'
    readonly skip: 'Continuer sans préparer'
    readonly skipTitle: 'Ne pas lancer la commande dans ce worktree ; les messages en attente partent, et l’agent sait que la préparation n’a pas eu lieu'
    readonly skipped: 'Non lancée'
    readonly skippedHint: 'La conversation continue sans préparation ; l’agent le sait.'
    readonly held_one: 'Votre message attend : autorisez la préparation, ou continuez sans elle.'
    readonly held_many: 'Vos {{count}} messages attendent : autorisez la préparation, ou continuez sans elle.'
    readonly held_other: 'Vos {{count}} messages attendent : autorisez la préparation, ou continuez sans elle.'
    readonly filesTitle: 'Fichiers copiés'
    readonly more_one: 'et {{count}} autre'
    readonly more_many: 'et {{count}} autres'
    readonly more_other: 'et {{count}} autres'
    readonly atCreate: 'À la création'
    readonly atRemove: 'À la suppression'
    readonly approvalBoth: 'Ce dépôt propose ces commandes (.bobine/worktree.json). Bobine ne les lance qu’avec votre accord, qui couvre les deux.'
    readonly approvalArchive: 'Ce dépôt propose une commande à lancer à la suppression du worktree (.bobine/worktree.json). Bobine ne la lance qu’avec votre accord ; rien ne tourne maintenant.'
    readonly approveArchive: 'Autoriser'
    readonly approveArchiveTitle: 'Lancer cette commande à chaque suppression d’un worktree de ce dépôt, tant que .bobine/worktree.json ne change pas'
    readonly refuseArchive: 'Ne pas autoriser'
    readonly refuseArchiveTitle: 'Ne pas lancer cette commande à la suppression de ce worktree'
    readonly archiveApproved: 'Autorisée'
    readonly notApproved: 'Non autorisée'
    readonly changed: 'Le fichier .bobine/worktree.json a changé depuis l’affichage : rien n’a été lancé. Vérifiez les commandes ci-dessus avant d’autoriser.'
    readonly heldRunning_one: 'Votre message attend la fin de la préparation.'
    readonly heldRunning_many: 'Vos {{count}} messages attendent la fin de la préparation.'
    readonly heldRunning_other: 'Vos {{count}} messages attendent la fin de la préparation.'
    readonly stop: 'Arrêter'
    readonly stopTitle: 'Arrêter la commande ; les messages en attente partent, et l’agent sait qu’elle n’a pas abouti'
    readonly proceed: 'Continuer sans attendre'
    readonly proceedTitle: 'Laisser la commande finir ; les messages en attente partent maintenant, et l’agent sait qu’elle tourne encore'
    readonly proceededHint: 'Vos messages sont partis sans attendre la fin ; l’agent le sait.'
    readonly stopped: 'Arrêtée'
    readonly unattendedHint: 'Exécution planifiée : cette commande n’est pas autorisée pour ce dépôt, la conversation a continué sans elle.'
  }
  readonly aside: {
    readonly title: 'Aparté'
    readonly outside: 'Hors du fil'
    readonly outsideWith: 'Hors du fil · {{agent}}, session à part'
    readonly costHint: 'Coût de l’aparté, compté dans celui de la conversation'
    readonly close: 'Fermer l’aparté'
    readonly answering: 'Réponse en cours…'
    readonly refused_one: 'L’agent a voulu modifier quelque chose : refusé, l’aparté est en lecture seule.'
    readonly refused_other: 'L’agent a voulu modifier quelque chose ({{count}} fois) : refusé, l’aparté est en lecture seule.'
    readonly refused_many: 'L’agent a voulu modifier quelque chose ({{count}} fois) : refusé, l’aparté est en lecture seule.'
    readonly addToThread: 'Ajouter au fil'
    readonly placeholder: 'Une question à côté, sans rien ajouter à la conversation…'
    readonly placeholderMore: 'Une autre question à côté…'
    readonly question: 'Question en aparté'
    readonly withContext: 'Joindre l’échange récent'
    readonly ask: 'Demander'
    readonly error: {
      readonly busy: 'L’aparté répond encore : attendez sa réponse.'
      readonly needsAction: '{{agent}} attend une action (connexion, dossier à approuver…) : réglez-la dans la conversation, puis reposez la question.'
      readonly stopped: 'L’agent de l’aparté s’est arrêté.'
    }
  }
  readonly roleWork: {
    readonly brief: 'Consigne du rôle'
    readonly readOnly: 'lecture seule'
    readonly readOnlyRequested: 'lecture seule demandée'
    readonly readOnlyRequestedHint: 'L’agent de cette conversation écrit sans demander d’autorisation : la lecture seule lui est seulement demandée, et Bobine vérifie le dossier après chaque tour.'
    readonly writes: 'écrit du code'
    readonly byAgent: 'proposé par l’agent'
    readonly prompt: 'Consigne'
    readonly hides: 'Rôle du projet : il remplace le rôle {{scopes}} du même nom.'
    readonly titleBadge: 'Rôle : {{label}}'
    readonly scope: {
      readonly builtin: 'fourni'
      readonly user: 'personnel'
      readonly project: 'du projet'
    }
    readonly menu: {
      readonly title: 'Rôles'
      readonly byDescription: 'Rôles dont la description correspond'
      readonly hint: 'Votre demande partira dans sa propre conversation'
      readonly all_one: 'Tous les rôles ({{count}})'
      readonly all_many: 'Tous les rôles ({{count}})'
      readonly all_other: 'Tous les rôles ({{count}})'
      readonly option: '{{label}} : {{description}}'
      readonly project: 'Rôle du projet (vient du dépôt)'
      readonly new: 'Nouveau rôle…'
      readonly newNamed: 'Nouveau rôle « {{name}} »'
      readonly manage: 'Gérer'
    }
    readonly invite: {
      readonly title: 'Confiez ce travail à un rôle'
      readonly text: 'Un expert sécu, un reviewer, un architecte… créé une fois, appelé avec @, qui travaille dans sa propre conversation.'
      readonly create: 'Créer un rôle'
      readonly hide: 'Ne plus montrer'
    }
    readonly token: { readonly remove: 'Retirer {{label}}' }
    readonly destination: {
      readonly reply: 'Répondra à <strong>{{label}}</strong>, dans le même travail'
      readonly replyToken: 'suite du travail'
      readonly one: 'Sera confié à <strong>{{label}}</strong>, dans sa propre conversation'
      readonly many_one: 'Sera confié à <strong>{{count}} rôle</strong>, un travail chacun, en parallèle'
      readonly many_many: 'Sera confié à <strong>{{count}} rôles</strong>, un travail chacun, en parallèle'
      readonly many_other: 'Sera confié à <strong>{{count}} rôles</strong>, un travail chacun, en parallèle'
      readonly sameFolder: 'dans ce dossier'
      readonly worktree: 'son worktree'
      readonly attachments: 'Les pièces jointes ne partent pas aux rôles : retirez-les, ou envoyez sans rôle.'
      readonly empty: 'Écrivez votre demande après le rôle : c’est elle qui part.'
      readonly sending: 'Lancement…'
      readonly failed: '{{label}} n’est pas parti : {{error}}'
      readonly opinionOne: 'Sera confié à <strong>{{label}}</strong>, pour un <strong>avis</strong>, dans sa propre conversation'
      readonly opinionMany_one: 'Sera confié à <strong>{{count}} rôle</strong>, pour un <strong>avis</strong> : un travail chacun, en parallèle'
      readonly opinionMany_many: 'Sera confié à <strong>{{count}} rôles</strong>, pour un <strong>avis</strong> : un travail chacun, en parallèle'
      readonly opinionMany_other: 'Sera confié à <strong>{{count}} rôles</strong>, pour un <strong>avis</strong> : un travail chacun, en parallèle'
      readonly opinionSeesOne_one: 'voit la modification non commitée'
      readonly opinionSeesOne_many: 'voit les {{count}} modifications non commitées'
      readonly opinionSeesOne_other: 'voit les {{count}} modifications non commitées'
      readonly opinionSeesMany_one: 'voient la modification non commitée'
      readonly opinionSeesMany_many: 'voient les {{count}} modifications non commitées'
      readonly opinionSeesMany_other: 'voient les {{count}} modifications non commitées'
    }
    readonly state: {
      readonly running: 'au travail'
      readonly waiting: 'attend votre accord'
      readonly unread: 'a répondu'
      readonly stopped: 'arrêté'
      readonly done: 'a répondu'
      readonly error: 'en erreur'
    }
    readonly report: {
      readonly done: '{{role}} a répondu — {{title}}'
      readonly stopped: '{{role}} a été arrêté — {{title}}'
      readonly error: '{{role}} est en erreur — {{title}}'
      readonly saveAsRole: 'Enregistrer comme rôle…'
    }
  }
  readonly review: {
    readonly action: 'Faire relire…'
    readonly actionTip: 'Faire relire : le Code reviewer relit ces modifications sans rien modifier ; ses remarques arrivent dans le fil et sur le diff'
    readonly error: {
      readonly noGit: 'Relecture impossible : le dossier de la conversation n’est pas dans un dépôt git.'
      readonly busy: 'La conversation répond encore : attendez la fin de sa réponse pour la faire relire.'
      readonly reviewer: 'Une relecture ne se fait pas relire.'
      readonly nothing: 'Rien à relire : aucune modification dans ce dossier.'
      readonly notReviewer: 'Cette conversation n’est pas une relecture.'
      readonly noRole: 'Le rôle Code reviewer est introuvable.'
      readonly reviewing: 'Une relecture de « {{title}} » est déjà en cours : attendez sa fin.'
      readonly listFailed: 'La relecture n’a pas pu lister les fichiers à relire (git n’a pas répondu à temps). Réessayez.'
    }
    readonly title: 'Relecture : {{title}}'
    readonly dialog: {
      readonly title: 'Faire relire « {{title}} »'
      readonly description: 'Le Code reviewer relit ce travail sans rien modifier ; ses remarques arrivent dans le fil et sur le diff.'
      readonly scopeBranch: 'À relire : la branche {{branch}}, commits et modifications non commitées.'
      readonly scopeUncommitted: 'À relire : les modifications non commitées du dossier.'
      readonly focus: 'Points à surveiller (facultatif)'
      readonly placeholder: 'Par exemple : la gestion des erreurs réseau'
      readonly suggested: 'Agent et modèle de la conversation relue : à confirmer ou changer.'
      readonly cost: 'La relecture est une conversation de plus : son coût s’affiche sur sa carte.'
      readonly launch: 'Lancer la relecture'
      readonly launching: 'Lancement…'
      readonly suggestedOther: 'Autre que celui de la conversation ({{model}}) : un regard neuf trouve davantage.'
      readonly costChanges: 'Ce modèle n’est pas gratuit, celui de la conversation l’est : la relecture peut coûter.'
    }
    readonly card: {
      readonly running: 'Relecture en cours par {{agent}}'
      readonly reported_one: 'Relecture par {{agent}} : {{count}} remarque'
      readonly reported_many: 'Relecture par {{agent}} : {{count}} remarques'
      readonly reported_other: 'Relecture par {{agent}} : {{count}} remarques'
      readonly none: 'Relecture par {{agent}} : rien à signaler'
      readonly silent: '{{agent}} a relu sans rendre de remarques structurées : sa réponse est dans sa conversation.'
      readonly failed: 'Relecture impossible : {{error}}'
      readonly changed: 'Le dossier a changé pendant la relecture (relecteur, cette conversation ou vous) : vérifiez la vue Git ; les lignes citées ont pu bouger.'
      readonly scopeBranch: 'Branche depuis {{base}}'
      readonly scopeUncommitted: 'Modifications non commitées'
      readonly files_one: '{{count}} fichier'
      readonly files_many: '{{count}} fichiers'
      readonly files_other: '{{count}} fichiers'
      readonly open: 'Ouvrir la relecture'
      readonly showNotes: 'Voir sur le diff'
      readonly severe_one: '{{count}} haute'
      readonly severe_many: '{{count}} hautes'
      readonly severe_other: '{{count}} hautes'
      readonly scopeCommit: 'Dernier commit {{base}}'
    }
    readonly severity: { readonly high: 'Haute'; readonly medium: 'Moyenne'; readonly low: 'Basse' }
    readonly notes: {
      readonly title: 'Remarques de la relecture'
      readonly remove: 'Retirer la remarque'
      readonly line: '{{file}}, ligne {{line}}'
      readonly lines: '{{file}}, lignes {{from}} à {{to}}'
    }
    readonly export_one: 'Relecture « {{title}} » : {{count}} remarque'
    readonly export_many: 'Relecture « {{title}} » : {{count}} remarques'
    readonly export_other: 'Relecture « {{title}} » : {{count}} remarques'
    readonly ask: {
      readonly branch: 'Relis la branche {{branch}}.'
      readonly uncommitted_one: 'Relis les modifications non commitées ({{count}} fichier).'
      readonly uncommitted_many: 'Relis les modifications non commitées ({{count}} fichiers).'
      readonly uncommitted_other: 'Relis les modifications non commitées ({{count}} fichiers).'
      readonly uncommittedOf_one: 'Relis les modifications non commitées de « {{title}} » ({{count}} fichier).'
      readonly uncommittedOf_many: 'Relis les modifications non commitées de « {{title}} » ({{count}} fichiers).'
      readonly uncommittedOf_other: 'Relis les modifications non commitées de « {{title}} » ({{count}} fichiers).'
      readonly focus: 'Points à surveiller : {{focus}}'
      readonly commit_one: 'Relis le dernier commit {{commit}} ({{count}} fichier).'
      readonly commit_many: 'Relis le dernier commit {{commit}} ({{count}} fichiers).'
      readonly commit_other: 'Relis le dernier commit {{commit}} ({{count}} fichiers).'
      readonly commits: 'Relis {{commits}} de cette conversation ({{files}}, {{range}}).'
      readonly commitsDirty: 'Relis le non commité et {{commits}} de cette conversation ({{files}}, {{range}}).'
    }
    readonly fileDiff: '{{path}} depuis {{since}}'
    readonly scope: {
      readonly commits_one: '{{count}} commit'
      readonly commits_many: '{{count}} commits'
      readonly commits_other: '{{count}} commits'
      readonly range: '{{from}}..{{to}}'
      readonly rangeFromStart: 'du premier commit à {{to}}'
      readonly since: 'depuis {{from}}'
      readonly sinceStart: 'depuis le premier commit'
    }
    readonly fileDiffReviewed: '{{path}} · version relue ({{range}})'
    readonly fileChangedSince: 'Corrigé depuis la relecture : voici ce qui a été relu.'
    readonly fileUnchanged: 'Pas modifié dans ce qui a été relu : voici les lignes citées, telles qu’elles sont.'
    readonly read: {
      readonly line: 'Relu : {{what}}'
      readonly clean: 'Rien à signaler · relu : {{what}}'
    }
    readonly what: {
      readonly conversation_one: 'le commit de cette conversation, {{files}}'
      readonly conversation_many: 'les {{count}} commits de cette conversation, {{files}}'
      readonly conversation_other: 'les {{count}} commits de cette conversation, {{files}}'
      readonly reviewed_one: 'le commit fait depuis la dernière relecture, {{files}}'
      readonly reviewed_many: 'les {{count}} commits faits depuis la dernière relecture, {{files}}'
      readonly reviewed_other: 'les {{count}} commits faits depuis la dernière relecture, {{files}}'
      readonly again_one: 'nouvelle relecture du commit de cette conversation, {{files}}'
      readonly again_many: 'nouvelle relecture des {{count}} commits de cette conversation, {{files}}'
      readonly again_other: 'nouvelle relecture des {{count}} commits de cette conversation, {{files}}'
      readonly fallback_one: 'le dernier commit (début de la conversation introuvable), {{files}}'
      readonly fallback_many: 'les {{count}} derniers commits (début de la conversation introuvable), {{files}}'
      readonly fallback_other: 'les {{count}} derniers commits (début de la conversation introuvable), {{files}}'
      readonly dirty: 'les modifications non commitées et {{what}}'
      readonly commit: 'le commit {{commit}}, {{files}}'
      readonly branch: 'la branche depuis {{base}}, {{files}}'
      readonly uncommitted: 'les modifications non commitées, {{files}}'
      readonly shallow: 'historique partiel du dépôt'
      readonly submodules_one: '{{count}} sous-module non relu'
      readonly submodules_many: '{{count}} sous-modules non relus'
      readonly submodules_other: '{{count}} sous-modules non relus'
      readonly rangeTip: 'Commits relus : {{range}}'
    }
    readonly fileCurrent: 'Version actuelle, corrections comprises.'
    readonly fileShowCurrent: 'Voir la version actuelle'
    readonly fileShowReviewed: 'Revoir la version relue'
    readonly fileRangeMissing: 'Plage relue introuvable (historique réécrit ?) : le fichier contre le dernier commit.'
  }
  readonly scheduled: {
    readonly title: 'Tâches planifiées'
    readonly intro: 'À l’heure dite, Bobine ouvre une nouvelle conversation et envoie la consigne. Vous êtes prévenu à la fin ; l’exécution est rangée dans la barre latérale.'
    readonly openOnly: 'Les tâches ne tournent que lorsque Bobine est ouverte. Les échéances manquées (Mac en veille, app fermée) ne sont pas rejouées une à une : une tâche réglée pour les rattraper s’exécute une seule fois, au retour.'
    readonly keepAwake: 'Pendant une exécution, « Empêcher la mise en veille » (Réglages › Général) garde le Mac éveillé.'
    readonly new: 'Nouvelle tâche'
    readonly empty: 'Aucune tâche planifiée'
    readonly list: 'Tâches'
    readonly schedule: {
      readonly once: 'Le {{date}}'
      readonly daily: 'Chaque jour à {{time}}'
      readonly weekdays: 'Du lundi au vendredi à {{time}}'
      readonly interval_one: 'Toutes les heures'
      readonly interval_many: 'Toutes les {{count}} heures'
      readonly interval_other: 'Toutes les {{count}} heures'
    }
    readonly next: 'Prochaine : {{date}}'
    readonly paused: 'En pause'
    readonly noNext: 'Aucune échéance à venir'
    readonly worktree: 'Nouveau worktree'
    readonly estimate_one: '≈ {{cost}} par exécution (dernière)'
    readonly estimate_many: '≈ {{cost}} par exécution ({{count}} dernières)'
    readonly estimate_other: '≈ {{cost}} par exécution ({{count}} dernières)'
    readonly noEstimate: 'Coût inconnu tant qu’elle n’a pas tourné'
    readonly cap: 'Plafond : {{cap}}'
    readonly capBoth: 'Plafond : {{amount}} ou {{tokens}}'
    readonly capAmount: '{{amount}} (devise de l’agent)'
    readonly noCap: 'Plafond des réglages'
    readonly runs: 'Dernières exécutions'
    readonly noRuns: 'Pas encore lancée.'
    readonly outcome: {
      readonly running: 'En cours'
      readonly done: 'Terminée'
      readonly error: 'En erreur'
      readonly capped: 'Arrêtée au plafond'
      readonly failed: 'Lancement impossible'
      readonly skipped: 'Sautée : la précédente tournait encore'
      readonly missed: 'Manquée'
      readonly stopped: 'Interrompue'
    }
    readonly manual: 'à la main'
    readonly catchUp: 'rattrapage'
    readonly setupNotApproved: 'préparation non autorisée'
    readonly missedCount_one: '{{count}} échéance manquée'
    readonly missedCount_many: '{{count}} échéances manquées'
    readonly missedCount_other: '{{count}} échéances manquées'
    readonly open: 'Ouvrir'
    readonly openTip: 'Ouvrir la conversation de cette exécution'
    readonly actions: {
      readonly runNow: 'Lancer maintenant'
      readonly pause: 'Mettre en pause'
      readonly resume: 'Reprendre'
      readonly edit: 'Modifier'
      readonly delete: 'Supprimer'
      readonly confirmDelete: 'Supprimer « {{name}} » et l’historique de ses exécutions ? Les conversations déjà lancées restent dans la barre latérale.'
      readonly cancel: 'Annuler'
      readonly more: 'Plus d’actions'
    }
    readonly form: {
      readonly titleNew: 'Nouvelle tâche planifiée'
      readonly titleEdit: 'Modifier la tâche'
      readonly name: 'Nom'
      readonly namePlaceholder: 'D’après la consigne'
      readonly instruction: 'Consigne'
      readonly instructionPlaceholder: 'Ce que l’agent doit faire à chaque exécution'
      readonly folder: 'Dossier'
      readonly chooseFolder: 'Choisir…'
      readonly noFolder: 'Aucun dossier choisi'
      readonly agent: 'Agent'
      readonly frequency: 'Fréquence'
      readonly kind: {
        readonly once: 'Une fois'
        readonly daily: 'Chaque jour'
        readonly weekdays: 'Jours de semaine'
        readonly interval: 'Toutes les N heures'
      }
      readonly at: 'Date et heure'
      readonly time: 'Heure'
      readonly hours: 'Toutes les (heures)'
      readonly worktree: 'Chaque exécution dans un nouveau worktree'
      readonly worktreeHint: 'Le dossier doit être un dépôt git ; les modifications restent sur une branche à part.'
      readonly catchUp: 'Rattraper une échéance manquée (une seule exécution)'
      readonly capTitle: 'Plafond par exécution'
      readonly capHint: 'Le tour s’arrête au plafond et la conversation attend votre accord. Montant dans la devise de l’agent (Bobcoins pour Bob) ; jetons, cache compris, quand l’agent ne donne pas de coût. Vide : le plafond des réglages.'
      readonly capAmount: 'Montant'
      readonly capTokens: 'Jetons, cache compris'
      readonly permissions: 'Une exécution planifiée n’accorde rien de plus qu’une conversation ordinaire : une demande d’autorisation attend votre réponse et vous prévient.'
      readonly save: 'Enregistrer'
      readonly cancel: 'Annuler'
      readonly pastDate: 'Cette date est déjà passée.'
      readonly noCapWarning: 'Coût inconnu et jusqu’à {{count}} exécutions par jour : fixez un plafond pour borner la dépense.'
      readonly changeFolder: 'Changer…'
      readonly recent: 'Dossiers récents'
      readonly otherFolder: 'Autre dossier…'
      readonly current: 'conversation ouverte'
    }
    readonly error: {
      readonly alreadyRunning: 'Une exécution de cette tâche tourne encore.'
      readonly folderMissing: 'Dossier introuvable : {{folder}}'
      readonly notifyTitle: 'Tâche planifiée « {{name}} » non lancée'
    }
    readonly perDay: '≈ {{cost}} par jour'
    readonly emptyHint: 'Une consigne qui part toute seule : une fois, chaque jour ou toutes les N heures.'
  }
  readonly turnSummary: {
    readonly fileCount_one: '{{count}} fichier'
    readonly fileCount_many: '{{count}} fichiers'
    readonly fileCount_other: '{{count}} fichiers'
    readonly waited: '{{duration}} à vous attendre'
    readonly working: 'Travaille encore…'
    readonly openChanges: 'Voir dans Modifications (toute la conversation)'
  }
  readonly workCard: {
    readonly pendingLine: 'Sa réponse s’affichera à la fin de la réponse de {{agent}}.'
    readonly silentLine: 'Pas de réponse pour cette demande : rien n’est parti, ou la réponse s’est perdue. « Relancer » la renvoie.'
    readonly goneLine: 'Sa conversation a été supprimée : plus aucune action ici, et sa réponse ne part plus à {{agent}}.'
    readonly nowOther: '{{target}}…'
    readonly nowFetch: 'Consulte {{target}}…'
    readonly nowExecute: 'Lance {{target}}…'
    readonly nowSearch: 'Cherche : {{target}}…'
    readonly nowEdit: 'Modifie {{target}}…'
    readonly nowRead: 'Lit {{target}}…'
    readonly factFetch: 'A consulté {{target}}'
    readonly factExecute: 'A lancé {{target}}'
    readonly factSearch: 'A cherché : {{target}}'
    readonly factEdit: 'A modifié {{target}}'
    readonly factRead: 'A lu {{target}}'
    readonly working: 'Travaille…'
    readonly relayed: 'Transmise'
    readonly relayedAt: 'Transmise · {{time}}'
    readonly relayPendingLast: 'Dernière réponse pas encore transmise à {{agent}} — elle le sera avec votre prochain message'
    readonly applyMessageTitled: 'Applique la proposition de {{role}} : « {{title}} ».'
    readonly readOnly: 'lecture seule · dans ce dossier'
    readonly readOnlyRequested: 'lecture seule demandée · dans ce dossier'
    readonly readOnlyRequestedHint: 'L’agent de ce travail écrit sans demander : la lecture seule lui est demandée, Bobine vérifie à la fin de chaque réponse.'
    readonly inBranch: 'écrit dans sa branche'
    readonly inFolder: 'écrit dans ce dossier'
    readonly state: {
      readonly running: 'en cours'
      readonly starting: 'démarre'
      readonly waiting: 'attend votre accord'
      readonly replied: 'a répondu · {{time}}'
      readonly silent: 'sans réponse'
      readonly answered: 'a répondu'
      readonly stopped: 'arrêté'
      readonly error: 'en erreur'
      readonly gone: 'conversation supprimée'
      readonly clean: 'rien à signaler · {{time}}'
    }
    readonly elapsed: 'Temps écoulé : {{time}}'
    readonly waitingLine: 'Attend votre réponse dans sa conversation.'
    readonly stop: 'Arrêter'
    readonly stopLabel: 'Arrêter ce travail (l’agent principal continue)'
    readonly open: 'Ouvrir sa conversation'
    readonly readMore: 'Lire la suite'
    readonly collapse: 'Replier'
    readonly cut: 'Réponse coupée à {{shown}} caractères sur {{total}} : la suite est dans sa conversation.'
    readonly noReply: 'Pas de réponse écrite.'
    readonly stoppedLine: 'Arrêté avant la fin de sa réponse.'
    readonly apply: 'Demander à {{agent}} d’appliquer cette réponse'
    readonly applyMessage: 'Applique la proposition de {{role}}.'
    readonly reply: 'Répondre à {{role}}'
    readonly retry: 'Relancer'
    readonly retryLabel: 'Relancer la même demande à {{role}}'
    readonly changes: 'Voir les modifications'
    readonly mainAgent: 'l’agent principal'
    readonly relayPending: 'Pas encore transmise à {{agent}} — elle le sera avec votre prochain message'
    readonly relayDone: 'Transmise à {{agent}}'
    readonly relayDoneAt: 'Transmise à {{agent}} · {{time}}'
    readonly notice: {
      readonly replyFailed: 'Votre message à {{role}} n’est pas parti : l’erreur est dite dans sa conversation.'
    }
    readonly error: {
      readonly tooLong: 'Message trop long (un million de caractères au plus).'
      readonly gone: 'Ce travail n’existe plus, ou n’est plus rattaché à cette conversation.'
      readonly notRetryable: 'Ce travail a répondu ou travaille encore : rien à relancer.'
    }
    readonly agentNote: 'Message de {{agent}} · {{time}}'
    readonly relayPendingWake: 'Pas encore transmise à {{agent}} — elle le sera quand ses travaux auront tous répondu, ou avec votre prochain message'
    readonly otherAgent: 'un autre {{agent}}'
    readonly review: 'Faire relire'
    readonly reviewLabel: 'Faire relire la branche de ce travail'
    readonly brief: 'Consigne du travail'
    readonly from: 'part de {{base}} {{commit}}'
    readonly dirty_one: '{{count}} modification non commitée'
    readonly dirty_other: '{{count}} modifications non commitées'
    readonly dirty_many: '{{count}} modifications non commitées'
    readonly fix: 'Demander à {{agent}} de corriger'
    readonly fixMessage: 'Corrige les remarques de {{role}}.'
    readonly fixMessageWork: 'Fais corriger par « {{work}} » les remarques de {{role}} sur sa branche.'
    readonly showDiff: 'Voir sur le diff'
    readonly readOnlyBranch: 'lecture seule · dans la branche relue'
    readonly findings: {
      readonly label: 'Remarques de {{role}}'
      readonly where: 'Voir {{place}} sur le diff'
    }
    readonly fixRequested: 'Correction demandée'
    readonly fixRequestedAt: 'Correction demandée · {{time}}'
    readonly fixWork: 'Faire corriger « {{work}} »'
    readonly modelQuota: 'Le modèle {{model}} n’a pas répondu : son quota gratuit est épuisé.'
    readonly modelRefused: 'Le modèle {{model}} n’a pas répondu.'
    readonly cue: { readonly modelRefused: 'modèle refusé'; readonly quota: 'quota épuisé' }
    readonly modelRetry: 'Le message repartira avec le modèle choisi.'
    readonly modelChangeFailed: 'Le modèle n’a pas pu être changé : {{error}}'
    readonly script_one: 'un script {{program}} ({{count}} ligne)'
    readonly script_many: 'un script {{program}} ({{count}} lignes)'
    readonly script_other: 'un script {{program}} ({{count}} lignes)'
  }
  readonly workCue: {
    readonly replied: 'a répondu'
    readonly finished: 'a répondu'
    readonly several_one: '{{count}} travail a répondu'
    readonly several_many: '{{count}} travaux ont répondu'
    readonly several_other: '{{count}} travaux ont répondu'
    readonly show: 'Voir'
    readonly showTip: 'Faire défiler jusqu’à la carte'
  }
  readonly cap: {
    readonly more_one: '⋯ {{n}} ligne de plus'
    readonly more_other: '⋯ {{n}} lignes de plus'
    readonly more_many: '⋯ {{n}} lignes de plus'
    readonly moreRemoved_one: '⋯ {{n}} ligne retirée de plus'
    readonly moreRemoved_other: '⋯ {{n}} lignes retirées de plus'
    readonly moreRemoved_many: '⋯ {{n}} lignes retirées de plus'
    readonly moreAdded_one: '⋯ {{n}} ligne ajoutée de plus'
    readonly moreAdded_other: '⋯ {{n}} lignes ajoutées de plus'
    readonly moreAdded_many: '⋯ {{n}} lignes ajoutées de plus'
    readonly hiddenStart_one: '{{n}} première ligne masquée ({{size}} au total)'
    readonly hiddenStart_other: '{{n}} premières lignes masquées ({{size}} au total)'
    readonly hiddenStart_many: '{{n}} premières lignes masquées ({{size}} au total)'
    readonly hiddenChars: 'Début masqué ({{size}} au total)'
    readonly showAll: 'Afficher tout'
    readonly showing: 'Affichage… {{done}} / {{total}}'
    readonly shown_one: '{{n}} ligne affichée'
    readonly shown_other: '{{n}} lignes affichées'
    readonly shown_many: '{{n}} lignes affichées'
    readonly copyAll: 'Copier tout'
    readonly openFailed: 'Ouverture impossible : {{error}}'
    readonly foundHidden: 'Trouvé dans le contenu masqué'
  }
  readonly help: {
    readonly title: 'Aide de Bobine'
    readonly nav: 'Sommaire de l’aide'
    readonly search: {
      readonly placeholder: 'Rechercher'
      readonly label: 'Rechercher dans l’aide'
      readonly empty: 'Aucune page ne contient ces mots.'
      readonly keys: '↑↓ résultats · ↩ ouvrir · Échap effacer'
    }
    readonly link: 'Aide : {{section}}'
    readonly howItWorks: 'Comment ça marche'
  }
  readonly tips: {
    readonly label: 'Astuce de Bobine'
    readonly learnMore: 'En savoir plus'
    readonly never: 'Ne plus montrer'
    readonly close: 'Fermer pour aujourd’hui'
    readonly aside: {
      readonly text: 'Une question à côté sans interrompre l’agent : <kbd>/btw</kbd> ou <kbd>⇧⌘A</kbd>'
      readonly try: 'Essayer'
    }
    readonly context: {
      readonly text: 'Contexte plein à {{percent}} % : l’agent oubliera bientôt le début. Repartir d’un résumé ?'
    }
    readonly review: {
      readonly text: 'Gros changement : le faire relire par un autre agent avant de fusionner ?'
    }
    readonly scheduled: {
      readonly text: 'Même message, trois jours différents. En faire une tâche planifiée ?'
      readonly plan: 'Planifier…'
    }
  }
  readonly homeTip: {
    readonly label: 'Astuce'
    readonly try: 'Essayer'
    readonly learn: 'Voir comment'
    readonly roundtable: {
      readonly text: 'Une question délicate ? Posez-la à plusieurs modèles avec <kbd>/roundtable</kbd> : ils répondent sans se voir, puis la conversation en fait la synthèse'
    }
    readonly review: {
      readonly text: 'Un gros changement ? Faites-le relire par un autre agent ou un autre modèle, depuis l’onglet Modifications (<kbd>{{keys}}</kbd>)'
    }
    readonly restart: {
      readonly text: 'Une réponse ne vous va pas ? Au survol de votre message, Modifier ou Réessayer repart de là, dans une nouvelle branche'
    }
    readonly quick: {
      readonly text: 'Une idée en passant ? <kbd>{{keys}}</kbd> ouvre la fenêtre rapide depuis n’importe quelle app'
    }
    readonly help: { readonly text: 'Le guide de Bobine est à un raccourci : <kbd>{{keys}}</kbd>' }
    readonly annotate: {
      readonly text: 'Dans le navigateur intégré, annotez la page là où ça cloche : l’agent reçoit vos remarques, avec une capture'
    }
    readonly device: {
      readonly text: 'Voyez votre page comme sur un téléphone : le bouton Appareil du navigateur intégré change la taille de l’écran et le thème'
    }
  }
  readonly homeAway: {
    readonly label: 'Pendant votre absence :'
    readonly open: 'Ouvrir « {{title}} »'
    readonly request_one: '{{count}} conversation vous attend'
    readonly request_other: '{{count}} conversations vous attendent'
    readonly request_many: '{{count}} conversations vous attendent'
    readonly error_one: '{{count}} en erreur'
    readonly error_other: '{{count}} en erreur'
    readonly error_many: '{{count}} en erreur'
    readonly done_one: '{{count}} réponse à lire'
    readonly done_other: '{{count}} réponses à lire'
    readonly done_many: '{{count}} réponses à lire'
  }
  readonly onboarding: {
    readonly timeout: {
      readonly reply: 'L’agent n’a pas répondu au message d’essai'
      readonly authenticate: 'La connexion n’a pas abouti à temps'
    }
    readonly noReply: 'L’agent n’a rien répondu ({{reason}}).'
    readonly toolRefused: 'L’agent a voulu utiliser un outil : refusé pendant l’essai, qui s’est arrêté là.'
    readonly trialFolderName: 'essai'
    readonly steps: {
      readonly agent: 'Agent'
      readonly connect: 'Connexion'
      readonly folder: 'Dossier'
      readonly trial: 'Essai'
      readonly label: 'Étapes de l’accueil'
      readonly back: 'Revenir à l’étape {{step}}'
    }
    readonly skipAll: 'Passer l’accueil'
    readonly skipStep: 'Passer cette étape'
    readonly continue: 'Continuer'
    readonly cancel: 'Annuler'
    readonly retry: 'Réessayer'
    readonly otherAgent: 'Choisir un autre agent'
    readonly start: 'Commencer'
    readonly agent: {
      readonly title: 'Bienvenue dans Bobine'
      readonly subtitle: 'Quatre étapes courtes. Tout se change ensuite dans Réglages.'
      readonly found: 'trouvé'
      readonly missing: 'introuvable'
      readonly note: 'Un autre agent ACP s’ajoute dans Réglages › Agents.'
      readonly group: 'Agent'
      readonly noneSubtitle: 'Bobine pilote un agent de code installé sur ce Mac. Installez-en un, puis cherchez à nouveau.'
      readonly search: 'Chercher à nouveau'
      readonly stillNone: 'Toujours aucun agent trouvé.'
      readonly explore: 'Explorer sans agent'
    }
    readonly connect: {
      readonly title: 'Connecter {{agent}}'
      readonly checking: 'Vérification, sans aucun message au modèle…'
      readonly readyTitle: '{{agent}} est prêt'
      readonly readyText: 'Il a démarré en {{seconds}} s. L’essai vérifiera la réponse du modèle.'
      readonly cancelled: 'Vérification annulée. L’agent a été arrêté.'
    }
    readonly folder: {
      readonly title: 'Où travailler ?'
      readonly subtitle: 'L’agent lit et modifie les fichiers de ce dossier, avec votre accord.'
      readonly subtitleWithoutAsking: 'L’agent lit et modifie les fichiers de ce dossier sans demander d’autorisation : c’est son réglage par défaut.'
      readonly launchTitle: 'Le dossier demandé'
      readonly useLaunch: 'Utiliser ce dossier'
      readonly projectTitle: 'Un projet existant'
      readonly projectHelp: 'De préférence un dépôt git.'
      readonly choose: 'Choisir…'
      readonly trialTitle: 'Un dossier d’essai vide'
      readonly trialHelp: 'Pour découvrir sans rien toucher : {{path}}'
      readonly create: 'Créer'
    }
    readonly trial: {
      readonly title: '{{agent}} répond-il ?'
      readonly subtitle: 'Un message d’essai très court, pour vérifier que tout marche de bout en bout.'
      readonly toSend: 'Message à envoyer :'
      readonly outside: 'Le message part dans un dossier vide, hors de votre projet : l’agent ne voit aucun de vos fichiers.'
      readonly modelMissingTitle: '{{agent}} a pris un modèle absent de sa liste'
      readonly modelMissingText: 'Le modèle {{model}} n’est pas parmi ceux que {{agent}} propose : l’essai n’a rien envoyé. Choisissez un modèle, l’essai repart avec lui.'
      readonly modelMissingRequested: 'Celui de vos conversations, {{requested}}, n’a pas pu être pris pour l’essai non plus.'
      readonly chooseModel: 'Choisir un modèle'
      readonly modelMissingLater: 'Passez l’essai, puis choisissez un modèle dans la conversation : rien ne partira avant.'
      readonly model: 'Modèle : {{model}}'
      readonly send: 'Envoyer le message d’essai'
      readonly waiting: 'En attente de la réponse…'
      readonly waitingFor: '{{seconds}} s · {{max}} s au plus'
      readonly repliedTitle: '{{agent}} a répondu en {{seconds}} s'
      readonly toolRefused: 'Il a voulu utiliser un outil : refusé pendant l’essai.'
      readonly cancelled: 'Essai annulé. L’agent a été arrêté.'
      readonly modelMissed: 'Répondu avec {{model}}, pas {{requested}} (celui de vos conversations) : {{agent}} ne l’a pas pris pour cet essai.'
    }
    readonly error: {
      readonly missing: '{{agent}} est introuvable'
      readonly network: 'Réseau injoignable'
      readonly networkText: '{{agent}} n’a pas pu joindre son modèle. Vérifiez la connexion, le VPN ou le proxy.'
      readonly rateLimit: 'Trop de demandes'
      readonly rateLimitText: 'Le modèle fait patienter {{agent}}. Réessayez dans un moment.'
      readonly timeout: 'Pas de réponse à temps'
      readonly timeoutText: '{{agent}} a été arrêté. Le modèle est peut-être surchargé : réessayez, ou changez de modèle plus tard dans la conversation.'
      readonly crashed: '{{agent}} s’est arrêté'
      readonly crashedText: 'L’agent a quitté pendant l’essai. Rien n’a été modifié.'
      readonly failed: '{{agent}} n’a pas répondu'
      readonly details: 'Détails'
      readonly openLog: 'Ouvrir le journal'
    }
    readonly home: {
      readonly runTests: 'Lance les tests ({{command}})'
      readonly runTestsText: 'Lance les tests avec `{{command}}` et explique les échecs éventuels.'
      readonly gettingStarted: 'Premiers pas'
      readonly permissions: 'Autorisations'
      readonly help: 'Aide : ⌘?'
    }
    readonly unknownMethod: 'Méthode de connexion inconnue de l’agent.'
  }
  readonly memory: {
    readonly export: {
      readonly remember: 'Souvenir proposé : {{name}}'
      readonly forget: 'Oubli proposé : {{name}}'
      readonly titleUser: 'Mémoire — Vous'
      readonly titleProject: 'Mémoire — {{project}}'
    }
    readonly status: {
      readonly pending: 'en attente'
      readonly kept: 'retenu'
      readonly forgotten: 'oublié'
      readonly declined: 'non retenu'
    }
    readonly attach: {
      readonly title: 'Rattacher ces souvenirs à un dossier'
      readonly button: 'Rattacher'
    }
    readonly card: {
      readonly rememberTitle: 'Retenir ce souvenir ?'
      readonly forgetTitle: 'Oublier ce souvenir ?'
      readonly by: 'proposé par {{agent}}'
      readonly external: 'Proposé juste après la lecture {{source}}. Un contenu externe peut glisser des consignes à l’agent : vérifiez ce texte, il reviendra à chaque session de ce projet.'
      readonly command: 'Il contient une commande à exécuter.'
      readonly changed: 'Modifié depuis la proposition (le {{date}})'
      readonly replaces: 'Remplace « {{description}} », retenu le {{date}} :'
      readonly remember: 'Retenir'
      readonly forget: 'Oublier'
      readonly no: 'Non'
      readonly off: 'Mémoire désactivée'
      readonly settings: 'Réglages'
      readonly showAll_one: 'Tout afficher ({{count}} ligne)'
      readonly showAll_other: 'Tout afficher ({{count}} lignes)'
      readonly showAll_many: 'Tout afficher ({{count}} lignes)'
      readonly deletedSince: 'Supprimé depuis la proposition : « Retenir » le recrée.'
    }
    readonly decided: {
      readonly kept: 'Retenu :'
      readonly declined: 'Non retenu :'
      readonly forgotten: 'Oublié :'
      readonly view: 'Voir'
    }
    readonly scope: {
      readonly user: 'Vous · tous les projets'
      readonly project: 'Ce projet'
      readonly projectNamed: 'Ce projet · {{project}}'
    }
    readonly source: {
      readonly web: 'd’une page web'
      readonly webNamed: 'd’une page de {{host}}'
      readonly browser: 'd’une page du navigateur intégré'
      readonly mcp: 'd’un résultat du serveur MCP {{server}}'
      readonly attachment: 'd’une pièce jointe'
      readonly unknown: 'd’un contenu externe'
    }
    readonly type: {
      readonly user: 'Profil'
      readonly feedback: 'Préférence'
      readonly project: 'Projet'
      readonly reference: 'Référence'
    }
    readonly pill: 'Mémoire'
    readonly pillCount: 'Mémoire · {{count}}'
    readonly keyLocked: 'Bobine ne peut pas lire sa clé dans le trousseau : rien ne peut être retenu pour l’instant.'
  }
  readonly silenceBanner: {
    readonly title: 'L’agent n’a rien envoyé depuis {{minutes}} min'
    readonly detail: 'C’est normal pendant une longue commande ou une longue réflexion. Vous pouvez attendre, ou arrêter la réponse : la conversation est gardée.'
    readonly proxy: 'Un proxy est défini pour les agents ({{proxy}}) : s’il est injoignable, l’agent ne peut pas joindre son modèle. Vérifiez-le dans Réglages › Agents › Avancé.'
    readonly settings: 'Réglages réseau'
    readonly wait: 'Attendre'
    readonly stop: 'Arrêter'
    readonly networkStale: 'Les réglages réseau ont changé depuis le lancement de l’agent : relancez-le pour les appliquer. La conversation est gardée.'
    readonly restart: 'Relancer l’agent'
  }
  readonly appAlert: {
    readonly internal: {
      readonly title_one: 'Bobine a rencontré un problème interne'
      readonly title_many: 'Bobine a rencontré {{count}} problèmes internes'
      readonly title_other: 'Bobine a rencontré {{count}} problèmes internes'
      readonly detail: 'Bobine continue de fonctionner, mais la dernière action a pu échouer. Si quelque chose semble bloqué, quittez et rouvrez Bobine.'
    }
    readonly crashed: {
      readonly title: 'Bobine s’est arrêtée de façon inattendue la dernière fois'
      readonly detail: 'Vos conversations sont gardées. Un rapport a été rangé sur ce Mac ; rien n’a été envoyé. Il peut contenir des extraits de vos conversations, voire des secrets (fin du journal, mémoire de Bobine dans les fichiers .dmp) : relisez-le avant de le joindre.'
      readonly show: 'Afficher le rapport'
    }
    readonly close: 'Fermer'
  }
  readonly crashReport: {
    readonly intro: 'Rapport local de Bobine : rien n’a été envoyé.'
    readonly privacy: 'Attention : la fin du journal peut contenir des extraits de vos conversations, et les minidumps (.dmp) une copie de la mémoire de Bobine au moment du plantage (conversations, voire clés ou jetons). Relisez avant de joindre, et ne donnez les .dmp qu’à quelqu’un de confiance.'
    readonly stopped: 'Lancement arrêté sans quitter : {{startedAt}} (pid {{pid}}, version {{version}})'
    readonly seen: 'Vu au lancement suivant : {{at}}'
    readonly dumps: 'Minidumps copiés : {{count}}'
    readonly logTail: '--- Fin du journal ({{lines}} dernières lignes) ---'
    readonly noLog: '(journal absent)'
    readonly unknown: 'inconnu'
  }
  readonly profile: {
    readonly readOnly: {
      readonly notice: 'Ce profil vient d’une version plus récente de Bobine. Celle-ci peut afficher vos conversations, mais pas en enregistrer : mettez Bobine à jour pour continuer.'
      readonly line: 'Lecture seule : cette version ne peut pas enregistrer.'
      readonly update: 'Mettre à jour Bobine'
      readonly refused: 'Lecture seule : cette version de Bobine ne peut pas enregistrer ce profil. Mettez Bobine à jour pour continuer.'
      readonly scheduled: 'Lecture seule : les tâches planifiées ne se lancent pas avec cette version de Bobine.'
      readonly noticeUnreadable: 'La version de ce profil est illisible : par prudence, Bobine l’ouvre sans rien y enregistrer. Vos conversations se relisent ; mettez Bobine à jour pour continuer.'
      readonly refusedShort: 'Cette version ne peut pas modifier ce profil.'
    }
    readonly notice: {
      readonly settingsDamaged: 'Vos réglages étaient illisibles : ils ont été mis de côté, et Bobine repart des réglages par défaut.'
      readonly approvalsDamaged: 'Les autorisations retenues étaient illisibles : elles ont été mises de côté. Bobine vous les redemandera.'
      readonly historyDamaged_one: 'Une partie de l’historique était illisible : elle a été mise de côté.'
      readonly historyDamaged_many: 'Une partie de l’historique était illisible : elle a été mise de côté.'
      readonly historyDamaged_other: 'Une partie de l’historique était illisible : elle a été mise de côté.'
      readonly indexRebuilt_one: 'La liste des conversations était illisible : elle a été refaite à partir de la conversation trouvée sur le disque.'
      readonly indexRebuilt_many: 'La liste des conversations était illisible : elle a été refaite à partir des {{count}} conversations trouvées sur le disque.'
      readonly indexRebuilt_other: 'La liste des conversations était illisible : elle a été refaite à partir des {{count}} conversations trouvées sur le disque.'
      readonly found_one: 'Une conversation absente de la liste a été retrouvée sur le disque.'
      readonly found_many: '{{count}} conversations absentes de la liste ont été retrouvées sur le disque.'
      readonly found_other: '{{count}} conversations absentes de la liste ont été retrouvées sur le disque.'
      readonly restored: 'Sauvegarde du {{date}} restaurée. Ce qu’il y avait avant est gardé à côté.'
      readonly restoreFailed: 'La sauvegarde n’a pas pu être restaurée : {{reason}}. Rien n’a changé.'
      readonly unsavedAtQuit_one: 'Au dernier arrêt, {{reason}} : les derniers messages de {{names}} n’ont pas pu être enregistrés.'
      readonly unsavedAtQuit_many: 'Au dernier arrêt, {{reason}} : les derniers messages de {{names}} n’ont pas pu être enregistrés.'
      readonly unsavedAtQuit_other: 'Au dernier arrêt, {{reason}} : les derniers messages de {{names}} n’ont pas pu être enregistrés.'
      readonly details: 'Détails'
      readonly dismiss: 'Fermer l’avis'
      readonly unreadable_one: 'Un fichier du profil n’a pas pu être lu : Bobine le laisse tel quel et n’y écrira pas avant le prochain lancement.'
      readonly unreadable_many: 'Des fichiers du profil n’ont pas pu être lus : Bobine les laisse tels quels et n’y écrira pas avant le prochain lancement.'
      readonly unreadable_other: 'Des fichiers du profil n’ont pas pu être lus : Bobine les laisse tels quels et n’y écrira pas avant le prochain lancement.'
      readonly restoreInterrupted: 'La restauration de la dernière fois a été interrompue : tout a été remis comme avant.'
    }
    readonly error: {
      readonly diskFull: 'le disque est plein'
      readonly noPermission: 'Bobine n’a pas le droit d’écrire dans ce dossier'
      readonly other: 'une erreur est survenue'
    }
    readonly names: {
      readonly one: '« {{a}} »'
      readonly two: '« {{a}} » et « {{b}} »'
      readonly three: '« {{a}} », « {{b}} » et « {{c}} »'
      readonly count_one: '{{count}} conversation'
      readonly count_many: '{{count}} conversations'
      readonly count_other: '{{count}} conversations'
    }
    readonly quit: {
      readonly title_one: '{{names}} n’est pas enregistrée'
      readonly title_many: '{{names}} ne sont pas enregistrées'
      readonly title_other: '{{names}} ne sont pas enregistrées'
      readonly detail_one: '{{reason}} : ses derniers messages seraient perdus. Libérez de la place, puis réessayez.'
      readonly detail_many: '{{reason}} : leurs derniers messages seraient perdus. Libérez de la place, puis réessayez.'
      readonly detail_other: '{{reason}} : leurs derniers messages seraient perdus. Libérez de la place, puis réessayez.'
      readonly retry: 'Réessayer'
      readonly discard_one: 'Quitter sans l’enregistrer'
      readonly discard_many: 'Quitter sans les enregistrer'
      readonly discard_other: 'Quitter sans les enregistrer'
      readonly diskFull: 'Le disque est plein'
      readonly failed: 'L’enregistrement a échoué'
    }
    readonly trashNotice: 'La session de cette conversation a été supprimée chez {{agent}} : elle continuera dans une session neuve, qui reçoit l’échange d’avant en texte.'
    readonly trash: {
      readonly alreadyThere: 'Cette conversation est déjà dans l’historique.'
      readonly missing: 'Cette conversation n’est plus dans la corbeille.'
    }
    readonly backup: {
      readonly insideProfile: 'Choisissez un dossier hors du dossier de données de Bobine.'
      readonly failed: 'La sauvegarde n’a pas pu se faire : {{reason}}. Rien n’a été gardé à moitié.'
    }
  }
  readonly approvalRules: {
    readonly card: {
      readonly toggle: 'Pour tous les projets'
      readonly toggleTools: 'Bobine, Bob IDE, Bob Shell'
      readonly prefixLabel: 'Commande, ou début de commande'
      readonly partsLabel: 'Bob compare chaque partie de cette commande à ses listes : choisissez celles à régler.'
      readonly partLabel: 'Partie {{n}}'
      readonly partInclude: 'Inclure la partie {{n}}'
      readonly prefixHint: 'Toute commande qui commence ainsi passera sans demander (ou sera refusée), dans tous vos projets.'
      readonly oneWord: 'Un seul mot : toute commande `{{word}}` passerait, y compris `{{example}}` ou un script qui en lance d’autres. Préférez la commande entière.'
      readonly firstTime: 'Première commande autorisée partout : Bobine active aussi « Commandes de la liste » pour tous les projets, comme la case Execute de Bob IDE (à partir de la prochaine conversation). Les commandes de lecture que Bob autorise d’office (`cat`, `ls`, `git status`…) passeront alors aussi sans demander.'
      readonly seeList: 'Voir la liste'
      readonly executeForbidden: 'Votre organisation interdit d’approuver les commandes sans demander : Bob demandera quand même.'
      readonly allow: 'Autoriser partout'
      readonly deny: 'Refuser partout'
      readonly nothingSelected: 'Choisissez au moins une partie.'
      readonly allowedDone_one: '{{command}} autorisée pour tous les projets'
      readonly allowedDone_many: '{{command}} autorisées pour tous les projets'
      readonly allowedDone_other: '{{command}} autorisées pour tous les projets'
      readonly deniedDone_one: '{{command}} refusée pour tous les projets'
      readonly deniedDone_many: '{{command}} refusées pour tous les projets'
      readonly deniedDone_other: '{{command}} refusées pour tous les projets'
      readonly manage: 'Gérer'
      readonly alreadyAllowed: 'déjà autorisée partout'
      readonly alreadyDenied: 'refusée partout'
      readonly coveredAllowed: '`{{command}}` : déjà autorisée partout'
      readonly coveredDenied: '`{{command}}` : refusée partout'
      readonly oneWordAny: 'Un seul mot : toute commande qui commence par `{{word}}` passerait, quels que soient ses arguments. Préférez la commande entière.'
      readonly confirmOneWord: 'Autoriser quand même'
      readonly whenNow: '« Autoriser partout » et « Refuser partout » s’appliquent tout de suite, y compris dans les conversations ouvertes. Cette carte reçoit aussi votre réponse : « {{always}} », ou « {{reject}} ».'
      readonly whenNext: '« Autoriser partout » vaut à partir de la prochaine conversation ; cette carte reçoit votre réponse « {{always}} ». « Refuser partout » s’applique tout de suite, et cette carte reçoit « {{reject}} ».'
    }
    readonly error: {
      readonly unsupported: 'Cet agent n’a pas de règles pour tous les projets.'
      readonly unreadable: 'Le fichier de réglages de Bob est illisible.'
      readonly 'invalid-json': 'Le fichier de réglages de Bob n’est pas du JSON valide.'
      readonly 'unexpected-format': 'Le fichier de réglages de Bob n’a pas la forme attendue.'
      readonly 'forbidden-group': 'Votre organisation interdit ce groupe : Bob demande à chaque fois.'
      readonly 'invalid-command': 'Commande vide ou trop longue.'
      readonly changed: 'Le fichier a changé pendant l’enregistrement (Bob IDE ouvert ?). Réessayez.'
      readonly 'write-failed': 'Le fichier n’a pas pu être enregistré.'
      readonly failed: 'Échec : {{message}}'
      readonly nothingWritten: 'Rien n’a été écrit.'
      readonly line: 'ligne {{line}}'
    }
    readonly page: {
      readonly entry: 'Approbations pour tous les projets'
      readonly entryHint: 'Groupes, commandes autorisées et refusées, partagés avec Bob IDE et Bob Shell.'
      readonly title: 'Approbations'
      readonly intro: 'Règles d’IBM Bob pour tous vos projets. Bob IDE et Bob Shell lisent le même fichier : ce que vous changez ici vaut aussi chez eux, et inversement. Une commande refusée l’est tout de suite ; une commande autorisée passe tout de suite si « Commandes de la liste » était déjà activé au début de la conversation, sinon à la prochaine ; les groupes valent à partir de la prochaine conversation.'
      readonly openFile: 'Ouvrir le fichier'
      readonly groups: 'Approuver sans demander, dans toutes les conversations'
      readonly outside: 'Aussi hors du dossier du projet'
      readonly outsideLabel: '{{group}} : aussi hors du dossier du projet'
      readonly forbidden: 'Interdit par votre organisation : Bob demande à chaque fois.'
      readonly autoOff: 'Bob a coupé les approbations automatiques dans ce fichier (« autoApprovalEnabled ») : il demande tout, quels que soient ces réglages.'
      readonly allowed: 'Commandes autorisées'
      readonly denied: 'Commandes refusées'
      readonly placeholder: 'Commande, ou début de commande'
      readonly add: 'Ajouter'
      readonly addLabel: 'Ajouter aux {{list}}'
      readonly editLabel: 'Modifier {{command}}'
      readonly removeLabel: 'Retirer {{command}}'
      readonly removeConfirm: 'Retirer {{command}} ?'
      readonly remove: 'Retirer'
      readonly count_one: '{{count}} commande'
      readonly count_many: '{{count}} commandes'
      readonly count_other: '{{count}} commandes'
      readonly showAll: 'Tout afficher'
      readonly none: 'Aucune commande.'
      readonly defaultBadge: 'liste par défaut de Bob'
      readonly defaultNote: 'Votre fichier n’a pas encore de liste : Bob utilise celle-ci. Ajouter, modifier ou retirer une commande l’écrit dans le fichier, avec ces commandes, comme le fait Bob IDE.'
      readonly securityNote: 'Bob IDE fait aussi vérifier chaque commande par un modèle avant de la lancer. Cette vérification n’a pas lieu quand Bob travaille dans Bobine : une commande de cette liste y passe sans elle.'
      readonly deniedHint: 'Bob refuse ces commandes sans vous les montrer, dans tous vos projets.'
      readonly deniedLimit: 'C’est un garde-fou contre les accidents, pas une barrière : Bob peut écrire une commande autrement. Ce qui protège, c’est de lire la carte d’accord avant d’accepter.'
      readonly unreadableHint: 'Bobine ne peut pas montrer ses règles et n’y écrit rien. Corrigez-le (ou ouvrez Bob IDE), puis relisez-le.'
      readonly reload: 'Relire'
      readonly cardsHidden: 'Sur les cartes de commande, « Pour tous les projets » est masqué tant que le fichier est illisible.'
      readonly group: {
        readonly read: 'Lecture'
        readonly readHint: 'Lire des fichiers, lister et chercher.'
        readonly edit: 'Modifications'
        readonly editHint: 'Créer, modifier, supprimer des fichiers.'
        readonly execute: 'Commandes de la liste'
        readonly executeHint: 'Seulement les commandes autorisées plus bas. Les autres sont toujours demandées.'
        readonly mcp: 'Outils MCP'
        readonly mcpHint: 'Un outil passe seulement s’il est aussi autorisé un par un dans les réglages MCP de Bob.'
        readonly mode: 'Changement de mode'
        readonly subtask: 'Sous-tâches'
        readonly subagent: 'Sous-agents'
        readonly skill: 'Skills'
        readonly todo: 'Liste de tâches'
      }
      readonly outsideEffect: 'L’activer autorise aussi Bob à travailler hors du dossier du projet : les autres groupes y demanderont votre accord explicite.'
      readonly outsideStillOn: 'Bob reste autorisé à travailler hors du dossier du projet : chaque outil y demande votre accord explicite.'
      readonly outsideTurnOff: 'Ne plus l’autoriser'
      readonly oneWordConfirm: 'Autoriser « {{word}} » partout ?'
    }
    readonly terminal: {
      readonly denied: 'Commande refusée partout par les règles de l’agent (« {{command}} ») : Bobine ne la lance pas non plus avec ses propres outils.'
    }
  }
  readonly roleForm: {
    readonly label: {
      readonly label: 'Nom'
      readonly placeholder: 'Expert sécurité'
      readonly missing: 'Donnez un nom au rôle.'
    }
    readonly name: {
      readonly label: 'Identifiant'
      readonly hint: 'Tapé après @ ; minuscules, chiffres et tirets.'
      readonly useSuggestion: 'Utiliser @{{name}}'
    }
    readonly icon: 'Icône'
    readonly color: 'Couleur'
    readonly suggested: 'Suggérées d’après le nom : choisissez-en d’autres si vous voulez.'
    readonly description: {
      readonly label: 'Quand faire appel à lui ?'
      readonly hint: 'Une ou deux phrases. L’agent principal s’en sert pour choisir à qui confier un travail.'
      readonly placeholder: 'Relit le code sensible : authentification, secrets, entrées non fiables. À appeler avant de fusionner.'
      readonly goodTitle: 'Dit quand l’appeler'
      readonly goodText: '« À appeler avant de fusionner un changement qui touche la sécurité. »'
      readonly vagueTitle: 'Trop vague'
      readonly vagueText: '« Un expert en sécurité très compétent. »'
    }
    readonly prompt: {
      readonly label: 'Consigne'
      readonly hint: 'Reçue par le rôle au début de chacun de ses travaux, avant votre demande. Markdown accepté.'
      readonly placeholder: 'Tu es… Pour chaque problème trouvé : où, pourquoi, quoi faire.'
    }
    readonly tools: {
      readonly label: 'Outils de Bobine'
      readonly all: 'Tous ceux de la conversation'
      readonly hint: 'Les questions et le lien avec la conversation d’origine restent toujours.'
    }
    readonly agent: {
      readonly label: 'Agent'
      readonly conversation: 'Celui de la conversation'
      readonly missing: '{{agent}} (indisponible)'
      readonly hint: 'Mode et modèle : laissez vide pour ceux de l’agent. Un mode que l’agent n’a pas est ignoré, la consigne part quand même.'
    }
    readonly mode: { readonly label: 'Mode' }
    readonly model: { readonly label: 'Modèle' }
    readonly agentDefault: 'Par défaut de l’agent'
    readonly readOnly: {
      readonly label: 'Lecture seule'
      readonly hint: 'Même dossier, sans worktree : Bobine refuse ses écritures et vérifie le dossier après chaque tour.'
      readonly requested: 'Avec {{agent}}, la lecture seule n’est que demandée : cet agent écrit sans demander d’autorisation. Bobine signale tout changement du dossier.'
    }
    readonly scope: {
      readonly label: 'Portée'
      readonly user: 'Personnel'
      readonly userHint: 'Dans tous mes projets, sur cet ordinateur.'
      readonly project: 'Ce projet · {{project}}'
      readonly projectNone: 'Ce projet'
      readonly projectHint: 'Partagé par git : .bobine/roles/'
      readonly projectMissing: 'Ouvrez une conversation dans un projet pour y enregistrer un rôle.'
    }
  }
  readonly roleWizard: {
    readonly title: 'Nouveau rôle'
    readonly description: 'Créer un rôle en trois étapes : qui, comment, avec quoi.'
    readonly steps: 'Étapes'
    readonly step: { readonly who: 'Qui'; readonly how: 'Comment'; readonly with: 'Avec quoi' }
    readonly templates: 'Partir d’un modèle'
    readonly blank: 'Page blanche'
    readonly blankHint: 'vous écrivez tout'
    readonly replacePrompt: 'Remplacer la consigne déjà écrite par celle de « {{label}} » ?'
    readonly replace: 'Remplacer'
    readonly discard: 'Abandonner ce rôle ? Ce qui a été saisi sera perdu.'
    readonly discardConfirm: 'Abandonner'
    readonly keepEditing: 'Continuer'
    readonly shortcut: '⌘ Entrée : étape suivante, ou créer'
    readonly shortcutKeys: '⌘↩'
    readonly back: 'Retour'
    readonly next: 'Suivant'
    readonly create: 'Créer'
    readonly createAndTry: 'Créer et essayer'
    readonly preview: {
      readonly title: 'Aperçu'
      readonly live: 'en direct'
      readonly unnamed: 'Nouveau rôle'
      readonly noDescription: 'Quand faire appel à lui…'
      readonly menu: 'Dans le menu @'
      readonly thread: 'Dans le fil, au travail'
      readonly reading: 'relit le code'
      readonly working: 'au travail'
      readonly sidebar: 'Dans la barre latérale'
      readonly childTitle: 'Relire le diff'
      readonly fileProject: 'Enregistré dans {{file}} : vos collègues le recevront avec le prochain git pull.'
      readonly fileUser: 'Enregistré dans vos rôles personnels ({{file}}), pour tous vos projets.'
    }
  }
  readonly rolesSettings: {
    readonly intro: 'Des agents spécialisés, appelés avec @ ou choisis par l’agent. Chacun travaille dans sa propre conversation.'
    readonly new: 'Nouveau rôle'
    readonly userAside: 'tous vos projets'
    readonly builtinAside: '{{active}} sur {{total}} actifs'
    readonly group: {
      readonly project: 'Ce projet'
      readonly user: 'Personnels'
      readonly builtin: 'Fournis avec Bobine'
    }
    readonly scope: {
      readonly builtin: 'fourni'
      readonly user: 'personnel'
      readonly project: 'du projet'
    }
    readonly hides: 'Remplace un rôle {{scopes}}'
    readonly agentMissing: '{{agent}} absent'
    readonly readOnly: 'Lecture seule'
    readonly enabled: '{{label}} : actif'
    readonly empty: {
      readonly title: 'Montez votre équipe'
      readonly text: 'Un expert sécu qui relit avant la fusion, un reviewer strict, un architecte… Créez-les une fois, appelez-les avec @ quand vous voulez. Les rôles fournis ci-dessous sont déjà prêts.'
      readonly action: 'Créer mon premier rôle'
    }
    readonly problems: { readonly title: 'Fichiers écartés' }
    readonly edit: {
      readonly missing: 'Ce rôle n’existe plus (fichier supprimé ou renommé).'
      readonly copyLabel: '{{label}} (copie)'
      readonly try: 'Essayer'
      readonly enableFirst: 'Activez d’abord ce rôle (Réglages › Rôles).'
      readonly saveFirst: 'Enregistrez d’abord vos changements.'
      readonly duplicate: 'Dupliquer'
      readonly delete: 'Supprimer'
      readonly deleteConfirm: 'Supprimer le rôle « {{label}} » ? Son fichier est effacé ; un rôle fourni du même nom reprend sa place.'
      readonly projectBanner: 'Partagé par git : vos changements seront à committer.'
      readonly builtinBanner: 'Rôle fourni : vos changements seront enregistrés en rôle personnel du même nom, qui le remplace.'
      readonly saved: 'Enregistré'
      readonly reset: 'Annuler les modifications'
      readonly saveAsUser: 'Enregistrer en rôle personnel'
    }
  }
  readonly roleExport: {
    readonly button: 'Installer dans…'
    readonly saveFirst: 'Enregistrez d’abord vos modifications.'
    readonly menuHint: 'Seuls les agents installés qui savent recevoir un rôle sont proposés.'
    readonly title: 'Installer « {{label}} » dans {{agent}}'
    readonly where: 'Où'
    readonly scope: {
      readonly user: 'Pour vous, dans tous vos projets'
      readonly project: 'Ce projet seulement'
    }
    readonly scopeShort: { readonly user: 'pour vous'; readonly project: 'ce projet' }
    readonly projectNote: 'Partagé par git : à committer. Absent des travaux faits dans un worktree tant qu’il n’est pas commité.'
    readonly rights: 'Droits dans {{agent}}'
    readonly backup: 'Sauvegarde'
    readonly later: 'Les changements suivants du rôle ne sont pas recopiés tout seuls : Bobine vous proposera « Mettre à jour ».'
    readonly showText: 'Voir ce qui sera écrit'
    readonly hideText: 'Masquer ce qui sera écrit'
    readonly textLabel: 'Texte écrit dans {{file}}'
    readonly install: 'Installer'
    readonly installing: 'Installation…'
    readonly useHintReadOnly: 'La lecture seule est alors tenue par {{agent}} lui-même, pas seulement demandée.'
    readonly format: {
      readonly 'bob-custom-modes': {
        readonly menu: 'un mode, dans Bobine et hors de Bobine'
        readonly intro: '{{agent}} l’affichera parmi ses modes, sous le nom {{label}}, dans Bobine et hors de Bobine aussi.'
        readonly userNote: 'Fichier partagé avec les autres modes : seul le mode « {{id}} » est ajouté, le reste du fichier et ses commentaires restent tels quels.'
        readonly kind: 'Mode'
        readonly readOnly: 'lecture seule : lire et outils (ni écriture, ni commandes)'
        readonly readWrite: 'lire, modifier, lancer des commandes, outils'
        readonly backup: 'copie du fichier avant d’écrire, dans les données de Bobine'
        readonly use: 'Dans Bobine, lancer ce rôle dans ce mode'
        readonly foreign: '{{agent}} a déjà un mode « {{id}} » que Bobine n’a pas écrit : rien n’a été changé. Changez l’identifiant du rôle pour l’installer.'
        readonly prompt: 'devient la définition du mode (`roleDefinition`)'
        readonly promptLabel: 'Consigne'
      }
      readonly 'opencode-agents': {
        readonly menu: 'un agent, dans Bobine et hors de Bobine'
        readonly intro: '{{agent}} l’affichera parmi ses agents, sous le nom {{label}}, dans Bobine et hors de Bobine aussi.'
        readonly kind: 'Agent'
        readonly readOnly: 'lecture seule : modifications et commandes refusées'
        readonly readWrite: 'modifications et commandes permises, selon les réglages de l’agent'
        readonly prompt: 'remplace la consigne de base de l’agent pour ce mode'
        readonly promptLabel: 'Consigne'
        readonly backup: 'si un fichier du même nom existe, copie avant d’écrire'
        readonly use: 'Dans Bobine, lancer ce rôle avec cet agent'
        readonly foreign: '{{agent}} a déjà un agent « {{id}} » que Bobine n’a pas écrit : rien n’a été changé. Changez l’identifiant du rôle pour l’installer.'
        readonly userNote: 'Un fichier pour cet agent seulement : rien d’autre n’y est écrit.'
      }
    }
    readonly status: {
      readonly installed: 'Installé dans {{agent}}'
      readonly upToDate: 'à jour'
      readonly roleChanged: 'le rôle a changé depuis'
      readonly handEdited: 'modifié à la main depuis'
      readonly missing: 'n’est plus dans le fichier'
      readonly unreadable: 'fichier illisible : rien n’est fait'
      readonly update: 'Mettre à jour'
      readonly replace: 'Remplacer'
      readonly reinstall: 'Réinstaller'
      readonly remove: 'Retirer'
      readonly replaceConfirm: 'Remplacer « {{id}} », modifié à la main depuis, par le rôle ? Le fichier est copié avant.'
      readonly removeConfirm: 'Retirer « {{id}} », modifié à la main depuis ? Le fichier est copié avant.'
    }
    readonly error: {
      readonly reserved: '« {{id}} » est un nom réservé par {{agent}} : changez l’identifiant du rôle pour l’installer.'
      readonly handEdited: '« {{id}} » a été modifié à la main depuis : rien n’a été changé.'
      readonly link: '{{file}} passe par un lien symbolique : Bobine n’y écrit pas.'
      readonly invalidFile: '{{file}} ne se lit pas comme prévu ({{detail}}) : Bobine ne le réécrit pas.'
      readonly noProject: 'Cette conversation n’a pas de dossier de projet.'
      readonly unsupported: 'Cet agent ne sait pas recevoir de rôle.'
      readonly changed: '{{file}} a changé pendant l’écriture, à chaque essai : rien n’a été écrit.'
      readonly writeFailed: 'Écriture impossible dans {{file}} : {{detail}}'
    }
    readonly orphans: {
      readonly title: 'Installations sans rôle'
      readonly hint: 'Le rôle a été renommé ou supprimé, mais son mode ou son agent est toujours installé : retirez-le, ou réinstallez le rôle sous son nouvel identifiant.'
    }
    readonly renamed: 'Enregistré. Installé sous l’ancien identifiant « {{old}} » : retirez-le dans « Installations sans rôle », ou réinstallez ce rôle.'
  }
  readonly team: {
    readonly title: 'Équipe'
    readonly new: 'Nouveau rôle…'
    readonly empty: 'Aucun rôle actif'
    readonly assign: 'Confier un travail à {{label}}'
    readonly roleTip: 'Rôle : {{label}}'
    readonly notHere: 'Depuis un travail, on ne fait pas appel à un rôle : ouvrez la conversation d’origine.'
  }
  readonly roles: {
    readonly none: 'aucun'
    readonly builtin: {
      readonly uxUiExpert: 'Expert UX/UI'
      readonly flutterExpert: 'Expert Flutter'
      readonly frontArchitect: 'Architecte front-end'
      readonly backArchitect: 'Architecte back-end'
      readonly securityExpert: 'Expert sécurité'
      readonly techLead: 'Tech lead'
      readonly codeReviewer: 'Code reviewer'
      readonly participant: 'Participant'
    }
    readonly error: {
      readonly noHeader: 'Pas d’en-tête : le fichier doit commencer par une ligne « --- ».'
      readonly syntax: 'Ligne {{line}} illisible dans l’en-tête.'
      readonly unknownField: 'Champ inconnu dans l’en-tête : {{field}}.'
      readonly duplicateField: 'Champ répété dans l’en-tête : {{field}}.'
      readonly name: 'Nom invalide : minuscules, chiffres et tirets, 40 caractères au plus.'
      readonly label: 'Libellé trop long (40 caractères au plus).'
      readonly icon: 'Icône invalide : un nom d’icône Lucide, comme « shield-check ».'
      readonly color: 'Couleur invalide : orange, blue, violet, pink, green ou graphite.'
      readonly description: 'Description manquante ou trop longue (300 caractères au plus).'
      readonly value: 'Valeur invalide pour {{field}}.'
      readonly readOnly: '« read-only » attend true ou false.'
      readonly mcp: 'Famille d’outils inconnue dans « mcp » : {{field}}.'
      readonly prompt: 'Consigne manquante ou trop longue (20 000 caractères au plus).'
      readonly tooLarge: 'Fichier trop gros (64 Ko au plus).'
      readonly duplicateName: 'Un autre rôle porte déjà ce nom à cet endroit.'
      readonly nameTaken: '@{{name}} est déjà pris par « {{label}} » ({{scope}}) : choisissez un autre identifiant.'
      readonly unreadable: 'Fichier illisible.'
      readonly unknownRole: 'Rôle inconnu ou désactivé : {{name}}. Rôles : {{roles}}.'
      readonly noProject: 'Cette conversation n’a pas de dossier de projet.'
      readonly builtinFile: 'Un rôle fourni ne s’écrit ni ne se supprime : désactivez-le, ou enregistrez un rôle personnel du même nom.'
      readonly notWritten: 'Rôle non enregistré : le profil est en lecture seule.'
      readonly link: 'Lien symbolique refusé : un rôle ne se lit ni ne s’écrit à travers un lien.'
      readonly tooMany: 'Plus de 100 rôles dans ce dossier : les suivants ne sont pas lus.'
    }
    readonly notice: {
      readonly writeRefused: 'Écriture refusée par Bobine : ce rôle est en lecture seule ({{tool}}).'
      readonly readOnlyRequested: 'Lecture seule seulement demandée : {{agent}} écrit sans demander d’autorisation. Bobine vérifie le dossier après chaque tour et signale tout changement.'
      readonly folderChanged: 'Le dossier a changé pendant le tour de ce rôle en lecture seule. Vérifiez les modifications (git status).'
      readonly childFolderChanged: 'Le dossier a changé pendant le tour de « {{title}} », qui devait rester en lecture seule. Vérifiez les modifications (git status).'
      readonly agentMissing: 'Agent du rôle « {{agent}} » indisponible ici : le travail se fait avec l’agent de cette conversation.'
      readonly modelMissing: 'Modèle du rôle « {{model}} » impossible à choisir ici : l’agent prend son propre modèle.'
      readonly modeMissing: 'L’agent n’a pas le mode « {{mode}} » du rôle : le travail se fait dans le mode courant, avec la consigne du rôle.'
      readonly projectOverrides: 'Le rôle « {{name}} » vient du projet et remplace un rôle fourni ou personnel du même nom.'
      readonly watchFailed: 'La surveillance du dossier n’a pas pu se faire pour ce tour (git en échec ou trop lent) : vérifiez vous-même qu’aucun fichier n’a changé (git status).'
      readonly installedStale: {
        readonly readOnly: 'Le mode « {{mode}} » installé dans cet agent n’a plus la même lecture seule que le rôle : il n’est pas utilisé. Mettez-le à jour dans Réglages › Rôles.'
        readonly roleChanged: 'Le rôle a changé depuis son installation dans cet agent : le mode « {{mode}} » n’est pas utilisé. Mettez-le à jour dans Réglages › Rôles.'
      }
    }
  }
  readonly discussion: {
    readonly notice: {
      readonly writeAllowed: 'Écriture accordée dans les documents de la discussion : {{tool}}'
      readonly writeRefused: 'Écriture refusée hors des documents de la discussion : {{tool}}'
      readonly limitRequestedOnly: 'Limite aux documents seulement demandée : {{agent}} écrit et lance des commandes sans demander d’autorisation. Bobine montre après chaque tour les documents changés, mais ne voit pas ce qu’il écrit ailleurs.'
      readonly attachmentMissing: 'Pièce jointe introuvable, non envoyée : {{names}}'
    }
    readonly error: {
      readonly notDiscussion: 'Cette conversation n’est pas une discussion : elle n’a pas de documents.'
      readonly noRoles: 'Pas de rôles dans une discussion : continuez-la dans un projet pour faire appel à un rôle.'
      readonly notOpenable: 'Ce fichier ne s’ouvre pas depuis Bobine : il pourrait lancer un programme. Utilisez « Afficher dans le Finder ».'
    }
    readonly space: {
      readonly label: 'Espace'
      readonly code: 'Code'
      readonly discussion: 'Discussion'
    }
    readonly newDiscussion: 'Nouvelle discussion'
    readonly recent: 'Récentes'
    readonly greeting: '{{hello}}, sur quoi travaille-t-on ?'
    readonly greetingWithName: '{{hello}} {{name}}, sur quoi travaille-t-on ?'
    readonly placeholder: 'Posez une question, demandez un texte, joignez un document…'
    readonly dropHint: 'Glissez ici des PDF, Word, Excel ou images : ils restent avec la discussion.'
    readonly suggestions: {
      readonly summarize: {
        readonly label: 'Résume un document'
        readonly text: 'Résume le document joint en quelques points : '
      }
      readonly table: {
        readonly label: 'Fais un tableau'
        readonly text: 'Fais un tableau à partir de '
      }
      readonly email: { readonly label: 'Rédige un e-mail'; readonly text: 'Rédige un e-mail ' }
      readonly explain: {
        readonly label: 'Explique une notion'
        readonly text: 'Explique-moi simplement '
      }
    }
    readonly documents: {
      readonly tab: 'Documents'
      readonly heading: 'Documents de la discussion · {{count}}'
      readonly add: 'Ajouter un document…'
      readonly drop: 'Glissez un document ici pour l’ajouter'
      readonly empty: 'Aucun document pour l’instant.'
      readonly open: 'Ouvrir'
      readonly saveCopy: 'Enregistrer une copie…'
      readonly reveal: 'Afficher dans le Finder'
      readonly noPreview: 'Pas d’aperçu pour ce document : ouvrez-le avec son app.'
      readonly truncated: 'Aperçu coupé : le document est plus long.'
      readonly saved: 'Copie enregistrée : {{path}}'
      readonly added: 'Ajouté aux documents : {{names}}'
      readonly meta: '{{size}} · {{date}}'
      readonly cardTitle: 'Documents créés ou modifiés'
    }
    readonly continue: {
      readonly menu: 'Continuer dans un projet…'
      readonly title: 'Continuer dans un projet'
      readonly text: 'Une nouvelle conversation s’ouvre dans l’espace Code, dans le dossier que vous allez choisir. Cette discussion lui est passée avec votre premier message ; elle reste telle quelle ici.'
      readonly copy_one: 'Copier le document dans le projet (dossier documents/)'
      readonly copy_other: 'Copier les {{count}} documents dans le projet (dossier documents/)'
      readonly choose: 'Choisir le dossier…'
      readonly cancel: 'Annuler'
      readonly copy_many: 'Copier les {{count}} documents dans le projet (dossier documents/)'
    }
    readonly permission: {
      readonly execute: '{{agent}} veut lancer un programme sur votre Mac'
      readonly executeSub: 'Il attend votre accord. Le détail technique est dessous, si vous voulez le lire.'
      readonly details: 'Détails techniques'
    }
    readonly requestedOnlyHint: '{{agent}} écrit sans demander d’autorisation : rester dans les documents de la discussion lui est seulement demandé.'
    readonly officeTip: {
      readonly text: 'Pour des documents Office plus propres, activez les skills Office.'
      readonly textTools: 'Pour des documents Office plus propres, installez les outils des skills Office.'
      readonly settings: 'Réglages…'
      readonly later: 'Plus tard'
    }
  }
  readonly keys: {
    readonly ctrl: 'Ctrl'
    readonly alt: 'Alt'
    readonly shift: 'Maj'
    readonly space: 'Espace'
  }
  readonly appMenu: { readonly label: 'Menu de Bobine' }
  readonly systemTexts: {
    readonly withoutFinder: {
      readonly settings: {
        readonly memory: {
          readonly enabled: {
            readonly hintOff: 'Désactivée : les agents ne reçoivent ni souvenirs ni outil ; les vôtres restent ici.'
          }
          readonly reveal: 'Afficher dans le gestionnaire de fichiers'
          readonly where: 'Commune à tous les agents, en clair sur cet ordinateur.'
          readonly keyLocked: 'Bobine ne peut pas lire sa clé dans le trousseau de la session : les souvenirs ne sont pas donnés aux agents, et rien ne peut être validé. Déverrouillez le trousseau, puis relancez Bobine.'
        }
        readonly general: {
          readonly mac: 'Ordinateur'
          readonly language: {
            readonly hint: 'La langue de l’interface ; « Système » suit celle du système.'
          }
          readonly keepAwake: {
            readonly hint: 'L’ordinateur reste éveillé tant qu’un agent travaille (l’écran peut s’éteindre).'
          }
        }
        readonly apiKeys: {
          readonly keychainWaitTitle: 'En attente du trousseau de la session…'
          readonly keychainWaitText: 'Le trousseau de la session (GNOME Keyring, KWallet) demande peut-être d’être déverrouillé : saisissez son mot de passe, souvent celui de votre session. Sa fenêtre peut être cachée derrière celle-ci.'
        }
        readonly agents: {
          readonly page: {
            readonly keysHint: 'À la place de la connexion de l’agent. Chiffrées par le trousseau de la session s’il y en a un (GNOME Keyring, KWallet).'
          }
        }
        readonly providers: {
          readonly hint: 'Points d’accès compatibles OpenAI (modèles internes…). Clé chiffrée par le trousseau de la session s’il y en a un, sinon gardée en clair (droits 600).'
          readonly key: {
            readonly help: 'Chiffrée par le trousseau de la session s’il y en a un (sinon gardée en clair), posée dans {{env}} au lancement de l’agent ; une clé en clair du fichier est remplacée par {env:{{env}}}.'
          }
        }
        readonly notifications: {
          readonly notifications: {
            readonly blocked: 'Le système bloque les bannières de Bobine. Le son marche quand même.'
            readonly openSettings: 'Ouvrir les réglages du système'
          }
          readonly dockBounce: {
            readonly label: 'Signaler Bobine dans la barre des tâches ou le dock'
          }
        }
        readonly data: {
          readonly fresh: { readonly agentsLabel: 'Agents comme sur un ordinateur neuf' }
        }
        readonly appearance: {
          readonly theme: {
            readonly hint: 'Système : Clair le jour, Sombre la nuit, comme le système.'
          }
          readonly terminalFont: {
            readonly hint: 'Automatique : une « Nerd Font » installée, sinon la police à chasse fixe du système.'
          }
        }
      }
      readonly diagnostics: {
        readonly log: {
          readonly reveal: 'Afficher dans le gestionnaire de fichiers'
          readonly revealLabel: 'Afficher {{file}} dans le gestionnaire de fichiers'
        }
      }
      readonly changes: {
        readonly reveal: 'Afficher dans le gestionnaire de fichiers'
        readonly revealLabel: 'Afficher {{path}} dans le gestionnaire de fichiers'
        readonly children: {
          readonly revealLabel: 'Afficher le worktree de « {{title}} » dans le gestionnaire de fichiers'
        }
      }
      readonly browser: {
        readonly download: { readonly show: 'Afficher dans le gestionnaire de fichiers' }
        readonly device: {
          readonly honest: 'Seule la taille de l’écran est imitée, en tactile. Ce n’est pas le vrai appareil : même navigateur, densité de votre écran.'
        }
      }
      readonly document: { readonly reveal: 'Montrer dans le gestionnaire de fichiers' }
      readonly discussion: {
        readonly documents: { readonly reveal: 'Afficher dans le gestionnaire de fichiers' }
        readonly error: {
          readonly notOpenable: 'Ce fichier ne s’ouvre pas depuis Bobine : il pourrait lancer un programme. Utilisez « Afficher dans le gestionnaire de fichiers ».'
        }
        readonly permission: {
          readonly execute: '{{agent}} veut lancer un programme sur votre ordinateur'
        }
      }
      readonly fileLink: {
        readonly title: '{{location}} — ⌥-clic : montrer dans le gestionnaire de fichiers'
        readonly executable: '« {{file}} » peut s’exécuter : montré dans le gestionnaire de fichiers plutôt qu’ouvert.'
        readonly outside: '« {{file}} » est hors du dossier de la conversation : montré dans le gestionnaire de fichiers.'
      }
      readonly imageZoom: {
        readonly description: 'L’image en grand ; glissez-la vers le gestionnaire de fichiers pour l’enregistrer.'
      }
      readonly sidebar: {
        readonly notifications: {
          readonly blocked: 'Notifications bloquées par le système'
          readonly blockedHint: 'Le système n’affiche pas les notifications de Bobine : autorisez-les dans ses réglages. Les pastilles restent actives.'
        }
      }
      readonly usage: {
        readonly board: {
          readonly account: {
            readonly title: '{{agent}} sur cet ordinateur'
            readonly spend: 'Dépense sur cet ordinateur'
            readonly spendHint: 'D’après la base de {{agent}} sur cet ordinateur, Bobine et terminal compris. Une conversation utilisée dans la période compte en entier. Les sessions que Bobine a supprimées chez {{agent}} (message de commit rédigé, apartés, conversations supprimées avec leur session) n’y sont plus : Mon activité les compte, cette ligne non.'
          }
        }
      }
      readonly blocker: {
        readonly auth: {
          readonly keyHint: 'Enregistrée par Bobine, chiffrée par le trousseau de la session s’il y en a un (GNOME Keyring, KWallet) ; modifiable dans Réglages → Agents.'
        }
      }
      readonly settingsSearch: {
        readonly apiKey: 'clé api jeton connexion trousseau keyring kwallet'
      }
      readonly appToolFamilies: {
        readonly browser: { readonly approval: 'Accord pour un site hors de cet ordinateur' }
      }
      readonly capabilities: {
        readonly apiKey: {
          readonly detail: '`{{env}}`, chiffrée par le trousseau de la session s’il y en a un, sinon gardée en clair (droits 600).'
        }
        readonly modelProviders: {
          readonly detail: 'Points d’accès compatibles OpenAI (modèles internes) dans `~/.config/opencode/opencode.json` ; clé chiffrée par le trousseau de la session s’il y en a un, sinon gardée en clair (droits 600), posée au lancement.'
        }
      }
      readonly approvals: {
        readonly site: {
          readonly alwaysDescription: 'Retenu sur cet ordinateur ; révocable dans Réglages › Confidentialité.'
        }
      }
      readonly apiKeys: {
        readonly noKeychain: 'Aucun trousseau de session n’est disponible : la clé ne peut pas être enregistrée. Elle reste utilisable par la variable d’environnement de l’agent.'
        readonly keychainTimeout: 'Le trousseau de la session n’a pas répondu en {{seconds}} s : la clé n’est pas enregistrée. Déverrouillez-le, puis réessayez.'
      }
      readonly git: {
        readonly missing: 'git est introuvable. Installez-le avec le gestionnaire de paquets de votre système (Ubuntu, Debian : `sudo apt install git`). Déjà installé ? Réglages › Diagnostic › Relire le PATH.'
      }
      readonly worktreeCycle: {
        readonly pr: {
          readonly certificate: 'Le certificat de {{host}} est refusé : installez le certificat de l’entreprise dans les certificats du système, puis Actualiser.'
          readonly certificate_mr: '« glab » refuse le certificat de {{host}} : installez le certificat de l’entreprise dans les certificats du système (ou « glab config set ca_cert <fichier> --host {{host}} »), puis Actualiser.'
        }
        readonly mr: {
          readonly error: {
            readonly certificate: 'Le certificat de {{host}} est refusé : installez le certificat de l’entreprise dans les certificats du système, puis réessayez.'
          }
        }
      }
      readonly aboutWindow: {
        readonly copyInfoHint: 'Version, commit, Electron, système et agents installés, pour un signalement'
      }
      readonly customAgents: {
        readonly form: {
          readonly apiKeyEnvHint: 'La clé se saisit ensuite sur la page de l’agent, chiffrée par le trousseau de la session.'
        }
      }
      readonly scheduled: {
        readonly openOnly: 'Les tâches ne tournent que lorsque Bobine est ouverte. Les échéances manquées (ordinateur en veille, app fermée) ne sont pas rejouées une à une : une tâche réglée pour les rattraper s’exécute une seule fois, au retour.'
        readonly keepAwake: 'Pendant une exécution, « Empêcher la mise en veille » (Réglages › Général) garde l’ordinateur éveillé.'
      }
      readonly onboarding: {
        readonly agent: {
          readonly noneSubtitle: 'Bobine pilote un agent de code installé sur cet ordinateur. Installez-en un, puis cherchez à nouveau.'
        }
      }
      readonly memory: {
        readonly keyLocked: 'Bobine ne peut pas lire sa clé dans le trousseau de la session : rien ne peut être retenu pour l’instant.'
      }
      readonly appAlert: {
        readonly crashed: {
          readonly detail: 'Vos conversations sont gardées. Un rapport a été rangé sur cet ordinateur ; rien n’a été envoyé. Il peut contenir des extraits de vos conversations, voire des secrets (fin du journal, mémoire de Bobine dans les fichiers .dmp) : relisez-le avant de le joindre.'
        }
      }
      readonly files: { readonly reveal: 'Afficher dans le gestionnaire de fichiers' }
    }
    readonly explorer: {
      readonly settings: {
        readonly memory: {
          readonly reveal: 'Afficher dans l’Explorateur de fichiers'
          readonly keyLocked: 'Bobine ne peut pas déchiffrer sa clé (DPAPI de Windows) : les souvenirs ne sont pas donnés aux agents, et rien ne peut être validé. Relancez Bobine depuis votre compte Windows habituel.'
        }
        readonly general: {
          readonly language: {
            readonly hint: 'La langue de l’interface ; « Système » suit celle de Windows.'
          }
        }
        readonly apiKeys: {
          readonly keychainWaitTitle: 'En attente du chiffrement de Windows…'
          readonly keychainWaitText: 'Windows chiffre la clé pour votre compte (DPAPI) ; cela ne demande normalement rien.'
        }
        readonly agents: {
          readonly page: {
            readonly keysHint: 'À la place de la connexion de l’agent. Chiffrées par Windows (DPAPI).'
          }
        }
        readonly providers: {
          readonly hint: 'Points d’accès compatibles OpenAI (modèles internes…). Clé chiffrée par Windows (DPAPI).'
          readonly key: {
            readonly help: 'Chiffrée par Windows (DPAPI), posée dans {{env}} au lancement de l’agent ; une clé en clair du fichier est remplacée par {env:{{env}}}.'
          }
        }
        readonly notifications: {
          readonly notifications: {
            readonly blocked: 'Windows bloque les bannières de Bobine. Le son marche quand même.'
            readonly openSettings: 'Ouvrir les paramètres de Windows'
          }
          readonly dockBounce: { readonly label: 'Faire clignoter Bobine dans la barre des tâches' }
        }
      }
      readonly diagnostics: {
        readonly log: {
          readonly reveal: 'Afficher dans l’Explorateur de fichiers'
          readonly revealLabel: 'Afficher {{file}} dans l’Explorateur de fichiers'
        }
      }
      readonly changes: {
        readonly reveal: 'Afficher dans l’Explorateur de fichiers'
        readonly revealLabel: 'Afficher {{path}} dans l’Explorateur de fichiers'
        readonly children: {
          readonly revealLabel: 'Afficher le worktree de « {{title}} » dans l’Explorateur de fichiers'
        }
      }
      readonly browser: {
        readonly download: { readonly show: 'Afficher dans l’Explorateur de fichiers' }
      }
      readonly document: { readonly reveal: 'Montrer dans l’Explorateur de fichiers' }
      readonly discussion: {
        readonly documents: { readonly reveal: 'Afficher dans l’Explorateur de fichiers' }
        readonly error: {
          readonly notOpenable: 'Ce fichier ne s’ouvre pas depuis Bobine : il pourrait lancer un programme. Utilisez « Afficher dans l’Explorateur de fichiers ».'
        }
      }
      readonly fileLink: {
        readonly title: '{{location}} — ⌥-clic : montrer dans l’Explorateur de fichiers'
        readonly executable: '« {{file}} » peut s’exécuter : montré dans l’Explorateur de fichiers plutôt qu’ouvert.'
        readonly outside: '« {{file}} » est hors du dossier de la conversation : montré dans l’Explorateur de fichiers.'
      }
      readonly imageZoom: {
        readonly description: 'L’image en grand ; glissez-la vers l’Explorateur de fichiers pour l’enregistrer.'
      }
      readonly blocker: {
        readonly auth: {
          readonly keyHint: 'Enregistrée chiffrée par Windows (DPAPI) ; modifiable dans Réglages → Agents.'
        }
      }
      readonly settingsSearch: { readonly apiKey: 'clé api jeton connexion chiffrement dpapi' }
      readonly capabilities: {
        readonly apiKey: { readonly detail: '`{{env}}`, chiffrée par Windows (DPAPI).' }
        readonly modelProviders: {
          readonly detail: 'Points d’accès compatibles OpenAI (modèles internes) dans `~/.config/opencode/opencode.json` ; clé chiffrée par Windows (DPAPI), posée au lancement.'
        }
      }
      readonly apiKeys: {
        readonly noKeychain: 'Le chiffrement de Windows (DPAPI) n’est pas disponible pour ce compte : la clé ne peut pas être enregistrée. Elle reste utilisable par la variable d’environnement de l’agent.'
        readonly keychainTimeout: 'Le chiffrement de Windows n’a pas répondu en {{seconds}} s : la clé n’est pas enregistrée. Réessayez.'
      }
      readonly git: {
        readonly missing: 'git est introuvable sur ce PC. Installez Git for Windows (git-scm.com/install/windows), puis relancez Bobine. Déjà installé ? Réglages › Diagnostic › Relire le PATH.'
      }
      readonly customAgents: {
        readonly form: {
          readonly apiKeyEnvHint: 'La clé se saisit ensuite sur la page de l’agent, chiffrée par Windows (DPAPI).'
        }
      }
      readonly memory: {
        readonly keyLocked: 'Bobine ne peut pas déchiffrer sa clé (DPAPI de Windows) : rien ne peut être retenu pour l’instant.'
      }
      readonly files: { readonly reveal: 'Afficher dans l’Explorateur de fichiers' }
    }
  }
  readonly launchLine: {
    readonly change: 'Changer…'
    readonly changeLabel: {
      readonly role: 'Changer où partira le rôle'
      readonly roles: 'Changer où partiront les rôles'
      readonly work: 'Changer où partira ce travail'
      readonly works: 'Changer où partiront ces travaux'
    }
    readonly fromCommit: 'depuis le dernier commit ({{commit}})'
    readonly noCommit: {
      readonly role: 'Ce dépôt n’a pas encore de commit : le rôle travaillera dans ce dossier, en même temps que l’agent, sans branche ni rien à fusionner'
      readonly roles: 'Ce dépôt n’a pas encore de commit : les rôles travailleront dans ce dossier, en même temps que l’agent, sans branche ni rien à fusionner'
      readonly work: 'Ce dépôt n’a pas encore de commit : ce travail se fera dans ce dossier, en même temps que l’agent, sans branche ni rien à fusionner'
      readonly works: 'Ce dépôt n’a pas encore de commit : ces travaux se feront dans ce dossier, en même temps que l’agent, sans branche ni rien à fusionner'
    }
    readonly notRepo: {
      readonly role: 'Ce dossier n’est pas un dépôt git : un rôle qui écrit ne peut pas partir d’ici (il lui faut un worktree)'
      readonly roles: 'Ce dossier n’est pas un dépôt git : les rôles qui écrivent ne peuvent pas partir d’ici (il leur faut un worktree)'
      readonly work: 'Ce dossier n’est pas un dépôt git : ce travail ne peut pas partir d’ici (il lui faut un worktree)'
      readonly works: 'Ce dossier n’est pas un dépôt git : ces travaux ne peuvent pas partir d’ici (il leur faut un worktree)'
    }
    readonly menu: {
      readonly commit: 'Committer d’abord'
      readonly commitDesc: 'Vous choisirez les fichiers et le message ; le travail partira de ce commit, avec les fichiers cochés.'
      readonly without: 'Partir sans elles'
      readonly withoutDesc_one: 'Le travail partira du dernier commit ({{commit}}). Votre fichier modifié restera ici, intact.'
      readonly withoutDesc_many: 'Le travail partira du dernier commit ({{commit}}). Vos {{count}} fichiers modifiés resteront ici, intacts.'
      readonly withoutDesc_other: 'Le travail partira du dernier commit ({{commit}}). Vos {{count}} fichiers modifiés resteront ici, intacts.'
      readonly worktree: 'Travailler dans son worktree'
      readonly worktreeDesc: 'Une branche à part, qui partira du dernier commit ({{commit}}).'
      readonly opinion: 'Juste un avis, en lecture seule'
      readonly show_one: 'Voir la modification'
      readonly show_many: 'Voir les {{count}} modifications'
      readonly show_other: 'Voir les {{count}} modifications'
      readonly opinionDesc: {
        readonly role: 'Dans ce dossier, sans rien y modifier ; il verra vos modifications non commitées.'
        readonly roles: 'Dans ce dossier, sans rien y modifier ; ils verront vos modifications non commitées.'
      }
      readonly hide_one: 'Masquer la modification'
      readonly hide_many: 'Masquer les modifications'
      readonly hide_other: 'Masquer les modifications'
      readonly preview: '{{names}}'
      readonly previewMore: '{{names}}…'
    }
    readonly files: 'Modifications non commitées de ce dossier'
    readonly left_one: '{{count}} fichier décoché reste dans ce dossier, non commité : le travail partira sans lui.'
    readonly left_many: '{{count}} fichiers décochés restent dans ce dossier, non commités : le travail partira sans eux.'
    readonly left_other: '{{count}} fichiers décochés restent dans ce dossier, non commités : le travail partira sans eux.'
    readonly commitThenSend: 'Committer puis envoyer'
    readonly commitThenStart: 'Committer puis lancer'
    readonly commitOnly: 'Committer'
    readonly without_one: 'depuis le dernier commit, sans votre modification'
    readonly without_many: 'depuis le dernier commit, sans vos {{count}} modifications'
    readonly without_other: 'depuis le dernier commit, sans vos {{count}} modifications'
    readonly withoutAlone: {
      readonly work_one: 'Partira du dernier commit, sans votre modification'
      readonly work_many: 'Partira du dernier commit, sans vos {{count}} modifications'
      readonly work_other: 'Partira du dernier commit, sans vos {{count}} modifications'
      readonly works_one: 'Partiront du dernier commit, sans votre modification'
      readonly works_many: 'Partiront du dernier commit, sans vos {{count}} modifications'
      readonly works_other: 'Partiront du dernier commit, sans vos {{count}} modifications'
    }
    readonly committing: 'Partira de votre commit, avec les fichiers cochés ci-dessous'
    readonly heldReading: 'Un instant : lecture du dossier'
    readonly heldCommitting: 'Terminez ou annulez le commit ci-dessus'
  }
  readonly workGroup: {
    readonly titleProposed_one: '{{count}} travail proposé'
    readonly titleProposed_other: '{{count}} travaux proposés'
    readonly titleProposed_many: '{{count}} travaux proposés'
    readonly title_one: '{{count}} travail'
    readonly title_other: '{{count}} travaux'
    readonly title_many: '{{count}} travaux'
    readonly by: 'par {{agent}}'
    readonly count: {
      readonly running_one: '{{count}} en cours'
      readonly running_other: '{{count}} en cours'
      readonly running_many: '{{count}} en cours'
      readonly waiting_one: '{{count}} attend votre accord'
      readonly waiting_other: '{{count}} attendent votre accord'
      readonly waiting_many: '{{count}} attendent votre accord'
      readonly done_one: '{{count}} a répondu'
      readonly done_other: '{{count}} ont répondu'
      readonly done_many: '{{count}} ont répondu'
      readonly merged_one: '{{count}} fusionné'
      readonly merged_other: '{{count}} fusionnés'
      readonly merged_many: '{{count}} fusionnés'
      readonly stopped_one: '{{count}} arrêté'
      readonly stopped_other: '{{count}} arrêtés'
      readonly stopped_many: '{{count}} arrêtés'
      readonly error_one: '{{count}} en erreur'
      readonly error_other: '{{count}} en erreur'
      readonly error_many: '{{count}} en erreur'
      readonly gone_one: '{{count}} supprimé'
      readonly gone_other: '{{count}} supprimés'
      readonly gone_many: '{{count}} supprimés'
      readonly starting_one: '{{count}} démarre'
      readonly starting_other: '{{count}} démarrent'
      readonly starting_many: '{{count}} démarrent'
      readonly here_one: '{{count}} fait ici'
      readonly here_other: '{{count}} faits ici'
      readonly here_many: '{{count}} faits ici'
      readonly refused_one: '{{count}} refusé'
      readonly refused_other: '{{count}} refusés'
      readonly refused_many: '{{count}} refusés'
      readonly expired_one: '{{count}} expiré'
      readonly expired_other: '{{count}} expirés'
      readonly expired_many: '{{count}} expirés'
      readonly started_one: '{{count}} lancé'
      readonly started_other: '{{count}} lancés'
      readonly started_many: '{{count}} lancés'
      readonly review_one: '{{count}} à relire'
      readonly review_other: '{{count}} à relire'
      readonly review_many: '{{count}} à relire'
    }
    readonly startAll: 'Tout lancer'
    readonly startAllLabel: 'Lancer chaque travail encore proposé, avec l’agent et le modèle choisis sur sa ligne'
    readonly whereWorktree: 'Chaque travail part du dernier commit, dans sa branche ; vos modifications non commitées restent ici.'
    readonly whereMixed: 'Chaque travail qui écrit part du dernier commit ; vos modifications non commitées restent ici.'
    readonly whereReadOnly: 'Chaque rôle de conseil lit ce dossier sans rien modifier.'
    readonly whereHere: 'Pas encore de commit : chaque travail se fera dans ce dossier.'
    readonly keys: '↑ ↓ pour choisir une ligne, Entrée pour la lancer'
    readonly place: {
      readonly readOnly: 'lecture seule'
      readonly branch: 'écrit dans sa branche'
      readonly folder: 'écrit dans ce dossier'
      readonly readOnlyRequested: 'lecture seule demandée'
      readonly mode: 'mode {{mode}}'
      readonly project: 'rôle du projet'
    }
    readonly row: {
      readonly starting: 'démarre…'
      readonly toggle: 'Montrer ou cacher la réponse de « {{title}} »'
      readonly nothing: 'rien à fusionner'
      readonly failed: 'pas lancé'
    }
    readonly state: {
      readonly running: 'en cours'
      readonly waiting: 'attend votre accord'
      readonly replied: 'a répondu'
      readonly silent: 'sans réponse'
      readonly stopped: 'arrêté'
      readonly error: 'en erreur'
      readonly gone: 'conversation supprimée'
    }
    readonly merge: {
      readonly action_one: 'Fusionner le travail prêt dans {{base}}'
      readonly action_other: 'Fusionner les {{count}} prêts dans {{base}}'
      readonly action_many: 'Fusionner les {{count}} prêts dans {{base}}'
      readonly recommended: {
        readonly action_one: 'Fusionner le travail recommandé dans {{base}}'
        readonly action_other: 'Fusionner les {{count}} travaux recommandés dans {{base}}'
        readonly action_many: 'Fusionner les {{count}} travaux recommandés dans {{base}}'
        readonly others_one: 'Inclure l’autre…'
        readonly others_other: 'Inclure les {{count}} autres…'
        readonly others_many: 'Inclure les {{count}} autres…'
        readonly confirm_one: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
        readonly confirm_other: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
        readonly confirm_many: 'L’agent ne recommande pas {{titles}}. Fusionner quand même ?'
        readonly confirmAction_one: 'Fusionner les {{count}} quand même'
        readonly confirmAction_other: 'Fusionner les {{count}} quand même'
        readonly confirmAction_many: 'Fusionner les {{count}} quand même'
        readonly none: 'L’agent ne recommande encore aucun travail.'
      }
      readonly progress_one: 'Fusion dans {{base}} : {{count}} sur {{total}}…'
      readonly progress_other: 'Fusion dans {{base}} : {{count}} sur {{total}}…'
      readonly progress_many: 'Fusion dans {{base}} : {{count}} sur {{total}}…'
      readonly result: {
        readonly done_one: '{{count}} travail fusionné dans {{base}} en {{duration}}.'
        readonly done_other: '{{count}} travaux fusionnés dans {{base}} en {{duration}}.'
        readonly done_many: '{{count}} travaux fusionnés dans {{base}} en {{duration}}.'
        readonly doneInSteps_one: '{{count}} travail fusionné dans {{base}} en {{merges}} fois.'
        readonly doneInSteps_other: '{{count}} travaux fusionnés dans {{base}} en {{merges}} fois.'
        readonly doneInSteps_many: '{{count}} travaux fusionnés dans {{base}} en {{merges}} fois.'
        readonly stopped_one: 'Fusion arrêtée : {{count}} travail fusionné dans {{base}}, les autres restent en attente.'
        readonly stopped_other: 'Fusion arrêtée : {{count}} travaux fusionnés dans {{base}}, les autres restent en attente.'
        readonly stopped_many: 'Fusion arrêtée : {{count}} travaux fusionnés dans {{base}}, les autres restent en attente.'
        readonly interrupted_one: 'Fusion interrompue par la fermeture de l’app : {{count}} travail fusionné dans {{base}}.'
        readonly interrupted_other: 'Fusion interrompue par la fermeture de l’app : {{count}} travaux fusionnés dans {{base}}.'
        readonly interrupted_many: 'Fusion interrompue par la fermeture de l’app : {{count}} travaux fusionnés dans {{base}}.'
      }
      readonly row: {
        readonly pending: 'en attente'
        readonly merging: 'fusion en cours'
        readonly resolving: 'résout le conflit'
        readonly merged: 'fusionné'
        readonly upToDate: 'déjà à jour'
        readonly conflict: 'conflit'
        readonly dirty: 'non commité'
        readonly failed: 'échec'
        readonly cleaned: 'branche supprimée'
        readonly resolved: 'conflit résolu · à relire'
      }
      readonly cleanup: 'Puis nettoyer (archiver, supprimer les branches)'
      readonly resolving: 'Conflit : le travail concerné le résout, puis la fusion s’arrête pour votre relecture.'
      readonly advice: {
        readonly recommended: 'L’agent recommande {{titles}}'
        readonly notReady_one: '{{titles}} n’est pas encore recommandé'
        readonly notReady_other: '{{titles}} ne sont pas encore recommandés'
        readonly unadvised_one: '{{titles}} n’a pas encore d’avis de l’agent'
        readonly unadvised_other: '{{titles}} n’ont pas encore d’avis de l’agent'
        readonly notReady_many: '{{titles}} ne sont pas encore recommandés'
        readonly unadvised_many: '{{titles}} n’ont pas encore d’avis de l’agent'
        readonly separator: ' ; '
        readonly end: '.'
      }
    }
    readonly outcome: {
      readonly start: 'Lancé'
      readonly here: 'Fait ici'
      readonly refuse: 'Refusé'
      readonly expired: 'Expiré'
    }
    readonly expiredHint: 'L’agent a redémarré entre-temps : « Lancer » lance ce travail comme « Lancer en parallèle… », sans réveil de l’agent.'
    readonly verdict: {
      readonly ready: 'Recommandé'
      readonly notReady: 'Pas encore recommandé'
      readonly stale: 'À revoir'
      readonly staleHint: 'Le travail a refait un tour depuis cette recommandation.'
    }
    readonly changes: 'Voir les modifications'
    readonly relayPending: 'Réponses pas encore transmises à {{agent}} — elles le seront avec votre prochain message'
    readonly relayPendingWake: 'Réponses pas encore transmises à {{agent}} — elles le seront quand ses travaux auront tous répondu, ou avec votre prochain message'
    readonly relayDone: 'Réponses transmises à {{agent}}'
    readonly fold: {
      readonly show_one: 'Afficher le travail'
      readonly show_other: 'Afficher les {{count}} travaux'
      readonly show_many: 'Afficher les {{count}} travaux'
      readonly hide: 'Replier'
      readonly clean: 'Nettoyer'
    }
  }
  readonly workMerge: {
    readonly action: 'Fusionner dans {{base}}'
    readonly step: {
      readonly merging: 'Fusion de {{branch}} dans {{base}}…'
      readonly conflict: 'Conflit dans {{files}}'
      readonly resolving: '{{name}} résout le conflit…'
      readonly pending: 'En attente : une autre fusion passe avant.'
    }
    readonly state: 'fusion…'
    readonly done: 'Fusionné dans {{base}}'
    readonly doneCleaned: 'Fusionné dans {{base}} · branche supprimée'
    readonly upToDate: 'Déjà dans {{base}} : rien à fusionner.'
    readonly archived: 'Sa conversation est archivée ; « Ouvrir sa conversation » la montre toujours.'
    readonly cleanupFailed: 'La branche n’a pas pu être supprimée : {{error}}'
    readonly conflict: 'Il reste des conflits dans {{files}} : la fusion s’est arrêtée.'
    readonly failed: 'La fusion n’a pas abouti : {{error}}'
    readonly dirty: 'Des modifications non commitées sont apparues dans sa branche : elle n’a pas été fusionnée.'
    readonly stopped: 'Fusion arrêtée avant ce travail.'
    readonly interrupted: 'Fusion interrompue par la fermeture de l’app.'
    readonly busy: 'Une autre fusion est en cours ici : ce travail pourra être fusionné ensuite.'
    readonly stateMerged: 'fusionné · {{time}}'
    readonly commit: 'commit {{commit}}'
    readonly reviewing: 'En relecture : la fusion attend la fin du Code reviewer.'
    readonly resolved: 'Conflit dans {{files}} résolu par {{name}}, à relire avant de fusionner. Rien n’en est entré dans {{base}}.'
  }
  readonly controlCategory: {
    readonly model: 'Modèle'
    readonly mode: 'Mode'
    readonly thought_level: 'Niveau de réflexion'
  }
  readonly updates: {
    readonly line: {
      readonly available: '<b>Bobine {{version}}</b> est disponible'
      readonly name: 'Bobine {{version}}'
      readonly preAvailable: 'Préversion disponible'
      readonly view: 'Voir'
      readonly viewLabel: 'Voir la version {{version}}'
      readonly later: 'Plus tard (plus rien pour la {{version}})'
    }
    readonly settings: {
      readonly label: 'Vérifier les nouvelles versions'
      readonly hint: 'Au lancement, une fois par jour au plus, Bobine regarde les versions publiées sur GitHub. Aucune de vos données n’est envoyée, rien ne s’installe tout seul.'
      readonly last: 'Dernière vérification'
      readonly never: 'Jamais'
      readonly todayAt: 'Aujourd’hui à {{time}}'
      readonly checkNow: 'Vérifier maintenant'
      readonly checking: 'Vérification…'
      readonly upToDate: 'Vous avez la dernière version (<b>{{version}}</b>).'
      readonly available: '<b>Bobine {{version}}</b> est disponible. Vous avez la {{current}}.'
      readonly view: 'Voir la version'
      readonly failed: {
        readonly offline: 'Pas de réponse de GitHub. Vérifiez la connexion, puis réessayez.'
        readonly limit: 'GitHub limite les vérifications pour l’instant. Réessayez dans une heure.'
        readonly unreadable: 'Réponse de GitHub illisible. Réessayez plus tard.'
      }
    }
    readonly privacy: {
      readonly title: 'Nouvelles versions'
      readonly hint: 'Le seul appel de Bobine qui ne vient ni d’un agent ni de vous : au lancement, une fois par jour au plus, la liste publique des versions sur GitHub. Seule la version de Bobine est transmise ; rien ne s’installe.'
    }
  }
  readonly roundtable: {
    readonly name: 'Tour de table'
    readonly command: {
      readonly description: 'Poser la question à plusieurs modèles'
      readonly usage: 'Écrivez après /roundtable votre question : plusieurs modèles y répondent sans se voir, puis la conversation en fait la synthèse.'
      readonly button: 'Tour de table : poser la question à plusieurs modèles'
      readonly tag: 'Tour de table'
      readonly close: 'Revenir à une question simple'
      readonly running: 'Un tour de table est déjà en cours : attendez sa synthèse.'
    }
    readonly line: {
      readonly participants_one: '{{count}} participant'
      readonly participants_many: '{{count}} participants'
      readonly participants_other: '{{count}} participants'
      readonly plusSynthesis: '+ synthèse'
      readonly choose: 'Choisir les participants'
      readonly chooseHint: '2 à 5 modèles'
      readonly slots_one: 'Trop de travaux à la fois : il en faut {{count}} de plus'
      readonly slots_many: 'Trop de travaux à la fois : il en faut {{count}} de plus'
      readonly slots_other: 'Trop de travaux à la fois : il en faut {{count}} de plus'
      readonly slotsSettings: 'Réglages'
      readonly unavailable: '{{agent}} n’est plus disponible : choisissez un autre participant'
      readonly by: '{{models}} · par {{agent}}'
      readonly sendsQuestion: 'Chacun reçoit la question.'
      readonly sendsFiles: 'Chacun reçoit la question et les fichiers joints.'
      readonly sendsExchange: 'Chacun reçoit la question et le dernier échange de cette conversation.'
      readonly sendsAll: 'Chacun reçoit la question, les fichiers joints et le dernier échange de cette conversation.'
      readonly unknownAgent: 'Un agent retiré'
      readonly byTo: '{{models}} · par {{agent}} · vers {{destination}}'
      readonly needTwo: 'il en faut au moins 2'
      readonly agentTo: '{{agent}} · vers {{destination}}'
      readonly arbiter: '{{name}} fait la synthèse de ce tour : choisissez un autre participant'
    }
    readonly cost: {
      readonly full: 'au moins {{n}} fois les jetons d’une question simple'
      readonly short: 'au moins {{n}} fois plus de jetons'
      readonly tiny: '≥ {{n}}× jetons'
    }
    readonly menu: {
      readonly title: 'Participants · 2 à 5'
      readonly others: 'Autres modèles…'
      readonly search: 'Rechercher un modèle'
      readonly footer: 'Chacun reçoit la question et peut lire les fichiers de ce dossier.'
      readonly full: '5 participants au plus'
      readonly gone: 'N’existe plus : décochez-le'
      readonly modelGone: 'Modèle indisponible : décochez-le'
      readonly arbiter: 'C’est le modèle de cette conversation : il fait la synthèse'
      readonly arbiterShort: 'fait la synthèse de ce tour'
      readonly loadingModels: '{{agent}} · chargement des modèles…'
      readonly defaultModel: '{{agent}} · modèle par défaut'
    }
    readonly card: {
      readonly title: 'Tour de table'
      readonly progress_one: '{{count}} avis sur {{total}}'
      readonly progress_many: '{{count}} avis sur {{total}}'
      readonly progress_other: '{{count}} avis sur {{total}}'
      readonly opinions_one: '{{count}} avis'
      readonly opinions_many: '{{count}} avis'
      readonly opinions_other: '{{count}} avis'
      readonly synthesizing: 'synthèse en cours'
      readonly waitingAgent: 'synthèse en attente : l’agent répond'
      readonly held: 'synthèse retenue : plafond de la conversation atteint'
      readonly interrupted: 'interrompu par le redémarrage de l’app'
      readonly stopped: 'arrêté'
      readonly synthesizeNow: 'Synthétiser sans attendre'
      readonly synthesizeNowShort: 'Synthétiser'
      readonly synthesizeWith_one: 'Synthétiser avec {{count}} avis'
      readonly synthesizeWith_many: 'Synthétiser avec {{count}} avis'
      readonly synthesizeWith_other: 'Synthétiser avec {{count}} avis'
      readonly stop: 'Arrêter'
      readonly stopAll: 'Arrêter le tour de table'
      readonly relaunch: 'Relancer'
      readonly open: 'Ouvrir sa conversation'
      readonly used: 'Consommé : {{total}}'
      readonly tokens: '{{tokens}} jetons'
      readonly single: 'Un seul avis : pas de synthèse.'
      readonly none: 'Aucun avis : pas de synthèse.'
      readonly stopSeat: 'Arrêter {{name}}'
      readonly attachments: 'Fichiers joints : {{files}}'
      readonly withExchange: 'Avec le dernier échange de cette conversation'
      readonly footerLevel: '{{level}} · chacun répond sans voir les autres'
      readonly noOpinions_one: '{{count}} sans avis'
      readonly noOpinions_many: '{{count}} sans avis'
      readonly noOpinions_other: '{{count}} sans avis'
      readonly relaunchStopped_one: 'Relancer le participant arrêté'
      readonly relaunchStopped_many: 'Relancer les {{count}} participants arrêtés'
      readonly relaunchStopped_other: 'Relancer les {{count}} participants arrêtés'
      readonly stopping: 'arrêt en cours'
      readonly letter: 'Participant {{letter}}'
      readonly synthesisFailed: 'la synthèse a échoué'
      readonly decisionFailed: 'la décision a échoué'
      readonly stepFailed: 'La demande n’a pas abouti : relancez-la.'
      readonly folderChanged: 'Le dossier a changé pendant le tour de table. Vérifiez avant d’appliquer.'
      readonly folderChangedFiles: 'Le dossier a changé pendant le tour de table : {{files}}. Vérifiez avant d’appliquer.'
    }
    readonly state: {
      readonly waiting: 'en attente'
      readonly working: 'au travail'
      readonly answered: 'a répondu'
      readonly removed: 'conversation supprimée'
      readonly changedFolder: 'a modifié des fichiers du dossier'
      readonly error: 'Sans avis : {{reason}}'
      readonly modelNotOffered: 'Modèle non proposé par {{agent}} pour le moment.'
      readonly stopped: {
        readonly user: 'Arrêté par vous'
        readonly 'early-synthesis': 'Arrêté : synthèse sans attendre'
        readonly 'roundtable-stopped': 'Arrêté avec le tour de table'
        readonly 'cost-cap': 'Arrêté : plafond de la conversation atteint'
        readonly restart: 'Arrêté : redémarrage de l’app'
        readonly removed: 'Arrêté : conversation mise à la corbeille'
      }
      readonly reason: {
        readonly 'model-not-found': 'modèle introuvable'
        readonly 'model-not-applied': 'modèle non appliqué'
        readonly 'agent-error': 'erreur de l’agent'
        readonly 'start-failed': 'l’agent n’a pas démarré'
        readonly unavailable: 'agent indisponible'
      }
      readonly readOnly: {
        readonly enforced: 'Lecture seule'
        readonly native: 'Lecture seule garantie (rôle Participant installé)'
        readonly requested: 'Lecture seule demandée : vérifiée sur les fichiers suivis par git'
        readonly unverified: 'Lecture seule demandée, non vérifiée (dossier hors git)'
      }
      readonly noOpinionBecause: 'Sans avis : {{reason}}'
      readonly noOpinionAfter: 'Sans avis : {{reason}} au bout de {{duration}}'
      readonly readOnlyShort: {
        readonly enforced: 'Lecture seule'
        readonly native: 'Lecture seule (rôle installé)'
        readonly requested: 'Lecture seule demandée'
        readonly unverified: 'Lecture seule non vérifiée'
      }
      readonly trashed: 'conversation à la corbeille'
      readonly held: 'retenu par le plafond de sa conversation'
      readonly changedFolderShort: 'fichiers modifiés'
    }
    readonly confidence: {
      readonly high: 'confiance haute'
      readonly medium: 'confiance moyenne'
      readonly low: 'confiance basse'
    }
    readonly formatNotFollowed: 'format non suivi'
    readonly synthesis: {
      readonly label: 'Synthèse du tour de table · {{model}}'
      readonly requested_one: 'Synthèse demandée · {{count}} avis'
      readonly requested_many: 'Synthèse demandée · {{count}} avis'
      readonly requested_other: 'Synthèse demandée · {{count}} avis'
      readonly apply: 'Demander à {{agent}} de l’appliquer'
      readonly applyDraft: 'Applique ta recommandation du tour de table.'
      readonly changed: '{{agent}} a modifié des fichiers pendant la synthèse.'
      readonly changedFiles: '{{agent}} a modifié des fichiers pendant la synthèse : {{files}}'
      readonly ranCommand: '{{agent}} a lancé une commande pendant la synthèse : la lecture seule n’était que demandée.'
      readonly labelWith_one: 'Synthèse du tour de table · {{model}} · {{count}} avis'
      readonly labelWith_many: 'Synthèse du tour de table · {{model}} · {{count}} avis'
      readonly labelWith_other: 'Synthèse du tour de table · {{model}} · {{count}} avis'
    }
    readonly rebuttal: {
      readonly action: 'Faire réagir les participants'
      readonly title: 'Réplique'
      readonly answers_one: '{{count}} réponse'
      readonly answers_many: '{{count}} réponses'
      readonly answers_other: '{{count}} réponses'
      readonly held: 'réplique retenue : plafond atteint'
      readonly stance: {
        readonly maintains: 'maintient'
        readonly nuances: 'nuance'
        readonly rallies: 'se rallie'
      }
      readonly requested: 'Réplique demandée par le tour de table'
      readonly waiting: 'en attente : il finit son travail en cours'
      readonly folderChanged: 'Le dossier a changé pendant la réplique. Vérifiez avant d’appliquer.'
      readonly folderChangedFiles: 'Le dossier a changé pendant la réplique : {{files}}. Vérifiez avant d’appliquer.'
    }
    readonly decision: {
      readonly label: 'Décision du tour de table · {{model}}'
      readonly requested_one: 'Décision demandée · {{count}} réplique'
      readonly requested_many: 'Décision demandée · {{count}} répliques'
      readonly requested_other: 'Décision demandée · {{count}} répliques'
      readonly again: 'Demander la décision'
      readonly changed: '{{agent}} a modifié des fichiers pendant la décision.'
      readonly changedFiles: '{{agent}} a modifié des fichiers pendant la décision : {{files}}'
      readonly ranCommand: '{{agent}} a lancé une commande pendant la décision : la lecture seule n’était que demandée.'
      readonly labelWith_one: 'Décision du tour de table · {{model}} · {{count}} réplique'
      readonly labelWith_many: 'Décision du tour de table · {{model}} · {{count}} répliques'
      readonly labelWith_other: 'Décision du tour de table · {{model}} · {{count}} répliques'
    }
    readonly error: {
      readonly running: 'Un tour de table est déjà en cours dans cette conversation : attendez sa synthèse.'
      readonly task: 'Pas de tour de table depuis un travail : lancez-le depuis sa conversation d’origine.'
      readonly archived: 'Cette conversation est archivée : désarchivez-la pour lancer un tour de table.'
      readonly discussion: 'Le tour de table se lance dans un projet, pas dans une discussion.'
      readonly slots_one: 'Trop de travaux à la fois : il en faut {{count}} de plus (Réglages)'
      readonly slots_many: 'Trop de travaux à la fois : il en faut {{count}} de plus (Réglages)'
      readonly slots_other: 'Trop de travaux à la fois : il en faut {{count}} de plus (Réglages)'
      readonly phase: 'Ce n’est plus possible à cette étape du tour de table.'
      readonly rebuttalOnce: 'Une seule réplique par tour de table.'
      readonly quorum: 'Il faut au moins deux avis pour une synthèse.'
      readonly selection: {
        readonly 'too-few': 'Choisissez au moins 2 participants.'
        readonly 'too-many': '5 participants au plus.'
        readonly duplicate: 'Ce modèle est déjà parmi les participants.'
        readonly 'single-seat': 'Cet agent ne participe qu’une fois, sans choix de modèle.'
        readonly 'model-not-allowed': 'Cet agent ne permet pas de choisir son modèle.'
        readonly 'unknown-agent': 'Cet agent n’existe plus.'
        readonly unavailable: 'Cet agent est indisponible.'
        readonly arbiter: 'L’agent et le modèle de cette conversation arbitrent le tour : ils ne peuvent pas aussi participer.'
      }
      readonly unavailable: 'Le tour de table n’est pas encore disponible dans cette version.'
      readonly unknown: 'Ce tour de table n’existe pas dans cette conversation.'
      readonly attachmentsLost: 'Les pièces jointes de ce tour ne sont plus disponibles depuis le redémarrage de l’app : lancez un nouveau tour de table.'
      readonly question: 'La question dépasse 8 000 caractères : raccourcissez-la, ou joignez le détail en fichier.'
      readonly archivedGesture: 'Cette conversation est archivée : désarchivez-la pour continuer son tour de table.'
      readonly arbiter: 'L’agent et le modèle de cette conversation sont aussi ceux d’un participant : changez de modèle, puis relancez la synthèse.'
    }
    readonly export_one: 'Tour de table à {{count}} participant'
    readonly export_many: 'Tour de table à {{count}} participants'
    readonly export_other: 'Tour de table à {{count}} participants'
    readonly held: {
      readonly synthesis: 'Demande de synthèse du tour de table'
      readonly verdict: 'Demande de décision du tour de table'
      readonly rebuttal: 'Réplique du tour de table'
      readonly question: 'Question du tour de table'
    }
  }
  readonly a11y: {
    readonly turnDone: 'Réponse terminée'
    readonly apiKeyField: 'Clé d’API de {{name}}'
    readonly tasksProgress: 'Tâches de l’agent : {{done}} sur {{total}}'
    readonly changes_one: '{{action}} : {{count}} fichier, +{{added}} −{{removed}}'
    readonly changes_many: '{{action}} : {{count}} fichiers, +{{added}} −{{removed}}'
    readonly changes_other: '{{action}} : {{count}} fichiers, +{{added}} −{{removed}}'
    readonly composer: 'Message à l’agent'
    readonly commandCount_one: '{{count}} commande'
    readonly commandCount_many: '{{count}} commandes'
    readonly commandCount_other: '{{count}} commandes'
    readonly mentionMenu: 'Rôles, contexte et fichiers'
    readonly mentionCount_one: '{{count}} proposition'
    readonly mentionCount_many: '{{count}} propositions'
    readonly mentionCount_other: '{{count}} propositions'
  }
  readonly repoQueue: {
    readonly waitingPush: 'En attente : une poussée est en cours sur ce dépôt, l’opération demandée passe juste après.'
    readonly waitingOther: 'En attente : une autre opération git est en cours sur ce dépôt, l’opération demandée passe juste après.'
  }
}
