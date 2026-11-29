// Import / export de bases de données externes (URL, fichier) et téléchargements.
// Dépend de dbmanager.js (DBManager) et de main.js (showToast).

function externalDBLinkFromtTextInput() {
    const input = document.getElementById('external_db_input');
    const value = input.value.trim();

    input.focus();

    if (value === '') {
        setExternalDBUrlError(global.current_language_strings.external_db_url_empty);
        return;
    }

    if (!value.match(/\.json(\?.*)?$/i)) {
        setExternalDBUrlError(global.current_language_strings.external_db_url_invalid);
        return;
    }

    input.value = ''; // vide le champ input
    setExternalDBUrlError('');
    if (global.debug==true) console.log('Valeur entrée :', value);
    addDBData( { url: value, vanilla: false} );
}

function setExternalDBUrlError(message) {
    const input = document.getElementById('external_db_input');
    document.getElementById('external_db_input_error').textContent = message;
    if (message) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'external_db_input_error');
    } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
    }
}

async function addDBData({ url = null, file = null, vanilla = false }) {
    try {
        let data;

        if (url) {
            // Chargement depuis URL
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP erreur ${response.status} (${url})`);
            data = await response.json();
            data.url = url;
        } else if (file) {
            // Chargement depuis fichier local
            const fileText = await file.text();
            data = JSON.parse(fileText);
            data.url = null;
        } else {
            throw new Error("Aucune source fournie (url ou file).");
        }

        data.vanilla = vanilla;

        // L'id finit dans des attributs onclick et dans la clé de cache db:<id> : lettres, chiffres, _ et - seulement,
        // et jamais l'id d'un pack du jeu (son cache serait remplacé)
        if (typeof data.id !== "string" || !/^[a-z0-9_-]+$/i.test(data.id)) throw new Error(`id de pack invalide (${String(data.id)})`);
        if (DBManager.getById(data.id, "vanilla")) throw new Error(`l'id « ${data.id} » est celui d'un pack du jeu : change-le`);

        // Nettoyage XSS (text, question, reponse, suites), comme au téléchargement
        DBManager.sanitizeEntries(data, { source: vanilla ? "vanilla" : "external" });

        const indexData = {
            id: data.id,
            pack_name: data.pack_name,
            pack_description: data.pack_description,
            gamemode: data.gamemode,
            language: data.language,
            version: data.version,
            intensity: data.intensity,
            url: data.url,
            source: "external"
        };

        const existingIndex = DBManager.catalog.findIndex(db => db.id === data.id && db.source === "external");

        if (existingIndex !== -1) {
            const existingDB = DBManager.catalog[existingIndex];
            if (data.version > existingDB.version) {
                DBManager.catalog[existingIndex] = indexData;
                if (global.debug==true) console.log(`Index mis à jour : ${data.id} (v${existingDB.version} → v${data.version})`);
            } else {
                if (global.debug==true) console.log(`Index ignoré : ${data.id} (v${data.version} <= v${existingDB.version})`);
            }
        } else {
            DBManager.catalog.push(indexData);
            if (global.debug==true) console.log(`Nouvel index ajouté : ${data.id} (v${data.version})`);
        }

        // Persist index externe + cache unifié (db:<id>)
        DBManager.persistExternalIndex();
        localStorage.setItem(`db:${data.id}`, JSON.stringify(data));

        refreshDBList();

        if (file) {
            setExternalDBFileStatus("success", global.current_language_strings.external_db_import_success + data.id);
        }

    } catch (err) {
        console.error("Erreur lors du chargement de la base :", err);
        if (file) {
            setExternalDBFileStatus("error", global.current_language_strings.external_db_import_error + err.message);
        } else {
            showToast(`Erreur : ${err.message}`);
        }
    }
}

function setExternalDBFileStatus(type, message) {
    const el = document.getElementById("external_db_file_status");
    if (!el) return;
    el.textContent = message;
    el.className = type === "success" ? "db_file_status_ok" : "db_file_status_error";
}

// Modèles de pack externe, au seul format lu par le jeu (`schema: 2`, docs/dev/reflexion/refonte_des_bases.md
// §4.6) : chaque carte a un id unique, un type du catalogue (src/js/types.js) et un texte ; joueurs %1, %2…
// (le même numéro = le même joueur, suite comprise), gorgées $ ; packs Guerre : équipe %t, joueurs de
// cette équipe %e1, %e2…, joueurs de l'autre équipe %a1, %a2….
function downloadCustomDBBringueTamplate() {
    const template = {
        schema: 2,
        id: "bringue_monpack_fr",
        gamemode: "bringue",
        language: "fr",
        version: 1,
        pack_name: "Mon pack",
        pack_description: "Description du pack",
        db: [
            { id: "monpack_fr_0001", type: "action_defi", text: "%1, fais dix pompes ou bois $ gorgées" },
            { id: "monpack_fr_0002", type: "regle_joueur", text: "%1 est le serveur : ressers chaque verre vide", suites: [{ text: "%1 rend son tablier" }] }
        ]
    };
    downloadFileJSON(template, "template_bringue_bdd")
}

function downloadCustomDBNeverDoneTamplate() {
    const template = {
        schema: 2,
        id: "je_n_ai_jamais_monpack_fr",
        gamemode: "je_n_ai_jamais",
        language: "fr",
        version: 1,
        pack_name: "Mon pack",
        pack_description: "Description du pack",
        db: [
            { id: "monpack_fr_0001", type: "collectif_bois_si", text: "Je n'ai jamais raté un train" }
        ]
    };

    downloadFileJSON(template, "template_je_n_ai_jamais_bdd")
}

function downloadFileJSON(object, filename) {
    const jsonStr = JSON.stringify(object, null, 4); // bien formatté
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    // Crée un lien temporaire pour déclencher le téléchargement
    const a = document.createElement("a");
    a.href = url;
    a.download = filename+".json";
    a.click();

    URL.revokeObjectURL(url); // Libère l'URL après téléchargement
}

async function downloadDBFromManager(pack_id, pack_source) {
    const db = DBManager.getById(pack_id, pack_source);
    if (!db) { return; }
    let data = DBManager.loadLocal(db);
    if (!data) {
        if (!db.url) {
            showToast(`Aucun cache ni URL pour ${db.id}.`);
            return;
        }
        try {
            data = await DBManager.fetchJson(db.url);
        } catch (err) {
            showToast(`Erreur (${db.id}) : ${err.message}`);
            return;
        }
    }
    downloadFileJSON(cleanDBExport(data), data.id || db.id);
}

function cleanDBExport(data) {
    const clean = { ...data };
    clean.db = (Array.isArray(data.db) ? data.db : []).map(entry => {
        const copy = { ...entry };
        delete copy.pack_id;
        delete copy.bdd_id;
        delete copy.gamemode_type;
        return copy;
    });
    return clean;
}
