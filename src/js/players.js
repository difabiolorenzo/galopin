// Gestion des joueurs, des équipes (mode guerre) et de l'annulation de suppression.
// Utilise format.js (escapeHTML) et cookie.js (storePlayerListCookie).

function addPlayer(player_name) {
    const trimmed_name = String(player_name || "").trim();
    if (trimmed_name == "") {
        return;
    }
    // Codes secrets (voulus) : « lyoko » affiche Question, les packs expérimentaux et les outils de test ; « terre » les masque
    const code = { lyoko: true, terre: false }[trimmed_name.toLowerCase()];
    if (code !== undefined) {
        document.getElementById("menu_player_input").value = "";
        DEBUG_carthage(code);
        return;
    }

    const id = game.player_list.length > 0 ? game.player_list[game.player_list.length - 1].id + 1 : 1;
    game.player_list.push({ id, player_name: trimmed_name, team: "null" });
    refreshPlayerList();
    document.getElementById("menu_player_input").value = "";
    document.getElementById("menu_player_input").focus();
}

function refreshPlayerList() {
    // Mode équipes : une colonne par équipe, les non-assignés dessous ; sinon une seule liste
    const team_mode = isTeamDisplayActive();
    const in_team = (player, team) => player.team === team;
    const unassigned = game.player_list.filter(player => !in_team(player, "team_1") && !in_team(player, "team_2"));
    const main_list = team_mode ? unassigned : game.player_list;

    document.getElementById("menu_player_list").innerHTML = main_list.map(player => getPlayerRowTemplate(player)).join("");
    for (const team of ["team_1", "team_2"]) {
        const players = team_mode ? game.player_list.filter(player => in_team(player, team)) : [];
        document.getElementById(`menu_player_list_${team}`).innerHTML = players.map(player => getPlayerRowTemplate(player)).join("");
        document.getElementById(`menu_player_${team}_count`).textContent = players.length;
    }
    document.getElementById("menu_player_unassigned_title").toggleAttribute("hidden", !(team_mode && unassigned.length > 0));
    document.getElementById("menu_player_count").textContent = game.player_list.length;
    document.getElementById("menu_player_list_empty").hidden = game.player_list.length > 0;
    updatePlayerRequirementButtons();

    refreshMenuPlayerTickets();
    if (typeof renderQuizPlayerPicker == "function") renderQuizPlayerPicker();
    storePlayerListCookie();
}

// Boutons qui demandent des joueurs : désactivés, ils disent quoi faire (La Chaîne, pack d'équipe Guerre)
function updatePlayerRequirementButtons() {
    const strings = global.current_language_strings || {};
    const chaine = document.getElementById("chaine_start_button");
    const enough = game.player_list.length >= 2;
    chaine.disabled = !enough;
    chaine.textContent = enough ? (strings.start || "") : (strings.need_two_players || "");
    if (typeof updatePackPlayButton == "function") updatePackPlayButton(document.getElementById("gamemode_bringue_db_list"));
}

// Accueil : joueurs en tickets (charte v2). Un appui ouvre la liste des joueurs.
function refreshMenuPlayerTickets() {
    const tickets = document.getElementById("menu_player_tickets");
    if (!tickets) return;
    tickets.innerHTML = game.player_list.map(player => {
        const team = isTeamDisplayActive() && (player.team == "team_1" || player.team == "team_2") ? player.team : "";
        return `<button type="button" class="pk-chip ${team ? "menu_ticket_" + team : ""}" data-player-id="${player.id}" data-bs-toggle="modal" data-bs-target="#modal_player_menu">${escapeHTML(player.player_name)}</button>`;
    }).join("");
    document.getElementById("menu_players_count").textContent = game.player_list.length;
    document.getElementById("menu_players_empty").hidden = game.player_list.length > 0;
}

// Fenêtre Joueurs ouverte depuis l'accueil : « + Ajouter » met le curseur dans le champ du prénom ;
// une pastille de joueur met sa ligne en évidence (et le curseur dans son nom).
let player_menu_focus = null;
document.addEventListener("click", (event) => {
    const trigger = event.target.closest && event.target.closest("#menu_player_tickets [data-player-id], #text_menu_ticket_add");
    if (trigger) player_menu_focus = trigger.dataset.playerId ?? "add";
}, true);
document.getElementById("modal_player_menu")?.addEventListener("shown.bs.modal", () => {
    const target = player_menu_focus;
    player_menu_focus = null;
    if (target == "add") {
        document.getElementById("menu_player_input")?.focus();
    } else if (target != null) {
        const row = document.getElementById("player_item_" + target);
        if (!row) return;
        row.classList.add("players_row--highlight");
        row.scrollIntoView({ block: "nearest" });
        document.getElementById("player_name_input_" + target)?.focus();
        setTimeout(() => row.classList.remove("players_row--highlight"), 2500);
    }
});

function getPlayerRowTemplate(player) {
    const team = player.team;
    const is_assigned = isTeamDisplayActive() && (team == "team_1" || team == "team_2");
    const remove_label = global.current_language_strings.player_remove;
    const team_select_aria = (global.current_language_strings.player_team_select || "").replace("{name}", player.player_name);
    const icon = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

    let team_control = "";
    if (is_assigned) {
        // Dans une colonne d'équipe : un bouton pour passer dans l'autre équipe
        const other = team == "team_1" ? "team_2" : "team_1";
        team_control = `<button type="button" class="players_icon_btn" onclick="assignPlayerToTeam(${player.id}, '${other}')" title="${escapeHTML(team_select_aria)}" aria-label="${escapeHTML(team_select_aria)}">${icon('<path d="M7 7h12l-4-4M17 17H5l4 4"/>')}</button>`;
    } else if (isTeamDisplayActive()) {
        team_control = `<select class="players_team_select" onchange="assignPlayerToTeam(${player.id}, this.value)" aria-label="${escapeHTML(team_select_aria)}">
                <option value="null" selected>${escapeHTML(global.current_language_strings.player_unassigned)}</option>
                <option value="team_1">${escapeHTML(game.team_1)}</option>
                <option value="team_2">${escapeHTML(game.team_2)}</option>
            </select>`;
    }

    return `
        <div id="player_item_${player.id}" class="players_row">
            <input id="player_name_input_${player.id}" type="text" class="players_name" maxlength="50" value="${escapeHTML(player.player_name)}" aria-label="${escapeHTML(player.player_name)}"
                   onchange="setPlayerName(${player.id}, this.value)"
                   onkeydown="if(event.key === 'Enter'){this.blur();}">
            ${team_control}
            <button type="button" class="players_icon_btn players_remove" onclick="removePlayer(${player.id})" title="${escapeHTML(remove_label)}" aria-label="${escapeHTML(remove_label)}">${icon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>
        </div>`;
}

// Les équipes ne servent qu'en Guerre : réglables à l'accueil (pour préparer la partie) et en Guerre,
// masquées pendant les autres jeux. game.team_mode reste enregistré tel quel.
let team_option_hidden = false;

function isTeamDisplayActive() {
    return game.team_mode && !team_option_hidden;
}

function updateTeamOptionDisplay(page) {
    const hidden = page != "menu" && game.gamemode != "bringue_war";
    if (hidden == team_option_hidden) return;
    team_option_hidden = hidden;
    document.getElementById("menu_player_team_option").toggleAttribute("hidden", hidden);
    refreshTeamDisplay();
}

function setTeamMode(enabled) {
    game.team_mode = enabled === true;
    refreshTeamDisplay();
    storeSettingsCookie();
}

// Affiche/masque les contrôles d'équipe sans re-rendre la liste (sûr à l'init, avant le chargement des joueurs)
function applyTeamModeVisibility() {
    const team_mode = isTeamDisplayActive();
    document.getElementById("menu_player_team_placeholder").toggleAttribute("hidden", !team_mode);
    document.getElementById("menu_player_auto_balance").toggleAttribute("hidden", !team_mode);
    document.getElementById("menu_player_team_1_name").value = game.team_1;
    document.getElementById("menu_player_team_2_name").value = game.team_2;
}

function refreshTeamDisplay() {
    applyTeamModeVisibility();
    refreshPlayerList();
}

function setTeamName(team_id, value) {
    const is_team_1 = team_id == "team_1";
    const default_name = is_team_1
        ? global.current_language_strings.team_default_name_0
        : global.current_language_strings.team_default_name_1;
    const clean_name = String(value || "").trim();
    game[is_team_1 ? "team_1" : "team_2"] = clean_name !== "" ? clean_name : default_name;
    refreshTeamDisplay();
    storeSettingsCookie();
}

const pending_undeletes = [];

function removePlayer(id) {
    const index = game.player_list.findIndex(player => player.id === id);
    if (index === -1) { return; }
    const [removed] = game.player_list.splice(index, 1);
    refreshPlayerList();
    storePlayerListCookie();
    const undo_id = "undo_player_" + removed.id + "_" + Date.now();
    for (let i = pending_undeletes.length - 1; i >= 0; i--) {
        if (pending_undeletes[i].player.id === removed.id) { pending_undeletes.splice(i, 1); }
    }
    pending_undeletes.push({ undo_id, player: removed });
    showUndoToast(removed, undo_id);
}

function showUndoToast(player, undo_id) {
    const text = (global.current_language_strings.player_deleted_undo || "").replace("{name}", player.player_name);
    const action = `<button type="button" class="pk-toast__action" data-undo="${undo_id}">${escapeHTML(global.current_language_strings.player_undo)}</button>`;
    const toast = createToast(text, "info", action);
    toast.querySelector("[data-undo]").addEventListener("click", () => restoreDeletedPlayer(undo_id));
    displayToast(toast, 6000);
}

function restoreDeletedPlayer(undo_id) {
    const item = pending_undeletes.find(entry => entry.undo_id === undo_id);
    if (!item) { return; }
    const restored = item.player;
    pending_undeletes.splice(pending_undeletes.indexOf(item), 1);
    if (game.player_list.some(player => player.id === restored.id)) {
        restored.id = game.player_list.length > 0 ? game.player_list[game.player_list.length - 1].id + 1 : 1;
    }
    game.player_list.push(restored);
    refreshPlayerList();
    storePlayerListCookie();
    const toast = document.querySelector(`[data-undo="${undo_id}"]`)?.closest(".pk-toast");
    if (toast) { bootstrap.Toast.getOrCreateInstance(toast).hide(); }
}

function setPlayerName(id, value) {
    const player = game.player_list.find(player => player.id === id);
    if (!player) { return; }
    const clean_name = String(value || "").trim();
    if (clean_name !== "") {
        player.player_name = clean_name;
    }
    refreshPlayerList();
}

function autoBalanceTeams() {
    if (game.player_list.length === 0) { return; }
    const target = Math.ceil(game.player_list.length / 2);
    // Répartition aléatoire équilibrée : on re-mélange TOUS les joueurs
    // (même déjà assignés), équipe 1 = ceil(n/2), équipe 2 = le reste.
    const shuffled = game.player_list
        .map((player, index) => ({ player, index, rand: rng() }))
        .sort((a, b) => a.rand - b.rand || a.index - b.index)
        .map(entry => entry.player);
    shuffled.forEach((player, i) => {
        player.team = i < target ? "team_1" : "team_2";
    });
    refreshPlayerList();
    storePlayerListCookie();
}

function assignPlayerToTeam(id, team) {
    const player = game.player_list.find(player => player.id === id);
    if (player) {
        player.team = team;
    }
    refreshPlayerList();
}
