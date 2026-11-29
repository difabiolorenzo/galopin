// Format des packs et modèle interne des cartes (refonte des bases, voir
// docs/dev/reflexion/refonte_des_bases.md §4.6, §4.7 et §5.8). Le jeu ne lit qu'un format de pack,
// `schema: 2`, pour les cartes (Bringue, Guerre, Je n'ai jamais) comme pour les questions (La
// Chaîne, Question, Picton). Un pack à l'ancien format (pack externe, ancien cache) est converti au
// chargement par `upgradePack` (loadDatabase, ingame.js), avec la même conversion que
// tests/tools/convert_to_schema2.js a appliquée aux packs du jeu.
//
// Carte du modèle :
//   id       : identifiant de la carte
//   pack_id  : pack d'origine
//   type     : type du catalogue (types.js) ; family : sa famille
//   text     : texte à remplir (joueurs %1, %2…, équipe %t, joueurs de l'équipe %t %e1, %e2…,
//              joueurs de l'équipe adverse %a1, %a2…, gorgées $)
//   players  : joueurs nécessaires pour jouer la carte
//   suites   : [{ texts: [{ text, players }], offset_min, offset_max }]
//              une suite tire l'un de ses textes ; offset = décalage en cartes (1 = carte suivante)
//   infos    : lignes d'information (ou undefined)
//
// Dépend de types.js.

// Joueurs nommés par un texte : plus grand %N + plus grand %eN (équipe %t) + plus grand %aN
// (équipe adverse), chaque série désignant des joueurs différents (0 si aucun).
function maxPlayerToken(text) {
    const max = { "": 0, e: 0, a: 0 };
    for (const m of String(text ?? "").matchAll(/%([ea]?)(\d+)/g)) max[m[1]] = Math.max(max[m[1]], Number(m[2]));
    return max[""] + max.e + max.a;
}

// `text` d'une suite : un texte ou une liste de textes.
function suiteTextList(value) {
    if (Array.isArray(value)) return value.filter((t) => typeof t === "string");
    return typeof value === "string" ? [value] : [];
}

// Convertit un pack vers le modèle. Renvoie { cards, problems } : `problems` liste ce qui n'a pas
// pu être converti (la carte concernée est écartée, le reste du pack reste jouable).
function normalizePack(pack) {
    if (!pack || !Array.isArray(pack.db)) return { cards: [], problems: ["pack sans db"] };
    if (pack.schema === 2) {
        const problems = [];
        return { cards: normalizeSchema2Cards(pack, problems), problems };
    }
    if (isLegacyCardPack(pack)) {
        const converted = convertLegacyPack(pack);
        return { cards: normalizeSchema2Cards(converted.pack, converted.problems), problems: converted.problems };
    }
    return { cards: [], problems: [`gamemode « ${pack.gamemode} » sans modèle de cartes`] };
}

function normalizeSchema2Cards(pack, problems) {
    const cards = [];
    for (const card of pack.db) {
        const def = getCardType(card && card.type);
        if (!def) { problems.push(`carte ${card && card.id} : type inconnu « ${card && card.type} »`); continue; }
        // Une suite vide (null, pas un objet) est ignorée au lieu de faire échouer tout le pack
        const suites = (Array.isArray(card.suites) ? card.suites : []).filter((s) => s && typeof s === "object").map((s) => ({
            texts: suiteTextList(s.text).map((text) => ({ text, players: maxPlayerToken(text) })),
            offset_min: s.offset_min ?? Math.min(def.suite_offset.min, s.offset_max ?? Infinity),
            offset_max: s.offset_max ?? Math.max(def.suite_offset.max, s.offset_min ?? 0)
        })).filter((s) => s.texts.length > 0);
        const players = card.joueurs ?? maxPlayerToken([card.text, ...suites.flatMap((s) => s.texts.map((t) => t.text))].join(" "));
        cards.push({
            id: card.id, pack_id: pack.id, type: card.type, family: def.family,
            text: card.text, players, suites, infos: card.infos
        });
    }
    return cards;
}

// ---------- Ancien format ----------
// Bringue / Guerre : { filters, db: [{ type, text, key, parent_key, nb_players }] }, une suite étant
// une entrée séparée (parent_key = key de la carte, même type ; plusieurs variantes possibles).
// Je n'ai jamais : { db: [{ text }] }. Joueurs %s : le n-ième %s d'un texte est le joueur n, y compris
// dans une suite (les %s en plus d'une suite sont de nouveaux joueurs).

function isLegacyCardPack(pack) {
    return pack && pack.schema === undefined && ["bringue", "war", "je_n_ai_jamais"].includes(pack.gamemode);
}

// Le i-ème %s du texte devient %i.
function numberLegacyPlayers(text) {
    let rank = 0;
    return String(text ?? "").replace(/%s/g, () => `%${++rank}`);
}

// Convertit un ancien pack au `schema: 2`. Renvoie { pack, problems, lost_variant_players } :
// - types par la table de correspondance (legacyTypeToCardType, approximative) ;
// - suites rattachées à leur carte, décalage par défaut du type (pas d'offset écrit) ;
// - `joueurs` seulement quand l'ancien nb_players ne se déduit pas des tokens (une carte à suite est
//   jouable dès qu'une variante de la suite l'est) ; le nb_players d'une variante de suite qui dépasse
//   ses tokens n'a pas d'équivalent (compté dans lost_variant_players) ;
// - id des cartes {famille}_{langue}_0000 (pack du jeu) ou {id du pack}_0000, dans l'ordre du fichier.
function convertLegacyPack(pack) {
    const problems = [];
    const family = packFamilyFromId(pack.id);
    const prefix = family && pack.language ? `${family}_${pack.language}` : String(pack.id);
    const out = [];
    let lost_variant_players = 0;
    const push = (card) => out.push({ id: `${prefix}_${String(out.length + 1).padStart(4, "0")}`, ...card });

    if (pack.gamemode === "je_n_ai_jamais") {
        for (const entry of pack.db) {
            const card = { type: "collectif_bois_si", text: numberLegacyPlayers(entry && entry.text) };
            if (entry && entry.infos !== undefined) card.infos = entry.infos;
            push(card);
        }
    } else {
        const alternatives = new Map(); // "type\0key" -> [{ text, players }]
        const mains = [];
        pack.db.forEach((entry, index) => {
            if (entry.parent_key) {
                const k = `${entry.type}\u0000${entry.parent_key}`;
                if (!alternatives.has(k)) alternatives.set(k, []);
                alternatives.get(k).push({ text: numberLegacyPlayers(entry.text), players: parseInt(entry.nb_players, 10) || 0 });
            } else {
                mains.push({ entry, index });
            }
        });
        const used = new Set();
        for (const { entry, index } of mains) {
            const type = legacyTypeToCardType(entry.type, pack.id);
            if (!type) { problems.push(`entrée ${index} : ancien type « ${entry.type} » sans correspondance`); continue; }
            const card = { type, text: numberLegacyPlayers(entry.text) };
            let players = parseInt(entry.nb_players, 10) || 0;
            if (entry.key) {
                const k = `${entry.type}\u0000${entry.key}`;
                const texts = alternatives.get(k);
                if (!texts) {
                    problems.push(`entrée ${index} : suite « ${entry.key} » introuvable (carte gardée sans suite)`);
                } else {
                    used.add(k);
                    card.suites = [{ text: texts.length === 1 ? texts[0].text : texts.map((t) => t.text) }];
                    players = Math.max(players, Math.min(...texts.map((t) => t.players)));
                    lost_variant_players += texts.filter((t) => t.players !== maxPlayerToken(t.text)).length;
                }
            }
            if (entry.infos !== undefined) card.infos = entry.infos;
            const deduced = Math.max(maxPlayerToken(card.text), ...(card.suites ? suiteTextList(card.suites[0].text).map(maxPlayerToken) : [0]));
            if (players !== deduced) card.joueurs = players;
            push(card);
        }
        for (const k of alternatives.keys()) {
            if (!used.has(k)) problems.push(`suite orpheline « ${k.split("\u0000")[1]} » (type ${k.split("\u0000")[0]}) : aucune carte ne la déclenche`);
        }
    }

    const converted = {
        schema: 2, id: pack.id, gamemode: pack.gamemode, language: pack.language, version: pack.version,
        pack_name: pack.pack_name, pack_description: pack.pack_description, db: out
    };
    return { pack: converted, problems, lost_variant_players };
}

// ---------- Packs de questions (La Chaîne, Question, Picton) ----------
// `schema: 2` : une question = { id, champs du mode } ; liste fermée de champs, vérifiée par
// tests/checks/check_pack.js. Un seul champ d'information, `infos` (liste de lignes), à la place de
// `explication` (La Chaîne) et `additional_info` (Picton).
const QUESTION_GAMEMODES = ["chaine", "quiz"];

// Modes acceptés par un pack : `gamemode` est un mode ou, pour un pack de questions, une liste de modes
// (chaine, quiz). Un ancien pack externe peut encore porter « mix » (mode retiré) : il reste un pack de questions.
function packModes(pack) {
    const gamemode = pack?.gamemode;
    if (Array.isArray(gamemode)) return gamemode;
    return gamemode ? [gamemode] : [];
}

function packHasMode(pack, mode) {
    return packModes(pack).includes(mode);
}

function isQuestionPack(pack) {
    return packModes(pack).some((mode) => mode === "mix" || QUESTION_GAMEMODES.includes(mode));
}

// Manche Question d'une question : une question générique (sans type, comme La Chaîne, ou
// question_galopin) se joue en Premier à 9 ; sa difficulté donne ses points, plafonnés à 3.
function quizQuestionType(q) {
    return !q.type || q.type === "question_galopin" ? "premier_a_9" : q.type;
}

function quizQuestionPoints(q) {
    return Number(q.points) || Math.min(3, Number(q.difficulty)) || 1;
}

// Champs d'une question, dans l'ordre d'écriture.
const QUESTION_FIELDS = ["id", "type", "category", "series", "theme", "question", "reponse", "points", "difficulty", "manche", "infos", "source", "sources"];
// Préfixe des id de questions des packs du jeu ; un pack externe prend son propre id.
const QUESTION_ID_PREFIX = Object.freeze({
    chaine_fr: "mf",
    quiz_fr: "quiz",
    question_pour_un_picton_fr: "picton"
});
// Champs que les anciennes versions ajoutaient aux entrées en cache, ignorés à la conversion.
const PACK_DECORATION_FIELDS = ["pack_id", "bdd_id", "gamemode_type"];

function isLegacyQuestionPack(pack) {
    return Boolean(pack) && pack.schema === undefined && isQuestionPack(pack);
}

// Ancienne question -> question schema 2. Renvoie { pack, problems }.
function convertLegacyQuestionPack(pack) {
    const problems = [];
    const prefix = QUESTION_ID_PREFIX[pack.id] ?? String(pack.id);
    const db = (Array.isArray(pack.db) ? pack.db : []).filter(Boolean).map((entry, index) => {
        const q = { id: `${prefix}_${String(index + 1).padStart(4, "0")}` };
        const infos = [];
        if (Array.isArray(entry.infos)) infos.push(...entry.infos);
        for (const k of ["explication", "additional_info"]) {
            if (typeof entry[k] === "string" && entry[k].trim() !== "") infos.push(entry[k]);
        }
        for (const field of QUESTION_FIELDS) {
            if (field === "id" || field === "infos") continue;
            const value = entry[field];
            if (value === undefined || value === null) continue;
            q[field] = field === "manche" ? (parseInt(value, 10) || value) : value;
        }
        if (infos.length) q.infos = infos;
        const ignored = Object.keys(entry).filter((k) => !QUESTION_FIELDS.includes(k) && !["explication", "additional_info", ...PACK_DECORATION_FIELDS].includes(k));
        if (ignored.length) problems.push(`question ${index} : champ(s) ignoré(s) ${ignored.join(", ")}`);
        // Ordre d'écriture fixe
        return Object.fromEntries(QUESTION_FIELDS.filter((f) => q[f] !== undefined).map((f) => [f, q[f]]));
    });
    const converted = {
        schema: 2, id: pack.id, gamemode: pack.gamemode, language: pack.language, version: pack.version,
        pack_name: pack.pack_name, pack_description: pack.pack_description, db
    };
    return { pack: converted, problems };
}

// Défaut d'une question abîmée par l'extraction (restes de tableau, questions collées, réponse perdue) :
// libellé, ou null si elle est saine. Le duel et la mort subite peuvent enchaîner les « ? ».
function questionDefect(q) {
    const question = String(q.question ?? ""), reponse = String(q.reponse ?? "");
    if ([question, reponse].some((t) => t.includes("|") || t.includes(":---"))) return "reste de tableau";
    if (reponse.trim() === "") return "réponse vide";
    if (reponse.includes("?")) return "« ? » dans la réponse";
    if (["premier_a_9", "theme_a_4"].includes(q.type) && question.split("?").length > 2) return "plusieurs « ? » dans la question";
    return null;
}

// Pack sans ses questions abîmées : ne les écarte qu'à la lecture, le pack et son cache restent intacts.
function withoutDamagedQuestions(pack) {
    if (!isQuestionPack(pack) || !Array.isArray(pack.db)) return pack;
    return { ...pack, db: pack.db.filter((q) => questionDefect(q) === null) };
}

// Pack au format courant (`schema: 2`) : convertit un pack à l'ancien format, renvoie les autres tels
// quels. Point d'entrée unique des packs dans le jeu (loadDatabase, ingame.js).
function upgradePack(pack) {
    if (!pack || pack.schema !== undefined) return pack;
    const res = isLegacyCardPack(pack) ? convertLegacyPack(pack)
        : isLegacyQuestionPack(pack) ? convertLegacyQuestionPack(pack)
        : null;
    if (!res) return pack;
    if (res.problems.length && typeof console !== "undefined") console.warn(`Pack "${pack.id}" à l'ancien format, converti : ${res.problems.length} remarque(s)`, res.problems);
    return res.pack;
}
