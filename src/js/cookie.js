function setCookie(name, value, days) {
    const date = new Date();
    date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
    const expires = "expires=" + date.toUTCString();
    // Encodé : un « ; » dans un nom de joueur ou d'équipe couperait le cookie
    const jsonValue = encodeURIComponent(JSON.stringify(value));
    document.cookie = name + "=" + jsonValue + ";" + expires + ";path=/";
}

function deleteCookie(cookie_name) {
    document.cookie = cookie_name + "=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
}

function deleteAllCookies() {
    deleteCookie("player_list")
    deleteCookie("settings")
}
function getCookie(name) {
    const cookies = document.cookie.split(';');
    for (let i = 0; i < cookies.length; i++) {
        const cookie = cookies[i].trim();
        if (cookie.startsWith(name + "=")) {
            let value = cookie.substring(name.length + 1);
            try { value = decodeURIComponent(value); } catch (error) { /* ancien cookie non encodé */ }
            try {
                return JSON.parse(value); // Tenter de parser comme JSON
            } catch (error) {
                // console.error(`Erreur lors du parsing du cookie ${name} :`, error);
                return value; // Retourner la valeur brute si ce n'est pas du JSON
            }
        }
    }
    return null;
}
function modifyCookie(cookie_name, edited_value, days) {
    deleteCookie(cookie_name);
    setCookie(cookie_name, edited_value, days);
}

function storePlayerListCookie() {
    setCookie("player_list", game.player_list, global.cookie_expiration_delay);
}

function loadPlayerListFromCookie() {
    const storedPlayers = getCookie("player_list");
    if (storedPlayers && Array.isArray(storedPlayers)) {
        game.player_list = storedPlayers;
        refreshPlayerList();
    } else if (storedPlayers) {
        clearCorruptedCookies();
    }
}

function storePlayerListLocalStorage() {
    localStorage.setItem("player_list", JSON.stringify(game.player_list));
}

function loadPlayerListFromLocalStorage() {
    const storedPlayers = localStorage.getItem("player_list");
    if (storedPlayers) {
        try {
            const parsedPlayers = JSON.parse(storedPlayers);
            if (Array.isArray(parsedPlayers)) {
                game.player_list = parsedPlayers;
                refreshPlayerList();
            } else {
                localStorage.removeItem("player_list");
            }
        } catch (error) {
            localStorage.removeItem("player_list");
        }
    }
}

// ---- Réglages persistés ----

const SETTINGS_VERSION = 2;

// Source de vérité unique des réglages : clé du cookie, chemin d'accès dans game/global, type, défaut et index legacy (format v0.36)
const SETTINGS_SCHEMA = [
    { key: "display_color_indicator",                path: ["game", "display_color_indicator"],                  type: "boolean", default: true,        legacy_index: 0  },
    { key: "animation",                              path: ["game", "animation"],                                type: "boolean", default: !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches), legacy_index: 1  },
    { key: "text_size",                              path: ["game", "text_size"],                                type: "string",  default: "1",         legacy_index: undefined },
    { key: "card_solid",                             path: ["game", "card_solid"],                               type: "boolean", default: false,       legacy_index: undefined },
    { key: "chug_enabled",                           path: ["game", "galopin", "chug_enabled"],                 type: "boolean", default: true,        legacy_index: 2  },
    { key: "virus_enabled",                          path: ["game", "galopin", "virus_enabled"],                type: "boolean", default: true,        legacy_index: 3  },
    { key: "social_posting_enabled",                 path: ["game", "galopin", "social_posting_enabled"],       type: "boolean", default: false,       legacy_index: 4  },
    { key: "sip_min",                                path: ["game", "sip", "min"],                               type: "int",     default: 1,          legacy_index: 5  },
    { key: "sip_max",                                path: ["game", "sip", "max"],                               type: "int",     default: 3,          legacy_index: 6  },
    { key: "chug_amount",                            path: ["game", "galopin", "chug_amount"],                  type: "int",     default: 1,          legacy_index: 7  },
    { key: "dark_mode",                              path: ["global", "dark_mode"],                              type: "string",  default: "system",   legacy_index: 8  },
    { key: "accept_cookie",                          path: ["global", "accept_cookie"],                          type: "boolean", default: false,       legacy_index: 9  },
    { key: "remind_warning_panel",                   path: ["global", "remind_warning_panel"],                   type: "boolean", default: false,       legacy_index: 10 },
    { key: "chaine_tie_behaviour",             path: ["game", "chaine", "tie_behaviour"],            type: "string",  default: "weakest",   legacy_index: 11 },
    { key: "audio_enabled",                          path: ["global", "audio_enabled"],                          type: "boolean", default: true,        legacy_index: 12 },
    { key: "chaine_stop_at_max_chain",         path: ["game", "chaine", "stop_at_max_chain"],        type: "boolean", default: true,        legacy_index: 13 },
    { key: "chaine_max_chain",                 path: ["game", "chaine", "max_chain"],                type: "int",     default: 6,          legacy_index: 14 },
    { key: "chaine_difficulty_default_value",  path: ["game", "chaine", "difficulty_default_value"], type: "string",  default: "progressive", legacy_index: 15 },
    { key: "chaine_text_size",                 path: ["game", "chaine", "text_size"],                type: "string",  default: "normal",    legacy_index: 16 },
    { key: "chaine_drinking",                  path: ["game", "chaine", "drinking"],                 type: "boolean", default: true,        legacy_index: undefined },
    { key: "quiz_answer_display",                    path: ["game", "quiz", "answer_display"],                 type: "string",  default: "visible",    legacy_index: 17 },
    { key: "quiz_disabled_packs",                    path: ["game", "quiz", "disabled_packs"],                 type: "string",  default: "",         legacy_index: undefined },
    { key: "team_1_name",                            path: ["game", "team_1"],                                type: "string",  default: "Team 1",   legacy_index: undefined },
    { key: "team_2_name",                            path: ["game", "team_2"],                                type: "string",  default: "Team 2",   legacy_index: undefined },
    { key: "pack_language",                          path: ["game", "pack_language"],                          type: "string",  default: "current", legacy_index: undefined },
    { key: "show_experimental_packs",                path: ["game", "show_experimental_packs"],                type: "boolean", default: false, legacy_index: undefined },
    { key: "team_mode",                              path: ["game", "team_mode"],                             type: "boolean", default: false,      legacy_index: undefined },
    { key: "menu_tile_order",                        path: ["game", "menu_tile_order"],                       type: "string",  default: "",         legacy_index: undefined },
];

function parseBoolean(value) {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value === "string") return value.toLowerCase() === "true" || value === "1";
    return false;
}

function getByPath(path) {
    let current = window;
    for (let i = 0; i < path.length; i++) {
        current = current[path[i]];
        if (current === undefined) return undefined;
    }
    return current;
}

function setByPath(path, value) {
    let current = window;
    for (let i = 0; i < path.length - 1; i++) {
        current = current[path[i]];
    }
    current[path[path.length - 1]] = value;
}

function coerceValue(value, type, fallback) {
    switch (type) {
        case "boolean":
            return parseBoolean(value);
        case "int": {
            const parsed = parseInt(value, 10);
            return isNaN(parsed) ? fallback : parsed;
        }
        case "string":
            return typeof value === "string" && value !== "" ? value : fallback;
    }
    return fallback;
}

function storeSettingsCookie() {
    const settings = {};
    for (const entry of SETTINGS_SCHEMA) {
        settings[entry.key] = getByPath(entry.path);
    }
    modifyCookie("settings", { version: SETTINGS_VERSION, settings }, global.cookie_expiration_delay);
}

// Enregistrement automatique des réglages : un écouteur délégué sur la modale.
// Les gestionnaires inline (onclick/onchange/oninput) des champs s'exécutent avant
// (phase cible), donc game.* / global.* sont déjà à jour quand on enregistre.
// Les curseurs (événement "input") passent par un anti-rebond de 300 ms.
// Plus de bouton « Enregistrer » : tout changement est enregistré tout de suite.
let autoSaveSettingsTimer = null;
function attachSettingsAutoSave() {
    const modal = document.getElementById("modal_settings");
    if (!modal) { return; }
    modal.addEventListener("change", () => {
        clearTimeout(autoSaveSettingsTimer);
        storeSettingsCookie();
    });
    modal.addEventListener("input", (event) => {
        if (event.target.type !== "range") { return; }
        clearTimeout(autoSaveSettingsTimer);
        autoSaveSettingsTimer = setTimeout(storeSettingsCookie, 300);
    });
    // Filet : enregistrer à la fermeture (anti-rebond en cours, champ non signalé)
    modal.addEventListener("close", () => {
        clearTimeout(autoSaveSettingsTimer);
        storeSettingsCookie();
    });
}

function retrieveCookie() {
    setSettingsValuesByCookies();
}

function clearCorruptedCookies() {
    deleteCookie("player_list");
}

// Convertit l'ancien format positionnel (tableau v0.36 ou chaîne virgule) vers un objet clé/valeur
function migrateLegacySettings(legacyValues) {
    const settings = {};
    for (const entry of SETTINGS_SCHEMA) {
        if (entry.legacy_index !== undefined && legacyValues[entry.legacy_index] !== undefined) {
            settings[entry.key] = legacyValues[entry.legacy_index];
        }
    }
    return settings;
}

function setSettingsValuesByCookies() {
    const stored = getCookie("settings");
    if (stored == null) return; // aucun cookie → défauts conservés

    let settingsObj;
    if (Array.isArray(stored)) {
        // Format legacy v0.36 : tableau indexé par position
        settingsObj = migrateLegacySettings(stored);
    } else if (typeof stored === "string") {
        // Format legacy pré-JSON : chaîne séparée par des virgules
        settingsObj = migrateLegacySettings(stored.split(","));
    } else if (stored && typeof stored === "object" && stored.settings && typeof stored.settings === "object" && !Array.isArray(stored.settings)) {
        settingsObj = stored.settings;
    }

    if (!settingsObj) {
        // Modèle inconnu ou incompatible → alerte puis réinitialisation (migration vers 0.37)
        showToast(global.current_language_strings.cookie_settings_incompatible);
        deleteCookie("settings");
        return;
    }

    for (const entry of SETTINGS_SCHEMA) {
        const value = settingsObj[entry.key];
        if (value === undefined) continue; // valeur absente → défaut conservé
        setByPath(entry.path, coerceValue(value, entry.type, entry.default));
    }

    // Ancien interrupteur « uniquement ma langue » : décoché → toutes les langues
    const legacyFilter = settingsObj.only_display_current_language_databases;
    if (settingsObj.pack_language === undefined && legacyFilter !== undefined && !parseBoolean(legacyFilter)) {
        game.pack_language = "all";
    }

    game.chaine.difficulty_selected = game.chaine.difficulty_default_value;
    updateHTMLSettingsByVar();
}

function displayCookieList() {
    let html_content = "";
    for (const entry of SETTINGS_SCHEMA) {
        const value = getByPath(entry.path);
        html_content += "<p><code>" + entry.key + " : <span class=\"cookie_var\">" + value + "</span></code></p>";
    }
    herge_bt_display_cookies_placeholder.innerHTML = html_content;
}
