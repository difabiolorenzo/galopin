// Formatage et chaîne de transformation des phrases : tokens, gorgées, quotes,
// sanitisation, modificateur de phrase et listes (format.js).
// Dépend de rien de particulier (lit game/global au moment de l'appel).

function getActualBackgroundColorByHistory() {
    if (game.cycle_id >= 0 && game.sentence_history[game.cycle_id] != undefined) {
        return game.sentence_history[game.cycle_id].color;
    } else {
        return "black";
    }
}

function addHistoryItem({
    posOffset=undefined,
    original_sentence=undefined,
    sentence_keys=undefined,
    formatted_sentence=undefined,
    key=undefined,
    type=undefined,
    family=undefined,
    color=undefined,
    pack_id=undefined,
    validated=undefined,
    infos=undefined,
}
) {
    const sentence_history_item = {
        original_sentence: original_sentence,
        sentence_keys: sentence_keys,
        formatted_sentence: formatted_sentence,
        key: key,
        type: type,
        family: family,
        color : color,
        pack_id : pack_id,
        validated : validated,
        infos : infos,
    }

    // Une suite (posOffset > 0) n'est pas écrite d'avance dans l'historique : elle attend dans la
    // file des suites et prend place, à son échéance, entre deux cartes (playPendingSuite, galopin.js).
    if (posOffset > 0) {
        getPendingSuites().push({ due: game.cycle_id + posOffset, item: { ...sentence_history_item, is_suite: true } });
        return;
    }
    game.sentence_history[game.cycle_id] = sentence_history_item;
}

// File des suites en attente : [{ due, item }], due = carte à partir de laquelle la suite peut passer.
function getPendingSuites() {
    if (!Array.isArray(game.pending_suites)) game.pending_suites = [];
    return game.pending_suites;
}

function randomSip() {
    const sip_min = game.sip.min;
    const sip_max = game.sip.max;
    const step = sip_max - sip_min;

    const random_sip = Math.floor(rng() * (step + 1)) + sip_min;

    return random_sip;
}

// Gorgées d'une pénalité, ou null quand le mode (« chaine ») se joue sans boire. Question se joue sans gorgées.
function getDrinkPenalty(mode, sips) {
    return game[mode]?.drinking === false ? null : sips;
}

function showDrinkPenalty(mode, player, sips) {
    const penalty = getDrinkPenalty(mode, sips);
    if (penalty == null) return;
    const template = global.current_language_strings.quiz_wrong_sip;
    showToast(template.replace("%s", player || "?").replace("%d", penalty), "warn");
}

function escapeHTML(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function sanitizeExternalText(text) {
    return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getSpanClasses() {
    if (game.display_color_indicator == true) {
        return {
            sip: "span_highlight span_sip",
            player: "span_highlight span_player",
            team: "span_highlight span_team"
        };
    }
    return { sip: "", player: "", team: "" };
}

// Attribution des joueurs et de l'équipe d'une carte, partagée avec sa suite :
//   players[i]       = index (dans player_name_list) du joueur %{i+1} ;
//   team             = équipe de tous les %t ;
//   team_players[k]  = index du joueur %ek (équipe %t) ou %ak (équipe adverse), clé "e1", "a2"…
// Ainsi « %1 est le serveur » puis « %1 rend son tablier » désignent le même joueur (voir
// refonte_des_bases.md §5.8). Un pack à l'ancien format (%s) est converti avant (cards.js).
function newTokenAssignment() {
    return { players: [], team: undefined, team_players: {} };
}

const OTHER_TEAM = { team_1: "team_2", team_2: "team_1" };

// `teams` : { team_1, team_2 } (noms) et, si les équipes sont composées, `members` :
// { team_1: [index…], team_2: [index…] }. Sans membres (ou équipe épuisée), %eN et %aN
// sont tirés parmi tous les joueurs libres, comme %N.
function applyTokens(template, player_name_list, teams, spanClasses, assignment = newTokenAssignment()) {
    const keys = [];
    let is_modified = false;
    if (!assignment.team_players) assignment.team_players = {};

    const drawTeam = () => {
        if (assignment.team === undefined) assignment.team = rng() < 0.5 ? "team_1" : "team_2";
        return assignment.team;
    };
    // Tire un joueur libre, de préférence dans `pool` (liste d'index) ; undefined si personne n'est libre.
    const drawFree = (pool) => {
        const taken = new Set([...assignment.players, ...Object.values(assignment.team_players)].filter((i) => i !== undefined));
        const free = player_name_list.map((_, i) => i).filter((i) => !taken.has(i));
        const preferred = (pool || []).filter((i) => !taken.has(i) && i < player_name_list.length);
        const from = preferred.length > 0 ? preferred : free;
        return from.length === 0 ? undefined : from[Math.floor(rng() * from.length)];
    };

    // Joueur (index) d'un token %N, %eN ou %aN : déjà attribué, sinon tiré parmi les joueurs libres.
    const playerFor = (token) => {
        const m = /^%([ea]?)(\d+)$/.exec(token);
        if (!m[1]) {
            const slot = Number(m[2]) - 1;
            if (assignment.players[slot] === undefined) assignment.players[slot] = drawFree(null);
            return assignment.players[slot];
        }
        const key = m[1] + m[2];
        if (assignment.team_players[key] === undefined) {
            const team = m[1] === "e" ? drawTeam() : OTHER_TEAM[drawTeam()];
            assignment.team_players[key] = drawFree(teams.members && teams.members[team]);
        }
        return assignment.team_players[key];
    };

    // Un backslash-dollar (\$) est un dollar littéral, protégé du remplacement de token.
    const DOLLAR_PLACEHOLDER = '\uE000';
    const masked = template.replace(/\\\$/g, DOLLAR_PLACEHOLDER);

    // Joueurs d'équipe tirés d'abord : un %N ne doit pas prendre le seul joueur libre d'une équipe.
    for (const [token] of masked.matchAll(/%[ea]\d+/g)) playerFor(token);

    const formatted = masked.replace(TOKEN_PATTERN, token => {
        // %1, %2… : joueur numéroté ; %e1… : de l'équipe %t ; %a1… : de l'équipe adverse
        const key = token === '$' ? { type: 'sip', value: randomSip() }
            : token === '%t' ? { type: 'team', value: teams[drawTeam()] }
            : { type: 'player', value: player_name_list[playerFor(token)] ?? '[joueur]' };
        keys.push(key);
        is_modified = true;
        return tokenHTML(key, spanClasses);
    });

    return { formatted: formatted.replace(/\uE000/g, '$'), keys, is_modified, assignment };
}

// Tokens d'une phrase, dans l'ordre : joueurs (%1, %e1, %a1), gorgées ($), équipe (%t).
const TOKEN_PATTERN = /%[ea]?\d+|\$|%t/g;

// Markup d'une valeur de token (clé { type, value }), le même au tirage et après modification.
function tokenHTML(key, spanClasses) {
    const classes = key.type === 'player' ? `test ${spanClasses.player}` : spanClasses[key.type];
    return `<span class='${classes}'>${escapeHTML(key.value)}</span>`;
}

function applyQuotes(formatted, quotesIndicator) {
    const quoteStyles = {
        italic: 'quotes_italic',
        underline: 'quotes_underline',
        highlight: 'quotes_marker',
        white_on_black: 'quotes_inverted',
        black_on_white: 'quotes_paper'
    };

    if (quotesIndicator !== 'none' && quoteStyles[quotesIndicator]) {
        return formatted.replace(
            /"([^"]+)"/g,
            `<span class="quotes_highlight ${quoteStyles[quotesIndicator]}">$1</span>`
        );
    }
    return formatted;
}

// Noms des équipes et, si le mode équipes est actif, leurs membres (index dans game.player_list).
function teamsForTokens() {
    const teams = { team_1: game.team_1 || "TEAM1", team_2: game.team_2 || "TEAM2" };
    if (game.team_mode === true) {
        teams.members = { team_1: [], team_2: [] };
        game.player_list.forEach((player, i) => { if (teams.members[player.team]) teams.members[player.team].push(i); });
    }
    return teams;
}

// `assignment` (facultatif) : attribution des joueurs et de l'équipe à réutiliser, celle de la carte
// quand on remplit sa suite. Le résultat renvoie l'attribution utilisée (`assignment`).
function textReplacer(text, assignment = newTokenAssignment()) {
    if (text == undefined) {
        console.error("La phrase n'est pas définie. (textReplacer)");
        return { original_sentence: "", keys: [], formatted_sentence: "", is_modified: false, assignment };
    }

    const original_sentence = text;
    const spanClasses = getSpanClasses();
    const player_name_list = game.player_list.map(player => player.player_name);

    // Remplacement des tokens dynamiques avec suivi des clés
    const tokenResult = applyTokens(
        original_sentence,
        player_name_list,
        teamsForTokens(),
        spanClasses,
        assignment
    );

    // Gestion des guillemets
    const formatted_sentence = applyQuotes(tokenResult.formatted, game.quotes_indicator);

    return {
        original_sentence: original_sentence,
        keys: tokenResult.keys,
        formatted_sentence: formatted_sentence,
        is_modified: tokenResult.is_modified,
        assignment: tokenResult.assignment
    };
}

// Encart d'information optionnel d'une phrase (champ DB `infos`) : bouton de
// révélation + liste cachée par défaut. Retourne "" si aucune info n'est fournie.
// Le markup est inséré directement dans #ingame_sentence (pattern bouton « ? » Question).

function buildSentenceInfosMarkup(infos) {
    if (!Array.isArray(infos) || infos.length == 0) return "";

    const lines = infos.slice(0, 8)
        .map(line => `<li>${escapeHTML(line)}</li>`)
        .join("");

    // event.stopPropagation() : la zone #ingame_sentence avance sur clic
    return `
        <div class="sentence_infos">
            <button type="button" class="sentence_infos_reveal_btn" aria-label="${escapeHTML(global.current_language_strings.sentence_infos_reveal)}"
                onclick="event.stopPropagation(); toggleSentenceInfos()">${escapeHTML(global.current_language_strings.sentence_infos_reveal)}</button>
            <ul class="sentence_infos_content" hidden>${lines}</ul>
        </div>`;
}

function toggleSentenceInfos() {
    const content = document.querySelector("#ingame_sentence .sentence_infos_content");
    if (content) { content.hidden = !content.hidden; }
}

// Phrase réécrite avec des valeurs données (fenêtre de modification) : `keys` suit l'ordre des tokens
// (applyTokens), chaque token prend la clé suivante, en une passe ; même markup et mêmes guillemets qu'au tirage.
function applyTextModifiers(original_sentence, keys) {
    const spanClasses = getSpanClasses();
    let i = 0;
    const formatted = original_sentence.replace(/\\\$/g, '\uE000')
        .replace(TOKEN_PATTERN, token => i < keys.length ? tokenHTML(keys[i++], spanClasses) : token)
        .replace(/\uE000/g, '$');
    return applyQuotes(formatted, game.quotes_indicator);
}

function settingsTextPreview() {
    const text = `Qu'elles sont "jolies" les $ petites fleurs de %1`;
    const formatted_text = textReplacer(text).formatted_sentence
    document.getElementById("text_settings_quotes_visualization_playground").innerHTML = formatted_text;
}

function displaySentenceList() {
    global.modal_sentence_list.show();
    modal_sentence_list_content.innerHTML = "";

    let html_element = "";
    for (let i = 0; i < game.sentence_history.length; i++) {
        const color = game.sentence_history[i].color;
        const sentence = game.sentence_history[i].formatted_sentence;

        if (sentence == "none") { break; }

        // Une ligne par carte jouée : numéro, bande de famille, phrase ; un appui y revient
        html_element += `
            <li><button type="button" class="history_item sentence-list-${color}" onclick="goToSpecificSentence(${i})"${i == game.cycle_id ? ' aria-current="true"' : ""}>
                <span class="history_num">${String(i + 1).padStart(2, "0")}</span>
                <span class="history_text">${sentence}</span>
            </button></li>
        `;
    }
    modal_sentence_list_content.innerHTML = html_element;
}

// Colonne d'historique (pliable ouvert et ordinateur, charte v3 étape 7b) : les cartes précédentes,
// de la plus récente à la plus ancienne ; un appui y revient. Masquée par le CSS sur téléphone.
function renderHistoryAside() {
    const list = document.getElementById("ingame_history_list");
    if (!list || !game.sentence_history) return;
    let html = "";
    for (let i = game.cycle_id - 1; i >= 0 && i >= game.cycle_id - 8; i--) {
        const item = game.sentence_history[i];
        if (!item || item.formatted_sentence == "none") continue;
        html += `<li><button type="button" class="history_item sentence-list-${item.color}" onclick="goToSpecificSentence(${i})">
                <span class="history_num">${String(i + 1).padStart(2, "0")}</span>
                <span class="history_text">${item.formatted_sentence}</span>
            </button></li>`;
    }
    list.innerHTML = html;
    document.getElementById("ingame_history_empty").hidden = html !== "";
}

function displaySipModifierModal() {
    global.modal_sentence_modifier.show();
    document.getElementById("modal_sentence_modifier_sentence").innerHTML = game.sentence_history[game.cycle_id].formatted_sentence;
}

window.addEventListener("keydown", function(event) {
    if (game.started == true) {
        switch (event.key) {
            case "ArrowLeft":
                decrementCycleID();
                break;
            case "ArrowRight":
                incrementCycleID();
                break;
            case " ":
                // Espace = carte suivante, sauf sur un bouton ou un champ (qui gardent leur Espace)
                if (!event.target.closest || !event.target.closest("button, a, input, select, textarea")) {
                    event.preventDefault();
                    incrementCycleID();
                }
                break;
        }
    }
  }, true);

// Confirmation de retour ou de sortie de la page
window.addEventListener('beforeunload', function(e) {
    if (game.started == true) {
        e.preventDefault();
        // Chrome
        e.returnValue = '';
    }
});

function showSentenceModifierModal() {
    if (game.sentence_history[game.cycle_id].sentence_keys.length > 0) {
        global.modal_sentence_modifier.show();
        document.getElementById("modal_sentence_modifier_sentence").innerHTML = game.sentence_history[game.cycle_id].formatted_sentence;
        document.getElementById("modal_sentence_modifier_value_placeholder").innerHTML = "";
        
        //copie de des clés de la phrase actuelle
        game.sentence_modifier = JSON.parse(JSON.stringify(game.sentence_history[game.cycle_id].sentence_keys));
        
        const key = game.sentence_history[game.cycle_id].sentence_keys;
        let element = "";
        let element_label_text;
        let option_element;
        for (let i=0; i < game.sentence_history[game.cycle_id].sentence_keys.length; i++) {
            if (key[i].type == "player") {
                element_label_text = global.current_language_strings.player_capitalized
                option_element = ""
                for (let j=0; j < game.player_list.length; j++) {
                    let selected = ""
                    if (game.player_list[j].player_name == key[i].value) { selected = "selected" }
                    option_element += `<option ${selected} value="${escapeHTML(game.player_list[j].player_name)}">${escapeHTML(game.player_list[j].player_name)}</option>`;
                }
            }
            if (key[i].type == "sip") {
                element_label_text = global.current_language_strings.sip
                option_element = ""
                for (let j=game.sip.min; j <= game.sip.max; j++) {
                    let selected = ""
                    if (j == key[i].value) {
                        selected = "selected"
                    }
                    option_element += `<option ${selected} value="${j}">${j}</option>`;
                }
            }
            if (key[i].type == "team") {
                element_label_text = global.current_language_strings.team
                const team_1_selected = key[i].value == game.team_1 ? "selected" : "";
                const team_2_selected = key[i].value == game.team_2 ? "selected" : "";
                option_element = ""
                option_element += `<option ${team_1_selected} value="${escapeHTML(game.team_1)}">${escapeHTML(game.team_1)}</option>`;
                option_element += `<option ${team_2_selected} value="${escapeHTML(game.team_2)}">${escapeHTML(game.team_2)}</option>`;
            }

            element += `<div>
            <label for="modal_sentence_modifier_player_${i}">${element_label_text}</label>
            <div class="sentence_modifier_row">
            <select class="pk-input pk-select" id="modal_sentence_modifier_player_${i}" name="modal_sentence_modifier_player_${i}" onchange="game.sentence_modifier[${i}].value = this.value">`;
            element += option_element;
            element += `</select>
                        <button class="pk-btn pk-btn--secondary"
                            onclick="resetSentenceModifier(${i})"
                            type="button">${global.current_language_strings.reinitialize}</button>
                        </div></div>`;
        }
        document.getElementById("modal_sentence_modifier_value_placeholder").innerHTML = element;
    } else {
        incrementCycleID();
    }
}

function resetSentenceModifier(index) {
    const original = game.sentence_history[game.cycle_id].sentence_keys[index].value;
    game.sentence_modifier[index].value = original;
    document.getElementById("modal_sentence_modifier_player_" + index).value = original;
}

function rewriteSentence() {
    // Remplace les valeur actuelle de game.sentence_history[game.cycle_id].sentence_keys par les nouvelles valeurs de sentence_modifier
    // Puis actualise la phrase en la passant dans textReplacer pour obtenir la phrase modifiée
    // Affiche la nouvelle phrase
    function replaceObjectContent(target, source) {
        Object.keys(target).forEach(key => {
            delete target[key];
        });
        Object.assign(target, source);
    }
    replaceObjectContent(game.sentence_history[game.cycle_id].sentence_keys, game.sentence_modifier);
    // Carte Question : reconstruite avec son gabarit (joueur, question, gorgées, réponse)
    if (game.sentence_history[game.cycle_id].quiz_card) {
        const quiz_formatted = rewriteQuizSentence(game.sentence_history[game.cycle_id]);
        game.sentence_history[game.cycle_id].formatted_sentence = quiz_formatted;
        document.getElementById("ingame_sentence").innerHTML = quiz_formatted;
        return;
    }
    let formatted = applyTextModifiers(game.sentence_history[game.cycle_id].original_sentence, game.sentence_history[game.cycle_id].sentence_keys)
    // L'encart d'information est conservé lors de la réécriture de la phrase
    formatted += buildSentenceInfosMarkup(game.sentence_history[game.cycle_id].infos);
    game.sentence_history[game.cycle_id].formatted_sentence = formatted;
    document.getElementById("ingame_sentence").innerHTML = formatted
}
