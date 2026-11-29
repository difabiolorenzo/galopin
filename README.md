<p align="center">
  <img src="src/img/icon/icon-192.png" alt="Logo de Galopin" width="96" height="96">
</p>

<h1 align="center">Galopin</h1>

Application web  de jeu de soirée en ligne dans le navigateur (téléphone ou ordinateur) sans installation.

Disponible en ligne : https://difabiolorenzo.github.io/galopin/

> **Packs en cours d'écriture.** Galopin repart d'une base entièrement originale : les packs s'écrivent petit à petit, en français d'abord. Bringue compte déjà cinq packs (Apéro, Soirée, Au bar, Sans filtre, et N'importe quoi en expérimental) et Question un pack ; Je n'ai jamais et le mode équipe (Guerre) arriveront avec leurs packs. L'avancement est détaillé dans [Packs de phrases](#packs-de-phrases).

# Prévention

L'abus d'alcool est dangereux pour la santé. Pour plus d'information sur l'alcool et l'alcoolisme:
- rendez vous sur [alcool-info-service.fr](https://www.alcool-info-service.fr/)
- ou appeler le `0 980 980 930` _de 8h à 2h, appel non surtaxé_

En poursuivant, vous confirmez être responsables des éventuelles conséquences que pourrait engendrer l'utilisation de Galopin. Prenez soin de vous et des autres.

L'application n'utilise que des données locales (cookies + `localStorage`) : liste des joueurs, noms d'équipe et réglages. Aucune donnée personnelle n'est collectée.

# Modes de jeu

## Bringue

Chaque partie de `Bringue` compte jusqu'à 50 cartes, dont la couleur indique la famille.

### Probabilités

Chaque carte appartient à une **famille**, qui fixe sa couleur. Le tirage se fait en quatre temps : la famille (selon son poids), puis le pack (à égalité parmi les packs cochés qui ont cette famille), puis le type de carte, puis la carte (au hasard parmi celles pas encore jouées).

| Famille | Poids | Conditions |
|---|---|---|
| Action | 25 | |
| Parole | 30 | |
| Collectif | 25 | |
| Manche | 10 | Jamais sur les 2 dernières cartes |
| Règle (ex-virus) | 5 | À partir de la 11e carte, une seule par partie ; elle dure 2 à 4 cartes |
| Cul-sec | 5 | À partir de la 21e carte, une seule par partie |

Les poids sont relatifs : une famille qui ne peut pas sortir (pas encore débloquée, déjà jouée, désactivée, ou absente des packs cochés) est retirée et les autres se partagent sa part. Sur les 10 premières cartes, par exemple, les chances sont d'environ 28 % Action, 33 % Parole, 28 % Collectif et 11 % Manche.

Une partie compte jusqu'à 50 cartes (moins si les packs en ont moins), plus les suites encore en attente, jouées à la fin. Les règles et les culs-secs peuvent être désactivés dans les réglages, ainsi que le nombre de gorgées minimum et maximum.

## Bringue — Guerre (mode équipe)

Aucun pack pour l'instant : le pack Équipes est prévu (voir [Packs de phrases](#packs-de-phrases)).

Les joueurs sont répartis en **2 équipes** (noms personnalisables), affichées à l'écran des joueurs. Les phrases sont tournées vers les équipes (tokens `%t`/`%1`, `%2`… remplacés par les noms).
- Minimum **2 joueurs** pour lancer une partie.
- Pas de Règle ni de Cul-sec : seules les familles Action, Parole, Collectif et Manche sortent.
- Un sélecteur d'équipe est disponible dans le modificateur de phrase.

## Je n'ai jamais

Si vous avez déjà fait, vous en tirez les conséquences. Le mode reste masqué tant qu'aucun pack n'est disponible.

## La Chaîne

Le but est de former une chaîne de bonnes réponses consécutives (6 par défaut) durant le temps de la manche (60 secondes).
C'est la personne dont le prénom est le premier dans l'ordre alphabétique qui débute la manche.
Lorsque la personne répond correctement à la question posée, l'animateur dit « Correct ».
Si le joueur ne trouve pas ou répond incorrectement, la chaîne retombe à 0.
Néanmoins, les candidats peuvent dire « Banque » après que leur prénom ait été prononcé, le nombre de bonnes réponses est alors mis en banque.
Après la fin de chaque manche, les joueurs votent pour désigner le joueur le plus faible.
En attendant de nouvelles questions, La Chaîne utilise le pack « Question pour un Picton ».

Réglages : difficulté des questions (niveaux 1 à 4, ou « progressive » : la chaîne fait monter la difficulté), chaîne maximale ou pas de maximum, comportement en cas d'égalité lors du vote (le meilleur joueur décide, les statistiques désignent le perdant, ou tirage au sort).

## Question

Quatre manches jouables, tirées des packs de questions. Le téléphone se pose sur la table : chaque joueur a son bouton, et le premier qui appuie prend la main.

* `Premier à 9` : les questions valent 1 à 3 points, le premier à **9 points** gagne. Un joueur qui se trompe ne peut plus répondre à cette question.
* `Thème à 4` : chacun son tour, le joueur choisit un thème (3 au choix et 1 thème mystère) et a **40 secondes** pour enchaîner 4 bonnes réponses. La meilleure série l'emporte. Une mauvaise réponse remet la série à 0 et coûte des gorgées.
* `Duel` : **2 joueurs**, le premier à **12 points** gagne. Le joueur à qui la main est proposée la prend ou la laisse, puis le chrono de 20 secondes passe par des zones à 4, 3, 2 et 1 points, qui appartiennent à tour de rôle à chaque joueur.
* `Mort subite` : mêmes règles que Premier à 9, le premier à **2 points** gagne.

Une liste en lecture seule permet de revoir les questions jouées. Sans joueur enregistré, les questions s'affichent comme des cartes, sans score. Les bases de questions se choisissent dans les réglages.

# Packs de phrases

Les bases de données sont organisées en **packs** : chaque pack est identifié par un `id` (ex. `bringue_apero_fr`) et mis en cache dans `localStorage`.

## Bringue

Six packs principaux, découpés par moment de la soirée et par intensité (1 tranquille, 2 audacieux, 3 coquin). Une carte n'appartient qu'à un pack ; on peut en cocher plusieurs pour les jouer ensemble.

| Pack | Pour qui, quand | Intensité | Cartes écrites / visées |
|---|---|---|---|
| Apéro | Groupe qui se connaît peu, début de soirée | 1 | 74 / ≈ 300 |
| Soirée | Le pack central, entre amis | 2 | 38 / ≈ 900 |
| N'importe quoi | Vieux amis, fin de soirée, l'absurde | 2 | 39 / ≈ 500 |
| Sans filtre (18+) | Groupe complice et majeur | 3 | 91 / ≈ 450 |
| Au bar | Jouer au bar, avec les gens autour | 2 | 31 / ≈ 325 |
| Équipes | Mode Guerre, grand groupe compétitif | 2 | pas commencé / ≈ 350 |

Avancement au 29 novembre 2026. Un pack expérimental n'apparaît qu'avec le réglage « Afficher les packs expérimentaux » du gestionnaire de packs. Des extensions thématiques (anniversaire, coloc, vacances…), à jouer en plus d'un pack principal, viendront après les packs principaux.

## Je n'ai jamais

Trois niveaux prévus, pas encore commencés :

| Pack | Pour qui | Intensité | Cartes visées |
|---|---|---|---|
| Sage | Groupe qui se connaît peu | 1 | ≈ 250 |
| Fête | Entre amis, sans vie intime | 2 | ≈ 200 |
| Coquin | Adultes complices | 3 | ≈ 350 |

## Quiz

| Pack | Modes |
|---|---|
| Question pour un Picton | Question, La Chaîne |

## Langues

- L'**interface** est traduite en **6 langues** : `fr`, `it`, `en`, `de`, `es`, `pt` (sélecteur dans le menu). ⚠️ Les traductions sont des contributions à **relire par un locuteur** ; signalez toute correction.
- Les packs s'écrivent en français d'abord ; les autres langues seront traduites depuis le nouveau français. L'interface reste disponible dans les 6 langues.
- Réglage « Langue des packs » (gestionnaire de packs) : « Ma langue » par défaut, une langue précise ou « Toutes ».

## Bases de données externes

- Import d'une base de données externe via **URL** (bouton « + » à côté de « Base de données »), mise en cache dans `localStorage`.
- Un gestionnaire permet de télécharger, recharger, décharger ou oublier chaque pack, d'explorer son contenu et de filtrer par langue.

# Réglages

- Animations, indicateur de couleur, **mode sombre**.
- Nombre de gorgées **minimum / maximum**, désactivation des virus / culs-secs, publications sur les réseaux sociaux.
- Chaîne maximum de La Chaîne, difficulté, comportement en cas d'égalité.
- Réponse du mode Question : cachée au clic ou directement visible.
- Noms des joueurs, des équipes et réglages **sauvegardés** (cookies).

# Installation & usage

## En ligne

Rendez-vous sur https://difabiolorenzo.github.io/galopin/

## Hors-ligne (PWA)

Galopin est une **Progressive Web App** :
- Installable comme application (`Manifest.webmanifest`).
- Fonctionne **hors-ligne** grâce à un service worker (`sw.js`) : réseau d'abord, repli sur le cache ; aucune dépendance externe (pas de CDN).
- L'installation est proposée par le navigateur.

## En local (développement)

```bash
python -m http.server 8000
# puis http://localhost:8000/
```

> **`file://` n'est pas supporté à froid** : ouvrir `index.html` directement ne permet pas de charger les packs (`fetch()` bloqué sur ce protocole). Seul le contenu déjà en cache fonctionne, et l'import de BDD distante reste soumis au CORS. Un avertissement s'affiche dans ce cas (protocole `file://`).

Aucune commande de build/test/lint. Pour lancer : servir un serveur HTTP statique (voir plus haut).

# Développement

Projet en **vanilla JavaScript** (aucun build step, aucun framework de test, pas de npm/webpack/vite). Aucune bibliothèque CSS : base, composants et modales maison (`tokens.css`, `components.css`, `ui.js`) ; polices et icônes en local.

# Licence

Projet personnel, code et packs sous licence [MIT](LICENSE). Les polices (Poppins, Bricolage Grotesque) restent sous leur licence OFL, jointe dans chaque dossier de `src/font/`.