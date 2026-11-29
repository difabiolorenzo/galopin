function incrementCycleID() {
    // Même limite que le bouton « Suivant » (le clavier passe aussi par ici) ; les suites en attente
    // prolongent la partie au-delà de la base de cartes (getGameLength)
    if (game.cycle_id < getGameLength()) {
        game.cycle_id++;
        retrieve(game.cycle_id);
        setBackgroundStyleColor(getActualBackgroundColorByHistory())
    }
    updateGameCycleIndicator();
}

function decrementCycleID() {
    if (game.cycle_id > 0) {
        game.cycle_id--;
        goToSpecificSentence(game.cycle_id)
    }
    setBackgroundStyleColor(getActualBackgroundColorByHistory())
}

function goToSpecificSentence(position) {
    game.cycle_id = position;
    updateGameCycleIndicator();
    retrieve(position);
    setBackgroundStyleColor(getActualBackgroundColorByHistory())

    global.modal_sentence_list.hide()
}

function setMaxPlayerNumber() {
    const player_count = game.player_list.length

    game.max_player_number = player_count;

    if (player_count >= 4) {
        game.max_player_number = 4;
    }

    if (game.gamemode == "bringue_war") {
        if (player_count >= 3) {
            game.max_player_number = 3;
        }
    }

    return game.max_player_number;
}

function retrieve(sentence_id) {
    // Generation si l'historique ne trouve rien, sinon fonction retrieve
    if (game.sentence_history[game.cycle_id] == undefined || game.sentence_history[game.cycle_id].formatted_sentence == "none") {
        // Une suite arrivée à échéance passe avant tout nouveau tirage
        if (playPendingSuite(game.cycle_id)) return;
        // Écran de fin d'une partie Bringue / Guerre / Je n'ai jamais / Question : plus de tirage (la carte précédente reste affichée)
        const type = game.current_gamemode.gamemode_type;
        if ((type == "bringue" || type == "war" || type == "je_n_ai_jamais" || type == "quiz") && game.cycle_id >= getGameLength()) return;
        switch (game.current_gamemode.gamemode_type) {
            case "bringue": generateBringueSentences(); break;
            case "war": generateBringueSentences(); break;
            case "je_n_ai_jamais": generateJeNaiJamaisSentences(); break;
            case "quiz": generateQuizSentences(null, getQuizQuestionTypes()); break;
            default: break;
        }
    } else {
        const sentence_requested = game.sentence_history[sentence_id];
        displaySentence(sentence_requested.formatted_sentence, sentence_requested.color, sentence_requested.pack_id, sentence_requested.answer);
        updateGameCycleIndicator();
    }

    if (game.current_gamemode.gamemode_type == "quiz") {
        resetQuizSentenceReveal();
    }
}

// ---------- Suites en attente (refonte_des_bases.md §5.6, décision « file d'attente ») ----------
// Longueur de base d'une partie : 50 cartes (max_sentence_amount), ou moins si les packs en ont moins.
function getBaseGameLength() {
    return Math.min(game.current_gamemode.database_length, game.max_sentence_amount);
}

// Après la dernière carte de base, plus de nouveau tirage : les suites en attente sont jouées l'une
// après l'autre, quelle que soit leur échéance (une règle se termine toujours).
// Renvoie true si une suite a été affichée à la position `cycle`.
function playPendingSuite(cycle) {
    const queue = getPendingSuites();
    const at_end = cycle >= getBaseGameLength();
    let index = -1;
    queue.forEach((pending, i) => {
        if ((at_end || pending.due <= cycle) && (index < 0 || pending.due < queue[index].due)) index = i;
    });
    if (index < 0) return false;
    const { item } = queue.splice(index, 1)[0];
    game.sentence_history[cycle] = item;
    updateDatabaseIndicator(item.pack_id);
    displaySentence(item.formatted_sentence, item.color, item.pack_id);
    return true;
}

// Longueur de la partie : base + cartes ajoutées par les suites qui tomberont après la dernière carte
// de base. Chaque suite prend la première place libre à partir de son échéance (après la fin de base :
// à la suite) ; deux suites dues en même temps passent l'une après l'autre.
function getGameLength() {
    const base = getBaseGameLength();
    // Suites déjà jouées après la fin de base
    let last = -1;
    for (let i = base; i < game.sentence_history.length; i++) {
        if (game.sentence_history[i] && game.sentence_history[i].is_suite) last = i;
    }
    // Suites encore en attente
    const queue = [...getPendingSuites()].sort((a, b) => a.due - b.due);
    const taken = new Set();
    for (const pending of queue) {
        let slot = Math.max(Math.min(pending.due, base), game.cycle_id + 1);
        while (taken.has(slot)) slot++;
        taken.add(slot);
        last = Math.max(last, slot);
    }
    return Math.max(base, last + 1);
}

function displaySentence(sentence, color, pack_id, answer) {
    document.getElementById("ingame_sentence").className = "";

    setTimeout(function () {
        if (game.animation == true) {
            ingame_sentence.className = "animation_text_change";
        }
        document.getElementById("ingame_sentence").innerHTML = sentence;
        updateCardFoot(pack_id);
        if (typeof renderHistoryAside === "function") renderHistoryAside();
        fitSentence();
    }, 0);

    displayFamilyTitle(familyOfDisplayColor(color));
}

// Pied de carte : pack d'où vient la carte à gauche ; identifiant de la carte à droite en mode debug
function updateCardFoot(pack_id) {
    const pack_el = document.getElementById("ingame_card_pack");
    const id_el = document.getElementById("ingame_card_id");
    if (!pack_el || !id_el) return;
    const pack = (game.current_gamemode && game.current_gamemode.packs || []).find(p => p.id === pack_id);
    pack_el.textContent = pack && pack.pack_name ? pack.pack_name : "";
    const item = game.sentence_history && game.sentence_history[game.cycle_id];
    const debug = global.debug == true || game.debug == true;
    id_el.textContent = debug && item && item.pack_id === pack_id && item.key != undefined ? String(item.key) : "";
}

// Taille de la phrase (charte v3, étape 3e) : on part de la taille maximale du format et on réduit
// d'un pixel tant que la phrase déborde de la carte, jusqu'au minimum ; au minimum, la carte défile
// (fondu en bas, classe .is-scrolling). game.text_size (réglage « Taille du texte », étape 4c) : 0,88 / 1 / 1,12.
function getSentenceSizeRange() {
    const w = window.innerWidth, h = window.innerHeight;
    if (h <= 640 && w > h) return [32, 20];      // paysage bas : téléphone, pliable ouvert à l'horizontale
    if (w >= 1024) return [64, 32];              // ordinateur
    if (w >= 700) return [42, 26];               // pliable ouvert, tablette
    return [38, 24];                             // téléphone
}

function fitSentence() {
    const galopin = document.getElementById("galopin");
    const box = document.getElementById("ingame_text");
    const sentence = document.getElementById("ingame_sentence");
    const card = document.getElementById("ingame_card");
    if (!galopin || !box || !sentence || !card) return;
    if (typeof game === "undefined") return; // polices prêtes avant init() (main.js)
    if (galopin.classList.contains("quiz")) {
        sentence.style.removeProperty("font-size");
        card.classList.remove("is-scrolling");
        return;
    }
    const factor = Number(game.text_size) || 1;
    const [max_size, min_size] = getSentenceSizeRange();
    const max = Math.round(max_size * factor), min = Math.round(min_size * Math.min(factor, 1.05));
    let size = max;
    sentence.style.fontSize = size + "px";
    while (size > min && box.scrollHeight > box.clientHeight + 1) {
        size -= 1;
        sentence.style.fontSize = size + "px";
    }
    box.scrollTop = 0;
    card.classList.toggle("is-scrolling", box.scrollHeight > box.clientHeight + 1);
}
window.addEventListener("resize", () => fitSentence());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitSentence());

// Icônes au trait des familles (charte v2) : toujours accompagnées du nom de la famille
const FAMILY_ICONS = {
    action: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
    parole: '<path d="M4 5h16v11H9l-5 4z"/>',
    collectif: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c1-3 3-5 6-5s5 2 6 5M14 15c3 0 6 2 7 5"/>',
    manche: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
    regle: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    cul_sec: '<path d="M6 3h12l-2 18H8z"/><path d="M7 8h10"/>'
};

// Nom de la famille au-dessus de la phrase (cartes Bringue / Guerre), caché sinon.
function displayFamilyTitle(family) {
    const title = document.getElementById("text_ingame_title");
    if (family && FAMILIES[family]) {
        const label = global.current_language_strings[FAMILIES[family].label_key] || family;
        const icon = FAMILY_ICONS[family] ? `<span class="badge_icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FAMILY_ICONS[family]}</svg></span>` : "";
        title.innerHTML = icon + escapeHTML(label);
        title.hidden = false;
    } else {
        title.hidden = true;
        title.textContent = "";
    }
}

// ---------- Tirage d'une carte Bringue / Guerre ----------
// Voir docs/dev/reflexion/refonte_des_bases.md §5.6 (organigramme) : FAMILLE (probabilités réglables)
// -> PACK (uniforme parmi ceux qui ont la famille) -> TYPE (pondéré par le poids du catalogue)
// -> CARTE (uniforme parmi les cartes jouables). Les packs, anciens ou schema 2, sont lus à travers
// le modèle de cartes (cards.js) ; les règles du tirage viennent du catalogue (types.js).

// Classe d'affichage d'une famille (fond de l'écran, liste des phrases : src/css/main.css).
// Les couleurs ne vivent que dans le CSS : type -> famille -> classe -> couleur.
const familyDisplayColor = (family) => "family-" + family;
const familyOfDisplayColor = (color) => (typeof color == "string" && color.startsWith("family-")) ? color.slice(7) : null;

// Cartes d'un pack, converties une fois par objet pack (sans modifier le pack).
const PACK_CARDS_CACHE = new WeakMap();
function getPackCards(pack) {
    if (!PACK_CARDS_CACHE.has(pack)) {
        const { cards, problems } = normalizePack(pack);
        if (problems.length) console.warn(`Pack "${pack.id}" : ${problems.length} entrée(s) non convertie(s)`, problems);
        PACK_CARDS_CACHE.set(pack, cards);
    }
    return PACK_CARDS_CACHE.get(pack);
}

// Cartes déjà jouées dans la partie (une carte ne revient pas). Remis à zéro par startGame.
function getPlayedCards() {
    if (!(game.played_cards instanceof Set)) game.played_cards = new Set();
    return game.played_cards;
}
const playedKey = (card) => `${card.pack_id}|${card.id}`;

function isCardPlayable(card, player_count) {
    return card.players <= player_count && !getPlayedCards().has(playedKey(card));
}

// Type autorisé par le catalogue et les réglages (indépendamment des cartes).
// Le nombre de joueurs se juge carte par carte (card.players, isCardPlayable) et non par type :
// beaucoup de cartes ne nomment personne (« Trinquons ensemble ! ») et se jouent à 0 ou 1 joueur.
function isTypeAllowed(type, player_count) {
    const def = CARD_TYPES[type];
    if (!def) return false;
    if (def.setting && game.galopin[def.setting] !== true) return false;
    return true;
}

// Types possibles d'une famille dans un pack : autorisés, avec au moins une carte jouable.
function getPossibleTypes(pack, family, player_count) {
    const cards = getPackCards(pack);
    return getTypesOfFamily(family).filter(type =>
        isTypeAllowed(type, player_count) && cards.some(c => c.type === type && isCardPlayable(c, player_count))
    );
}

// Conditions d'une famille portées par le catalogue (réglage, carte minimale, compteur, Guerre, fin de partie).
function isFamilyActive(family) {
    const def = FAMILIES[family];
    const settings = game.galopin;
    if (def.enabled_setting && settings[def.enabled_setting] !== true) return false;
    if (def.min_cycle_setting && game.cycle_id < settings[def.min_cycle_setting]) return false;
    if (def.counter && !(settings[def.counter] > 0)) return false;
    if (def.war === false && game.gamemode == "bringue_war") return false;
    if (def.not_in_last && game.cycle_id >= game.max_sentence_amount - def.not_in_last) return false;
    return true;
}

function getFamilyProbability() {
    return game.galopin.family_probability || defaultFamilyProbability();
}

// Tirage pondéré d'un élément de `items` selon `weightOf` (null si la liste est vide).
function weightedPick(items, weightOf) {
    if (items.length == 0) return null;
    const weights = items.map(item => Math.max(0, Number(weightOf(item)) || 0));
    const total = weights.reduce((s, w) => s + w, 0);
    if (total <= 0) return items[Math.floor(rng() * items.length)];
    const r = rng() * total;
    let cumulative = 0;
    for (let i = 0; i < items.length; i++) {
        cumulative += weights[i];
        if (r < cumulative) return items[i];
    }
    return items[items.length - 1];
}

// Famille tirée parmi les familles actives présentes dans au moins un pack (étapes 1-2).
// Une famille sans carte jouable n'est jamais tirée : le repli (§5.6) est ainsi implicite.
function getFamily(packs, player_count) {
    const families = Object.keys(FAMILIES).filter(family =>
        isFamilyActive(family) && packs.some(pack => getPossibleTypes(pack, family, player_count).length > 0)
    );
    const probability = getFamilyProbability();
    return weightedPick(families, family => probability[family]);
}

// Nombre de cartes jouables d'un pack au lancement (indicateur « Carte N / M »).
function countPlayableBringueCards(pack, player_count) {
    return getPackCards(pack).filter(card => {
        const def = FAMILIES[card.family];
        if (!def || !isTypeAllowed(card.type, player_count) || card.players > player_count) return false;
        if (def.enabled_setting && game.galopin[def.enabled_setting] !== true) return false;
        if (def.war === false && game.gamemode == "bringue_war") return false;
        return true;
    }).length;
}

// Le pack a-t-il encore une carte jouable ? Bringue / Guerre / Je n'ai jamais : via le modèle de cartes
// (types autorisés, cartes pas encore jouées) ; packs de questions : questions restantes.
function hasPlayableCards(pack) {
    if (pack.gamemode == "bringue" || pack.gamemode == "war" || pack.gamemode == "je_n_ai_jamais") {
        const player_count = game.player_list.length;
        return getPackCards(pack).some(c => isTypeAllowed(c.type, player_count) && isCardPlayable(c, player_count));
    }
    return Array.isArray(pack.db) && pack.db.length > 0;
}

function generateBringueSentences() {
    const packs = game.current_gamemode.packs.filter(e => (e.gamemode == "bringue" || e.gamemode == "war"));
    if (packs.length == 0) {
        console.error("Aucune base de données");
        return;
    }
    const player_count = game.player_list.length;

    // 1-2. Famille
    const family = getFamily(packs, player_count);
    if (family == null) {
        console.warn("Aucune famille possible : plus de carte jouable dans les packs sélectionnés.");
        return;
    }
    // 3. Pack : uniforme parmi ceux qui ont cette famille
    const supporters = packs.filter(pack => getPossibleTypes(pack, family, player_count).length > 0);
    const pack = supporters[Math.floor(rng() * supporters.length)];
    // 4. Type : pondéré par le poids du catalogue
    const type = weightedPick(getPossibleTypes(pack, family, player_count), t => CARD_TYPES[t].weight);
    // 5. Carte : uniforme parmi les cartes jouables de ce type
    const candidates = getPackCards(pack).filter(c => c.type === type && isCardPlayable(c, player_count));
    const card = candidates[Math.floor(rng() * candidates.length)];
    if (global.debug==true) console.log("tirage", { family, pack: pack.id, type, card });

    // 8. Compteurs (règle, cul-sec) et carte jouée
    getPlayedCards().add(playedKey(card));
    const counter = FAMILIES[family].counter;
    if (counter) game.galopin[counter]--;

    const color = familyDisplayColor(family);
    function pushHistoryItem(text_data, posOffset, infos) {
        addHistoryItem({
            posOffset: posOffset,
            original_sentence: text_data.original_sentence,
            sentence_keys: text_data.keys,
            // L'encart d'information éventuel est collé au texte de la phrase
            formatted_sentence: text_data.formatted_sentence + buildSentenceInfosMarkup(infos),
            key: card.id,
            type: type,
            family: family,
            color: color,
            pack_id: pack.id,
            infos: infos
        });
    }

    // 6. Remplissage, affichage
    updateDatabaseIndicator(pack.id);
    const text_data = textReplacer(card.text);
    displaySentence(text_data.formatted_sentence, color, pack.id);
    pushHistoryItem(text_data, 0, card.infos);

    // 7. Suite : un texte jouable parmi ses variantes, mêmes joueurs que la carte, au décalage prévu
    if (card.suites.length > 0) {
        const suite = card.suites[0];
        const texts = suite.texts.filter(t => t.players <= player_count);
        if (texts.length == 0) {
            console.warn(`Suite sans variante jouable à ${player_count} joueur(s) (carte ${card.id}). Carte conservée.`);
            return;
        }
        const suite_text = texts[Math.floor(rng() * texts.length)].text;
        const offset = suite.offset_min + Math.floor(rng() * (suite.offset_max - suite.offset_min + 1));
        pushHistoryItem(textReplacer(suite_text, text_data.assignment), offset, undefined);
    }
}

// Remplit le gabarit HTML de la carte Question (#quiz_sentence_template) et retourne son markup
// Je n'ai jamais : cartes collectif_bois_si du modèle de cartes (anciens packs convertis ou schema 2).
// Une carte ne revient pas dans la partie (game.played_cards) ; le pack n'est pas modifié.
function generateJeNaiJamaisSentences() {
    const all_packs = game.current_gamemode.packs.filter(e => (e.gamemode == "je_n_ai_jamais"));
    if (all_packs.length == 0) {
        console.error("Aucune base de données \"Je n'ai Jamais\"");
        return;
    }
    const player_count = game.player_list.length;
    const packs = all_packs.filter(pack => hasPlayableCards(pack));
    if (packs.length == 0) { return; }

    const pack = packs[Math.floor(rng() * packs.length)];
    const candidates = getPackCards(pack).filter(c => c.type === "collectif_bois_si" && isCardPlayable(c, player_count));
    const card = candidates[Math.floor(rng() * candidates.length)];
    getPlayedCards().add(playedKey(card));
    if (global.debug==true) console.log("je n'ai jamais", pack.id, card);

    const text_data = textReplacer(card.text);
    const formatted_sentence = text_data.formatted_sentence + buildSentenceInfosMarkup(card.infos);

    updateDatabaseIndicator(pack.id);
    displaySentence(formatted_sentence, "je_n_ai_jamais", pack.id);
    addHistoryItem(
        {
            posOffset: 0,
            original_sentence: text_data.original_sentence,
            sentence_keys: text_data.keys,
            formatted_sentence: formatted_sentence,
            key: card.id,
            type: "je_n_ai_jamais",
            color: "je_n_ai_jamais",
            pack_id: pack.id,
            infos: card.infos
        }
    );
}

// ---- Question : mini-moteur de manches à points (Premier à 9 / Thème à 4) ----

// Types de question autorisés pour le tirage Question (filtre par manche choisie au menu)
