# 328 — Voyants d'état lisibles sans la couleur

- **Statut** : à faire. À traiter après la 327.
- **Dépend de** : 327 (couleurs d'ajout et de suppression, protanopie)
- **Agents** : les deux. Interface seulement, rien de propre à un agent (ADR-0011).

## Pourquoi

Jérôme est fortement protanope. Relevé par la relecture des couleurs de la 327
(`~/Dev/bobine-oss-wt/maquettes-modifs/relecture-vert-rouge.md`, § 6) : partout ailleurs, un état
est dit par une icône (✓, ✕, ⚠) et un mot, et la couleur n'est qu'un renfort. Mais quelques voyants
ronds n'ont pas d'icône : seule leur couleur dit l'état (prêt, occupé, en attente, en erreur). Pour un
protan, le vert et le rouge s'y confondent.

Voyants concernés, à confirmer en ouvrant la fiche :
- `.status-dot` de l'avatar de l'agent (`styles.css`, `Sidebar.tsx`, `AgentsSettings.tsx`) :
  `ready`, `busy`, `starting`, `needs-action`, `error`, `exited` ;
- voyants des rôles (`RoleAvatar.tsx`, `roles.css` : `data-state` `done`, `error`, `unread`) ;
- états des sous-agents (`SubagentsCard.tsx`, `.subagent-state`) et des travaux (`WorkCard.tsx`,
  `work-card.css` : `.work-state`, `.work-group-state`).

## Critères d'acceptation

- [ ] Chaque voyant se lit sans la couleur, par sa **forme** : par exemple plein (prêt), anneau
      (en attente ou occupé, animé si l'animation est permise), anneau barré ou croix (erreur),
      demi-plein (démarre). La couleur reste un renfort.
- [ ] Le nom accessible et l'infobulle disent l'état en mots.
- [ ] Lisible en protanopie et en deutéranopie simulées (matrices de Machado), en clair et en sombre.
- [ ] Couleurs forcées de Windows : la forme survit.
- [ ] « Réduire les animations » respecté (fiche 306).
- [ ] Rien ne touche au contenu affiché (même frontière que la 327).
- [ ] Testé contre l'agent factice : un agent prêt, occupé, en attente d'action, en erreur
      (scénarios `demo`, `connexion-terminal`, `plantage`), un rôle en erreur, un sous-agent fini.

## Plan

À écrire à l'ouverture de la fiche, après la 327 : inventaire exact des voyants, maquette des formes
(clair, sombre, simulations), puis code.

## Journal

- 2026-12-05 : fiche ouverte (à faire), issue de la relecture des couleurs de la 327.
