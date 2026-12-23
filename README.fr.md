# Camerata pour Orca

[English](README.md) · [Русский](README.ru.md) · **Français**

Un panneau et une vue pour les fichiers `.camerata` qui montrent une guilde en pixel art avec les tâches et les statuts des agents du dépôt ouvert. Toutes ses branches partagent une salle, et la marque `⑂` d’une ligne indique la branche.

Le projet complet avec les images, une démo et d’autres façons de le lancer : [b00tiful/camerata](https://github.com/b00tiful/camerata).

## Installation

```bash
orca plugin install b00tiful/camerata-orca
```

Sous Linux, la commande est `orca-ide`. Orca montre les droits demandés et te demande de les approuver. Choisis ensuite l’étoile Camerata dans le panneau de droite.

## Utilisation

- Déplace la carte avec le bouton gauche de la souris, zoome avec la molette ou clique sur le pourcentage pour voir toute la carte.
- Clique sur « En attente » et choisis une tâche pour trouver l’agent.
- Sélectionne une tâche dans la liste pour voir des arcs entre son agent et les agents qui lui sont liés.
- Clique sur un héros ou sur le crayon pour changer le nom, le métier, l’apparence, le familier, le rôle, le modèle et l’effort. Un rôle manuel l’emporte sur l’automatique. Le modèle et l’effort comblent les lacunes des données d’Orca.
- La fiche d’un héros a le bouton « Attribuer un poste ». Choisis l’une des 18 places de la carte et l’agent y reste. Le métier ne change pas.
- Clique sur le tableau à gauche de la table de commandement. Il montre qui a confié du travail à qui, qui est occupé depuis le plus longtemps et qui t’attend.
- Un repère au bord de la carte indique où un agent attend une réponse, même sur une autre page. La cloche de la table de commandement mène à ces agents tour à tour, et la carte posée sur la table ouvre l’une des cinq zones.
- Avec plusieurs branches, chacune a un fanion derrière l’épaule du héros et à côté du nom dans la liste.
- « Chronique du jour », près de la liste des événements, montre les dernières vingt-quatre heures de l’équipe en bandes et une courte relecture.
- Un panneau étroit a un bouton pour le mode compact : une petite carte, les compteurs et une ligne par agent.
- « Parcours des tâches » guide la caméra le long des missions liées et s’arrête chez un agent qui t’attend. « Salle calme » garde une zone lumineuse et baisse le son.
- Clique sur l’icône de terminal d’une ligne pour voir les 60 dernières lignes de l’écran de l’agent. Un clic droit sur la ligne ou sur le héros fonctionne aussi. La fenêtre ne fait qu’afficher du texte.
- L’anglais est la langue par défaut. Le sélecteur EN / RU / FR change aussitôt la langue de l’interface et des exemples de démo. Les noms de projets, les tâches et les messages d’Orca restent tels quels.
- Choisis 48, 24, 12 ou 6 images par seconde, ou « Image fixe ».
- En « Auto », une journée dure 30 minutes. À la main, tu peux choisir l’aube, le grand soleil, l’heure dorée, la pluie ou la nuit.
- Le bouton haut-parleur active les sons du monde. Le son est coupé par défaut.
- Le bouton planète ou le vitrail de la bibliothèque ouvre les archives des agents de tous les projets : portrait, nom, projet, modèle, effort et dates, avec une recherche et des filtres.
- La liste des lieux contient la cuisine, les archives stellaires, des clairières et la rive.
- Clique sur un robot serveur, la porte de lune, la maquette des planètes à l’observatoire, le soufflet de la forge (le foyer dans les autres lieux), le chat de la bibliothèque ou l’une des deux clairières. Un cadre en pixels les entoure sous le pointeur. Ces scènes sont décoratives.
- Pour essayer sans vraies sessions, appuie sur « Démo ». La clé à molette de la démo joue une panne et le nettoyage.

Le bouton livre ouvre le guide de terrain. Choisis l’une des 72 créatures pour l’appeler dans le monde pendant 14 secondes. En « Image fixe », l’invitée reste sur place. Choisis une fréquence pour relancer l’animation. Les images et les sons intégrés sont générés localement.

## Équipe et trophées

Les compteurs filtrent les agents par statut. La recherche, le tri et le choix d’une branche ou d’un modèle sont au-dessus de la liste. La flèche d’une fiche ouvre les répliques, les liens et les événements. Un clic sur un événement trouve le héros.

La coupe et l’étagère de la salle ouvrent l’historique de sept jours. Un tour terminé sans erreur rapporte un objet, et un nouveau tour sur la même tâche augmente son niveau. Les empreintes de la tâche et du héros, le métier, l’heure, la durée, le nombre de tours et le niveau sont conservés, jusqu’à 160 enregistrements par salle, sans le texte des tâches. Des événements entre deux interrogations peuvent passer inaperçus.

La constellation du projet est au-dessus de la liste des trophées. Une étoile ouvre une fiche avec le héros et la chaîne de travaux liés. Après 1, 5 et 12 tâches terminées, des lanternes, des fanions et un monument apparaissent dans une clairière.

Appuie sur « ? » près du zoom pour retrouver les conseils masqués. Un clic sur le pourcentage montre le monde avec de nouvelles zones au nord et au sud. Chaque lieu a son propre panorama.

## Rôles et scènes

L’Orchestrateur et le Conseiller de ton équipe sont assis à la table du centre. Camerata les choisit selon les rôles d’Orca, les balises, les liens et l’ordre des terminaux, et les retient pour chaque projet. Si l’Orchestrateur est fermé, un autre agent le remplace jusqu’à son retour. Un messager vole vers un agent quand il se met au travail ou reçoit une tâche, et revient avec un rapport à la fin du tour.

Un jardinier, un allumeur de lanternes, un pêcheur et le gardien de la bibliothèque se promènent dans le hub. Ce sont des habitants du monde, pas des agents. Eux et les héros prennent des objets, caressent les animaux et s’arrêtent pour bavarder.

La météo, les animaux, les habitants, les objets et les visites des héros à la cuisine et aux archives sont décoratifs. Ils ne changent ni statuts ni tâches et ne montrent aucun document du projet.

## Données et droits

| Autorisation | Pourquoi |
| --- | --- |
| `agent:read` | La liste des agents de ce projet et des autres, et les événements de statut |
| `workspace:read` | Les branches du dépôt, leurs noms et les changements d’espace de travail |
| `terminal:read` | L’affichage du terminal et les répliques automatiques |
| `storage:own` | Les réglages et les archives des agents dans le stockage du plugin |

Le profil est `trusted-worker`. Le fichier `worker.ts` tourne dans un processus Node.js séparé avec les droits de ton compte utilisateur, et les autorisations du tableau ne limitent que les appels à Orca. Le worker n’écrit pas dans les terminaux, ne lance pas de commandes et n’utilise pas le réseau. Pour le modèle et l’effort de raisonnement, il lit les journaux locaux de Claude Code et de Codex et la base de la session Antigravity CLI correspondante. Sans données, un tiret s’affiche.

Les répliques sont activées par défaut. Pendant que le panneau est ouvert, Camerata lit les messages visibles de l’assistant dans les journaux des sessions actives de Claude Code et de Codex, les statuts d’Orca et, à tour de rôle, les écrans des agents locaux au travail, jusqu’à 60 lignes d’un écran toutes les quelques secondes. Un filtre écarte les commandes et les indices de secrets, mais il peut se tromper. Coupe les répliques avec le bouton bulle avant de partager ton écran. Les répliques ne sont pas enregistrées. Clique sur une bulle pour lire tout l’extrait.

L’écran d’un terminal peut contenir des mots de passe et des clés, et Camerata ne les masque pas. N’ouvre pas l’affichage du terminal pendant un partage d’écran.

Si la liste complète des branches n’a pas été chargée, le panneau montre la branche ouverte et en donne la raison. Il faut Orca avec Host API 1.10. Le journal des événements ne vit qu’en mémoire.

Le panneau ne montre que ce qu’Orca lui transmet. Un tiret à la place du modèle ou de l’effort signifie que ni les données d’Orca ni un journal de session de cet ordinateur ne les contiennent. Si Orca n’a transmis aucun lien entre agents, il n’y a pas d’arcs, et le duo de tête est choisi selon l’ordre des terminaux. Le rôle, le modèle et l’effort se règlent dans la fiche d’un héros ou avec des balises dans le titre de la tâche, par exemple `[role:lead] [model:nom] [effort:high]`. Une panne s’affiche après un tour en échec signalé par Orca ou avec la balise `[exit:1]`. L’option `--terminal-signals` n’existe que dans la fenêtre Linux séparée.

La chronique du jour garde l’heure, une empreinte du héros et le statut des dernières vingt-quatre heures dans les réglages du plugin, jusqu’à 480 enregistrements par salle. Les noms de branches et de tâches n’y sont pas conservés.

Les archives des agents gardent le nom, l’apparence, le projet, la branche, le programme, le modèle, l’effort et les dates dans le stockage du plugin. Elles n’ont ni tâches, ni répliques, ni identifiants de session. Pour connaître les agents des autres projets, le worker demande leur liste à Orca mais ne lit pas leurs terminaux. Seuls le modèle et l’effort viennent des journaux de session de cet ordinateur. Il attend une réponse 2,5 secondes au plus et la met à jour toutes les 20 secondes. Les branches sans terminal ouvert sont interrogées toutes les 10 minutes. Orca accorde jusqu’à 5 Mo à un plugin, de quoi conserver environ 10 000 agents.

Un fichier `.camerata` est un point d’entrée vers le grand onglet, et son contenu ne change jamais.

Ouvrir `panel/index.html` en dehors d’Orca donne une démo locale.

## Licence

[MIT](LICENSE). La police Alegreya Sans fournie est sous la [SIL Open Font License 1.1](panel/Alegreya-LICENSE.txt).
