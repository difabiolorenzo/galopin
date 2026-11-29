// Navigation de jeu : inits des modes, chargement des bases, page de jeu,
// indicateur de cycle, options et boutons de navigation.
// Dépend de dbmanager.js (DBManager), quiz.js (manches : stopQuizManche, isQuizMancheInProgress),
// chaine.js (initChaine) et du moteur galopin.js.

// ---------- Bouton Retour du téléphone (historique du navigateur) ----------
// Une entrée d'historique par écran de jeu ouvert et par modale ouverte : Retour ferme la modale,
// sinon ramène au menu (avec confirmation si une partie est en cours) au lieu de quitter le site.
const back_nav = { depth: 0, ignore: 0, page: "menu" };

function pushBackNav(is_modal) {
    back_nav.depth++;
    history.pushState({ galopin: true, depth: back_nav.depth, modal: is_modal }, "");
}

function popBackNavTo(depth) {
    if (back_nav.depth <= depth) return;
    back_nav.ignore++;
    history.go(depth - back_nav.depth);
    back_nav.depth = depth;
}

function isGameInProgress() {
    if (back_nav.page == "galopin") return game.started == true;
    if (back_nav.page == "chaine") return !document.getElementById("chaine_content").hidden;
    if (back_nav.page == "quiz") return isQuizMancheInProgress();
    return false;
}

function leaveCurrentPage() {
    if (back_nav.page == "galopin" || back_nav.page == "quiz") { exitGame(); return; }
    if (back_nav.page == "chaine") { quitChaine(); return; }
    displayPage("menu");
}

function onBackNavPopState(event) {
    if (back_nav.ignore > 0) { back_nav.ignore--; return; }
    const depth = (event.state && event.state.galopin) ? event.state.depth : 0;
    back_nav.depth = depth;

    // 1. Une modale ouverte au-dessus : Retour la ferme
    const open_modal = [...document.querySelectorAll("dialog[open]:not(.is-closing)")].find(m => m.dataset.backNavDepth > depth);
    if (open_modal) {
        if (open_modal.id != "modal_file_protocol_warning") bootstrap.Modal.getInstance(open_modal)?.hide();
        return;
    }
    // 1 bis. L'écran des packs ouvert au-dessus de l'accueil (téléphone) : Retour le ferme
    const menu = document.getElementById("menu");
    if (menu && menu.classList.contains("menu_panel_open") && depth < Number(menu.dataset.panelDepth || 0)) {
        closeMenuPanel(true);
        return;
    }
    // 2. Un écran de jeu : Retour ramène au menu
    if (back_nav.page != "menu" && depth == 0) {
        if (isGameInProgress()) {
            pushBackNav(false); // Retour annulé tant que la confirmation n'est pas acceptée
            showConfirmModal(global.current_language_strings.quit_game_confirm, leaveCurrentPage, global.current_language_strings.quit);
        } else {
            leaveCurrentPage();
        }
    }
}

function initBackNavigation() {
    history.replaceState({ galopin: true, depth: 0, modal: false }, "");
    window.addEventListener("popstate", onBackNavPopState);
    document.querySelectorAll("dialog.pk-dialog").forEach(modal => {
        modal.addEventListener("shown.bs.modal", () => {
            pushBackNav(true);
            modal.dataset.backNavDepth = back_nav.depth;
        });
        modal.addEventListener("hidden.bs.modal", () => {
            const modal_depth = parseInt(modal.dataset.backNavDepth || "0", 10);
            delete modal.dataset.backNavDepth;
            if (modal_depth > 0) popBackNavTo(modal_depth - 1);
        });
    });
}

// ---------- Glisser la carte vers la gauche = carte suivante (charte v2) ----------
function initCardSwipe() {
    const card = document.getElementById("ingame_card");
    if (!card) return;
    let start_x = null, start_y = null, swiped = false;
    card.addEventListener("pointerdown", (event) => { start_x = event.clientX; start_y = event.clientY; });
    card.addEventListener("pointerup", (event) => {
        if (start_x === null) return;
        const dx = start_x - event.clientX, dy = Math.abs(start_y - event.clientY);
        start_x = null;
        const next_button = document.getElementById("game_cycle_next_button");
        if (dx > 40 && dx > dy && !next_button.disabled && !document.getElementById("galopin").classList.contains("quiz")) {
            swiped = true; // le clic qui suit le glissé ne doit pas aussi passer la carte
            if (game.animation == true && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                card.classList.add("card_out");
                setTimeout(() => { card.classList.remove("card_out"); incrementCycleID(); }, 260);
            } else {
                incrementCycleID();
            }
        }
    });
    card.addEventListener("pointercancel", () => { start_x = null; });
    card.addEventListener("click", (event) => {
        if (swiped) { swiped = false; event.stopPropagation(); event.preventDefault(); }
    }, true);
}

function displayPage(page) {
    const pages = ["menu", "galopin", "chaine", "quiz"]
    if (page == "menu") {
        popBackNavTo(0);
    } else if (back_nav.depth == 0) {
        pushBackNav(false);
    }
    back_nav.page = page;

    const page_el = document.getElementById(page);
    const show = () => {
        pages.forEach(id => document.getElementById(id).hidden = id != page);
        page_el.focus();
    };
    // Fondu entre écrans (View Transitions) ; repli : changement direct. Le changement a lieu à l'image
    // suivante : la phrase en jeu est remesurée une fois la page affichée.
    const reduce = document.documentElement.classList.contains("reduce_motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (page_el.hidden && document.startViewTransition && !reduce) {
        const transition = document.startViewTransition(show);
        transition.ready.catch(() => {}); // fondu sauté (deux changements d'écran rapprochés) : pas d'erreur en console
        transition.updateCallbackDone.then(() => fitSentence()).catch(() => {});
    } else {
        show();
    }

    updateTeamOptionDisplay(page);
}

function setBackgroundStyleColor(value) {
    const element = document.getElementById("galopin");
    element.classList.add("page", "dark_affected");
    ["je_n_ai_jamais", "black", "quiz", ...Object.keys(FAMILIES).map(f => "family-" + f)].forEach(c => element.classList.remove(c));
    element.classList.add(value);
    // Écran avec une carte (ni « Prêts ? » / fin, ni Question) : lu par les règles de mise en page en jeu
    element.classList.toggle("is-card", value != "black" && value != "quiz");
}

async function initBringue() {
    // Un ou plusieurs packs du même mode (écran des packs, charte v3) : chargés ensemble, mélangés au tirage
    const loadedPacks = await Promise.all(game.current_gamemode.packs.map(pack => loadDatabase({pack_id: pack.pack_id, source: pack.pack_source})))
    game.current_gamemode.packs = loadedPacks.filter(Boolean);

    setMaxPlayerNumber()
    displayPage('galopin');

    displayIngameOptionPanel(true)
    manageIngameOptionDisplay({option: "start", display: true});

    manageNavDisplay("quit",true);
    manageNavDisplay("navigation_arrows", false);

    updateWarTeamOptionDisplay(game.gamemode == "bringue_war");

    warnLanguageMismatchIfNeeded();
}

async function initJeNaiJamais() {
    // Un ou plusieurs packs du même mode (écran des packs, charte v3) : chargés ensemble, mélangés au tirage
    const loadedPacks = await Promise.all(game.current_gamemode.packs.map(pack => loadDatabase({pack_id: pack.pack_id, source: pack.pack_source})))
    game.current_gamemode.packs = loadedPacks.filter(Boolean);

    displayPage('galopin');

    displayIngameOptionPanel(true)
    manageIngameOptionDisplay({option: "start", display: true});

    manageNavDisplay("quit",true);
    manageNavDisplay("navigation_arrows", false);

    warnLanguageMismatchIfNeeded();
}

// Mode carte classique (sans joueur enregistré) : les manches ont leur page et leur moteur (quiz.js)
async function initQuiz() {
    // Plusieurs packs possibles : même principe que initBringue
    const packs = game.current_gamemode.packs
    if (global.debug==true) console.log("gamemode quiz", packs)
    const loadedPacks = await Promise.all(packs.map(pack => loadDatabase({pack_id: pack.pack_id, source: pack.pack_source})))
    // Chargement direct dans current_gamemode.packs (plus de buffer pending_db)
    game.current_gamemode.packs = loadedPacks.filter(Boolean);

    preloadSound("quiz");

    setMaxPlayerNumber()
    displayPage('galopin');

    manageNavDisplay("quit",true);
    manageNavDisplay("navigation_arrows", true);

    warnLanguageMismatchIfNeeded();

    // Pas d'écran « Prêts ? » : la partie démarre dès le choix du type de questions (selectGame relance
    // startGame lui-même en cas de « Rejouer »)
    if (game.current_gamemode.restart != true) startGame();
}

// Charge une base depuis le cache localStorage (clé unifiée db:<id>) ou la télécharge.
// Retourne le pack (objet complet) ou `null` en cas d'échec. Plus de buffer `pending_db` :
// les inits placent le résultat directement dans `game.current_gamemode.packs`.

async function loadDatabase({ pack_id = null, source = "vanilla" }) {
    try {
        const dbIndex = DBManager.getById(pack_id, source);
        if (!dbIndex) {
            throw new Error(`Aucune base trouvée avec l'id "${source}:${pack_id}" dans le catalogue.`);
        }

        // Si la base est disponible dans le localStorage → on la renvoie directement
        let storedData = DBManager.loadLocal(dbIndex);
        if (!storedData) {
            await DBManager.download(dbIndex); // Attend le téléchargement
            refreshDBList();

            // On relit le localStorage après téléchargement
            storedData = DBManager.loadLocal(dbIndex);
        } else {
            // Check-auto de version (max 1 toutes les 6h) : met à jour le cache si la base a changé
            const DB_VERSION_CHECK_DELAY = 6 * 60 * 60 * 1000;
            const lastCheck = parseInt(localStorage.getItem(`db:check:${dbIndex.id}`) || "0", 10);
            if (Date.now() - lastCheck >= DB_VERSION_CHECK_DELAY) {
                localStorage.setItem(`db:check:${dbIndex.id}`, Date.now());
                await DBManager.refresh(dbIndex);
                storedData = DBManager.loadLocal(dbIndex);
            }
        }

        if (storedData) {
            // if (global.debug==true) console.log(`Base "${storedData.pack_name}" (${pack_id}) chargée depuis le localStorage.`);
            // Un seul format dans le jeu : un pack à l'ancien format est converti au schema 2 (cards.js)
            const pack = upgradePack(storedData);
            // Questions abîmées du jeu écartées en attendant leur correction (docs/TODO.md) ; un pack externe reste tel quel
            return source == "vanilla" ? withoutDamagedQuestions(pack) : pack;
        }
        return null;
    } catch (error) {
        console.warn(`Impossible de charger la base "${source}:${pack_id}" :`, error.message);
        return null;
    }
}

function startGame() {

    // Aucune base de données chargée (échec de téléchargement, file://, etc.)
    if (game.current_gamemode.packs.length == 0) {
        showToast(global.current_language_strings.db_load_error);
        return;
    }

    game.started = true;
    game.started_at = Date.now(); // durée affichée sur le ticket de fin
    rememberPlayedGame();

    // Graine de la partie (rng.js) : fixe si ?seed= dans l'URL, sinon neuve
    game.seed = newGameSeed();
    game.played_cards = new Set();   // cartes déjà jouées (galopin.js)
    game.pending_suites = [];        // suites en attente (format.js, galopin.js)
    if (global.debug==true) console.log("seed", game.seed);

    manageNavDisplay("navigation_arrows", true);

    displayIngameOptionPanel(false);
    manageIngameOptionDisplay({option: "start", display: false});

    // Les packs sont déjà chargés par les inits, plus de copie (ni de buffer pending_db)
    // Les packs utilisent des Arrays natifs (packs[i].db)
    if (global.debug==true) console.log(game.current_gamemode.packs)

    // Longueur maximale possible
    game.current_gamemode.database_length = calcCombineDatabasesPossibleLenght();

    incrementCycleID();
}

function exitGame() {
    if (game.gamemode == "chaine") {
        stopsound("chaine_amb_60")

        if (game.chaine.timer) { clearInterval(game.chaine.timer) }
    }

    setBackgroundStyleColor("black");
    document.getElementById("text_ingame_title").hidden = true;
    document.getElementById("text_ingame_title").innerHTML = "";

    displaySentence("", undefined); // reset HTML sentence display

    // Réinitialisation des indicateurs dans la ingame_topbar
    document.getElementById("galopin_gamemode_infos").innerHTML = "";
    document.getElementById("galopin_bdd_infos").innerHTML = "";

    updateGameCycleIndicator(); // reset cycle count
    resetVariables();
    game.current_gamemode = {};

    galopinNavigationButtonsDisplay("previous", false)
    galopinNavigationButtonsDisplay("game_cyle", false)
    galopinNavigationButtonsDisplay("next", false)

    displayIngameOptionPanel(false)
    manageIngameOptionDisplay({option: "start", display: false});
    manageIngameOptionDisplay({option: "replay", display: false});

    manageNavDisplay("navigation_arrows", false);
    manageNavDisplay("players", true);

    updateWarTeamOptionDisplay(false);

    displayPage('menu');

    // Reset de la sélection Question et de la manche
    game.quiz.selected_gamemode_type = null;
    game.quiz.selected_packs = [];
    game.quiz.answer_revealed = false;
    stopQuizManche();

    game.started = false;
}

function calcCombineDatabasesPossibleLenght() {
    const packs = game.current_gamemode.packs
    let length = 0;

    for (let i in packs) {
        const pack = packs[i];
        if (pack.gamemode == "bringue" || pack.gamemode == "war") {
            // Cartes jouables selon le catalogue, les réglages et le nombre de joueurs (galopin.js)
            length += countPlayableBringueCards(pack, game.player_list.length);
        } else {
            length += pack.db.length;
        }
    }

    return length;
}

function updateDatabaseIndicator(pack_id) {
    const pack = game.current_gamemode.packs.filter(bdd => bdd.id === pack_id)[0];
    if (pack == undefined) { return; }

    let gamemode_type = "";
    switch (isQuestionPack(pack) ? "quiz" : pack.gamemode) {
        case "bringue":
        case "war":
            gamemode_type = global.current_language_strings.bringue;
            break;
        case "je_n_ai_jamais":
            gamemode_type = global.current_language_strings.je_n_ai_jamais;
            break;
        case "quiz":
            gamemode_type = global.current_language_strings.quiz;
            break;
        default: break;
    }
    document.getElementById("galopin_gamemode_infos").textContent = gamemode_type;
    document.getElementById("galopin_bdd_infos").textContent = pack.pack_name; // nom d'un pack externe : jamais en HTML
}

function restartGame() {
    let gamemode_type = game.current_gamemode.gamemode_type;
    // Récupère le type de questions Question (mode carte classique) avant que exitGame()
    // ne le remette à null (game.quiz.selected_gamemode_type = null)
    const quiz_type = game.current_gamemode.quiz_type ?? game.quiz.selected_gamemode_type;
    // Reconstruction des descripteurs {pack_id, pack_source} depuis les packs chargés
    let packs = game.current_gamemode.packs.map(pack => ({
        pack_id: pack.id,
        pack_source: pack.pack_source ?? (DBManager.catalog.some(e => e.id === pack.id && e.source === "external") ? "external" : "vanilla")
    }));

    // Réinitialisation des variables du jeu
    exitGame();

    selectGame(
        {
            gamemode_type : gamemode_type,
            packs : packs,
            restart : true,
            quiz_type : quiz_type
        }
    );
}

async function selectGame({gamemode_type, packs=[], restart=false, quiz_type=null}) {
    // Un second appui pendant le chargement des packs ne relance rien
    if (global.game_loading) return;
    global.game_loading = true;
    const stopLoading = showPackLoading();
    try {
        // Appelé depuis le menu avec selectGame({ gamemode_type:gamemode_type, packs: [ {pack_id:pack_id, pack_source:pack_source}] })
        game.current_gamemode = {
            gamemode_type: gamemode_type,
            packs: packs,
            restart: restart,
            quiz_type: quiz_type
        };
    
        switch (gamemode_type) {
            case "bringue": game.gamemode = "bringue"; await initBringue(); break;
            case "je_n_ai_jamais": game.gamemode = "je_n_ai_jamais"; await initJeNaiJamais(); break;
            case "chaine":
                game.gamemode = "chaine";
                if (game.player_list.length >= 2) {
                    await initChaine();
                } else {
                    showToast(global.current_language_strings.chaine_minimum_player_requierement)
                    global.modal_player_menu.show();
                    return;
                }
                break;
            case "quiz" :
                game.gamemode = "quiz";
                await initQuiz();
                break;
            case "war":
                game.gamemode = "bringue_war";
                if (game.player_list.length >= 2) {
                    await initBringue();
                } else {
                    showToast(global.current_language_strings.gamemode_bringue_war_minimum_requierement)
                    global.modal_player_menu.show();
                    return;
                }
                break;
            default: console.warn(`Gamemode "${gamemode_type}" non reconnu.`); break;
        }

        if (restart == true) {
            startGame();
        }
    } finally {
        global.game_loading = false;
        stopLoading();
    }
}

// Indicateur de chargement (R4) : affiché seulement si le chargement dure (pack à télécharger, mise à jour),
// pour ne pas clignoter quand les packs sont déjà en cache. Renvoie la fonction qui le retire.
function showPackLoading() {
    const indicator = document.getElementById("pack_loading");
    const timer = setTimeout(() => { indicator.hidden = false; }, 300);
    return () => { clearTimeout(timer); indicator.hidden = true; };
}

// ---- Mode Question (Question) ----

// Navigation : choix d'un type de mode depuis le menu principal, puis ouverture de la page Question

function galopinNavigationButtonsDisplay(button, display=false) {
    let selected_button;
    switch (button) {
        case "previous" : selected_button = document.getElementById("game_cycle_previous_button"); break;
        case "next" : selected_button = document.getElementById("game_cycle_next_button"); break;
        case "game_cyle" : selected_button = document.getElementById("game_history_button"); break;
        default : break;
    }

    if (display == true) {
        selected_button.disabled = false;
    } else if (display == false) {
        selected_button.disabled = true;
    }
}

function displayIngameOptionPanel(value) {
    const panel = document.getElementById("ingame_option_screens")
    panel.toggleAttribute("hidden", value != true); // display: flex vient de main.css
}

function manageIngameOptionDisplay({ option = null, display = false }) {    
    let selected_option;
    switch (option) {
        case "start" : selected_option = document.getElementById("ingame_ready_screen"); break;
        case "replay" : selected_option = document.getElementById("ingame_replay_screen"); break;
        default: break;
    }

    selected_option.toggleAttribute("hidden", display != true);
}

function updateWarTeamOptionDisplay(display) {
    const ids = ["text_game_teams_ready", "text_game_teams_replay"];
    for (const id of ids) {
        const element = document.getElementById(id);
        if (element) {
            element.toggleAttribute("hidden", !display);
        }
    }
}

// ---------- Fin de partie : le ticket de caisse (charte v2, .pk-receipt) ----------
// Calculé depuis l'historique : cartes par famille, joueur le plus visé et le plus tranquille, durée.
function renderGameReceipt() {
    const strings = global.current_language_strings;
    const played = game.sentence_history.slice(0, game.cycle_id).filter(item => item && item.formatted_sentence != "none");

    // Cartes par famille, dans l'ordre des familles (types.js) ; Je n'ai jamais et Question à part
    const families = Object.keys(FAMILIES).sort((a, b) => FAMILIES[a].order - FAMILIES[b].order);
    const by_family = {};
    for (const item of played) {
        const family = item.family && FAMILIES[item.family] ? item.family : (item.color == "je_n_ai_jamais" ? "je_n_ai_jamais" : (String(item.color || "").startsWith("quiz") ? "quiz" : null));
        if (family) by_family[family] = (by_family[family] || 0) + 1;
    }
    const family_label = (family) => family == "je_n_ai_jamais" ? strings.je_n_ai_jamais
        : family == "quiz" ? (strings.nav_menu_link_quiz || "Question")
        : (strings[FAMILIES[family].label_key] || family);
    const family_rows = [...families, "je_n_ai_jamais", "quiz"].filter(family => by_family[family]);

    // Joueurs visés : chaque prénom tiré dans une carte (sentence_keys de type « player »)
    const targeted = {};
    game.player_list.forEach(player => { targeted[player.player_name] = 0; });
    for (const item of played) {
        (item.sentence_keys || []).filter(key => key.type == "player").forEach(key => {
            targeted[key.value] = (targeted[key.value] || 0) + 1;
        });
    }
    const ranking = Object.entries(targeted).sort((a, b) => b[1] - a[1]);
    const has_players = ranking.length > 1 && ranking[0][1] > 0;

    const minutes = game.started_at ? Math.max(1, Math.round((Date.now() - game.started_at) / 60000)) : null;
    const duration = minutes == null ? "" : (minutes >= 60 ? `${Math.floor(minutes / 60)} H ${String(minutes % 60).padStart(2, "0")}` : `${minutes} MIN`);
    // Tous les packs de la partie (plusieurs packs cochés possibles), sinon le pack de la dernière carte
    const packs = (game.current_gamemode.packs || []).map(p => p.pack_name).filter(Boolean).join(" + ") || document.getElementById("galopin_bdd_infos").textContent;
    const row = (label, value) => `<div class="pk-receipt__row"><span>${escapeHTML(label)}</span><span>${escapeHTML(String(value))}</span></div>`;
    const css_family = (family) => family == "cul_sec" ? "culsec" : family;

    document.getElementById("game_receipt_headline").textContent = (strings.receipt_cards_later || "%d").replace("%d", played.length);
    document.getElementById("game_receipt").innerHTML = `
        <h3 class="pk-receipt__title">Galopin · ${escapeHTML(document.getElementById("galopin_gamemode_infos").textContent)}</h3>
        <p class="pk-receipt__sub">${escapeHTML([packs, `${played.length} ${strings.receipt_cards || ""}`, duration].filter(Boolean).join(" · ").toUpperCase())}</p>
        ${has_players ? row(strings.receipt_most_targeted, `${ranking[0][0].toUpperCase()} ×${ranking[0][1]}`) : ""}
        ${has_players ? row(strings.receipt_least_targeted, `${ranking[ranking.length - 1][0].toUpperCase()} ×${ranking[ranking.length - 1][1]}`) : ""}
        ${family_rows.map(family => row(family_label(family), by_family[family])).join("")}
        <div class="pk-receipt__mix" aria-hidden="true">${family_rows.map(family =>
            `<i style="flex:${by_family[family]};background:var(--receipt-${css_family(family)})"></i>`).join("")}</div>
        <p class="receipt_prevention">${escapeHTML(strings.receipt_prevention || "")}</p>`;
}

function manageNavDisplay(navigation_option=null, display=false) {
    let selected_navigation_option;
    switch(navigation_option) {
        case "navigation_arrows": selected_navigation_option = document.getElementById("navigation_arrows"); break;
        case "players": selected_navigation_option = document.getElementById("text_game_player_menu"); break;
        case "quit": selected_navigation_option = document.getElementById("text_game_quit_topbar"); break;
        default: break;
    }

    if (display == true) {
        selected_navigation_option.style.display = "inline-flex";
        selected_navigation_option.style.justifyContent = "center";
    } else {
        selected_navigation_option.style.display = "none";
    }
    // Classe lue par le CSS (paysage, pliable) : ne pas dépendre du texte du style en ligne
    selected_navigation_option.classList.toggle("nav_hidden", display != true);
}

// Barre de progression sous le compteur « 12 / 50 » (bande du haut de l'écran de jeu)
function setGameCycleProgress(percent) {
    const bar = document.getElementById("game_cycle_progress_bar");
    const track = document.getElementById("game_cycle_progress");
    if (!bar || !track) return;
    const value = Math.round(Math.min(100, Math.max(0, percent)));
    bar.style.width = value + "%";
    track.setAttribute("aria-valuenow", value);
}

function updateGameCycleIndicator() {
    // 50 cartes (ou moins), prolongées par les suites en attente (galopin.js)
    const max_sentences = getGameLength();
    //previous
    if (game.cycle_id > 0) {
        galopinNavigationButtonsDisplay("previous", true);
    } else {
        galopinNavigationButtonsDisplay("previous", false);
    }
    //game count
    if (game.cycle_id >= 0) {
        galopinNavigationButtonsDisplay("game_cyle", true)
        if (game.cycle_id >= max_sentences) {
            document.getElementById("game_cycle_count").innerHTML = global.current_language_strings.end;
            setGameCycleProgress(100);
        } else {
            document.getElementById("game_cycle_count").innerHTML = `<span class="pk-sr">${escapeHTML(global.current_language_strings.card_counter_label || "")} </span>` + (game.cycle_id + 1) + " / " + max_sentences;
            setGameCycleProgress((game.cycle_id + 1) / max_sentences * 100);
        }
    } else {
        galopinNavigationButtonsDisplay("game_cyle", false)
        document.getElementById("game_cycle_count").innerHTML = "-";
        setGameCycleProgress(0);
    }
    //next
    if (game.cycle_id < max_sentences && game.cycle_id >= 0) {
        galopinNavigationButtonsDisplay("next", true);
    } else {
        galopinNavigationButtonsDisplay("next", false);
    }
    //start
    if (game.cycle_id < 0) {
        displayIngameOptionPanel(true)
        manageIngameOptionDisplay({option: "start", display: true});
    } else {
        displayIngameOptionPanel(false)
        manageIngameOptionDisplay({option: "start", display: false});
    }
    // retry
    if (game.cycle_id >= max_sentences) {
        displayIngameOptionPanel(true)
        manageIngameOptionDisplay({option: "replay", display: true});
        renderGameReceipt();
    } else {
        displayIngameOptionPanel(false)
        manageIngameOptionDisplay({option: "replay", display: false});

    }
}
