// Gestionnaire de bases de données : cache localStorage unifié (db:<id>),
// catalogue, explorateur, menus de sélection de packs (DBManager).
// Dépend de main.js (showToast) et de cookie.js.

const DBManager = {
    // Catalogue unifié (source de vérité) : entrées vanilla + externes, chacune taguée `source`
    catalog: [],

    // ---- Initialisation ----
    async init() {
        // Construire le catalogue : vanilla (constante module) + externes (index localStorage)
        const vanilla = game.vanilla_db_index || [];
        const external = JSON.parse(localStorage.getItem("db:index:external") || "[]");

        this.catalog = [
            ...vanilla.map(db => ({ ...db, source: "vanilla" })),
            ...external.map(db => ({ ...db, source: "external" }))
        ].map(db => this.checkAvailability(db));

        return this.catalog;
    },

    // ---- Récupérer une entrée du catalogue par id (option : source) ----
    getById(id, source = null) {
        return this.catalog.find(db => db.id === id && (source === null || db.source === source)) || null;
    },

    // ---- Persister l'index externe dans localStorage ----
    persistExternalIndex() {
        localStorage.setItem("db:index:external", JSON.stringify(this.catalog.filter(d => d.source === "external")));
    },

    // ---- Toutes les DB ----
    // Packs expérimentaux (réécriture des bases en cours) : visibles seulement si le réglage
    // show_experimental_packs est activé (voir docs/dev/reflexion/refonte_des_bases.md §6.1).
    getAll() {
        let list = this.catalog;
        if (game.show_experimental_packs !== true) {
            list = list.filter(db => db.experimental !== true);
        }
        if (game.pack_language !== "all") {
            const language = game.pack_language === "current" ? global.current_language : game.pack_language;
            list = list.filter(db => db.language === language);
        }
        return list;
    },

    // ---- Vérifier la disponibilité d'une base (statique, sans requête réseau) ----
    checkAvailability(db) {
        return { ...db, available: !!db.url || this.loadLocal(db) != null };
    },

    // ---- Clé localStorage d'une base (pattern unique db:<id> depuis v0.37) ----
    storageKey(db) {
        return `db:${db.id}`;
    },

    // ---- Fetch JSON avec timeout ----
    async fetchJson(url, timeoutMs = 10000) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, { signal: controller.signal });
            if (!res.ok) throw new Error(`Requête échouée (${res.status})`);
            return await res.json();
        } finally {
            clearTimeout(timeoutId);
        }
    },

    // ---- Échapper le texte des entrées d'un pack externe (un pack du jeu reste tel quel) ----
    sanitizeEntries(data, db) {
        if (db.source !== "external" || !Array.isArray(data.db)) return;
        for (const entry of data.db) {
            if (!entry) continue;
            // Question et La Chaîne injectent question/reponse en innerHTML (audit 5d)
            ["text", "question", "reponse"].forEach(field => {
                if (typeof entry[field] === "string") {
                    entry[field] = sanitizeExternalText(entry[field]);
                }
            });
            // Suites des packs schema 2 : un texte ou une liste de textes
            if (Array.isArray(entry.suites)) {
                for (const suite of entry.suites) {
                    if (!suite) continue;
                    if (typeof suite.text === "string") suite.text = sanitizeExternalText(suite.text);
                    else if (Array.isArray(suite.text)) suite.text = suite.text.map(t => typeof t === "string" ? sanitizeExternalText(t) : t);
                }
            }
        }
    },

    // ---- Mettre à jour le catalogue après un téléchargement ----
    updateIndexAfterDownload(db, data) {
        const indexData = {
            id: data.id,
            version: data.version,
            url: db.url,
            gamemode: data.gamemode,
            language: data.language,
            pack_name: data.pack_name,
            pack_description: data.pack_description,
            experimental: data.experimental === true,
            available: true,
            source: db.source
        };

        const idx = this.catalog.findIndex(e => e.id === db.id && e.source === db.source);
        if (idx !== -1) this.catalog[idx] = indexData;
        else this.catalog.push(indexData);

        // Seuls les packs externes sont persistés dans l'index localStorage
        if (db.source === "external") this.persistExternalIndex();
    },

    // ---- Charger depuis localStorage (avec migration one-shot des clés legacy vanilla:<id> / external:<id>) ----
    loadLocal(db) {
        const stored = localStorage.getItem(this.storageKey(db));
        if (stored != null) {
            try { return JSON.parse(stored); } catch { return null; }
        }

        const legacyKey = db.source ? `${db.source}:${db.id}` : null;
        if (legacyKey && legacyKey !== this.storageKey(db)) {
            const legacy = localStorage.getItem(legacyKey);
            if (legacy != null) {
                localStorage.setItem(this.storageKey(db), legacy);
                localStorage.removeItem(legacyKey);
                try { return JSON.parse(legacy); } catch { return null; }
            }
        }

        return null;
    },

    // ---- Télécharger une base ----
    async download(db) {
        const data = await this.fetchJson(db.url);

        this.sanitizeEntries(data, db);

        // Sauvegarder la base complète
        localStorage.setItem(this.storageKey(db), JSON.stringify(data));

        // Mettre à jour l'index
        this.updateIndexAfterDownload(db, data);

        return { data, version: data.version };
    },

    // ---- Rafraîchir une base ----
    async refresh(db) {
        const localData = this.loadLocal(db);
        if (!localData) {
            const result = await this.download(db);
            return { updated: true, from: "—", to: result.version };
        }

        let remoteData;
        try {
            remoteData = await this.fetchJson(db.url);
        } catch (err) {
            console.warn(`Mise à jour impossible pour ${db.id} : ${err.message}`);
            return { updated: false, version: localData.version };
        }

        if (remoteData.version !== localData.version) {
            this.sanitizeEntries(remoteData, db);
            try {
                localStorage.setItem(this.storageKey(db), JSON.stringify(remoteData));
            } catch (err) {
                // Stockage plein : on garde la version en cache, toujours jouable
                console.warn(`Mise à jour non enregistrée pour ${db.id} : ${err.message}`);
                return { updated: false, version: localData.version };
            }

            // ➕ Mettre à jour la version dans le catalogue + l'index externe
            if (db.source === "external") {
                const idx = this.catalog.findIndex(e => e.id === db.id && e.source === "external");
                if (idx !== -1) {
                    this.catalog[idx].version = remoteData.version;
                    this.persistExternalIndex();
                }
            }

            return { updated: true, from: localData.version, to: remoteData.version };
        }

        return { updated: false, version: localData.version };
    },


    // ---- Supprimer du localStorage ----
    unload(db) {
        localStorage.removeItem(this.storageKey(db));
    },

    // ---- Supprimer complètement une base externe ----
    forget(db) {
        this.unload(db);
        if (db.source === "external") {
            this.catalog = this.catalog.filter(e => !(e.id === db.id && e.source === "external"));
            this.persistExternalIndex();
        }
    }
};

function showExperimentalPacks() {
    const input = document.getElementById("input_show_experimental_packs")
    game.show_experimental_packs = input.checked
    storeSettingsCookie()
    refreshDBList()
}

// Badge « Expérimental » d'un pack (vide sinon).
function getExperimentalBadgeHTML(db) {
    if (db.experimental !== true) return "";
    return `<span class="pk-tag pk-tag--warn">${escapeHTML(global.current_language_strings.experimental_badge)}</span>`;
}

function changePackLanguage(value) {
    game.pack_language = value
    storeSettingsCookie()
    refreshDBList()
}

async function refreshDBList() {

    const modal_db_list = document.getElementById("modal_db_list");
    await DBManager.init();
    const allDBs = DBManager.getAll();

    modal_db_list.innerHTML = allDBs.map(getDBListItemTemplate).join("");
    filterDBList();

    // Met à jour les boutons des menus principaux
    updateGamemodeMenuButton(allDBs);

    // Met à jour la liste des bases de données déjà chargé dans l'explorateur
    databaseExplorerRefresh(allDBs);

    // Bases utilisées par le mode Question (réglages)
    updateQuizSettingsPackList(allDBs);
}

// Comparaison sans casse ni accents
function normalizeDBSearch(text) {
    return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Masque les packs dont le nom et la description ne contiennent pas la recherche
function filterDBList() {
    const query = normalizeDBSearch(document.getElementById("db_search_input").value.trim());
    const items = [...document.querySelectorAll("#modal_db_list .db-list-item")];
    items.forEach(item => {
        const text = [...item.querySelectorAll(".db-title, .db-description")].map(el => el.textContent).join(" ");
        item.toggleAttribute("hidden", !normalizeDBSearch(text).includes(query));
    });
    const visibleCount = items.filter(item => !item.hidden).length;
    document.getElementById("db_search_status").textContent = query ? global.current_language_strings.db_manager_search_results.replace("%d", visibleCount) : "";
}

function getSourceLabel(source) {
    return global.current_language_strings["db_manager_source_" + source] ?? source;
}

function getDBListItemTemplate(db) {
    const source = escapeHTML(db.source);
    const pack_id = escapeHTML(db.id);
    const packName = escapeHTML(db.pack_name || db.id);
    const ariaLabel = label => `aria-label="${escapeHTML(label)} : ${packName}"`;
    const local = DBManager.loadLocal(db);
    const versionLabel = local?.version ? `v${escapeHTML(local.version)}` : global.current_language_strings.db_manager_version_unknown;
    const cacheBadge = local ? `<span class="pk-tag">${global.current_language_strings.db_manager_cached}</span>` : ``;
    const stateBadge = db.available ? `` : `<span class="pk-tag pk-tag--danger">${global.current_language_strings.db_manager_unavailable}</span>`;
    const packDescription = db.pack_description ? `<span class="settings_sub db-description" title="${escapeHTML(db.pack_description)}">${escapeHTML(db.pack_description)}</span>` : "";
    const actionBtnClass = local ? "pk-btn--secondary" : "pk-btn--primary";
    const actionBtnIcon = local ? "pk-icon--arrow-clockwise" : "pk-icon--cloud-arrow-down";
    const actionBtnLabel = local
        ? global.current_language_strings.db_manager_refresh
        : global.current_language_strings.db_manager_load;
    const unloadBtn = local
        ? `<button class="pk-btn pk-btn--secondary pk-btn--sm" ${ariaLabel(global.current_language_strings.db_manager_unload)} onclick="unloadDBFromManager('${pack_id}', '${source}')"><i class="pk-icon pk-icon--folder-x"></i> ${global.current_language_strings.db_manager_unload}</button>`
        : "";
    const forgetBtn = db.source === "external"
        ? `<button class="pk-btn pk-btn--danger pk-btn--sm" ${ariaLabel(global.current_language_strings.db_manager_delete)} onclick="forgetDBFromManager('${pack_id}', '${source}')"><i class="pk-icon pk-icon--x-circle"></i> ${global.current_language_strings.db_manager_delete}</button>`
        : "";

    return `
        <li id="db-li-${source}-${pack_id}" class="settings_row settings_row--stack db-list-item">
            <div class="db-header">
                <span class="settings_label db-title">${packName}</span>
                ${packDescription}
                <div class="pk-tags">
                    <span class="pk-tag ${db.source === "vanilla" ? "" : "pk-tag--info"}">${getSourceLabel(db.source)}</span>
                    <span class="pk-tag">${versionLabel}</span>
                    ${cacheBadge}
                    ${getExperimentalBadgeHTML(db)}
                    ${getLanguageBadgeHTML(db)}
                    ${stateBadge}
                </div>
            </div>
            <div class="db-actions">
                <button class="pk-btn pk-btn--secondary pk-btn--sm" ${ariaLabel(global.current_language_strings.db_manager_download_file)} ${db.available ? "" : "disabled"} onclick="downloadDBFromManager('${pack_id}', '${source}')">
                    <i class="pk-icon pk-icon--download"></i> ${global.current_language_strings.db_manager_download_file}
                </button>
                <button class="pk-btn ${actionBtnClass} pk-btn--sm" ${ariaLabel(actionBtnLabel)} ${db.available ? "" : "disabled"} onclick="refreshLoadDBFromManager('${pack_id}', '${source}')">
                    <i class="pk-icon ${actionBtnIcon}"></i> ${actionBtnLabel}
                </button>
                ${unloadBtn}
                ${forgetBtn}
            </div>
        </li>`;
}

function unloadDBFromManager(pack_id, pack_source) {
    const db = DBManager.getById(pack_id, pack_source);
    if (!db) return;
    DBManager.unload(db);
    refreshDBList();
}

function forgetDBFromManager(pack_id, pack_source) {
    const db = DBManager.getById(pack_id, pack_source);
    if (!db) return;
    showConfirmModal(
        `${global.current_language_strings.delete_definitive} ${db.id} ?`,
        () => { DBManager.forget(db); refreshDBList(); },
        global.current_language_strings.db_manager_delete
    );
}

function databaseExplorerRefresh(allDBs) {
    // Affiche dans le select les bases de données chargées en mémoire (localStorage) pour l'explorateur de base de données.
    const select = document.getElementById("db_explorer_list_select");

    // Filtrer les bases de données pour n'afficher que celles qui sont chargées en mémoire
    const loadedDBs = allDBs.filter(db => DBManager.loadLocal(db));

    const defaultOption = createOption({ id: "", pack_name: global.current_language_strings.db_manager_select_db, gamemode: "" }, true);

    const gamemodeLabels = {
        bringue: global.current_language_strings.bringue,
        je_n_ai_jamais: global.current_language_strings.je_n_ai_jamais,
        chaine: global.current_language_strings.nav_menu_link_chaine,
        quiz: global.current_language_strings.nav_menu_link_quiz
    };

    const groups = new Map();
    for (const db of loadedDBs) {
        // Un pack à plusieurs modes est rangé sous le premier
        const gamemode = packModes(db)[0] || "others";
        if (!groups.has(gamemode)) groups.set(gamemode, []);
        groups.get(gamemode).push({
            id: db.id,
            pack_name: db.pack_name,
            gamemode: gamemode
        });
    }

    const optgroups = [...groups.entries()].map(([gamemode, dbs]) => `
        <optgroup label="${escapeHTML(gamemodeLabels[gamemode] || gamemode)}">
            ${dbs.map(db => createOption(db)).join("")}
        </optgroup>`).join("");

    select.innerHTML = defaultOption + optgroups;

    function createOption(db, is_default = false) {
        const label = escapeHTML(db.pack_name);
        const value = is_default ? "" : `${escapeHTML(db.id)}:${escapeHTML(db.gamemode)}`;
        return `<option value="${value}">${label}</option>`;
    }
}

function refreshExplorerList(db) {
    // Affichage des phrase de la base de données sélectionnée dans l'explorateur de base de données (pack_source:pack_id)
    const db_explorer_list_list = document.getElementById("db_explorer_list_list");

    if (!db) {
        db_explorer_list_list.innerHTML = "";
        return;
    }

    const [db_id, gamemode] = db.split(":");

    const db_data = getDBFromLocalStorage(db_id);
    if (!db_data) {
        db_explorer_list_list.innerHTML = `<p class="settings_sub">${global.current_language_strings.db_manager_load_failed}</p>`;
        return;
    }

    const columns = getExplorerColumns(gamemode, db_data);
    const pack_name = document.getElementById("db_explorer_list_select")?.selectedOptions[0]?.textContent || db_id;

    const table = `
        <table class="pk-table">
            <caption class="pk-sr">${escapeHTML(pack_name)}</caption>
            <thead><tr>${columns.map(column => `<th scope="col">${escapeHTML(column.label)}</th>`).join("")}</tr></thead>
            <tbody>${db_data.map(entry => `<tr>${columns.map(column => `<td>${escapeHTML(entry[column.key])}</td>`).join("")}</tr>`).join("")}</tbody>
        </table>`;

    db_explorer_list_list.innerHTML = table;
}

function getExplorerColumns(gamemode, db_data) {
    const L = global.current_language_strings;
    const columnsByGamemode = {
        bringue: [["type", L.db_manager_col_type], ["text", L.db_manager_col_text]],
        war: [["type", L.db_manager_col_type], ["text", L.db_manager_col_text]],
        je_n_ai_jamais: [["text", L.db_manager_col_text]],
        chaine: [["question", L.db_manager_col_question], ["reponse", L.db_manager_col_answer], ["difficulty", L.db_manager_col_difficulty]],
        quiz: [["series", L.db_manager_col_series], ["type", L.db_manager_col_type], ["theme", L.db_manager_col_theme], ["question", L.db_manager_col_question], ["reponse", L.db_manager_col_answer]]
    };

    const columns = columnsByGamemode[gamemode];
    if (columns) return columns.map(([key, label]) => ({ key, label }));

    const sample = db_data[0] || {};
    return Object.keys(sample).map(key => ({ key, label: key }));
}

function getDBFromLocalStorage(db_id) {
    const allDBs = DBManager.getAll();
    for (const db of allDBs) {
        if (db.id == db_id) {
            return DBManager.loadLocal(db).db;
        }
    }
    return null;
}

function updateGamemodeMenuButton(allDBs) {
    // allDBs provient de refreshDBList()
    // NB : le mode Question n'affiche plus ses BDD ici (boutons de types à la place).
    // Les BDD Question sont désormais listées et activables dans la page "quiz".

    const je_n_ai_jamais_list = document.getElementById("gamemode_je_n_ai_jamais_db_list");
    const bringue_list = document.getElementById("gamemode_bringue_db_list");

    const je_n_ai_jamais_packs = allDBs.filter(db => db.gamemode === "je_n_ai_jamais");
    je_n_ai_jamais_list.innerHTML = je_n_ai_jamais_packs
        .map(getGamemodePackCardTemplate)
        .join("");
    setNeverTileVisible(je_n_ai_jamais_packs.length > 0);
    const bringue_packs = allDBs.filter(db => db.gamemode === "bringue" || db.gamemode === "war");
    bringue_list.innerHTML = bringue_packs.length > 0
        ? bringue_packs.map(getGamemodePackCardTemplate).join("")
        : getEmptyPacksHTML();
    updateBringueTileBadge(bringue_packs.length);
    updatePackPlayButton(je_n_ai_jamais_list);
    updatePackPlayButton(bringue_list);
}

// Je n'ai jamais n'a pas encore de pack du jeu : tuile masquée tant qu'aucun pack (externe compris) n'existe
function setNeverTileVisible(visible) {
    const item = document.getElementById("nav_menu_never");
    if (item.hidden !== visible) return;
    const was_active = item.querySelector(".nav-link").classList.contains("active");
    item.toggleAttribute("hidden", !visible);
    applyMenuTileOrder(false);
    if (was_active) bootstrap.showTab(document.querySelector("#navbar_menu .nav-item:not([hidden]) .nav-link"));
}

// État vide d'une liste de packs : aucun pack dans la langue choisie (réglage « Langue des packs »)
function getEmptyPacksHTML() {
    const strings = global.current_language_strings || {};
    const action = game.pack_language !== "all"
        ? `<button type="button" class="pk-btn pk-btn--secondary pk-btn--sm" onclick="showAllPackLanguages()">${escapeHTML(strings.packs_empty_all_languages || "")}</button>`
        : "";
    return `<div class="pk-empty"><p>${escapeHTML(strings.packs_empty || "")}</p>${action}</div>`;
}

function showAllPackLanguages() {
    document.getElementById("input_pack_language").value = "all";
    changePackLanguage("all");
}

// Badge « N packs » de la tuile Bringue (masqué s'il n'y a aucun pack)
function updateBringueTileBadge(n) {
    const badge = document.getElementById("nav_menu_link_bringue_badge");
    const strings = global.current_language_strings || {};
    badge.toggleAttribute("hidden", n == 0);
    badge.textContent = n == 1 ? (strings.tile_pack || "") : (strings.tile_packs || "").replace("%n", n);
}

function getGamemodePackCardTemplate(db) {
    const pack_id = escapeHTML(db.id);
    const pack_source = escapeHTML(db.source);
    const gamemode_type = escapeHTML(db.gamemode);
    const pack_name = escapeHTML(db.pack_name);
    const pack_description = db.pack_description ? `<span class="menu_pack_desc">${escapeHTML(db.pack_description)}</span>` : ``;

    let additionalData = "";
    if (db.source != "vanilla" || game.pack_language !== "current") {
        additionalData = `<span class="pk-tags">
                <span class="pk-tag">${getSourceLabel(db.source)}</span>
                <span class="pk-tag">${gamemode_type}</span>
            </span>`;
    }

    // Ligne de pack à interrupteur (charte v3, .pk-pack) : on active un ou plusieurs packs, puis « Jouer · N packs »
    return `
        <button type="button" class="pk-pack menu_pack" aria-pressed="false" data-pack-id="${pack_id}" data-pack-source="${pack_source}" data-gamemode="${gamemode_type}" onclick="togglePackSelection(this)">
            <span class="menu_pack_text">
                <span class="pk-pack__name">${getPackLanguagePrefixHTML(db)}${pack_name}</span>
                ${db.experimental === true ? getExperimentalBadgeHTML(db) : ``}
                ${db.gamemode === "war" ? `<span class="pk-tag pk-tag--info">${escapeHTML(global.current_language_strings.team_pack_badge)}</span>` : ``}
                ${pack_description}
                ${additionalData}
            </span>
            ${getIntensityDotsHTML(db.intensity)}
            <span class="pk-pack__switch" aria-hidden="true"></span>
        </button>`;
}

// Intensité du pack en trois points (charte v3) : 1 doux, 2 corsé, 3 épicé ; rien si le pack ne la donne pas
function getIntensityDotsHTML(intensity) {
    const level = Number(intensity);
    if (![1, 2, 3].includes(level)) return "";
    const label = escapeHTML((global.current_language_strings || {})["intensity_" + level] || "");
    return `<span class="pk-dots" role="img" aria-label="${label}">${[1, 2, 3].map(i => `<i class="${i <= level ? "on" : ""}"></i>`).join("")}</span>`;
}

// Coche / décoche un pack. Un seul mode par partie : cocher un pack Guerre décoche les packs Bringue, et inversement.
function togglePackSelection(button) {
    const list = button.closest("[id$='_db_list']");
    const pressed = button.getAttribute("aria-pressed") !== "true";
    if (pressed && list) {
        list.querySelectorAll(".menu_pack[aria-pressed='true']").forEach((other) => {
            if (other.dataset.gamemode !== button.dataset.gamemode) other.setAttribute("aria-pressed", "false");
        });
    }
    button.setAttribute("aria-pressed", String(pressed));
    updatePackPlayButton(list);
}

// Bouton « Jouer · N packs » sous une liste de packs (désactivé : « Choisis un pack »)
function updatePackPlayButton(list) {
    if (!list || !list.id) return;
    const play = document.getElementById(list.id.replace("_db_list", "_play"));
    if (!play) return;
    const n = list.querySelectorAll(".menu_pack[aria-pressed='true']").length;
    const strings = global.current_language_strings || {};
    // Pack d'équipe (Guerre) coché : il faut au moins 2 joueurs
    const needs_players = list.querySelector(".menu_pack[aria-pressed='true'][data-gamemode='war']") != null && game.player_list.length < 2;
    play.disabled = n == 0 || needs_players;
    play.textContent = n == 0 ? (strings.choose_pack || "")
        : needs_players ? (strings.need_two_players || "")
        : n == 1 ? (strings.play_pack || "")
        : (strings.play_packs || "").replace("%n", n);
}

function startSelectedPacks(list_id) {
    const list = document.getElementById(list_id);
    const selected = [...list.querySelectorAll(".menu_pack[aria-pressed='true']")];
    if (selected.length == 0) return;
    selectGame({
        gamemode_type: selected[0].dataset.gamemode,
        packs: selected.map((b) => ({ pack_id: b.dataset.packId, pack_source: b.dataset.packSource }))
    });
}
