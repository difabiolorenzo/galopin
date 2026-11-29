// Catalogue des bases de phrases intégrées (pack entries).
// Dépend de rien ; chargé après rng.js, types.js et cards.js (avant main.js).

const VANILLA_DB_INDEX = [
    // Bringue : packs réécrits (les packs d’origine sont dans archive/, non versionné)
    {
        "gamemode": "bringue",
        "id": "bringue_bar_fr",
        "intensity": 2,
        "pack_name": "Au bar",
        "pack_description": "Pour jouer au bar et faire le spectacle : défis au comptoir, inconnus complices, petits jeux de sous-verres. Pack en cours d'écriture.",
        "url": "./src/db/bringue/bar_fr.json",
        "language": "fr"
    },
    {
        "gamemode": "bringue",
        "id": "bringue_apero_fr",
        "intensity": 1,
        "pack_name": "Apéro",
        "pack_description": "Pour briser la glace en début de soirée : goûts, souvenirs et petits défis sans gêne. Pack en cours d'écriture.",
        "url": "./src/db/bringue/apero_fr.json",
        "language": "fr"
    },
    {
        "gamemode": "bringue",
        "id": "bringue_soiree_fr",
        "intensity": 2,
        "pack_name": "Soirée",
        "pack_description": "Le pack central, entre amis, au cœur de la soirée : souvenirs de fêtes, coloc, amour léger et défis qui font rire. Pack en cours d'écriture.",
        "url": "./src/db/bringue/soiree_fr.json",
        "language": "fr"
    },
    {
        "gamemode": "bringue",
        "id": "bringue_nimportequoi_fr",
        "intensity": 2,
        "pack_name": "N'importe quoi",
        "pack_description": "Pour les vieux amis en fin de soirée : dilemmes absurdes, mimes idiots et rôles ridicules. Pack en cours d'écriture.",
        "url": "./src/db/bringue/nimportequoi_fr.json",
        "language": "fr"
    },
    {
        "gamemode": "bringue",
        "id": "bringue_sansfiltre_fr",
        "intensity": 3,
        "pack_name": "Sans filtre",
        "pack_description": "Pour un groupe complice et majeur : nuits, fantasmes, aveux et défis entre volontaires. Pack en cours d'écriture.",
        "url": "./src/db/bringue/sansfiltre_fr.json",
        "language": "fr"
    },

    // Question
    {
        "gamemode": ["quiz", "chaine"],
        "id": "question_pour_un_picton_fr",
        "language": "fr",
        "pack_name": "Question pour un Picton",
        "pack_description": "Top c'est parti ! C'est pas parti. C'est reparti partout par terre.",
        "url": "./src/db/questions/question_pour_un_picton.json"
    },
];
