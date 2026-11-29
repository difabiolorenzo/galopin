// Remplace le JS de Bootstrap (décision 2026-10-21, TODO « Quitter Bootstrap ») : modales, onglets et
// notifications, avec la même interface (bootstrap.Modal, bootstrap.Toast) et les mêmes attributs
// data-bs-toggle / data-bs-target / data-bs-dismiss / data-bs-backdrop / data-bs-keyboard.
// Événements émis comme avant : show / shown / hide / hidden.bs.modal, shown.bs.tab, hidden.bs.toast.
// Les modales sont des <dialog> ouverts par showModal() : fond (::backdrop), page inerte, focus et Échap natifs.
// Chargé en premier (avant rng.js) : les autres modules s'en servent dès init().

(function () {
    const instances = new WeakMap();
    const open_modals = [];
    const reduced_motion = () => document.documentElement.classList.contains("reduce_motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const emit = (element, name) => element.dispatchEvent(new Event(name));
    const after_transition = (element, callback) => {
        return setTimeout(callback, reduced_motion() ? 0 : 200);
    };

    // showModal() rend inerte tout ce qui est hors de la modale : le conteneur des notifications passe dans
    // la modale du dessus pour qu'elles restent cliquables (annuler une suppression de joueur).
    const placeToasts = () => {
        const container = document.getElementById("toast_container");
        const top = open_modals[open_modals.length - 1];
        const parent = top ? top._element : document.body;
        if (container && container.parentElement !== parent) parent.appendChild(container);
    };
    // Clic sur le fond : hors du cadre du <dialog> (le fond appartient à l'élément lui-même)
    const onBackdrop = (event, element) => {
        if (event.target !== element) return false;
        const rect = element.getBoundingClientRect();
        return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
    };

    // ---------- Modales ----------
    class Modal {
        constructor(element, options = {}) {
            this._element = element;
            this._options = {
                backdrop: element.dataset.bsBackdrop === "static" ? "static" : true,
                keyboard: element.dataset.bsKeyboard !== "false",
                ...options
            };
            this._shown = false;
            instances.set(element, this);

            // Échap : fermeture animée (ou rien si keyboard: false)
            element.addEventListener("cancel", (event) => {
                event.preventDefault();
                if (this._options.keyboard) this.hide();
            });
            // Fin de fermeture, y compris quand le navigateur force la fermeture (Échap répété)
            element.addEventListener("close", () => this._closed());
            element.addEventListener("mousedown", (event) => {
                this._pending_backdrop_click = this._options.backdrop !== "static" && onBackdrop(event, element);
            });
            element.addEventListener("click", (event) => {
                if (this._pending_backdrop_click && onBackdrop(event, element)) this.hide();
                this._pending_backdrop_click = false;
            });
        }
        static getInstance(element) { const instance = instances.get(element); return instance instanceof Modal ? instance : null; }
        static getOrCreateInstance(element, options) { return Modal.getInstance(element) || new Modal(element, options); }

        toggle() { this._shown ? this.hide() : this.show(); }

        show() {
            if (this._shown) return;
            this._shown = true;
            const element = this._element;
            emit(element, "show.bs.modal");
            this._return_focus = document.activeElement;
            clearTimeout(this._close_timer);
            element.classList.remove("is-closing");
            if (!element.open) element.showModal();
            open_modals.push(this);
            placeToasts();
            after_transition(element, () => emit(element, "shown.bs.modal"));
        }

        hide() {
            if (!this._shown) return;
            this._shown = false;
            const element = this._element;
            emit(element, "hide.bs.modal");
            this._unstack();
            element.classList.add("is-closing");
            this._close_timer = after_transition(element, () => element.close());
        }

        _unstack() {
            const index = open_modals.indexOf(this);
            if (index >= 0) open_modals.splice(index, 1);
        }

        _closed() {
            const element = this._element;
            if (this._shown) { // fermée par le navigateur, sans passer par hide()
                this._shown = false;
                emit(element, "hide.bs.modal");
                this._unstack();
            }
            clearTimeout(this._close_timer);
            element.classList.remove("is-closing");
            placeToasts();
            if (this._return_focus && document.contains(this._return_focus)) this._return_focus.focus({ preventScroll: true });
            emit(element, "hidden.bs.modal");
        }
    }

    // ---------- Onglets (data-bs-toggle="tab" | "pill") ----------
    const TAB_SELECTOR = '[data-bs-toggle="tab"], [data-bs-toggle="pill"]';
    const tabPane = (trigger) => document.querySelector(trigger.dataset.bsTarget || trigger.getAttribute("href"));

    function showTab(trigger) {
        const list = trigger.closest('.nav, [role="tablist"]') || trigger.parentElement;
        list.querySelectorAll(TAB_SELECTOR).forEach(tab => {
            const active = tab === trigger;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", active ? "true" : "false");
            tab.tabIndex = active ? 0 : -1;
            const pane = tabPane(tab);
            if (pane) { pane.classList.toggle("active", active); pane.classList.toggle("show", active); }
        });
        emit(trigger, "shown.bs.tab");
    }

    // Flèches gauche / droite, Début / Fin dans une liste d'onglets
    document.addEventListener("keydown", (event) => {
        const trigger = event.target.closest && event.target.closest(TAB_SELECTOR);
        if (!trigger || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        const list = trigger.closest('.nav, [role="tablist"]');
        const tabs = [...list.querySelectorAll(TAB_SELECTOR)].filter(tab => tab.offsetParent !== null && !tab.disabled);
        let index = tabs.indexOf(trigger);
        if (event.key == "ArrowLeft") index = (index - 1 + tabs.length) % tabs.length;
        if (event.key == "ArrowRight") index = (index + 1) % tabs.length;
        if (event.key == "Home") index = 0;
        if (event.key == "End") index = tabs.length - 1;
        event.preventDefault();
        tabs[index].focus();
        showTab(tabs[index]);
    });

    // ---------- Notifications ----------
    class Toast {
        constructor(element, options = {}) {
            this._element = element;
            this._delay = options.delay ?? 5000;
            this._autohide = options.autohide ?? true;
            instances.set(element, this);
        }
        static getInstance(element) { const instance = instances.get(element); return instance instanceof Toast ? instance : null; }
        static getOrCreateInstance(element, options) { return Toast.getInstance(element) || new Toast(element, options); }

        show() {
            const element = this._element;
            element.offsetHeight;
            element.classList.add("show");
            emit(element, "shown.bs.toast");
            clearTimeout(this._timer);
            if (this._autohide) this._timer = setTimeout(() => this.hide(), this._delay);
        }

        hide() {
            const element = this._element;
            clearTimeout(this._timer);
            if (!element.classList.contains("show")) return;
            element.classList.remove("show");
            after_transition(element, () => emit(element, "hidden.bs.toast"));
        }
    }

    // ---------- Attributs data-bs-* ----------
    document.addEventListener("click", (event) => {
        const target = event.target.closest && event.target.closest("[data-bs-toggle], [data-bs-dismiss]");
        if (!target || target.disabled) return;
        const toggle = target.dataset.bsToggle;
        const dismiss = target.dataset.bsDismiss;

        if (toggle == "modal") {
            const modal = document.querySelector(target.dataset.bsTarget || target.getAttribute("href"));
            if (modal) { event.preventDefault(); Modal.getOrCreateInstance(modal).show(); }
        } else if (toggle == "tab" || toggle == "pill") {
            event.preventDefault();
            showTab(target);
        } else if (dismiss == "modal") {
            const modal = target.closest("dialog");
            if (modal) Modal.getOrCreateInstance(modal).hide();
        } else if (dismiss == "toast") {
            const toast = target.closest(".pk-toast");
            if (toast) Toast.getOrCreateInstance(toast).hide();
        }
    });

    window.bootstrap = { Modal, Toast, showTab };
})();
