// Questions Question, communes au mode carte classique et aux manches : bases actives et réglages des packs,
// tirage, gabarit de carte, révélation de la réponse.
// Dépend de format.js (textReplacer/applyTextModifiers/randomSip), de galopin.js (displaySentence...),
// de ingame.js (updateDatabaseIndicator) et de quiz.js (bouton « ? » verrouillé en duel).

// Bases Question utilisées : toutes celles qui acceptent le mode, sauf celles désactivées
// dans les réglages (game.quiz.disabled_packs, ids séparés par des virgules ; une nouvelle base est active).

function getQuizDisabledPacks() {
    return String(game.quiz.disabled_packs || "").split(",").filter(id => id !== "");
}

function getQuizAvailablePacks(allDBs = DBManager.getAll()) {
    return allDBs.filter(db => packHasMode(db, "quiz"));
}

function getQuizEnabledPacks(allDBs = DBManager.getAll()) {
    const disabled = getQuizDisabledPacks();
    return getQuizAvailablePacks(allDBs).filter(db => !disabled.includes(db.id));
}

function setQuizPackEnabled(pack_id, enabled) {
    const disabled = getQuizDisabledPacks().filter(id => id !== pack_id);
    if (!enabled) disabled.push(pack_id);
    game.quiz.disabled_packs = disabled.join(",");
}

// Liste des bases Question dans les réglages (interrupteurs, appelée par refreshDBList)

function updateQuizSettingsPackList(allDBs) {
    const list = document.getElementById("settings_quiz_pack_list");
    if (list == null) return;
    const disabled = getQuizDisabledPacks();
    list.innerHTML = getQuizAvailablePacks(allDBs).map(db => {
        const pack_id = escapeHTML(db.id);
        let additionalData = "";
        if (db.source != "vanilla" || game.pack_language !== "current") {
            additionalData = `<span class="pk-tag">${getSourceLabel(db.source)}</span>`;
        }
        return `
        <div class="settings_row">
            <label class="settings_label" for="settings_quiz_pack_${pack_id}">${getPackLanguagePrefixHTML(db)}${escapeHTML(db.pack_name)}
                <span class="pk-tags">${getExperimentalBadgeHTML(db)}${additionalData}</span>
            </label>
            <input class="pk-switch" role="switch" type="checkbox" id="settings_quiz_pack_${pack_id}" ${disabled.includes(db.id) ? "" : "checked"}
                   onchange="setQuizPackEnabled('${pack_id}', this.checked)">
        </div>`;
    }).join("");
}

function buildQuizSentenceMarkup(player_sentence, question_sentence, answer, visible, sips, infos=null) {
    const card = document.getElementById("quiz_sentence_template").content.cloneNode(true);

    card.querySelector(".quiz_player").innerHTML = player_sentence;
    card.querySelector(".quiz_question").innerHTML = question_sentence;

    const answer_el = card.querySelector(".quiz_reponse");
    answer_el.textContent = answer;
    answer_el.toggleAttribute("hidden", !visible);

    // Infos (champ DB `infos`) : affichées avec la réponse, jamais avant (spoiler)
    const infos_el = card.querySelector(".quiz_infos");
    if (Array.isArray(infos) && infos.length > 0) {
        infos_el.innerHTML = infos.slice(0, 8).map(line => `<li>${escapeHTML(String(line))}</li>`).join("");
        infos_el.toggleAttribute("hidden", !visible);
    } else {
        infos_el.remove();
    }

    const sips_el = card.querySelector(".quiz_sips");
    if (sips != null) {
        sips_el.textContent = sips;
        sips_el.hidden = false;
    } else {
        sips_el.remove();
    }

    const holder = document.createElement("div");
    holder.appendChild(card);
    setQuizAnswerVisible(holder, visible);
    return holder.innerHTML;
}

// Affiche ou cache la réponse (et les infos) d'une carte Question dans `root` ; le bouton « ? » reste
// visible et bascule (afficher / cacher), sauf si le réglage affiche toujours la réponse.
function setQuizAnswerVisible(root, visible) {
    const answer = root.querySelector(".quiz_reponse");
    if (answer == null) return;
    answer.toggleAttribute("hidden", !visible);
    const infos = root.querySelector(".quiz_infos");
    if (infos) infos.toggleAttribute("hidden", !visible);
    const button = root.querySelector(".quiz_reveal_btn");
    if (button) {
        button.toggleAttribute("hidden", isQuizFacePlaying() ? isQuizFaceAnswerLocked() : isQuizAnswerAlwaysVisible());
        button.classList.toggle("is_revealed", visible);
        button.setAttribute("aria-pressed", visible ? "true" : "false");
        button.setAttribute("aria-label", global.current_language_strings[visible ? "quiz_hide_answer" : "quiz_reveal_answer"]);
    }
}

// État de la carte affichée : celui de la manche en cours, sinon celui du mode carte classique
// (game.quiz)
function getQuizCardState() {
    return game.quiz_manche ?? game.quiz;
}

// Applique l'état de la réponse à la carte en jeu et à sa copie dans la fenêtre de modification
function applyQuizAnswerState(visible) {
    if (visible && isQuizFaceAnswerLocked()) return;
    getQuizCardState().answer_revealed = visible;
    ["ingame_sentence", "modal_sentence_modifier_sentence", "quiz_question_card"].forEach(id => {
        const root = document.getElementById(id);
        if (root) setQuizAnswerVisible(root, visible);
    });
    // L'historique du moteur Bringue garde l'état affiché (retour arrière, fenêtre de modification)
    const item = game.sentence_history[game.cycle_id];
    const card = document.getElementById("ingame_sentence");
    if (item && item.quiz_card && card && card.querySelector(".quiz_reponse")) item.formatted_sentence = card.innerHTML;
    updateQuizScoreButtons();
}

// Bouton « ? » : affiche ou cache la réponse
function toggleQuizAnswer() {
    if (!isQuizHighlightedSentence() && game.quiz_manche == null) return;
    applyQuizAnswerState(!getQuizCardState().answer_revealed);
}

// ---- Questions Question : tirage (commun au mode carte classique et aux manches) puis affichage ----

// Tire une question parmi les packs Question de la partie et la retire du pool.
// preferred_pack_id : pack imposé ; allowed_types : manches acceptées (manche choisie) ;
// source : packs de la partie ou de la manche ; filter (facultatif) : condition en plus des manches
// (ex. thème du Thème à 4). Renvoie { entry, pack_id }, ou null si aucune question ne convient.
function pickQuizQuestion(preferred_pack_id=null, allowed_types=null, source=game.current_gamemode.packs, filter=null) {
    const packs = source.filter(isQuestionPack);
    if (packs.length == 0) {
        console.error("Aucune base de données \"Question\"");
        return null;
    }
    const accepted = q => (!Array.isArray(allowed_types) || allowed_types.includes(quizQuestionType(q))) && (filter == null || filter(q));

    const candidates = packs.filter(e => e.db.some(accepted));
    if (candidates.length == 0) return null;

    let pack;
    if (preferred_pack_id != null) {
        pack = candidates.find(e => e.id == preferred_pack_id);
        if (pack == null) return null;
    } else {
        pack = candidates[Math.floor(rng() * candidates.length)];
    }

    const db = pack.db.filter(accepted);
    const random_int = Math.floor(rng() * Math.floor(db.length));
    const entry = db[random_int];
    // Retire la question du pack (les objets de db viennent de pack.db)
    const index = pack.db.indexOf(entry);
    if (index > -1) pack.db.splice(index, 1);
    if (global.debug==true) console.log(pack.id, entry, "question tirée");

    return { entry, pack_id: pack.id };
}

// Construit la carte d'une question tirée (texte, clés, historique) et l'affiche (mode carte classique) :
// un joueur tiré au sort par %1 répond, comme sur une carte Bringue.
function displayQuizQuestion({ entry, pack_id }) {
    // %1 : le joueur et la question sont générés séparément (éléments distincts de la carte),
    // dans cet ordre : le tirage du joueur consomme l'aléa avant la question (parties rejouables).
    const player_replacer = textReplacer(`%1`);
    const question_replacer = textReplacer(entry.question);
    const original_sentence = `%1 - ${entry.question}`;
    const keys = player_replacer.keys.concat(question_replacer.keys);
    const player_sentence = player_replacer.formatted_sentence;
    const question_sentence = question_replacer.formatted_sentence;

    // Question affichée, réponse cachée (révélée au clic) ou directement visible selon le réglage
    const visible = isQuizAnswerAlwaysVisible();
    const formatted_sentence = buildQuizSentenceMarkup(player_sentence, question_sentence, entry.reponse, visible, null, entry.infos);

    game.quiz.answer_revealed = visible;
    updateDatabaseIndicator(pack_id);
    const color = "quiz";
    displaySentence(formatted_sentence, color, pack_id);
    addHistoryItem(
        {
            posOffset: 0,
            original_sentence: original_sentence,
            sentence_keys: keys,
            formatted_sentence: formatted_sentence,
            type: "quiz",
            color: color,
            pack_id: pack_id,
            validated: false
        }
    );
    const item = game.sentence_history[game.sentence_history.length - 1];
    // Contenu de la carte, pour la reconstruire après une modification (rewriteQuizSentence)
    if (item) item.quiz_card = { question: entry.question, reponse: entry.reponse, infos: entry.infos };
}

// Reconstruit la carte Question de l'historique après modification de ses clés (joueur)
function rewriteQuizSentence(item) {
    const card = item.quiz_card;
    const keys = item.sentence_keys || [];
    const player_keys = keys.filter(k => k.type == "player").slice(0, 1);
    const question_keys = keys.filter(k => !player_keys.includes(k));
    const player_sentence = applyTextModifiers(`%1`, player_keys);
    const question_sentence = applyTextModifiers(card.question, question_keys);
    return buildQuizSentenceMarkup(player_sentence, question_sentence, card.reponse, game.quiz.answer_revealed == true, null, card.infos);
}

// Tirage + affichage (point d'entrée du mode carte classique)
function generateQuizSentences(preferred_pack_id=null, allowed_types=null) {
    const picked = pickQuizQuestion(preferred_pack_id, allowed_types);
    if (picked == null) return;
    displayQuizQuestion(picked);
}

function getQuizQuestionTypes() {
    const manche = game.current_gamemode.quiz_type ?? game.quiz.selected_gamemode_type;
    if (manche == null) return null;
    return [manche];
}

function isQuizAnswerAlwaysVisible() {
    return game.quiz != null && game.quiz.answer_display == "visible";
}

// Réinitialise l'état de révélation quand une carte Question est (re)placée dans le flux

function resetQuizSentenceReveal() {
    const answer = document.querySelector("#ingame_sentence .quiz_reponse");
    if (answer == null) return;
    applyQuizAnswerState(isQuizAnswerAlwaysVisible());
}

// La carte courante porte-t-elle une réponse Question cachée ?

function isQuizHighlightedSentence() {
    return document.querySelector("#ingame_sentence .quiz_reponse") != null;
}

// Révèle la réponse de la carte courante (premier clic en mode Question)

function revealQuizAnswer() {
    if (game.current_gamemode.gamemode_type != "quiz") return;

    if (!isQuizHighlightedSentence()) return;
    applyQuizAnswerState(true);
}

// Indices : la question découpée sur les « ; » (sauf ceux d'une entité HTML)
function splitQuizClues(text) {
    return text.split(/(?<!&#?\w+);/).map(clue => clue.trim()).filter(clue => clue != "");
}

function userActionClickSentence() {
    const gamemode_type = game.current_gamemode.gamemode_type;
    if (game.started == true && (
        gamemode_type == "bringue" || 
        gamemode_type == "war" || 
        gamemode_type == "je_n_ai_jamais" || 
        gamemode_type == "quiz")
    ) {
        if (game.debug == true) {
            showSentenceModifierModal();
        } else if (gamemode_type == "quiz" && game.quiz.answer_revealed == false && isQuizHighlightedSentence()) {
            // Premier clic en mode Question : on révèle la réponse avant de passer à la phrase suivante
            revealQuizAnswer();
        } else {
            incrementCycleID();
        }
    }
}
