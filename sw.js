/* UnzipFileOnline service worker — cache-first for same-origin assets,
   network-first for navigations, offline fallback to the tool page. */
var CACHE_NAME = "unzipfileonline-v7";
var CORE_FILES = [
  "/",
  "/create-zip/",
  "/guides/",
  "styles.css",
  "app.js",
  "jszip.min.js",
  "install.js",
  "manifest.json",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-512-maskable.png",
  "icons/apple-touch-icon.png",
  "/about/",
  "/contact/",
  "/privacy-policy/",
  "/terms/",
  "/how-to-unzip-files-online/",
  "/how-to-unzip-files-on-windows/",
  "/how-to-unzip-files-on-mac/",
  "/how-to-open-zip-files-on-android/",
  "/how-to-open-zip-files-on-iphone/",
  "/how-to-unzip-files-on-linux/",
  "/how-to-unzip-files-on-chromebook/",
  "/how-to-create-a-zip-file/",
  "/what-is-a-zip-file/"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_FILES);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return undefined;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") {
    return;
  }
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return; // never cache cross-origin requests
  }

  if (request.mode === "navigate") {
    // Network first for pages, so content stays fresh; fall back to the
    // cached page, then to the tool itself when offline.
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(request, copy);
        });
        return response;
      }).catch(function () {
        return caches.match(request).then(function (cached) {
          return cached || caches.match("index.html");
        });
      })
    );
    return;
  }

  // Cache first for same-origin assets (CSS, JS, icons, manifest).
  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(request, copy);
          });
        }
        return response;
      });
    })
  );
});
