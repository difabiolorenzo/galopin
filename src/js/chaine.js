// LA CHAÎNE v2

// Paliers de la chaîne : valeur (gorgées, ou points sans gorgées) du maillon atteint après 1, 2, … 8 bonnes réponses
const CHAINE_STEPS = [1, 2, 3, 5, 7, 10, 15, 20];

async function initChaine() {
    // Chargement direct de la base (plus de buffer pending_db)
    const data = await loadDatabase({pack_id: "question_pour_un_picton_fr", source: "vanilla"});

    // Aucune base de données chargée (échec de téléchargement, file://, etc.)
    if (!data) {
        showToast(global.current_language_strings.db_load_error);
        displayPage("menu");
        return;
    }

    game.questions = data.db;

    displayPage("chaine");

    game.chaine.player_list = game.player_list
        .map(player => ({ player_name: player.player_name, team: player.team }))
        .sort((a, b) => a.player_name.localeCompare(b.player_name, "fr", { sensitivity: "base" }));
    game.chaine.current_player_index = 0;

    for (let i in game.chaine.player_list) {
        let player = game.chaine.player_list[i];

        player.useful_bank = 0;
        player.useless_bank = 0;
        player.saved_in_bank = 0;
        player.correct = 0;
        player.potential_chain_lost = 0;
        player.wrong = 0;
    }

    game.chaine.current_player_index = 0;
    game.chaine.chain = 0;
    game.chaine.bank = 0;

    game.chaine.time = 60
    game.chaine.questions_asked = 0;
}

// Bouton « Commencer » de l'onglet La Chaîne du menu : charge les questions et lance la partie
async function launchChaine() {
    changeChaineDifficultySelected(input_chaine_difficulty_menu.value);
    await selectGame({gamemode_type: "chaine", packs: [{pack_id: "question_pour_un_picton_fr", pack_source: "vanilla"}]});
    if (back_nav.page == "chaine") startChaine();
}

// Arrête la partie et revient au menu (l'onglet La Chaîne reste ouvert)
function quitChaine() {
    stopsound("chaine_amb_60")
    stopsound("chaine_amb_end")

    document.getElementById("chaine_content").hidden = true
    document.getElementById("chaine_ending").hidden = true

    clearInterval(game.chaine.timer)
    displayPage("menu");
}

// Compteur de chaîne et règle du vote selon le réglage « Jouer avec des gorgées »
function updateChaineDrinkingTexts() {
    const strings = global.current_language_strings;
    if (strings == null) return; // langue pas encore chargée : updateHTMLLanguageStrings repassera ici
    const drinking = game.chaine.drinking;
    document.getElementById("ingame_chaine_text_sip").innerHTML = drinking ? strings.chaine_sip : strings.chaine_chain;
    document.getElementById("text_chaine_rule_2").innerHTML = drinking ? strings.chaine_rule_2 : strings.chaine_rule_2_no_drinking;
}

// Valeur du maillon atteint (0 : chaîne vide)
function chaineChainValue(chain = game.chaine.chain) {
    return chain > 0 ? CHAINE_STEPS[Math.min(chain, CHAINE_STEPS.length) - 1] : 0;
}

function startChaine() {
    rememberPlayedGame();

    // affichage
    document.getElementById("chaine_content").hidden = false
    document.getElementById("chaine_ending").hidden = true

    chaineChangeTextSize(game.chaine.text_size)
    chaineShowDifficulty();

    // score et temps
    document.getElementById("ingame_chaine_score_questions_asked").innerHTML = game.chaine.questions_asked || 0;
    chaineBuildClock();
    chaineRenderScore();

    // chrono
    game.chaine.current_time = game.chaine.time ;
    chaineCalcTime();
    preloadSound("chaine");
    playsound("chaine_amb_60");
    game.chaine.timer = setInterval(function() { chaineChrono() }, 1000);

    // premier tour : joueur 0
    chaineShowTurn(false);
    generateChaineSentence()
}

function endChaine() {
    stopsound("chaine_amb_60")

    chaineMoveQuestionToEnding();

    document.getElementById("chaine_content").hidden = true;
    document.getElementById("chaine_ending").hidden = false;

    calculateWeakestAndStrongestLinks();
    endChaineTicket();
    endChaineAnalytics();
    getLooserByAnalyticsChaine();
}

async function restartChaine(mode) {
    stopsound("chaine_amb_60")
    stopsound("chaine_amb_end")

    if (game.chaine.timer) { clearInterval(game.chaine.timer); }

    document.getElementById("chaine_ending").hidden = true;

    if (mode === "choose") {
        // Changer la difficulté : retour à l'onglet La Chaîne du menu
        quitChaine();
        return;
    }

    // mode "same" : relance immédiate avec la difficulté déjà choisie
    await initChaine();
    startChaine();
}

function chaineMoveQuestionToEnding() {
    document.getElementById("chaine_ending_question_text").innerHTML = document.getElementById("chaine_question").innerHTML;
    document.getElementById("chaine_ending_answer_text").innerHTML = document.getElementById("chaine_reponse").innerHTML;

    document.getElementById("chaine_ending_answer_block").hidden = true;
    chaineEndingAnswerButtonLabel(false);
}

function chaineEndingAnswerButtonLabel(visible) {
    document.getElementById("chaine_ending_answer_button").innerHTML =
        visible
            ? global.current_language_strings.chaine_ending_answer_hide
            : global.current_language_strings.chaine_ending_answer_show;
}

function toggleChaineEndingAnswer() {
    const block = document.getElementById("chaine_ending_answer_block");
    const is_hidden = block.hidden;

    block.hidden = !is_hidden;

    chaineEndingAnswerButtonLabel(is_hidden);
}

// Bouton « Les stats » de la fin de partie : affiche ou cache les lignes par joueur
function toggleChaineStats() {
    const stats = document.getElementById("chaine_analytics");
    stats.hidden = !stats.hidden;
    const visible = !stats.hidden;
    document.getElementById("chaine_stats_button").setAttribute("aria-expanded", String(visible));
}

const WL_STAT_FIELDS = ["correct", "useful_bank", "saved_in_bank", "useless_bank", "potential_chain_lost", "wrong"];

function wlCompareStats(a, b, mode) {
    const dirs = mode === "weakest"
        ? ["low", "low", "low", "high", "high", "high"]
        : ["high", "high", "high", "low", "low", "low"];

    for (let i = 0; i < WL_STAT_FIELDS.length; i++) {
        const key = WL_STAT_FIELDS[i];
        if (a[key] === b[key]) continue;
        const prefer = dirs[i];
        return prefer === "low" ? (a[key] < b[key] ? -1 : 1) : (a[key] > b[key] ? -1 : 1);
    }
    return 0;
}

function wlPlayersEqual(a, b) {
    return WL_STAT_FIELDS.every(key => a[key] === b[key]);
}

function calculateWeakestAndStrongestLinks() {
    // Le tri doit se faire sur le nombre de bonnes réponses, puis sur les réponses utiles en banque,
    // puis sur les réponses sauvées en banque, puis sur les réponses inutiles en banque,
    // puis sur les réponses potentiellement perdues, puis sur les mauvaises réponses
    const players = game.chaine.player_list;

    if (!players || players.length === 0) {
        return;
    }

    // Réinitialisation des flags
    players.forEach(p => {
        p.is_chaine = false;
        p.is_strongest_link = false;
    });

    // Cas spécial : un seul joueur
    if (players.length === 1) {
        players[0].is_chaine = true;
        players[0].is_strongest_link = true;
        return;
    }

    // JOUEUR LE PLUS FAIBLE
    const weakest_ref = players.reduce((min, player) => (wlCompareStats(player, min, "weakest") < 0 ? player : min));

    // MEILLEUR JOUEUR
    const strongest_ref = players.reduce((max, player) => (wlCompareStats(player, max, "strongest") < 0 ? player : max));

    // MARQUAGE DES ÉGALITÉS
    players.forEach(player => {
        // Joueur le plus faible : tous ceux qui ont exactement les mêmes stats que weakest_ref
        if (wlPlayersEqual(player, weakest_ref)) {
            player.is_chaine = true;
        }

        // Meilleur joueur : tous ceux qui ont exactement les mêmes stats que strongest_ref
        if (!player.is_chaine && wlPlayersEqual(player, strongest_ref)) {
            player.is_strongest_link = true;
        }
    });
}

function getLooserByAnalyticsChaine() {
    const weakest_players = game.chaine.player_list.filter(p => p.is_chaine);
    const strongest_players = game.chaine.player_list.filter(p => p.is_strongest_link);

    const tie_behaviour = game.chaine.tie_behaviour;

    function strongestLinkBehaviour() {
        const player = strongest_players[0]; // on sait que length === 1 grâce au if
            document.getElementById("text_chaine_tie_beaviour_rule").innerHTML =
            `<strong>${escapeHTML(player.player_name)}</strong>, ${global.current_language_strings.chaine_tie_behaviour_strongest_link_decides}`;
        if (global.debug==true) console.log("strongest link behaviour applied", player.player_name);
    }

    function chaineBehaviour() {
        const player = weakest_players[0]; // on sait que length === 1 grâce au if
            document.getElementById("text_chaine_tie_beaviour_rule").innerHTML =
            `<strong>${escapeHTML(player.player_name)}</strong> ${global.current_language_strings.chaine_tie_behaviour_text_is_chaine}`;
        if (global.debug==true) console.log("weakest player behaviour applied", player.player_name);
    }

    function randomChainePlayer() {
        const candidates = weakest_players.length > 0 ? weakest_players : game.chaine.player_list;
        const random_index = Math.floor(rng() * candidates.length);
        const selected_player = candidates[random_index];
        document.getElementById("text_chaine_tie_beaviour_rule").innerHTML =
            `<strong>${escapeHTML(selected_player.player_name)}</strong> ${global.current_language_strings.chaine_tie_behaviour_randomly_selected}`;
        if (global.debug==true) console.log("random weakest player selected", selected_player.player_name);
    }

    if (tie_behaviour === "strongest_link" && strongest_players.length == 1) {
        strongestLinkBehaviour();
        return;
    }
    if (tie_behaviour === "weakest" && weakest_players.length == 1) {
        chaineBehaviour();
        return;
    }

    randomChainePlayer()
}

// Ticket de fin : banque, maillon le plus solide (bonnes réponses), le plus fragile (chaîne perdue)
function endChaineTicket() {
    const strings = global.current_language_strings;
    const players = game.chaine.player_list;
    document.getElementById("chaine_ending_bank").textContent = game.chaine.bank;
    document.getElementById("chaine_ending_bank_label").textContent = game.chaine.drinking === false ? strings.chaine_bank_total_no_drinking : strings.chaine_bank_total;

    const names = list => list.map(p => escapeHTML(p.player_name)).join(", ");
    const strongest = players.filter(p => p.is_strongest_link);
    const weakest = players.filter(p => p.is_chaine);
    document.getElementById("chaine_ending_strongest").innerHTML = strongest.length == 0 ? "–"
        : `${names(strongest)} <span class="chaine_ticket_muted">· ${strings.chaine_correct_count.replace("%d", strongest[0].correct)}</span>`;
    document.getElementById("chaine_ending_weakest").innerHTML = weakest.length == 0 ? "–"
        : `${names(weakest)} <span class="chaine_ticket_muted">· ${strings.chaine_lost_count.replace("%d", weakest[0].potential_chain_lost)}</span>`;
}

// Lignes « Les stats » : une par joueur, maillon le plus fragile et le plus solide signalés
function endChaineAnalytics() {
    const strings = global.current_language_strings;
    const rows = game.chaine.player_list.map(player => {
        const tag = player.is_chaine ? `<span class="pk-tag pk-tag--danger">${escapeHTML(strings.chaine_weakest)}</span>`
            : player.is_strongest_link ? `<span class="pk-tag">${escapeHTML(strings.chaine_strongest)}</span>` : "";
        const line = strings.chaine_stats_line
            .replace("%c", player.correct)
            .replace("%w", player.wrong)
            .replace("%b", player.useful_bank + player.useless_bank);
        return `<li class="chaine_stats_row"><span class="chaine_stats_name">${escapeHTML(player.player_name)} ${tag}</span><span class="chaine_stats_line">${line}</span></li>`;
    });
    const stats = document.getElementById("chaine_analytics");
    stats.innerHTML = `<ul>${rows.join("")}</ul>`;
    stats.hidden = true;
    document.getElementById("chaine_stats_button").setAttribute("aria-expanded", "false");
}

function generateChaineSentence() {
    let random_int = "";
    let question = "";
    let reponse = "";
    let infos = [];
    let level = null;

    // Seuil de difficulté selon le mode choisi
    let difficulty = game.chaine.difficulty_selected || game.chaine.difficulty_default_value || "progressive";
    if (difficulty == "progressive") {
        let value = chaineChainValue();
        if (value < 5) difficulty = 1;
        else if (value < 10) difficulty = 2;
        else difficulty = 4;
    } else {
        difficulty = parseInt(difficulty);
    }

    // Pool de questions filtré par difficulté
    let request = game.questions.filter(q => (q.difficulty || 1) <= difficulty);

    // Fallback : plus de question au niveau demandé → toutes les questions restantes
    if (request.length == 0) {
        request = game.questions;
    }

    // Tirage de la question/réponse
    function getRandomSentence() {
        // Garde anti-crash : plus de question disponible
        if (request.length == 0) {
            document.getElementById("chaine_question").innerHTML = "";
            document.getElementById("chaine_reponse").innerHTML = "";
            document.getElementById("chaine_infos").textContent = "";
            return;
        }

        random_int = Math.floor(rng() * Math.floor(request.length));
        question = request[random_int].question;
        reponse = request[random_int].reponse;
        infos = Array.isArray(request[random_int].infos) ? request[random_int].infos : [];
        level = request[random_int].difficulty || null;

        // remove sentence from db
        let question_index = game.questions.indexOf(request[random_int]);
        if (question_index > -1) {
            game.questions.splice(question_index, 1);
        }
    }

    // Lancement
    getRandomSentence()

    // Affichage en jeu
    document.getElementById("chaine_question").innerHTML = question;
    document.getElementById("chaine_reponse").innerHTML = reponse;
    // Infos (champ DB `infos`) : simple ligne discrète sous la réponse
    document.getElementById("chaine_infos").textContent = infos.join(" · ");

    // Compteur de questions posées
    if (question !== "") {
        game.chaine.questions_asked++;
        document.getElementById("ingame_chaine_score_questions_asked").innerHTML = game.chaine.questions_asked;
    }

    // En-tête de la carte : numéro de la question et niveau
    const strings = global.current_language_strings;
    const meta = [`${strings.chaine_question} ${game.chaine.questions_asked}`];
    if (level != null && strings["chaine_difficulty_" + Math.min(4, Math.round(level))]) meta.push(strings["chaine_difficulty_" + Math.min(4, Math.round(level))]);
    document.getElementById("chaine_card_meta").textContent = question === "" ? "" : meta.join(" · ");
}

function chaineChrono() {
    if (game.chaine.current_time <= 0) {
        clearInterval(game.chaine.timer);
        endChaine()
        return
    }
    game.chaine.current_time--;
    chaineCalcTime();
}

function chaineCalcTime() {
    const time = game.chaine.current_time;

    const min = Math.floor(time/60)
    let sec = Math.floor(time%60)
    if (sec < 10) { sec = "0" + sec; }
    const label = min + ":" + sec;
    document.getElementById("ingame_chaine_time").innerHTML = label;
    document.getElementById("chaine_clock").setAttribute("aria-label", global.current_language_strings.chaine_time_left.replace("%s", label));

    // Cadran : un cran allumé par seconde restante (60 crans pour la durée de la manche)
    const lit = Math.ceil(time / (game.chaine.time || 60) * 60);
    document.querySelectorAll("#chaine_clock_ticks line").forEach((tick, i) => tick.classList.toggle("is-on", i < lit));
}

// Cadran du chrono : 60 crans, un plus long toutes les 5 secondes
function chaineBuildClock() {
    const svg = document.getElementById("chaine_clock_ticks");
    if (svg.childElementCount > 0) return;
    const lines = [];
    for (let i = 0; i < 60; i++) {
        const angle = i * Math.PI / 30;
        const major = i % 5 == 0;
        const inner = major ? 59 : 64;
        const point = r => [(75 + r * Math.sin(angle)).toFixed(1), (75 - r * Math.cos(angle)).toFixed(1)];
        const [x1, y1] = point(71);
        const [x2, y2] = point(inner);
        lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${major ? ' class="is-major"' : ""}></line>`);
    }
    svg.innerHTML = lines.join("");
}

// Chaîne verticale : 8 maillons de bas en haut, valeur à côté ; le maillon atteint est plus gros et blanc
function chaineRenderLinks() {
    const chain = game.chaine.chain;
    const parts = [];
    CHAINE_STEPS.forEach((value, i) => {
        const cy = 237 - i * 31;
        const state = i < chain - 1 ? "is-on" : i == chain - 1 ? "is-current" : "";
        if (i > 0) parts.push(`<rect class="chaine_link_bar ${i < chain ? "is-on" : ""}" x="20" y="${cy + 3}" width="8" height="26" rx="4"></rect>`);
        parts.push(`<ellipse class="chaine_link ${state}" cx="24" cy="${cy}" rx="18" ry="11"></ellipse>`);
        parts.push(`<text class="chaine_link_value ${state}" x="54" y="${cy + (state == "is-current" ? 7 : 5)}">${value}</text>`);
    });
    const svg = document.getElementById("chaine_links");
    svg.innerHTML = parts.join("");
    svg.setAttribute("aria-label", global.current_language_strings.chaine_links_label
        .replace("%v", chaineChainValue())
        .replace("%n", chain)
        .replace("%t", CHAINE_STEPS.length));
}

// Chaîne, valeur en jeu, banque et bouton « Banque +N »
function chaineRenderScore() {
    const value = chaineChainValue();
    document.getElementById("ingame_chaine_score_sip").innerHTML = value;
    document.getElementById("ingame_chaine_score_bank").innerHTML = game.chaine.bank;
    document.getElementById("ingame_chaine_bank_gain").textContent = value > 0 ? "+" + value : "";
    chaineRenderLinks();
}

// Difficulté choisie, en haut à droite
function chaineShowDifficulty() {
    const difficulty = game.chaine.difficulty_selected || game.chaine.difficulty_default_value || "progressive";
    document.getElementById("chaine_difficulty_info").textContent = global.current_language_strings["chaine_difficulty_" + difficulty] || "";
}

function chaineCorrect() {
    // Statistiques joueur
    let player = game.chaine.player_list[game.chaine.current_player_index];
    player.correct++;

    // Chaine : un maillon de plus, jusqu'au dernier palier
    game.chaine.chain = Math.min(game.chaine.chain + 1, CHAINE_STEPS.length);
    chaineRenderScore();

    chaineNextPlayer();
}

function chaineWrong() {
    // Statistiques joueur
    let player = game.chaine.player_list[game.chaine.current_player_index];
    player.potential_chain_lost += chaineChainValue();
    player.wrong++;

    game.chaine.chain = 0;
    chaineRenderScore();

    chaineNextPlayer()
}

function chaineBank() {
    // Statistiques joueur
    let player = game.chaine.player_list[game.chaine.current_player_index];
    const value = chaineChainValue();
    if (value > 0) { // banque utile
        player.useful_bank++;
        player.saved_in_bank = value;
    } else { // banque inutile
        player.useless_bank++;
    }

    game.chaine.bank += value;
    game.chaine.chain = 0;

    chaineRenderScore();

    if (game.chaine.stop_at_max_chain == true && game.chaine.bank >= game.chaine.max_chain) {
        stopsound("chaine_amb_60");playsound("chaine_amb_end")
        clearInterval(game.chaine.timer);
        endChaine();
    }
}

function chaineNextPlayer() {
    if (game.chaine.current_player_index + 1 == game.player_list.length) {
        game.chaine.current_player_index = 0;
    } else {
        game.chaine.current_player_index++;
    }

    chaineShowTurn(true);

    generateChaineSentence();
}

// « À toi, Léa » puis le joueur suivant ; le nom change avec une courte animation
function chaineShowTurn(animation) {
    const strings = global.current_language_strings;
    const players = game.chaine.player_list;
    const index = game.chaine.current_player_index;
    const current = document.getElementById("ingame_chaine_current_player");
    current.textContent = strings.chaine_your_turn.replace("%s", players[index].player_name);
    document.getElementById("ingame_chaine_next_player").textContent = players.length > 1
        ? strings.chaine_then.replace("%s", players[(index + 1) % players.length].player_name) : "";
    if (animation == true) {
        current.classList.remove("changing_chaine_player");
        void current.offsetWidth;
        current.classList.add("changing_chaine_player");
    }
}

function chaineChangeTextSize(size) {
    game.chaine.text_size = size;
    document.getElementById("chaine_card").dataset.size = size;
    document.getElementById("input_chaine_text_size").value = size;
}

function DEBUG_chaine_add5sec() {
    if (global.debug == true) {
        const current_time_player = global.audio.chaine_amb_60?.currentTime ?? 0;
        const current_time = game.chaine.current_time;

        if ((current_time - 5) >= 5) {
            if (global.audio.chaine_amb_60) global.audio.chaine_amb_60.currentTime = current_time_player + 5;
            game.chaine.current_time = current_time - 5;
        }
        chaineCalcTime();
    }
}
