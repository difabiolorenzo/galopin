function init() {
    // checkBrowserColorScheme();
    defaultVariables();
    setLanguageString();
    updateCurrentLanguageString("fr");
    game.team_1 = global.current_language_strings.team_default_name_0;
    game.team_2 = global.current_language_strings.team_default_name_1;
    retrieveCookie();
    loadPlayerListFromCookie(); // Charger les joueurs depuis les cookies
    applyMenuTileOrder(true);
    attachSettingsAutoSave(); // Attaché une seule fois
    attachExternalDBFileInputListener(); // Attaché une seule fois (ne pas déplacer dans updateHTMLSettingsByVar)

    refreshDBList();

    if (global.debug == true) { devOverrideSettings() }

    displaySafetyAndCookieModal();
    warnFileProtocol();
    registerServiceWorker();
    initBackNavigation();
    initCardSwipe();
    initGameName();
}

// Logo du menu : une lettre par <span> pour les animations de main.css (gn_*), une au hasard au chargement et à chaque clic
const GAMENAME_ANIMATIONS = ["gn_wave", "gn_tipsy", "gn_shuffle", "gn_cheers", "gn_fill", "gn_hiccup", "gn_domino", "gn_fizz", "gn_flip", "gn_jelly"];

function initGameName() {
    const el = document.getElementById("gamename_menu");
    if (!el.querySelector(".gn_l")) { setGameName(el.textContent.trim()); }
    el.addEventListener("click", playGameNameAnimation);
    playGameNameAnimation();
}

function setGameName(text) {
    const el = document.getElementById("gamename_menu");
    clearTimeout(el._gn_timeout); clearInterval(el._gn_interval);
    el.className = el.className.replace(/\bgn_\w+/g, "").trim();
    el.textContent = "";
    el.setAttribute("aria-label", text);
    const words = text.split(" ");
    const total = words.join("").length;
    let i = 0;
    words.forEach((word, w) => {
        if (w > 0) { el.append(" "); } // l'espace reste un point de coupure entre deux mots
        const word_span = document.createElement("span");
        word_span.className = "gn_w";
        word_span.setAttribute("aria-hidden", "true");
        [...word].forEach(ch => {
            const s = document.createElement("span");
            s.className = "gn_l";
            s.textContent = ch;
            s.dataset.ch = ch;
            const d = total > 1 ? (i - (total - 1) / 2) / ((total - 1) / 2) : 0;
            s.style.setProperty("--i", i);
            s.style.setProperty("--r", ((i % 2 ? 1 : -1) * (0.6 + ((i * 37) % 5) / 10)).toFixed(1));
            s.style.setProperty("--d", d.toFixed(2));
            s.style.setProperty("--y", (1 - Math.abs(d)).toFixed(2));
            word_span.append(s);
            i++;
        });
        el.append(word_span);
    });
}

function playGameNameAnimation() {
    const el = document.getElementById("gamename_menu");
    if (document.documentElement.classList.contains("reduce_motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
    const choices = GAMENAME_ANIMATIONS.filter(a => a !== el._gn_last); // jamais deux fois de suite la même
    const anim = choices[cosmeticRandomInt(choices.length)];
    el._gn_last = anim;
    setGameName(el.getAttribute("aria-label") || el.textContent.trim());
    void el.offsetWidth; // relance l'animation CSS
    el.classList.add(anim);
    if (anim === "gn_shuffle") { shuffleGameName(el); }
    el._gn_timeout = setTimeout(() => el.classList.remove(anim), 2500);
}

// Hasard purement décoratif : hors de rng() pour ne pas toucher au tirage seedé des parties
function cosmeticRandomInt(n) {
    return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}

// « Tirage » : chaque lettre défile au hasard, puis se fige l'une après l'autre (largeur figée pour que le mot ne bouge pas)
function shuffleGameName(el) {
    const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const letters = [...el.querySelectorAll(".gn_l")];
    letters.forEach(l => {
        l.style.width = l.getBoundingClientRect().width + "px";
        l.style.textAlign = "center";
        l.classList.add("gn_rolling");
    });
    const start = performance.now();
    el._gn_interval = setInterval(() => {
        const t = performance.now() - start;
        letters.forEach((l, i) => {
            if (!l.classList.contains("gn_rolling")) { return; }
            if (t > 300 + i * 80) {
                l.textContent = l.dataset.ch;
                l.style.width = "";
                l.classList.replace("gn_rolling", "gn_locked");
            } else {
                l.textContent = glyphs[cosmeticRandomInt(glyphs.length)];
            }
        });
        if (!el.querySelector(".gn_rolling")) { clearInterval(el._gn_interval); }
    }, 50);
}

function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) { return; }
    if (location.protocol !== "http:" && location.protocol !== "https:") { return; }
    navigator.serviceWorker.register("./sw.js").catch(() => { /* SW indisponible : hors-ligne non garanti */ });
}

function devOverrideSettings() {
    setGameName("dev" + game.galopin_version.toUpperCase());

    displayPage("menu")
    global.remind_warning_panel = false;
    DEBUG_carthage(true)
    if (game.player_list == "") { DEBUG_RandomPlayer(4) }
}

function warnFileProtocol() {
    if (location.protocol !== "file:") { return; }
    global.modal_file_protocol_warning.show();
}

function defaultVariables() {
    global = {
        current_language: "fr",
        debug: false,
        dark_mode: "system",
        cookie_expiration_delay: 30,
        audio : {
            chaine_amb_60: undefined,
            chaine_amb_end: undefined,
            quiz_timer: undefined,
            quiz_jingle_fin: undefined,
            quiz_passage_de_main: undefined,
            quiz_points: undefined,
            quiz_qualif: undefined,
            quiz_sound_110: undefined,
            quiz_buzzer: undefined,
            quiz_timeout: undefined,
            quiz_wrong_answer: undefined
        },
        audio_enabled: true,

        modal_player_menu: new bootstrap.Modal(document.getElementById('modal_player_menu')),
        modal_sentence_modifier: new bootstrap.Modal(document.getElementById('modal_sentence_modifier')),
        safety_and_cookie_modal: new bootstrap.Modal(document.getElementById('safety_and_cookie_modal')),
        modal_sentence_list: new bootstrap.Modal(document.getElementById('modal_sentence_list')),
        modal_quiz_history: new bootstrap.Modal(document.getElementById('modal_quiz_history')),
        modal_external_db: new bootstrap.Modal(document.getElementById('modal_external_db')),
        modal_file_protocol_warning: new bootstrap.Modal(document.getElementById('modal_file_protocol_warning'), { backdrop: "static", keyboard: false }),
        modal_confirm: new bootstrap.Modal(document.getElementById('modal_confirm'))
    }

    game = {
        galopin_version: "1.0.0",
        vanilla_db_index: VANILLA_DB_INDEX,

        player_list: [],
        max_player_number: -1,

        team_1: "",
        team_2: "",
        team_mode: false,
        menu_tile_order: "",            // tuiles de l'accueil, du dernier jeu lancé au plus ancien (vide : jamais joué)

        sip: {
            min: 1,
            max: 3
        },
        started: false,
        cycle_id: -1,
        gamemode: "bringue_default",
        gamemode_type: "text",
        display_color_indicator: true,
        quotes_indicator: "underline",   //none, italic, underline, highlight, white_on_black, black_on_white
        animation: !(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches), // « Réduire les animations » = !animation
        text_size: "1",      // « Taille du texte » : facteur de la phrase en jeu (0.88 / 1 / 1.12), voir fitSentence()
        card_solid: false,   // réglage « Couleur pleine » : carte en couleur de famille au lieu du papier

        pack_language: "current",         // "current" (langue d'affichage), code de langue ou "all"
        show_experimental_packs: false,   // packs en cours de réécriture (refonte_des_bases.md §6.1)

        sentence_history: [],   //sentence_history_item = { sentence,key,type,nature }
        max_sentence_amount: 50,

        galopin : {
            chug_enabled: true,
            chug_amount: 1,
            chug_minimum_cycle_start: 20, // chug start to appear after sentence_id X

            virus_enabled: true,
            virus_remaining: 1, // virus can occur X times, can overlap
            // durée d'une règle (virus) : décalage par défaut de sa suite, dans types.js (RULE_DURATION)
            virus_sentence_id_start_min: 10, // virus start to appear after sentence_id X

            social_posting_enabled: false,

            // Probabilités des familles de cartes (types.js), total 100
            family_probability: defaultFamilyProbability(),

            // can_alter_player_name_in_sentence: true,
            // can_alter_sip_in_sentence: true,
        },
        chaine: {
            stop_at_max_chain: true, 
            max_chain: 6,
            tie_behaviour: "weakest", //strongest_link, arbitrary, both, weakest
            difficulty_default_value: "progressive",
            difficulty_selected: "progressive",
            current_player_index: 0,
            chain: 0,
            bank: 0,
            time: 60,
            questions_asked: 0,
            timer: null,
            text_size: "normal", // normal, small, big
            drinking: true,      // false : quiz sans gorgées (getDrinkPenalty)
            fade_out_time: 2500 
        },
        quiz: {
            gamemode_types: [
                { id: "premier_a_9", key: "quiz_gamemode_type_premier_a_9" },
                { id: "theme_a_4", key: "quiz_gamemode_type_theme_a_4" },
                { id: "duel", key: "quiz_gamemode_type_duel" },
                { id: "mort_subite", key: "quiz_gamemode_type_mort_subite" }
            ],
            selected_gamemode_type: null,
            selected_packs: [],
            disabled_packs: "",      // bases Question désactivées dans les réglages (ids séparés par des virgules)
            excluded_players: [],    // joueurs décochés dans le menu Question (pour la session)
            answer_revealed: false,  // réponse révélée sur la carte du mode carte classique ?
            answer_display: "visible" // click = réponse cachée (révélée au clic), visible = réponse directement affichée
        },
        quiz_manche: null            // manche Question en cours (newQuizManche, quiz.js), null hors manche
    }
    updateHTMLSettingsByVar()
}

function resetVariables() {
    game.db = {};

    game.cycle_id = -1;
    game.galopin.virus_remaining = 1;
    game.galopin.chug_remaining = game.galopin.chug_amount;
    game.questions = undefined;

    game.sentence_history = [];
    game.pending_suites = [];

    game_cycle_count.innerHTML = "-";
}

function updateHTMLSettingsByVar() {
    game.galopin.chug_remaining = game.galopin.chug_amount;

    document.getElementById("input_chug_enabled").checked = game.galopin.chug_enabled;
    document.getElementById("input_virus_enabled").checked = game.galopin.virus_enabled;
    document.getElementById("input_social_posting_enabled").checked = game.galopin.social_posting_enabled;

    changeSipSettings('min', game.sip.min);
    changeSipSettings('max', game.sip.max);
    input_potential_chug = game.galopin.chug_amount;

    changeClearInformationSettings(game.display_color_indicator);

    document.getElementById("input_quotes_visualization").value = game.quotes_indicator;
    changeQuotesVisualization(game.quotes_indicator);

    changeReduceMotion(!game.animation);
    changeTextSize(game.text_size);

    changeDarkModeSettings(global.dark_mode);

    input_chaine_tie.value = game.chaine.tie_behaviour;

    if (game.chaine.stop_at_max_chain == false) {
        input_chaine_max_chain.value = "none";
    } else {
        input_chaine_max_chain.value = game.chaine.max_chain;
    }
    input_chaine_difficulty_default_value.value = game.chaine.difficulty_default_value;
    input_chaine_difficulty_selected.value = game.chaine.difficulty_selected;
    input_chaine_difficulty_menu.value = game.chaine.difficulty_selected;
    input_chaine_text_size.value = game.chaine.text_size;
    input_chaine_soundtrack.checked = global.audio_enabled;
    changeChaineDrinking(game.chaine.drinking);
    input_quiz_answer_display.value = game.quiz.answer_display;
    changeCardSolid(game.card_solid);

    galopin_version_safety.innerHTML = `Galopin ${game.galopin_version}`;
    galopin_version_menu.innerHTML = `Galopin ${game.galopin_version}`;

    document.getElementById("input_pack_language").value = game.pack_language;
    document.getElementById("input_show_experimental_packs").checked = game.show_experimental_packs === true;

    menu_player_switch_team_mode.checked = game.team_mode;
    applyTeamModeVisibility();

    displayPage('menu');
}

function attachExternalDBFileInputListener() {
    // Input ajout fichier bases de données — attaché une seule fois dans init()
    // (updateHTMLSettingsByVar() est appelée par defaultVariables() ET retrieveCookie()
    // ce qui dupliquait le listener → import fichier traité deux fois)
    const input = document.getElementById("external_db_file_input");
    input.addEventListener("change", async () => {
        if (input.files && input.files[0]) {
            await addDBData({ file: input.files[0] });
            input.value = "";
        }
    });
}

function displaySafetyAndCookieModal() {
    if (global.remind_warning_panel == true || global.remind_warning_panel == undefined) { global.safety_and_cookie_modal.show(); }
}

function checkBrowserColorScheme(force_bright) {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches == true || force_bright == false) {
        document.documentElement.setAttribute("data-bs-theme", "dark");
    } else {
        document.documentElement.setAttribute("data-bs-theme", "light");
    }
}

// Change le thème avec un fondu enchaîné (View Transitions) quand le navigateur le permet,
// sauf au chargement (thème inchangé) ou si les animations sont réduites
function applyTheme(theme) {
    const root = document.documentElement;
    if (root.getAttribute("data-bs-theme") == theme) return;
    const reduce = root.classList.contains("reduce_motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) {
        root.setAttribute("data-bs-theme", theme);
        return;
    }
    root.classList.add("theme_transition");
    const transition = document.startViewTransition(() => root.setAttribute("data-bs-theme", theme));
    transition.finished.finally(() => root.classList.remove("theme_transition"));
}

function changeDarkModeSettings(value) {
    // data-bs-theme est la source unique du thème (Bootstrap 5.3 + CSS custom)
    let theme = "light";
    if (value == "system") {
        if (window.matchMedia('(prefers-color-scheme: dark)').matches == true) {
            theme = "dark";
        }
        global.dark_mode = "system";
    } else if (value == "bright") {
        global.dark_mode = "bright";
    } else {
        global.dark_mode = "dark";
        theme = "dark";
    }
    applyTheme(theme);
    setSegValue("input_dark_mode_settings", global.dark_mode);
}

// Écran des packs (maquette 1, écran 3) : sur téléphone, toucher une tuile de jeu ouvre son panneau
// en plein écran au-dessus de l'accueil, avec un bouton Retour (et le Retour du navigateur).
// Sur grand écran, le panneau reste à côté des tuiles (main.css).
const MENU_PANEL_NARROW = "(max-width: 767.98px)";
function openMenuPanel() {
    const menu = document.getElementById("menu");
    if (!window.matchMedia(MENU_PANEL_NARROW).matches || menu.classList.contains("menu_panel_open")) return;
    menu.classList.add("menu_panel_open");
    pushBackNav(false);
    menu.dataset.panelDepth = back_nav.depth;
    document.getElementById("menu_panel").scrollTop = 0;
    document.getElementById("menu_panel_back").focus();
}
function closeMenuPanel(from_history) {
    const menu = document.getElementById("menu");
    if (!menu.classList.contains("menu_panel_open")) return;
    menu.classList.remove("menu_panel_open");
    const depth = Number(menu.dataset.panelDepth || 0);
    delete menu.dataset.panelDepth;
    if (!from_history && depth > 0) popBackNavTo(depth - 1);
    const active = document.querySelector("#navbar_menu .nav-link.active");
    if (active) active.focus();
}
document.addEventListener("click", (event) => {
    const tile = event.target.closest && event.target.closest("#navbar_menu .nav-link[data-bs-toggle='tab']");
    if (!tile) return;
    if (window.matchMedia(MENU_PANEL_NARROW).matches) { openMenuPanel(); return; }
    // Écrans moyens et grands : le panneau du jeu choisi peut être sous le pli ; on y amène la vue et le focus
    const pane = document.querySelector(tile.dataset.bsTarget);
    if (!pane) return;
    requestAnimationFrame(() => {
        pane.setAttribute("tabindex", "-1");
        pane.focus({ preventScroll: true });
        const reduce = document.documentElement.classList.contains("reduce_motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        pane.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
    });
});

// ---- Ordre des tuiles de l'accueil : la grande tuile revient au dernier jeu lancé ----
const MENU_TILES = ["bringue", "never", "chaine", "quiz"]; // ordre par défaut
const GAMEMODE_TILES = {
    bringue: "bringue",
    bringue_war: "bringue",
    je_n_ai_jamais: "never",
    chaine: "chaine",
    quiz: "quiz"
};

function getMenuTileOrder() {
    const saved = String(game.menu_tile_order || "").split(",").filter(tile => MENU_TILES.includes(tile));
    return [...new Set([...saved, ...MENU_TILES])];
}

// L'ordre du DOM (et non la propriété CSS order) pour que la touche Tab et les flèches suivent l'écran
function applyMenuTileOrder(select_first) {
    const list = document.querySelector("#navbar_menu .nav");
    const items = getMenuTileOrder().map(tile => document.getElementById(`nav_menu_link_${tile}`).closest(".nav-item"));
    items.forEach(item => list.append(item));
    const first = items.find(item => !item.hidden); // Question peut être masqué
    items.forEach(item => item.querySelector(".pk-tile").classList.toggle("pk-tile--hero", item === first));
    if (select_first && game.menu_tile_order !== "") bootstrap.showTab(first.querySelector(".nav-link"));
}

// Au lancement d'une partie (pas au simple clic sur la tuile)
function rememberPlayedGame() {
    const tile = GAMEMODE_TILES[game.gamemode];
    if (!tile) return;
    game.menu_tile_order = [tile, ...getMenuTileOrder().filter(other => other !== tile)].join(",");
    storeSettingsCookie();
    applyMenuTileOrder(true);
}

// Bouton soleil / lune de l'écran de jeu : passe du thème affiché à l'autre et l'enregistre
function toggleTheme() {
    const is_dark = document.documentElement.getAttribute("data-bs-theme") == "dark";
    changeDarkModeSettings(is_dark ? "bright" : "dark");
    if (typeof storeSettingsCookie === "function") storeSettingsCookie();
}

// Sélecteur segmenté (.pk-seg) : un bouton par valeur (data-value), aria-pressed sur le choisi
function setSegValue(group_id, value) {
    const group = document.getElementById(group_id);
    if (!group) return;
    group.querySelectorAll("button[data-value]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.value === String(value)));
    });
}

// Un clic sur un segment ne déclenche pas « change » : on le signale pour l'enregistrement automatique
function segChanged(button) {
    button.dispatchEvent(new Event("change", { bubbles: true }));
}

// « Taille du texte » (A / A+ / A++) : facteur de la taille de la phrase en jeu
function changeTextSize(value) {
    game.text_size = ["0.88", "1", "1.12"].includes(String(value)) ? String(value) : "1";
    setSegValue("input_text_size", game.text_size);
    if (typeof fitSentence === "function") fitSentence();
}

// « Réduire les animations » : coupe les transitions (classe reduce_motion sur <html>) et l'animation de texte
function changeReduceMotion(reduce) {
    game.animation = !reduce;
    document.getElementById("input_color_display_animation").checked = reduce == true;
    document.documentElement.classList.toggle("reduce_motion", reduce == true);
}

function changeSipSettings(setting, value) {
    // Prévention pour ne pas avoir de paramètres avec des minimum plus grand que maximum
    value = parseInt(value)
    const slider_min = document.getElementById("slider_sip_min");
    const slider_sip_min_value = document.getElementById("slider_sip_min_value");

    const slider_max = document.getElementById("slider_sip_max");
    const slider_sip_max_value = document.getElementById("slider_sip_max_value");

    function updateMinValue(min_value) {
        game.sip.min = min_value;

        slider_min.value = game.sip.min;
        slider_sip_min_value.textContent = min_value;
    }

    function updateMaxValue(max_value) {
        game.sip.max = max_value;

        slider_max.value = game.sip.max;
        slider_sip_max_value.textContent = max_value;
    }

    if (setting == "min") {
        updateMinValue(value)
        if (value > game.sip.max) {
            updateMaxValue(value)
        }
    } else if (setting == "max") {
        updateMaxValue(value)
        if (value < game.sip.min) {
            updateMinValue(value)
        }
    }
}

function changeDownDrinking(value) {
    game.galopin.chug_amount = parseInt(value);
    game.galopin.chug_remaining = parseInt(value);
}

function changeChaineTieBehaviour(value) {
    game.chaine.tie_behaviour = value;
    input_chaine_tie.value = value;
}

function changeChaineMaxChain(value) {
    if (value == "none") {
        game.chaine.stop_at_max_chain = false;
    } else {
        game.chaine.stop_at_max_chain = true;
        game.chaine.max_chain = parseInt(value);
    }
}

function changeChaineDifficultyDefaultValue(value) {
    game.chaine.difficulty_default_value = value;
    game.chaine.difficulty_selected = value;
    input_chaine_difficulty_default_value.value = value;
    input_chaine_difficulty_selected.value = value;
    input_chaine_difficulty_menu.value = value;
}

function changeChaineDifficultySelected(value) {
    game.chaine.difficulty_selected = value;
    input_chaine_difficulty_selected.value = value;
    input_chaine_difficulty_menu.value = value;
}

function changeChaineDrinking(value) {
    game.chaine.drinking = value;
    document.getElementById("input_chaine_drinking").checked = value;
    updateChaineDrinkingTexts();
}

function changeClearInformationSettings(value) {
    game.display_color_indicator = value;
    document.getElementById("input_color_display_settings").checked = value;

    settingsTextPreview()
}

// Réglage « Couleur pleine » : la carte en jeu prend la couleur de sa famille (classe .card_solid sur #galopin, main.css)
// Ouvre une modale depuis une autre (Réglages → packs externes, prévention) : la seconde s'ouvre
// une fois la première fermée, pour garder un seul fond et un historique (bouton Retour) cohérent.
function switchModal(from_id, to_id) {
    const from = document.getElementById(from_id);
    from.addEventListener("hidden.bs.modal", () => {
        bootstrap.Modal.getOrCreateInstance(document.getElementById(to_id)).show();
    }, { once: true });
    bootstrap.Modal.getOrCreateInstance(from).hide();
}

function changeCardSolid(value) {
    game.card_solid = value == true;
    setSegValue("input_card_solid", game.card_solid);
    document.getElementById("galopin").classList.toggle("card_solid", game.card_solid);
}

function changeQuotesVisualization(value) {
    game.quotes_indicator = value;

    settingsTextPreview()
}

function changeQuizAnswerDisplay(value) {
    game.quiz.answer_display = value;
    document.getElementById("input_quiz_answer_display").value = value;
    if (isQuizHighlightedSentence()) {
        resetQuizSentenceReveal();
    }
}

function DEBUG_RandomPlayer(amount) {
    const groland_names = ["Ricard","Bertrude","Zolande","Alpipignoux","Fifrelin","Anisette","Migreline","Giclette","Fanchon","Patimbert","Flinflin","Pantoufline","Childibert","Tringolin","Mimeline","Fricadène","Monique"];
    for (let i=0; i<amount; i++) {
        const random = Math.round(rng() * (groland_names.length-1))
        addPlayer(groland_names[random]);
        groland_names.splice(random, 1);
    }
}

// Sons des modes. Ceux d’origine (émissions télé) sont retirés du jeu (archive/audio, non versionné) :
// une entrée à null ne charge rien et playsound l’ignore. Mettre ici des sons libres de droits.
const SOUND_FILES = {
    chaine: { chaine_amb_60: null, chaine_amb_end: null },
    quiz: { quiz_timer: null, quiz_jingle_fin: null, quiz_passage_de_main: null, quiz_points: null, quiz_qualif: null,
        quiz_sound_110: null, quiz_buzzer: null, quiz_timeout: null, quiz_wrong_answer: null },
};

function preloadSound(specific) {
    if (global.audio_enabled != true || typeof Audio == "undefined") return;
    for (const [group, sounds] of Object.entries(SOUND_FILES)) {
        if (specific != "all" && specific != group) continue;
        for (const [key, src] of Object.entries(sounds)) {
            if (src == null) continue;
            global.audio[key] = new Audio(src);
            global.audio[key].loop = false;
        }
    }
}

// iOS : un son ne démarre qu'après un geste, et le pointerdown tactile des buzzers n'en est pas un.
// À appeler pendant un clic : une lecture muette débloque le son du buzzer pour la suite.
function unlockQuizBuzzer() {
    const audio = global.audio?.quiz_buzzer;
    if (audio == null) return;
    audio.muted = true;
    audio.play().then(() => audio.pause()).catch(() => {}).finally(() => {
        audio.muted = false;
        audio.currentTime = 0;
    });
}

function playsound(sound) {
    if (global.audio_enabled == true) {
        let audio = null;
        switch (sound) {
            case "chaine_amb_60":
                audio = global.audio.chaine_amb_60;
                break;
            case "chaine_amb_end":
                audio = global.audio.chaine_amb_end;
                break;
            case "quiz_timer":
                audio = global.audio.quiz_timer;
                break;
            case "quiz_jingle_fin":
                audio = global.audio.quiz_jingle_fin;
                break;
            case "quiz_passage_de_main":
                audio = global.audio.quiz_passage_de_main;
                break;
            case "quiz_points":
                audio = global.audio.quiz_points;
                break;
            case "quiz_qualif":
                audio = global.audio.quiz_qualif;
                break;
            case "quiz_sound_110":
                audio = global.audio.quiz_sound_110;
                break;
            case "quiz_buzzer":
                audio = global.audio.quiz_buzzer;
                break;
            case "quiz_timeout":
                audio = global.audio.quiz_timeout;
                break;
            case "quiz_wrong_answer":
                audio = global.audio.quiz_wrong_answer;
                break;
            default:
                break;
        }
        if (audio != null) {
            if (audio._fadeInterval) { clearInterval(audio._fadeInterval); delete audio._fadeInterval; }
            audio.volume = 1;
            audio.currentTime = 0;
            audio.play().catch(e => console.warn("Audio play failed:", e));
        }
    }
}

function fadeOutSound(audio) {
    if (audio == undefined || audio.paused) { return; }
    if (audio._fadeInterval) { clearInterval(audio._fadeInterval); }

    const steps = 20;
    const start_volume = audio.volume;
    let i = 0;
    audio._fadeInterval = setInterval(() => {
        i++;
        if (i >= steps) {
            clearInterval(audio._fadeInterval);
            delete audio._fadeInterval;
            audio.pause();
            audio.currentTime = 0;
            audio.volume = start_volume;
        } else {
            audio.volume = start_volume * (1 - (i / steps));
        }
    }, game.chaine.fade_out_time / steps);
}

// Tic-tac du chrono Question en boucle, sans blanc entre deux boucles : un <audio loop> sur un mp3 laisse
// entendre le rembourrage du fichier et le temps de relance. Avec Web Audio, la boucle est coupée
// exactement sur une seconde (4 tics de 250 ms) à partir du premier tic. Repli : <audio loop>.
const QUIZ_CLOCK = { context: null, buffer: null, loop_start: 0, source: null, loading: null, wanted: false };
const QUIZ_CLOCK_URL = SOUND_FILES.quiz.quiz_timer;
const QUIZ_CLOCK_PERIOD = 1.0; // secondes : 4 tics

function loadQuizClockBuffer() {
    if (QUIZ_CLOCK.loading) return QUIZ_CLOCK.loading;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass || typeof fetch == "undefined" || QUIZ_CLOCK_URL == null) return Promise.resolve(null);
    QUIZ_CLOCK.context = QUIZ_CLOCK.context || new AudioContextClass();
    QUIZ_CLOCK.loading = fetch(QUIZ_CLOCK_URL)
        .then(response => response.arrayBuffer())
        .then(data => new Promise((resolve, reject) => QUIZ_CLOCK.context.decodeAudioData(data, resolve, reject)))
        .then(buffer => {
            // Début de la boucle : premier échantillon audible (le décodage peut ajouter un blanc en tête)
            const samples = buffer.getChannelData(0);
            let peak = 0;
            for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
            let first = 0;
            while (first < samples.length && Math.abs(samples[first]) < peak * 0.05) first++;
            QUIZ_CLOCK.loop_start = Math.min(first / buffer.sampleRate, Math.max(0, buffer.duration - QUIZ_CLOCK_PERIOD));
            QUIZ_CLOCK.buffer = buffer;
            return buffer;
        })
        .catch(error => { console.warn("Chrono Question : Web Audio indisponible", error); return null; });
    return QUIZ_CLOCK.loading;
}

function playQuizClockLoop() {
    if (global.audio_enabled != true) return;
    stopsound("quiz_timer");
    QUIZ_CLOCK.wanted = true;
    loadQuizClockBuffer().then(buffer => {
        if (!QUIZ_CLOCK.wanted) return; // arrêté pendant le chargement
        if (buffer == null) {
            const audio = global.audio && global.audio.quiz_timer;
            if (audio) { audio.loop = true; audio.currentTime = 0; audio.play().catch(() => {}); }
            return;
        }
        const context = QUIZ_CLOCK.context;
        if (context.state == "suspended") context.resume();
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = QUIZ_CLOCK.loop_start;
        source.loopEnd = QUIZ_CLOCK.loop_start + Math.min(QUIZ_CLOCK_PERIOD, buffer.duration);
        source.connect(context.destination);
        source.start(0, QUIZ_CLOCK.loop_start);
        QUIZ_CLOCK.source = source;
    });
}

function stopsound(sound) {
    // Le tic-tac du chrono Question (en boucle) s'arrête net, même si le son a été coupé entre-temps
    if (sound == "quiz_timer") {
        QUIZ_CLOCK.wanted = false;
        if (QUIZ_CLOCK.source) { try { QUIZ_CLOCK.source.stop(); } catch (e) { /* déjà arrêté */ } QUIZ_CLOCK.source = null; }
        const audio = global.audio && global.audio.quiz_timer;
        if (audio) { audio.loop = false; audio.pause(); audio.currentTime = 0; }
        return;
    }
    if (global.audio_enabled == true) {
        switch (sound) {
            case "chaine_amb_60":
                fadeOutSound(global.audio.chaine_amb_60);
                break;
            case "chaine_amb_end":
                fadeOutSound(global.audio.chaine_amb_end);
                break;
            default:
                break;
        }
    }
}

function manageHergeBTChoice(cookie_choice, remind_me_later) {
    if (cookie_choice == true) {
        global.accept_cookie = true;
        global.remind_warning_panel = true;
        if (remind_me_later == false) {
            global.remind_warning_panel = false;
        }
        storeSettingsCookie()
    } else {
        global.accept_cookie = false;
        global.remind_warning_panel = false;
        storeSettingsCookie()
    }

    displayPage('menu')
}

function DEBUG_carthage(debug) {
    if (debug) {
        game.debug = true;
        showToast("Bienvenue à Carthage.", "success");
        setGameName("CODE LYOKOLITO");
        // document.getElementById("debug_tools_placeholder").hidden = false;
        document.getElementById("debug_button_add_player").hidden = false;
        document.getElementById("debug_button_quit_debug").hidden = false;

        // Modèle de base de données 
        document.getElementById("db_manager_experimental_section").hidden = false;

        // Question 
        document.getElementById("nav_menu_quiz").hidden = false;
        applyMenuTileOrder(false);
        document.getElementById("settings_quiz_section").hidden = false;

    } else {
        game.debug = false;
        showToast("Retour vers le passé.", "warn");

        setGameName("GALOPIN");
        // document.getElementById("debug_tools_placeholder").hidden = true;
        document.getElementById("debug_button_add_player").hidden = true;
        document.getElementById("debug_button_quit_debug").hidden = true;

        // Modèle de base de données
        document.getElementById("db_manager_experimental_section").hidden = true;

        // Question 
        document.getElementById("nav_menu_quiz").hidden = true;
        applyMenuTileOrder(false);
        document.getElementById("settings_quiz_section").hidden = true;
    }
}

// ===================== DBManager =====================
async function refreshLoadDBFromManager(pack_id, pack_source) {
    const db = DBManager.getById(pack_id, pack_source);
    if (!db) return;
    const local = DBManager.loadLocal(db);
    try {
        if (!local) await DBManager.download(db);
        else await DBManager.refresh(db);
        refreshDBList();
    } catch (err) { showToast(`Erreur (${db.id}) : ${err.message}`); }
}

// Notification .pk-toast (components.css) : type = "danger" (erreur, par défaut), "warn", "success" ou "info".
const TOAST_ICONS = {
    danger: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
    warn: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.5h.01"/>',
    success: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16.5 9.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>'
};

// action_html : bouton .pk-toast__action facultatif, placé avant la croix (ex. « Annuler »)
function createToast(text, type = "danger", action_html = "") {
    const toast = document.createElement("div");
    toast.className = `pk-toast pk-toast--${type}`;
    toast.setAttribute("role", type == "danger" || type == "warn" ? "alert" : "status");
    toast.innerHTML = `<svg class="pk-toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TOAST_ICONS[type] || TOAST_ICONS.info}</svg>
        <div class="pk-toast__text"></div>${action_html}
        <button type="button" class="pk-toast__close" data-bs-dismiss="toast" aria-label="${escapeHTML(global.current_language_strings.close)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    toast.querySelector(".pk-toast__text").textContent = text;
    return toast;
}

function displayToast(toast, delay) {
    const container = document.getElementById("toast_container");
    if (!container) { alert(toast.querySelector(".pk-toast__text").textContent); return; }
    container.appendChild(toast);
    toast.addEventListener("hidden.bs.toast", () => toast.remove());
    new bootstrap.Toast(toast, { delay }).show();
}

function showToast(message, type = "danger") {
    displayToast(createToast(message, type), 5000);
}

function showConfirmModal(message, onConfirm, ok_label) {
    const message_el = document.getElementById("modal_confirm_message");
    const ok_btn = document.getElementById("modal_confirm_ok");
    const cancel_btn = document.getElementById("modal_confirm_cancel");
    if (!message_el || !ok_btn || !cancel_btn || !global.modal_confirm) {
        if (onConfirm && window.confirm(message)) { onConfirm(); }
        return;
    }
    message_el.textContent = message;
    ok_btn.textContent = ok_label || global.current_language_strings.modal_confirm_ok;
    cancel_btn.textContent = global.current_language_strings.modal_confirm_cancel;
    ok_btn.onclick = () => {
        global.modal_confirm.hide();
        if (onConfirm) { onConfirm(); }
    };
    global.modal_confirm.show();
}

function convertLangCodeToLanguage(lang) {
    switch(lang) {
        case "fr": return global.lang_fr;
        case "de": return global.lang_de;
        case "en": return global.lang_en;
        case "es": return global.lang_es;
        case "it": return global.lang_it;
        case "pt": return global.lang_pt;
        default: return global.current_language_strings.other;
    }
}

// ---- Signalisation des BDD hors langue d'affichage ----

// Vrai si la BDD est dans une langue différente de la langue d'affichage
function isLanguageMismatch(db) {
    return db != null && db.language != null && db.language !== global.current_language;
}

// Badge de langue coloré + icône éventuelle, selon la concordance
function getLanguageBadgeHTML(db) {
    const lang = convertLangCodeToLanguage(db.language ?? "");
    const code = db.language ? String(db.language).toUpperCase() : lang;
    if (isLanguageMismatch(db)) {
        return `<span class="pk-tag pk-tag--warn" title="${escapeHTML(global.current_language_strings.database_language_mismatch_warning)}">
                    <i class="pk-icon pk-icon--exclamation-triangle"></i> ${escapeHTML(code)}</span>`;
    }
    return `<span class="pk-tag" title="${escapeHTML(lang)}">${escapeHTML(code)}</span>`;
}

// Code de langue devant le nom d'un pack, sauf pour un pack du jeu filtré sur « Ma langue »
function getPackLanguagePrefixHTML(db) {
    if (db.source == "vanilla" && game.pack_language === "current") return "";
    return `${getLanguageBadgeHTML(db)} `;
}

// Toast d'avertissement au lancement si une BDD sélectionnée est hors langue
function warnLanguageMismatchIfNeeded() {
    const mismatched = game.current_gamemode.packs.filter(p => isLanguageMismatch(p));
    if (mismatched.length > 0) {
        showToast(global.current_language_strings.database_language_mismatch_toast, "warn");
    }
}
