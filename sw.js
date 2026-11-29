/**
 * Galopin — Service worker (offline / PWA)
 *
 * Stratégie réseau d'abord (network-first) : en ligne on sert toujours la dernière
 * version (développement local inclus, pas de cache périmé), en hors-ligne on retombe
 * sur le cache. Les GET sont mis en cache au fil de l'eau ; le shell est pré-caché
 * à l'installation.
 */

const CACHE = "galopin-cache-v4";

const PRECACHE = [
    "./",
    "./index.html",
    "./Manifest.webmanifest",
    "./src/css/tokens.css",
    "./src/css/components.css",
    "./src/css/main.css",
    "./src/font/Poppins/Poppins-Regular.woff",
    "./src/font/Poppins/Poppins-Medium.woff",
    "./src/font/Poppins/Poppins-SemiBold.woff",
    "./src/font/Poppins/Poppins-Bold.woff",
    "./src/font/Poppins/Poppins-ExtraBold.woff",
    "./src/font/Bricolage_Grotesque/BricolageGrotesque-Regular.woff",
    "./src/font/Bricolage_Grotesque/BricolageGrotesque-Bold.woff",
    "./src/font/Bricolage_Grotesque/BricolageGrotesque-ExtraBold.woff",
    "./src/img/ui/chevron-down.svg",
    "./src/img/ui/chevron-right.svg",
    "./src/img/ui/icon-arrow-clockwise.svg",
    "./src/img/ui/icon-arrow-left-right.svg",
    "./src/img/ui/icon-cloud-arrow-down.svg",
    "./src/img/ui/icon-download.svg",
    "./src/img/ui/icon-exclamation-triangle.svg",
    "./src/img/ui/icon-folder-x.svg",
    "./src/img/ui/icon-list-ul.svg",
    "./src/img/ui/icon-plus.svg",
    "./src/img/ui/icon-table.svg",
    "./src/img/ui/icon-x-circle.svg",
    "./src/img/ui/texture-grain.svg",
    "./src/img/icon/galopin-app-icon.svg",
    "./src/img/icon/icon-32.png",
    "./src/img/icon/icon-180.png",
    "./src/img/icon/icon-192.png",
    "./src/img/icon/icon-512.png",
    "./src/js/ui.js",
    "./src/js/rng.js",
    "./src/js/types.js",
    "./src/js/cards.js",
    "./src/js/catalog.js",
    "./src/js/cookie.js",
    "./src/js/format.js",
    "./src/js/players.js",
    "./src/js/ingame.js",
    "./src/js/dbmanager.js",
    "./src/js/external.js",
    "./src/js/quiz_questions.js",
    "./src/js/quiz.js",
    "./src/js/galopin.js",
    "./src/js/chaine.js",
    "./src/js/main.js",
    "./src/js/lang/fr.js",
    "./src/js/lang/it.js",
    "./src/js/lang/en.js",
    "./src/js/lang/de.js",
    "./src/js/lang/es.js",
    "./src/js/lang/pt.js",
    "./src/js/lang.js"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(PRECACHE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

function isCacheEligible(url) {
    return url.startsWith(self.origin);
}

async function networkFirst(request) {
    const cache = await caches.open(CACHE);
    try {
        const response = await fetch(request);
        if (response && isCacheEligible(request.url)) {
            if (response.type === "opaque" || response.ok) {
                cache.put(request, response.clone());
            }
        }
        return response;
    } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) { return cached; }
        if (request.mode === "navigate") {
            const index = await cache.match("./index.html") || await cache.match("./");
            if (index) { return index; }
        }
        return Response.error();
    }
}

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") { return; }
    event.respondWith(networkFirst(event.request));
});