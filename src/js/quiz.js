// Mode Question : menus (choix de la manche et des joueurs) et mini-moteur de manches.
// Ce qui sert aussi au mode carte classique (bases, tirage, carte) est dans quiz_questions.js.
// Dépend de format.js (escapeHTML) et de ingame.js (selectGame, exitGame).

// Choix d'une manche dans le menu : la partie se lance directement avec les bases actives

// Joueurs de la manche : ceux de la partie, sauf ceux décochés dans le menu Question

function getQuizPlayers() {
    const excluded = (game.quiz && game.quiz.excluded_players) || [];
    return game.player_list.map(p => p.player_name).filter(name => !excluded.includes(name));
}

function toggleQuizPlayer(index) {
    const player = game.player_list[index];
    if (player == null) return;
    const excluded = game.quiz.excluded_players || [];
    game.quiz.excluded_players = excluded.includes(player.player_name)
        ? excluded.filter(name => name !== player.player_name)
        : [...excluded, player.player_name];
    renderQuizPlayerPicker();
}

// Choix des joueurs dans le menu Question (appelé à chaque changement de la liste des joueurs)

function renderQuizPlayerPicker() {
    const holder = document.getElementById("quiz_player_picker");
    if (holder == null) return;
    const strings = global.current_language_strings;
    const selected = getQuizPlayers();
    const title = document.getElementById("quiz_player_picker_title");
    if (title) title.textContent = (strings.quiz_players || "").replace("%d", selected.length);
    holder.innerHTML = game.player_list.length == 0
        ? `<p class="quiz_no_player">${escapeHTML(strings.quiz_no_player || "")}</p>`
        : game.player_list.map((p, i) => {
            const on = selected.includes(p.player_name);
            return `<button type="button" class="btn-quiz ${on ? "btn-quiz-success" : "btn-quiz-primary"} quiz_player_chip" aria-pressed="${on}" onclick="toggleQuizPlayer(${i})">${escapeHTML(p.player_name)}</button>`;
        }).join("");
    updateQuizTypeButtons(selected.length);
}

// Boutons de manche : désactivés, ils disent quoi faire (mêmes règles que selectQuizGamemodeType)
function updateQuizTypeButtons(selected_count) {
    const strings = global.current_language_strings;
    for (const type of ["premier_a_9", "theme_a_4", "duel", "mort_subite"]) {
        const button = document.getElementById(`quiz_gamemode_type_${type}`);
        if (button == null) continue;
        const hint = type == "duel"
            ? (selected_count != 2 ? strings.quiz_choose_two_players : "")
            : (game.player_list.length > 0 && selected_count == 0 ? strings.quiz_choose_one_player : "");
        button.disabled = hint != "";
        button.textContent = hint ? `${strings["quiz_gamemode_type_" + type]} · ${hint}` : strings["quiz_gamemode_type_" + type];
    }
}

function selectQuizGamemodeType(gamemode_type_id) {
    // Le duel oppose exactement deux joueurs ; les autres manches à points en demandent au moins un
    const players = getQuizPlayers();
    if (gamemode_type_id == "duel" && players.length != 2) {
        showToast(global.current_language_strings.quiz_need_two_players);
        return;
    }
    if (game.player_list.length > 0 && players.length == 0) {
        showToast(global.current_language_strings.quiz_need_players);
        return;
    }
    game.quiz.selected_gamemode_type = gamemode_type_id;
    game.quiz.selected_packs = getQuizEnabledPacks().map(db => ({ pack_id: db.id, pack_source: db.source }));
    if (game.quiz.selected_packs.length == 0) {
        showToast(global.current_language_strings.quiz_no_pack);
        return;
    }
    startQuizManche(gamemode_type_id);
}

// Lancement du mode carte classique (sans joueur enregistré) avec les bases actives

function startQuizGame() {
    if (game.quiz.selected_packs.length == 0) return;
    selectGame({ gamemode_type: "quiz", packs: game.quiz.selected_packs, quiz_type: game.quiz.selected_gamemode_type });
}

// Joueur dont c'est le tour en "Thème à 4"

function getQuizTurnPlayer() {
    const manche = game.quiz_manche;
    if (manche?.type != "theme_a_4") return null;
    return manche.players[manche.q4.player_index] ?? null;
}

// Hauteur réellement visible de l'écran (barre d'adresse, barre de navigation, clavier) pour la page
// des manches : 100dvh n'existe pas partout, et 100vh y passe sous la barre du navigateur.
function updateQuizViewportHeight() {
    const height = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (height > 0) document.documentElement.style.setProperty("--quiz-viewport-height", Math.round(height) + "px");
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("resize", updateQuizViewportHeight);
    window.addEventListener("orientationchange", updateQuizViewportHeight);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", updateQuizViewportHeight);
}

// Score de victoire des manches à points
const QUIZ_WIN_SCORES = Object.freeze({ premier_a_9: 9, mort_subite: 2, duel: 12 });

function getQuizMancheTitle(type) {
    const entry = game.quiz.gamemode_types.find(t => t.id === type);
    return entry ? global.current_language_strings[entry.key] : "";
}

// Lancement d'une manche sur sa page ; sans joueur enregistré, mode carte classique (moteur Bringue)

async function startQuizManche(type) {
    const players = getQuizPlayers();
    if (players.length == 0) {
        startQuizGame();
        return;
    }
    preloadSound("quiz");
    unlockQuizBuzzer();
    const loaded = await Promise.all(game.quiz.selected_packs.map(pack => loadDatabase({ pack_id: pack.pack_id, source: pack.pack_source })));
    const packs = loaded.filter(Boolean);
    game.gamemode = "quiz";
    game.current_gamemode = { gamemode_type: "quiz", packs: packs, quiz_type: type, database_length: 0 };
    stopQuizManche();
    newQuizManche(type, players, packs);
    setMaxPlayerNumber();

    updateQuizViewportHeight();
    document.getElementById("quiz_manche_title").textContent = getQuizMancheTitle(type);
    updateQuizSoundButton();
    displayPage("quiz");
    warnLanguageMismatchIfNeeded();
    nextQuizQuestion();
}

// Tire et affiche la question suivante. Plus aucune question : la manche s'arrête sur le joueur en tête.
// État de la question sur l'entrée de l'historique de la manche : qui a la main (hand), qui s'est trompé
// (out), qui a marqué (scored_by).

function nextQuizQuestion() {
    const manche = game.quiz_manche;
    if (manche == null) return;
    // Thème à 4 : chaque tour commence par le choix d'un thème
    if (manche.type == "theme_a_4" && manche.q4.theme == null && showQ4ThemePicker()) return;
    const theme_key = manche.type == "theme_a_4" ? manche.q4.theme?.key : null;
    let picked = theme_key ? pickQuizQuestion(null, [manche.type], manche.packs, entry => getQ4ThemeKey(entry) == theme_key) : null;
    // Thème épuisé (ou pas de thème) : n'importe quelle question de la manche
    if (picked == null) picked = pickQuizQuestion(null, [manche.type], manche.packs);
    if (picked == null) {
        finishQuizManche(getQuizLeader());
        return;
    }
    const { entry, pack_id } = picked;
    const question = textReplacer(entry.question).formatted_sentence;
    manche.question = { question: question, reponse: entry.reponse, theme: entry.theme, pack_id: pack_id, points: quizQuestionPoints(entry), hand: null, out: [], validated: false, scored_by: null };
    manche.history.push(manche.question);
    const is_face = manche.type == "duel";
    // Duel : la réponse reste cachée jusqu'à ce que quelqu'un réponde, quel que soit le réglage
    const visible = isQuizAnswerAlwaysVisible() && !is_face;
    manche.answer_revealed = visible;
    if (is_face) startQuizFaceOffer();
    // En tête de carte : le joueur du tour (Thème à 4) ou le thème (duel)
    const header = manche.type == "theme_a_4"
        ? [getQuizTurnPlayer(), manche.q4.theme?.name].filter(Boolean).join(" — ")
        : (is_face ? entry.theme : "");
    const question_sentence = is_face ? buildQuizFaceClues(question) : question;
    const card = document.getElementById("quiz_question_card");
    card.innerHTML = buildQuizSentenceMarkup(escapeHTML(header || ""), question_sentence, entry.reponse, visible, null, entry.infos);
    // Premier à 9 / Mort subite : les points en jeu (1 à 3) au-dessus de la question
    const points_el = card.querySelector(".quiz_difficulty");
    if (points_el && isQuizTilesManche()) points_el.textContent = global.current_language_strings.quiz_question_points.replace("%d", manche.question.points);
    // Thème à 4 : le chrono du tour part avec sa première question
    if (manche.type == "theme_a_4") startQ4Turn();
    updateQuizScorePanel();
}

// Une question a-t-elle été jouée ? (quitter demande alors confirmation)

function isQuizMancheInProgress() {
    if (game.quiz_manche == null || game.quiz_manche.phase == "ended") return false;
    return game.quiz_manche.history.some(question => question.validated);
}

function quitQuizManche() {
    if (isQuizMancheInProgress()) {
        showConfirmModal(global.current_language_strings.quit_game_confirm, exitGame, global.current_language_strings.quit);
    } else {
        exitGame();
    }
}

function updateQuizSoundButton() {
    document.getElementById("quiz_sound_button").setAttribute("aria-pressed", global.audio_enabled == true ? "true" : "false");
}

function toggleQuizSound() {
    global.audio_enabled = !global.audio_enabled;
    if (global.audio_enabled) {
        preloadSound("quiz");
        unlockQuizBuzzer();
    }
    document.getElementById("input_chaine_soundtrack").checked = global.audio_enabled;
    updateQuizSoundButton();
    storeSettingsCookie();
}

// État d'une manche : créé au lancement, gardé sur l'écran de fin (phase « ended »), jeté à la sortie
// (null hors manche et en mode carte classique)

function newQuizManche(type, players, packs) {
    game.quiz_manche = {
        type: type,
        players: players,
        packs: packs,
        scores: Object.fromEntries(players.map(name => [name, 0])), // { nom_joueur: points | meilleure série (Thème à 4) }
        question: null,          // entrée en cours
        answer_revealed: false,  // réponse de la carte courante révélée ?
        history: [],             // questions jouées
        phase: "",               // duel : offer, running, answering, done ; Thème à 4 : running, done ; fin de manche : ended
        timer: null,             // setInterval du chrono en cours
        // Thème à 4 : index du joueur du tour, secondes restantes, série en cours, record du tour
        // thème du tour (null : à choisir), thèmes proposés restants (3 en clair + 1 mystère), thèmes déjà joués
        q4: { player_index: 0, remaining: 40, streak: 0, best: 0, theme: null, offer: [], used: [] },
        // Duel : joueur à qui la main est proposée (index dans players, la première question va
        // au premier joueur : bascule à chaque offre), qui a pris la main, qui la garde après une mauvaise
        // réponse de l'adversaire et jusqu'à quand, secondes écoulées sur le chrono de la question
        ff: { offer_index: 1, taker: null, forced: null, forced_until: 0, elapsed: 0 }
    };
}

function stopQuizClock() {
    const manche = game.quiz_manche;
    if (manche?.timer != null) {
        clearInterval(manche.timer);
        manche.timer = null;
    }
    stopsound("quiz_timer");
}

// Sortie de partie, nouvelle manche : chronos arrêtés, état jeté

function stopQuizManche() {
    stopQuizClock();
    game.quiz_manche = null;
    setQuizEndVisible(false);
    document.getElementById("quiz_score_panel")?.toggleAttribute("hidden", true);
    const card = document.getElementById("quiz_question_card");
    if (card) card.innerHTML = "";
}

// Affichage du panneau de score (scores, tour, chrono)

function updateQuizScorePanel() {
    const panel = document.getElementById("quiz_score_panel");
    if (panel == null) return;
    if (game.quiz_manche == null) {
        panel.hidden = true;
        return;
    }
    panel.hidden = false;

    const is_q4 = game.quiz_manche.type == "theme_a_4";
    const is_face = game.quiz_manche.type == "duel";
    const tiles_holder = document.getElementById("quiz_players_scores");
    const bar_holder = document.getElementById("quiz_progression_bar");
    const timer = document.getElementById("quiz_score_timer");
    const text = document.getElementById("quiz_score_text");

    if (tiles_holder) {
        const show_tiles = isQuizTilesManche() || is_face;
        tiles_holder.toggleAttribute("hidden", !show_tiles);
        if (show_tiles) drawQuizPlayersTiles(tiles_holder);
    }

    if (bar_holder) {
        bar_holder.toggleAttribute("hidden", !is_q4 && !is_face);
        if (is_q4) bar_holder.innerHTML = renderQuizProgressionBar();
        if (is_face) bar_holder.innerHTML = renderQuizFaceScale();
    }

    if (timer) {
        if (is_q4 && game.quiz_manche.phase == "running") {
            timer.hidden = false;
            timer.textContent = global.current_language_strings.quiz_q4_timer.replace("%s", formatQuizTime(game.quiz_manche.q4.remaining));
            timer.classList.toggle("quiz_timer_danger", game.quiz_manche.q4.remaining <= 10);
        } else if (is_face && ["running", "answering"].includes(game.quiz_manche.phase)) {
            const remaining = QUIZ_FF_DURATION - game.quiz_manche.ff.elapsed;
            timer.hidden = false;
            timer.textContent = global.current_language_strings.quiz_q4_timer.replace("%s", formatQuizTime(remaining));
            timer.classList.toggle("quiz_timer_danger", remaining <= 5);
        } else {
            timer.hidden = true;
        }
    }

    if (text) {
        if (is_q4) {
            const current_player = escapeHTML(getQuizTurnPlayer() || "?");
            const streak = global.current_language_strings.quiz_q4_streak.replace("%s", game.quiz_manche.q4.streak);
            const best = global.current_language_strings.quiz_q4_best.replace("%s", game.quiz_manche.q4.best || 0);
            text.innerHTML = global.current_language_strings.quiz_q4_turn.replace("%s", current_player) + " — " + streak + " · " + best;
        } else if (is_face) {
            text.textContent = getQuizFaceText();
        } else if (isQuizTilesManche()) {
            text.textContent = getQuizTilesText();
        } else {
            const player_names = Object.keys(game.quiz_manche.scores);
            text.innerHTML = player_names.map(n => escapeHTML(n) + ": " + game.quiz_manche.scores[n]).join(" · ") || "&nbsp;";
        }
    }

    updateQuizScoreButtons();
}

// Tuiles de score : un buzzer par joueur, téléphone posé sur la table — style quizJS
// Lumière sur qui a la main, tuile éteinte pour qui s'est trompé sur cette question.
// pointerdown : l'appui compte tout de suite, le clic ne sert plus qu'au clavier.

function renderQuizPlayersTiles() {
    const is_face = game.quiz_manche.type == "duel";
    const item = getQuizTilesItem();
    const hand = is_face ? getQuizFaceHand() : item?.hand;
    const buzz = is_face ? "buzzQuizFace" : "buzzQuizTile";
    return Object.keys(game.quiz_manche.scores).map((name, i) => {
        const tile_class = ["quiz_player_tile", "quiz_tile_button"];
        if (is_face) tile_class.push("quiz_tile_face");
        if (hand == name) tile_class.push("quiz_tile_hand");
        if ((item?.out || []).includes(name)) tile_class.push("quiz_tile_out");
        const open = is_face ? isQuizFaceOpen(name) : isQuizTileOpen(item, name);
        return `<button type="button" class="${tile_class.join(" ")}" onpointerdown="${buzz}(${i})" onclick="${buzz}(${i})" ${open ? "" : "disabled"}><span class="quiz_player_name">${escapeHTML(name)}</span><span class="quiz_player_score">${game.quiz_manche.scores[name]}</span></button>`;
    }).join("");
}

// Redessine seulement si les tuiles changent : le panneau se met à jour à chaque seconde du chrono,
// un buzzer remplacé perdrait le focus clavier
function drawQuizPlayersTiles(holder) {
    const html = renderQuizPlayersTiles();
    if (holder.quiz_tiles_html == html) return;
    holder.quiz_tiles_html = html;
    holder.innerHTML = html;
}

// Barre de progression "Thème à 4" (cellules 4→0) — style quizJS

function renderQuizProgressionBar() {
    let html = "";
    for (let value = 4; value >= 0; value--) {
        let cls = "quiz_progression_cell";
        if (game.quiz_manche.q4.streak > value) cls += " quiz_cell_passed";
        if (game.quiz_manche.q4.streak == value) cls += " quiz_cell_selected";
        html += `<div class="${cls}"><p class="quiz_progression_value">${value}</p></div>`;
    }
    return html;
}

// Active/désactive les boutons de validation selon l'état de révélation

function updateQuizScoreButtons() {
    const manche = game.quiz_manche;
    const is_face = manche?.type == "duel";
    const answering = is_face && manche.phase == "answering";
    const tiles = isQuizTilesManche();
    const tiles_item = tiles ? getQuizTilesItem() : null;
    const has_hand = tiles_item?.hand != null;
    const finished = tiles ? tiles_item?.validated == true : manche?.phase == "done";
    const choosing = manche?.phase == "choose";
    // Duel et manches à tuiles : on juge sans avoir à dévoiler la réponse
    let enabled = manche != null && (is_face ? answering : manche.answer_revealed == true);
    if (tiles) enabled = tiles_item != null && tiles_item.validated != true;
    const good = document.getElementById("quiz_validate_good");
    const bad = document.getElementById("quiz_validate_bad");
    // Manches à tuiles : « Bonne / Mauvaise réponse » quand un joueur a la main, sinon « Personne »
    if (good) {
        good.disabled = !enabled;
        good.toggleAttribute("hidden", (tiles && !has_hand) || finished || choosing || (is_face && !answering));
        // Réponse encore cachée : le bouton dit quoi faire avant de pouvoir juger
        const hidden_answer = manche != null && !tiles && !is_face && manche.answer_revealed != true;
        good.textContent = global.current_language_strings[hidden_answer ? "quiz_reveal_to_judge" : "quiz_validate_good"];
    }
    if (bad) {
        bad.disabled = !enabled;
        bad.toggleAttribute("hidden", finished || choosing || (is_face && !answering));
        bad.textContent = global.current_language_strings[tiles && !has_hand ? "quiz_nobody" : "quiz_validate_bad"];
    }
    document.getElementById("quiz_next_question")?.toggleAttribute("hidden", !finished);
    if (tiles) {
        // La question change : tuiles et texte suivent la question affichée
        const holder = document.getElementById("quiz_players_scores");
        if (holder) drawQuizPlayersTiles(holder);
        const text = document.getElementById("quiz_score_text");
        if (text) text.textContent = getQuizTilesText();
    }
    const offer = is_face && manche.phase == "offer";
    ["quiz_ff_take", "quiz_ff_leave"].forEach(id => document.getElementById(id)?.toggleAttribute("hidden", !offer));
}

// Validation d'une réponse par le groupe (moteur à points)

function validateQuizAnswer(correct) {
    if (game.quiz_manche == null) return;
    if (game.quiz_manche.type == "duel") {
        answerQuizFace(correct);
        return;
    }
    if (isQuizTilesManche()) {
        answerQuizTile(correct);
        return;
    }
    answerQ4(correct);
}

// Thème à 4 : bonne réponse, la série monte et le record du tour devient le score du joueur ;
// mauvaise réponse, la série retombe à 0. Question suivante dans les deux cas, sauf si le tour se termine.
function answerQ4(correct) {
    const manche = game.quiz_manche;
    if (manche.phase != "running" || manche.answer_revealed == false) return;
    const player = getQuizTurnPlayer();
    manche.question.validated = true;
    if (correct == true) {
        manche.question.scored_by = player;
        manche.q4.streak++;
        manche.q4.best = Math.max(manche.q4.best, manche.q4.streak);
        manche.scores[player] = Math.max(manche.scores[player], manche.q4.best);
        playsound("quiz_points");
        if (manche.q4.streak >= 4) {
            // « Thème à 4 » : le tour du joueur s'arrête (score maximal), joueur suivant
            endQ4Turn();
            return;
        }
    } else {
        manche.q4.streak = 0;
        playsound("quiz_wrong_answer");
    }
    nextQuizQuestion();
}

// Manches où tout le monde répond : chacun a son buzzer, le premier appui prend la main

function isQuizTilesManche() {
    return ["premier_a_9", "mort_subite"].includes(game.quiz_manche?.type);
}

// Premier à 9 / Mort subite. Le premier joueur qui appuie sur sa tuile prend la main.
// Bonne réponse : il marque les points de la question (1 à 3, quiz_points) ; mauvaise réponse : il perd
// la main et ne peut plus répondre à cette question (quiz_out), les autres peuvent buzzer.
// « Personne » (personne n'a la main) : aucun point. La question se termine sur une bonne réponse ou
// « Personne » : réponse affichée, bouton « Question suivante ».

function getQuizTilesItem() {
    if (!isQuizTilesManche()) return null;
    return game.quiz_manche.question;
}

function getQuizQuestionPoints(item) {
    return item?.points || 1;
}

// Le joueur peut-il buzzer sur la carte courante ?
function isQuizTileOpen(item, player) {
    return item != null && item.validated != true && item.hand == null && !item.out.includes(player);
}

function getQuizTilesText() {
    const item = getQuizTilesItem();
    if (item?.validated == true) return "";
    if (item?.hand != null) {
        return global.current_language_strings.quiz_ff_hand.replace("%s", item.hand).replace("%d", getQuizQuestionPoints(item));
    }
    return global.current_language_strings.quiz_tiles_hint.replace("%d", QUIZ_WIN_SCORES[game.quiz_manche.type]);
}

function buzzQuizTile(index) {
    const item = getQuizTilesItem();
    const player = Object.keys(game.quiz_manche.scores)[index];
    if (player == null || !isQuizTileOpen(item, player)) return;
    item.hand = player;
    playsound("quiz_buzzer");
    updateQuizScorePanel();
}

function endQuizTileQuestion(item) {
    item.validated = true;
    applyQuizAnswerState(true);
    updateQuizScorePanel();
}

function answerQuizTile(correct) {
    const item = getQuizTilesItem();
    if (item == null || item.validated == true) return;
    const player = item.hand;
    if (player == null) {
        // « Personne » : aucun point
        playsound("quiz_wrong_answer");
        endQuizTileQuestion(item);
        return;
    }
    item.hand = null;
    if (correct == true) {
        item.scored_by = player;
        game.quiz_manche.scores[player] += getQuizQuestionPoints(item);
        playsound("quiz_points");
        if (game.quiz_manche.scores[player] >= QUIZ_WIN_SCORES[game.quiz_manche.type]) {
            finishQuizManche(player);
            return;
        }
        endQuizTileQuestion(item);
    } else {
        item.out.push(player);
        playsound("quiz_wrong_answer");
        updateQuizScorePanel();
    }
}

// ---- Duel ----
// Une question : "offer" (le joueur dont c'est le tour prend la main ou la laisse), "running" (le chrono
// de 20 s tourne, les indices défilent), "answering" (qui a la main répond, chrono arrêté), "done".

// Zones du chrono : fin de la zone (en secondes) et points d'une bonne réponse
const QUIZ_FF_ZONES = Object.freeze([{ until: 8, points: 4 }, { until: 14, points: 3 }, { until: 18, points: 2 }, { until: 20, points: 1 }]);
const QUIZ_FF_DURATION = 20;

function getQuizFacePoints() {
    return QUIZ_FF_ZONES.find(zone => game.quiz_manche.ff.elapsed < zone.until)?.points ?? 0;
}

function getQuizFaceOpponent(name) {
    return game.quiz_manche.players.find(player => player != name);
}

// La question est-elle en cours (phases où la réponse se joue) ?
function isQuizFacePlaying() {
    return game.quiz_manche?.type == "duel" && ["offer", "running", "answering"].includes(game.quiz_manche.phase);
}

// Réponse interdite d'affichage : tant que personne n'a répondu
function isQuizFaceAnswerLocked() {
    return isQuizFacePlaying() && game.quiz_manche.phase != "answering";
}

// Joueur à qui revient une zone : 4 et 2 à qui a pris la main, 3 et 1 à l'autre
function getQuizFaceZoneOwner(points) {
    if (game.quiz_manche.ff.taker == null) return null;
    return points % 2 == 0 ? game.quiz_manche.ff.taker : getQuizFaceOpponent(game.quiz_manche.ff.taker);
}

// Qui a la main : le propriétaire de la zone en cours ; après une mauvaise réponse, l'adversaire
// la prend jusqu'à la fin de la zone en cours seulement (ff_forced_until), puis le barème reprend
function getQuizFaceHand() {
    const phase = game.quiz_manche.phase;
    if (phase == "offer") return game.quiz_manche.players[game.quiz_manche.ff.offer_index];
    if (phase != "running" && phase != "answering") return null;
    if (game.quiz_manche.ff.forced != null && game.quiz_manche.ff.elapsed < game.quiz_manche.ff.forced_until) return game.quiz_manche.ff.forced;
    return getQuizFaceZoneOwner(getQuizFacePoints());
}

// Barème affiché : 4 cases (4 / 3 / 2 / 1 pt) avec le joueur à qui revient chaque zone
function renderQuizFaceScale() {
    const zone = getQuizFaceZoneIndex();
    return QUIZ_FF_ZONES.map((z, i) => {
        let cls = "quiz_progression_cell quiz_ff_zone";
        if (zone > i || game.quiz_manche.phase == "done") cls += " quiz_cell_passed";
        if (zone == i) cls += " quiz_cell_selected";
        const owner = getQuizFaceZoneOwner(z.points);
        const seconds = z.until - (i > 0 ? QUIZ_FF_ZONES[i - 1].until : 0);
        return `<div class="${cls}"><p class="quiz_progression_value">${z.points}</p><p class="quiz_ff_zone_owner">${escapeHTML(owner ?? "")}</p><p class="quiz_ff_zone_time">${seconds} s</p></div>`;
    }).join("");
}

function getQuizFaceText() {
    const strings = global.current_language_strings;
    const hand = getQuizFaceHand();
    switch (game.quiz_manche.phase) {
        case "offer": return strings.quiz_ff_offer.replace("%s", hand);
        case "running": return strings.quiz_ff_hand.replace("%s", hand).replace("%d", getQuizFacePoints());
        case "answering": return strings.quiz_ff_answer.replace("%s", hand).replace("%d", getQuizFacePoints());
        default: return ""; // question terminée : bouton « Question suivante »
    }
}

// Lecture en 4 temps : les indices sont répartis en 4 groupes, un par zone du chrono (8 / 6 / 4 / 2 s)
function getQuizClueGroup(index, total) {
    return Math.floor(index * Math.min(QUIZ_FF_ZONES.length, total) / total);
}

// Zone en cours (0 à 3), -1 hors chrono
function getQuizFaceZoneIndex() {
    if (!["running", "answering"].includes(game.quiz_manche.phase)) return -1;
    return QUIZ_FF_ZONES.findIndex(zone => game.quiz_manche.ff.elapsed < zone.until);
}

function getQuizClueClass(index, total) {
    const zone = getQuizFaceZoneIndex();
    if (zone < 0) return "quiz_clue";
    const group = getQuizClueGroup(index, total);
    return "quiz_clue" + (group == zone ? " quiz_clue_current" : group < zone ? " quiz_clue_read" : "");
}

// Tous les indices affichés dès le début (aucun masqué) ; le groupe de la zone en cours est surligné
function buildQuizFaceClues(text) {
    const clues = splitQuizClues(text);
    return clues.map((clue, i) => `<span class="${getQuizClueClass(i, clues.length)}">${clue}</span>`).join("");
}

function updateQuizFaceClues() {
    const clues = document.querySelectorAll("#quiz_question_card .quiz_clue");
    clues.forEach((clue, i) => { clue.className = getQuizClueClass(i, clues.length); });
    // Question longue : l'indice surligné reste dans la zone visible
    document.querySelector("#quiz_question_card .quiz_clue_current")?.scrollIntoView?.({ block: "center" });
}

// Nouvelle question : à tour de rôle, la main est proposée à chaque joueur
function startQuizFaceOffer() {
    game.quiz_manche.phase = "offer";
    game.quiz_manche.ff.offer_index = 1 - game.quiz_manche.ff.offer_index;
    game.quiz_manche.ff.taker = null;
    game.quiz_manche.ff.forced = null;
    game.quiz_manche.ff.forced_until = 0;
    game.quiz_manche.ff.elapsed = 0;
    updateQuizScorePanel();
}

// Boutons « Je prends la main » / « Je laisse la main » : le chrono part
function chooseQuizFaceHand(take) {
    if (game.quiz_manche.phase != "offer") return;
    const offered = getQuizFaceHand();
    game.quiz_manche.ff.taker = take ? offered : getQuizFaceOpponent(offered);
    game.quiz_manche.phase = "running";
    playsound("quiz_passage_de_main");
    startQuizFaceClock();
    updateQuizFaceClues();
    updateQuizScorePanel();
}

function startQuizFaceClock() {
    playQuizClockLoop();
    game.quiz_manche.timer = setInterval(tickQuizFace, 1000);
}

function tickQuizFace() {
    const hand = getQuizFaceHand();
    game.quiz_manche.ff.elapsed++;
    if (game.quiz_manche.ff.elapsed >= QUIZ_FF_DURATION) {
        playsound("quiz_timeout");
        endQuizFaceQuestion();
        return;
    }
    if (getQuizFaceHand() != hand) playsound("quiz_passage_de_main");
    updateQuizFaceClues();
    updateQuizScorePanel();
}

// Seul le joueur qui a la main peut buzzer
function isQuizFaceOpen(player) {
    return game.quiz_manche?.phase == "running" && player == getQuizFaceHand();
}

// Buzzer : chrono arrêté, les points de la zone sont en jeu
function buzzQuizFace(index) {
    if (!isQuizFaceOpen(Object.keys(game.quiz_manche?.scores ?? {})[index])) return;
    playsound("quiz_buzzer");
    stopQuizClock();
    game.quiz_manche.phase = "answering";
    applyQuizAnswerState(false);
    updateQuizScorePanel();
}

// Bonne réponse : les points de la zone. Mauvaise : le joueur perd la main jusqu'à la fin de la zone en cours
// (l'adversaire la prend) et le chrono repart ; fin de la question si la réponse a été affichée (l'adversaire l'a vue).
function answerQuizFace(correct) {
    if (game.quiz_manche.phase != "answering") return;
    const player = getQuizFaceHand();
    if (correct == true) {
        game.quiz_manche.question.scored_by = player;
        game.quiz_manche.scores[player] += getQuizFacePoints();
        playsound("quiz_points");
        endQuizFaceQuestion();
        if (game.quiz_manche.scores[player] >= QUIZ_WIN_SCORES.duel) {
            finishQuizManche(player);
            return;
        }
        nextQuizQuestion();
        return;
    }
    playsound("quiz_wrong_answer");
    if (game.quiz_manche.answer_revealed == true) {
        endQuizFaceQuestion();
        return;
    }
    game.quiz_manche.ff.forced = getQuizFaceOpponent(player);
    game.quiz_manche.ff.forced_until = QUIZ_FF_ZONES[Math.max(0, getQuizFaceZoneIndex())].until;
    game.quiz_manche.phase = "running";
    applyQuizAnswerState(false);
    playsound("quiz_passage_de_main");
    startQuizFaceClock();
    updateQuizScorePanel();
}

// Fin de la question : tous les indices et la réponse restent affichés
function endQuizFaceQuestion() {
    stopQuizClock();
    game.quiz_manche.phase = "done";
    game.quiz_manche.question.validated = true;
    updateQuizFaceClues();
    applyQuizAnswerState(true);
    updateQuizScorePanel();
}

// Joueur en tête de la manche

function getQuizLeader() {
    const scores = game.quiz_manche.scores;
    return Object.keys(scores).reduce((a, b) => scores[a] >= scores[b] ? a : b, Object.keys(scores)[0]);
}

// Fin de la manche : la question en cours compte comme jouée, l'état reste pour l'écran de fin

function finishQuizManche(winner_name) {
    const manche = game.quiz_manche;
    stopQuizClock();
    playsound("quiz_qualif");
    if (manche.question != null) manche.question.validated = true;
    manche.phase = "ended";
    showQuizEndScreen(winner_name);
}

function setQuizEndVisible(visible) {
    document.getElementById("quiz_end")?.toggleAttribute("hidden", !visible);
    ["quiz_question_zone", "quiz_actions"].forEach(id => document.getElementById(id)?.toggleAttribute("hidden", visible));
}

function getQuizPlayedQuestions() {
    return game.quiz_manche?.history.filter(question => question.validated) ?? [];
}

// Écran de fin : vainqueur, classement, nombre de questions

function showQuizEndScreen(winner_name) {
    const strings = global.current_language_strings;
    const title = document.getElementById("quiz_end_title");
    title.textContent = strings.quiz_manche_won.replace("%s", winner_name || "?");
    const ranking = Object.entries(game.quiz_manche.scores).sort((a, b) => b[1] - a[1]);
    document.getElementById("quiz_end_ranking").innerHTML = ranking.map(([name, score], i) =>
        `<li class="quiz_end_row"><span class="quiz_end_rank">${i + 1}</span><span class="quiz_end_name">${escapeHTML(name)}</span><span class="quiz_end_score">${score}</span></li>`
    ).join("");
    document.getElementById("quiz_end_count").textContent = strings.quiz_end_questions.replace("%d", getQuizPlayedQuestions().length);
    setQuizEndVisible(true);
    title.focus();
}

// Rejouer : même manche, mêmes joueurs, questions rechargées

function replayQuizManche() {
    startQuizManche(game.quiz_manche.type);
}

// Questions jouées, en lecture seule : la question en cours n'y figure pas (sa réponse serait dévoilée)

function renderQuizHistory() {
    const strings = global.current_language_strings;
    const played = getQuizPlayedQuestions();
    document.getElementById("quiz_history_list").innerHTML = played.length == 0
        ? `<li>${escapeHTML(strings.quiz_history_empty)}</li>`
        : played.map((question, i) => `
            <li class="history_item quiz_history_item sentence-list-quiz">
                <span class="history_num">${String(i + 1).padStart(2, "0")}</span>
                <span class="quiz_history_body">
                    <span class="quiz_history_question">${question.question}</span>
                    <span class="quiz_history_answer">${escapeHTML(question.reponse)}</span>
                    <span class="quiz_history_scorer">${escapeHTML(question.scored_by ?? strings.quiz_nobody)}</span>
                </span>
            </li>`).join("");
}

function showQuizHistory() {
    renderQuizHistory();
    global.modal_quiz_history.show();
}

// Démarre le chrono d'un tour "Thème à 4" (40 secondes)

function startQ4Turn() {
    if (game.quiz_manche.timer != null) return;
    game.quiz_manche.q4.remaining = 40;
    game.quiz_manche.q4.streak = 0;
    game.quiz_manche.q4.best = 0;
    game.quiz_manche.phase = "running";
    // Tic-tac du chrono en boucle pendant tout le tour (le son ne dure qu'une seconde)
    playQuizClockLoop();
    updateQuizScorePanel();

    game.quiz_manche.timer = setInterval(() => {
        game.quiz_manche.q4.remaining--;
        updateQuizScorePanel();
        if (game.quiz_manche.q4.remaining <= 0) {
            playsound("quiz_timeout");
            endQ4Turn();
        }
    }, 1000);
}

// Fin du tour 4QAS (chrono écoulé ou 4 à la suite) : la réponse reste affichée, le joueur suivant
// prend le téléphone et lance son tour avec « Question suivante »

function endQ4Turn() {
    stopQuizClock();

    const players = game.quiz_manche.players;
    const next_index = (game.quiz_manche.q4.player_index + 1) % players.length;
    if (next_index == 0) {
        // Chaque joueur a joué son tour : la meilleure série l'emporte
        finishQuizManche(getQuizLeader());
        return;
    }

    game.quiz_manche.q4.player_index = next_index;
    game.quiz_manche.q4.remaining = 40;
    game.quiz_manche.q4.streak = 0;
    game.quiz_manche.q4.best = 0;
    game.quiz_manche.q4.theme = null;
    game.quiz_manche.question.validated = true;
    game.quiz_manche.phase = "done";
    applyQuizAnswerState(true);
    updateQuizScorePanel();
    showToast(global.current_language_strings.quiz_q4_next.replace("%s", getQuizTurnPlayer() || "?"), "info");
}

// ---- Thème à 4 : thèmes ----
// Un thème = les questions d'une même série qui portent le même `theme` (12 en général). Avant son tour,
// le joueur choisit parmi 3 thèmes en clair et 1 thème mystère ; un thème choisi n'est plus proposé aux
// suivants. Quand il n'en reste plus (plus de 4 joueurs), 4 nouveaux thèmes sont tirés.
// Pour ne pas proposer toujours les mêmes thèmes : tirage au hasard, en commençant par les thèmes jamais
// proposés sur cet appareil (mémoire dans localStorage, remise à zéro quand tous l'ont été).

const QUIZ_Q4_THEME_MIN = 8;          // questions minimum pour qu'un thème soit proposé
const QUIZ_Q4_OFFER_SIZE = 4;         // 3 en clair + 1 mystère
const QUIZ_Q4_SEEN_KEY = "quiz_q4_seen_themes";

function getQ4ThemeKey(entry) {
    return entry.theme ? `${entry.series ?? ""}|${entry.theme}` : null;
}

// Thèmes jouables de la manche (assez de questions restantes), hors thèmes déjà joués
function getQ4AvailableThemes() {
    const manche = game.quiz_manche;
    const themes = new Map();
    for (const pack of manche.packs) {
        for (const entry of pack.db) {
            if (entry.type != "theme_a_4") continue;
            const key = getQ4ThemeKey(entry);
            if (key == null || manche.q4.used.includes(key)) continue;
            if (!themes.has(key)) themes.set(key, { key: key, name: entry.theme, count: 0 });
            themes.get(key).count++;
        }
    }
    return [...themes.values()].filter(theme => theme.count >= QUIZ_Q4_THEME_MIN);
}

function readQ4SeenThemes() {
    try { return JSON.parse(localStorage.getItem(QUIZ_Q4_SEEN_KEY) || "[]"); } catch (e) { return []; }
}

function storeQ4SeenThemes(keys) {
    try { localStorage.setItem(QUIZ_Q4_SEEN_KEY, JSON.stringify(keys)); } catch (e) { /* stockage indisponible */ }
}

function takeRandom(list) {
    return list.splice(Math.floor(rng() * list.length), 1)[0];
}

// Tire les thèmes proposés : d'abord ceux jamais proposés sur cet appareil, au hasard ; le dernier est le mystère
function drawQ4Offer() {
    const available = getQ4AvailableThemes();
    let seen = readQ4SeenThemes();
    const unseen = available.filter(theme => !seen.includes(theme.key));
    const offer = [];
    while (offer.length < QUIZ_Q4_OFFER_SIZE && unseen.length > 0) offer.push(takeRandom(unseen));
    if (offer.length < QUIZ_Q4_OFFER_SIZE) {
        // Tous les thèmes ont déjà été proposés : nouveau cycle
        seen = [];
        const rest = available.filter(theme => !offer.includes(theme));
        while (offer.length < QUIZ_Q4_OFFER_SIZE && rest.length > 0) offer.push(takeRandom(rest));
    }
    storeQ4SeenThemes([...seen, ...offer.map(theme => theme.key)]);
    offer.forEach((theme, i) => { theme.mystery = offer.length == QUIZ_Q4_OFFER_SIZE && i == offer.length - 1; });
    return offer;
}

// Écran de choix du thème à la place de la question. false si aucun thème n'est jouable (questions sans thème).
function showQ4ThemePicker() {
    const manche = game.quiz_manche;
    manche.q4.offer = manche.q4.offer.filter(theme => getQ4AvailableThemes().some(t => t.key == theme.key));
    if (manche.q4.offer.length == 0) manche.q4.offer = drawQ4Offer();
    if (manche.q4.offer.length == 0) return false;
    const strings = global.current_language_strings;
    manche.phase = "choose";
    const buttons = manche.q4.offer.map((theme, i) => theme.mystery
        ? `<button type="button" class="btn-quiz btn-quiz-secondary quiz_theme_btn quiz_theme_mystery" onclick="chooseQ4Theme(${i})">${escapeHTML(strings.quiz_q4_mystery)}</button>`
        : `<button type="button" class="btn-quiz btn-quiz-primary quiz_theme_btn" onclick="chooseQ4Theme(${i})">${escapeHTML(theme.name)}</button>`).join("");
    document.getElementById("quiz_question_card").innerHTML = `
        <div class="quiz_theme_picker">
            <p class="quiz_theme_title">${escapeHTML(strings.quiz_q4_choose_theme.replace("%s", getQuizTurnPlayer() || "?"))}</p>
            <div class="quiz_theme_list">${buttons}</div>
        </div>`;
    updateQuizScorePanel();
    return true;
}

// Le joueur du tour prend un thème : il n'est plus proposé aux suivants ; le tour commence
function chooseQ4Theme(index) {
    const manche = game.quiz_manche;
    if (manche?.phase != "choose") return;
    const theme = manche.q4.offer[index];
    if (theme == null) return;
    manche.q4.offer.splice(index, 1);
    manche.q4.used.push(theme.key);
    manche.q4.theme = theme;
    if (theme.mystery) showToast(global.current_language_strings.quiz_q4_mystery_revealed.replace("%s", theme.name), "info");
    manche.phase = "";
    nextQuizQuestion();
}

function formatQuizTime(total_seconds) {
    const min_length = Math.floor(total_seconds / 60);
    const sec_length = Math.floor(total_seconds % 60);
    return `${min_length}:${String(sec_length).padStart(2, "0")}`;
}
