const GALOPIN_URL = "https://difabiolorenzo.github.io/galopin/";

function setLanguageString() {
    global.lang_fr = "Français";
    global.lang_de = "Deutsch";
    global.lang_en = "English";
    global.lang_es = "Español";
    global.lang_it = "Italiano";
    global.lang_pt = "Português";

    document.getElementById("text_menu_lang_en").innerHTML = global.lang_en;
    document.getElementById("text_menu_lang_fr").innerHTML = global.lang_fr;
    document.getElementById("text_menu_lang_it").innerHTML = global.lang_it;
    document.getElementById("text_menu_lang_de").innerHTML = global.lang_de;
    document.getElementById("text_menu_lang_es").innerHTML = global.lang_es;
    document.getElementById("text_menu_lang_pt").innerHTML = global.lang_pt;

    language = {
        fr: LANGUAGE_FR,
        it: LANGUAGE_IT,
        en: LANGUAGE_EN,
        de: LANGUAGE_DE,
        es: LANGUAGE_ES,
        pt: LANGUAGE_PT
    };
}

function updateCurrentLanguageString(lang) {
    const dict = language[lang];
    // Langue supportée (dictionnaire dédié) ; sinon repli sur FR.
    global.current_language_strings = dict || language.fr;
    global.current_language = dict ? lang : "fr";
    input_language.value = global.current_language;

    document.documentElement.lang = global.current_language;
    updateHTMLLanguageStrings()
}

const I18N_TARGETS = [
    // [id de l'élément, clé du dictionnaire, propriété à assigner (défaut : "innerHTML")]
    ["text_herge_bt", "herge_bt"],
    ["herge_bt_deny", "herge_bt_deny"],
    ["herge_bt_accept", "welcome_accept"],
    ["text_welcome_tagline", "welcome_tagline"],
    ["text_welcome_point_water", "welcome_point_water"],
    ["text_welcome_point_privacy", "welcome_point_privacy"],
    ["text_welcome_point_offline", "welcome_point_offline"],
    ["text_welcome_details", "welcome_details"],
    ["text_prevention_warning", "prevention_warning"],
    ["text_prevention_text_0", "prevention_text_0"],
    ["text_prevention_text_1", "prevention_text_1"],
    ["text_prevention_text_2", "prevention_text_2"],
    ["text_prevention_text_3", "prevention_text_3"],
    ["text_prevention_information_website_text", "prevention_information_website_text"],
    ["text_prevention_information_website", "prevention_information_website"],
    ["text_prevention_call_text", "prevention_call_text"],
    ["text_prevention_number", "prevention_number"],
    ["text_prevention_number_modality", "prevention_number_modality"],
    ["file_protocol_warning_title", "file_protocol_warning_title"],
    ["file_protocol_warning_text", "file_protocol_warning_text"],
    ["file_protocol_warning_ok", "file_protocol_warning_ok"],
    ["nav_menu_link_bringue_title", "bringue"],
    ["nav_menu_link_bringue_sub", "tile_sub_bringue"],
    ["nav_menu_link_never_title", "je_n_ai_jamais"],
    ["nav_menu_link_never_sub", "tile_sub_never"],
    ["nav_menu_link_chaine_title", "nav_menu_link_chaine"],
    ["nav_menu_link_chaine_sub", "tile_sub_chaine"],
    ["nav_menu_link_quiz_title", "nav_menu_link_quiz"],
    ["nav_menu_link_quiz_sub", "tile_sub_quiz"],
    ["text_prevention_panel", "prevention_panel"],
    ["text_modal_sentence_modifier", "modal_sentence_modifier"],
    ["modal_sentence_modifier_end_debug", "modal_sentence_modifier_end_debug"],
    ["modal_sentence_modifier_next_button", "next_sentence"],
    ["modal_sentence_modifier_modify_button", "modify"],
    ["modal_sentence_list_title", "modal_sentence_list_title"],
    ["ingame_history_title", "modal_sentence_list_title"],
    ["menu_panel_back", "back", "aria-label"],
    ["menu", "page_home", "aria-label"],
    ["galopin", "page_game", "aria-label"],
    ["quiz", "quiz", "aria-label"],
    ["chaine", "settings_chaine", "aria-label"],
    ["ingame_kbd_prev", "previous_card"],
    ["ingame_kbd_next", "next_sentence"],
    ["text_modal_player_menu_title", "players_capitalized"],
    ["menu_player_switch_team_mode_text", "team_mode"],
    ["menu_player_switch_team_mode_alert", "team_mode_alert"],
    ["menu_player_team_name_title", "team_name"],
    ["text_pack_language", "pack_language_label"],
    ["input_pack_language_current", "pack_language_current"],
    ["input_pack_language_all", "pack_language_all"],
    ["text_show_experimental_packs", "show_experimental_packs"],
    ["text_modal_external_db_link", "databases"],
    ["external_db_input", "external_db_link", "placeholder"],
    ["text_db_manager_db_manager", "db_manager_db_list"],
    ["text_db_manager_text_list", "db_manager_text_list"],
    ["text_db_manager_import_export", "db_manager_import_export"],
    ["text_db_import_url", "external_db_import_link"],
    ["text_db_import_file", "external_db_import_file"],
    ["text_db_manager_model", "db_manager_text_model"],
    ["modal_external_db_download_bringue_template", "external_db_download_bringue_template"],
    ["modal_external_db_download_je_n_ai_jamais_template", "external_db_download_je_n_ai_jamais_template"],
    ["text_modal_settings", "settings"],
    ["text_settings_bringue", "bringue"],
    ["text_settings_chug", "settings_chug"],
    ["text_settings_virus", "settings_virus"],
    ["text_settings_social", "settings_social_posting"],
    ["text_settings_min_sip", "settings_min_sip"],
    ["text_settings_sip_min", "sip_s"],
    ["text_settings_max_sip", "settings_max_sip"],
    ["text_settings_sip_max", "sip_s"],
    ["text_settings_display", "settings_display"],
    ["text_settings_language", "settings_language"],
    ["text_settings_dark_theme", "settings_dark_theme"],
    ["text_settings_darkmode_system", "settings_darkmode_system"],
    ["text_settings_darkmode_light", "settings_darkmode_light"],
    ["text_settings_darkmode_dark", "settings_darkmode_dark"],
    ["text_settings_information_highlight", "settings_information_highlight"],
    ["text_settings_information_highlight_sub", "settings_information_highlight_sub"],
    ["text_settings_chug_sub", "settings_chug_sub"],
    ["text_settings_virus_sub", "settings_virus_sub"],
    ["text_settings_social_sub", "settings_social_sub"],
    ["text_settings_quotes_visualization", "settings_quotes_visualization"],
    ["text_settings_quotes_visualization_none", "settings_quotes_visualization_none"],
    ["text_settings_quotes_visualization_italic", "settings_quotes_visualization_italic"],
    ["text_settings_quotes_visualization_underline", "settings_quotes_visualization_underline"],
    ["text_settings_quotes_visualization_highlight", "settings_quotes_visualization_highlight"],
    ["text_settings_quotes_visualization_white_on_black", "settings_quotes_visualization_white_on_black"],
    ["text_settings_quotes_visualization_black_on_white", "settings_quotes_visualization_black_on_white"],
    ["text_settings_animation", "settings_animation"],
    ["text_settings_card_display", "settings_card_display"],
    ["text_settings_card_display_paper", "settings_card_display_paper"],
    ["text_settings_card_display_solid", "settings_card_display_solid"],
    ["text_settings_card_display_sub", "settings_card_display_sub"],
    ["text_settings_text_size", "settings_text_size"],
    ["text_settings_text_size_sub", "settings_text_size_sub"],
    ["text_settings_animation_sub", "settings_animation_sub"],
    ["text_settings_others", "settings_others"],
    ["text_settings_delete_cookies", "settings_delete_all_cookies"],
    ["text_settings_information_signal_bug", "settings_report_bug"],
    ["text_settings_chaine", "settings_chaine"],
    ["text_settings_chaine_tie", "settings_chaine_tie"],
    ["text_settings_chaine_tie_strongest_link", "settings_chaine_tie_strongest_link"],
    ["text_settings_chaine_tie_weakest", "settings_chaine_tie_weakest"],
    ["text_input_chaine_soundtrack", "settings_chaine_soundtrack"],
    ["text_settings_chaine_max_chain", "settings_chaine_max_chain"],
    ["input_chaine_difficulty_default_value_progressive", "chaine_difficulty_progressive"],
    ["input_chaine_difficulty_selected_progressive", "chaine_difficulty_progressive"],
    
    ["input_chaine_max_chain_none", "settings_chaine_max_chain_none"],
    ["text_settings_chaine_difficulty_default_value", "settings_chaine_difficulty_default_value"],
    ["text_settings_chaine_difficulty_selected", "settings_chaine_difficulty_selected"],
    ["text_menu_chaine_difficulty", "menu_chaine_difficulty"],
    ["text_settings_chaine_text_size", "chaine_text_size"],
    ["input_chaine_text_size_small", "chaine_text_size_small"],
    ["input_chaine_text_size_normal", "chaine_text_size_normal"],
    ["input_chaine_text_size_big", "chaine_text_size_big"],
    ["text_settings_quiz", "settings_quiz"],
    ["text_settings_quiz_answer_display", "settings_quiz_answer_display"],
    ["text_settings_quiz_answer_display_click", "settings_quiz_answer_display_click"],
    ["text_settings_quiz_answer_display_visible", "settings_quiz_answer_display_visible"],
    ["text_settings_chaine_drinking", "settings_drinking"],
    ["text_settings_quiz_packs", "settings_quiz_packs"],
    ["text_gamemode_bringue", "bringue"],
    ["gamemode_bringue_db_list", "loading"],
    ["text_gamemode_je_n_ai_jamais", "je_n_ai_jamais"],
    ["text_gamemode_quiz_title", "gamemode_quiz_title"],
    ["text_gamemode_quiz_subtitle_1", "gamemode_quiz_subtitle_1"],
    ["quiz_gamemode_type_premier_a_9", "quiz_gamemode_type_premier_a_9"],
    ["quiz_gamemode_type_theme_a_4", "quiz_gamemode_type_theme_a_4"],
    ["quiz_gamemode_type_duel", "quiz_gamemode_type_duel"],
    ["quiz_gamemode_type_mort_subite", "quiz_gamemode_type_mort_subite"],
    ["quiz_ff_take", "quiz_ff_take"],
    ["quiz_ff_leave", "quiz_ff_leave"],
    ["quiz_validate_good", "quiz_validate_good"],
    ["quiz_next_question", "quiz_next_question"],
    ["quiz_quit_button", "quit", "aria-label"],
    ["quiz_sound_button", "quiz_sound", "aria-label"],
    ["quiz_history_button", "quiz_history_title", "aria-label"],
    ["quiz_end_history", "quiz_history_title"],
    ["modal_quiz_history_title", "quiz_history_title"],
    ["quiz_end_restart", "restart"],
    ["quiz_end_quit", "back_to_menu"],
    ["quiz_validate_bad", "quiz_validate_bad"],
    ["text_game_quit_topbar", "quit", "aria-label"],
    ["text_game_ready", "ready"],
    ["text_game_teams_ready", "game_team_modify"],
    ["text_game_teams_replay", "game_team_modify"],
    ["text_game_quit_ready", "back_to_menu"],
    ["text_game_start_button", "start"],
    ["text_game_endgame", "end_game"],
    ["text_game_quit", "quit"],
    ["text_game_restart", "restart"],
    ["game_history_button", "history", "aria-label"],
    ["game_cycle_previous_button", "previous_card", "aria-label"],
    ["text_game_next", "next_card"],
    ["menu_player_input", "enter_player_name", "placeholder"],
    ["menu_player_input_label", "enter_player_name"],
    ["external_db_input_label", "external_db_import_link"],
    ["text_menu_add", "add", "title"],
    ["text_menu_players_title", "players_capitalized"],
    ["text_menu_players_edit", "menu_players_edit"],
    ["text_menu_ticket_add", "menu_ticket_add"],
    ["menu_players_empty", "menu_players_empty"],
    ["menu_player_list_empty", "menu_player_list_empty"],
    ["ingame_history_empty", "ingame_history_empty"],
    ["pack_loading_text", "pack_loading"],
    ["text_chaine_rule_header", "chaine_rule_header"],
    ["text_chaine_rule_1", "chaine_rule_1"],
    ["text_chaine_rule_3", "chaine_rule_3"],
    ["text_chaine_rule_4", "chaine_rule_4"],
    ["chaine_stop_button", "quit", "aria-label"],
    ["chaine_ending_quit_button", "quit", "aria-label"],
    ["text_chaine_title", "nav_menu_link_chaine"],
    ["text_chaine_strongest", "chaine_strongest"],
    ["text_chaine_weakest", "chaine_weakest"],
    ["text_chaine_last_question", "chaine_last_question"],
    ["chaine_stats_button", "chaine_stats"],
    ["chaine_question", "chaine_question"],
    ["chaine_reponse", "chaine_reponse"],
    ["skip_to_content", "accessibility_skip_link"],
    ["galopin_settings_collapse_header", "settings", "aria-label"],
    ["game_settings_button", "settings", "aria-label"],
    ["game_theme_button", "toggle_theme", "aria-label"],
    ["galopin_settings_collapse_header", "settings", "title"],
    ["text_settings_external_db", "settings_manage_packs"],
    ["text_settings_external_db_sub", "settings_manage_packs_sub"],
    ["text_settings_packs_title", "databases"],
    ["external_db_add_button", "add", "aria-label"],
    ["text_game_player_menu", "players_capitalized", "aria-label"],
    ["game_cycle_previous_button", "previous_sentence", "aria-label"],
    ["game_cycle_next_button", "next_sentence", "aria-label"],
    ["meta_description", "meta_description", "content"],
    ["text_gamemode_menu", "gamemode", "title"],
    ["ingame_chaine_text_bank", "chaine_bank"],
    ["ingame_chaine_current_button_correct", "chaine_correct"],
    ["ingame_chaine_current_button_wrong", "chaine_wrong"],
    ["ingame_chaine_text_bank_button", "chaine_bank"],
    ["text_chaine_game_ended", "end_game"],
    ["ingame_chaine_text_questions_asked", "chaine_questions_asked"],
    ["chaine_ending_answer_button", "chaine_ending_answer_show"],
    ["chaine_restart_same_button", "chaine_restart_same"],
    ["chaine_restart_choose_button", "chaine_restart_choose"],
    ["menu_player_auto_balance_text", "team_balance_auto"],
    ["menu_player_close", "done"],
    ["menu_player_count_label", "player_plural"],
    ["menu_player_unassigned_title", "player_unassigned"],
    ["menu_player_team_1_name", "team_default_name_0", "aria-label"],
    ["menu_player_team_2_name", "team_default_name_1", "aria-label"],
    ["db_explorer_list_select", "db_manager_text_list", "aria-label"],
    ["db_search_input_label", "db_manager_search"],
    ["db_search_input", "db_manager_search", "placeholder"]


];

function updateHTMLLanguageStrings() {
    for (const [id, key, property = "innerHTML"] of I18N_TARGETS) {
        const el = document.getElementById(id);
        if (el) {
            let value = global.current_language_strings[key];
            if (key == "file_protocol_warning_text") {
                value = value.replace(/%s/g, `<a href="${GALOPIN_URL}" target="_blank" rel="noopener">${GALOPIN_URL}</a>`);
            }
            if (property.startsWith("aria-")) {
                el.setAttribute(property, value);
            } else {
                el[property] = value;
            }
        } else {
            console.warn(`updateHTMLLanguageStrings : élément #${id} introuvable`);
        }
    }
    updateChaineDrinkingTexts();

    // Boutons de fermeture des modales (sans id)
    document.querySelectorAll(".settings_close").forEach(button => button.setAttribute("aria-label", global.current_language_strings.close));

    // Nom de la famille de la carte affichée (galopin.js), dans la nouvelle langue
    const current = typeof game !== "undefined" && game.sentence_history ? game.sentence_history[game.cycle_id] : undefined;
    if (current && typeof displayFamilyTitle === "function") displayFamilyTitle(current.family);

    refreshDBList();
    updatePlayerRequirementButtons();
    if (typeof renderQuizPlayerPicker == "function") renderQuizPlayerPicker();
}
