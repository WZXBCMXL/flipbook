(function () {
  "use strict";

  var CACHE_VERSION = "flipbook-20261229b";
  var CACHE_NAME = CACHE_VERSION;
  var SHELL = [
    "./",
    "./index.html",
    "./assets/style.css",
    "./assets/app.js",
    "./assets/page-flip.browser.js",
    "./assets/favicon.svg",
    "./assets/page-flip.mp3"
  ];

  function isPageAsset(url) {
    return /\/pages(?:-mobile)?\//.test(url.pathname) || /\/thumbs(?:-mobile)?\//.test(url.pathname);
  }

  function trimPageCache(cache) {
    return cache.keys().then(function (requests) {
      var pageRequests = requests.filter(function (request) {
        return isPageAsset(new URL(request.url));
      });
      if (pageRequests.length <= 300) return;
      return Promise.all(
        pageRequests.slice(0, pageRequests.length - 300).map(function (request) {
          return cache.delete(request);
        })
      );
    });
  }

  function cacheFirst(request) {
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
          if (response && response.ok) {
            cache.put(request, response.clone());
            trimPageCache(cache);
          }
          return response;
        });
      });
    });
  }

  function staleWhileRevalidate(request) {
    return caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request).then(function (cached) {
        var network = fetch(request).then(function (response) {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        }).catch(function () {
          return cached;
        });
        return cached || network;
      });
    });
  }

  self.addEventListener("install", function (event) {
    event.waitUntil(
      caches.open(CACHE_NAME).then(function (cache) {
        return Promise.all(SHELL.map(function (url) {
          return cache.add(url).catch(function () {});
        }));
      }).then(function () {
        return self.skipWaiting();
      })
    );
  });

  self.addEventListener("activate", function (event) {
    event.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (key) {
          return key !== CACHE_NAME && key.indexOf("flipbook-") === 0;
        }).map(function (key) {
          return caches.delete(key);
        }));
      }).then(function () {
        return self.clients.claim();
      })
    );
  });

  self.addEventListener("fetch", function (event) {
    var request = event.request;
    if (request.method !== "GET") return;

    var url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    if (request.mode === "navigate") {
      event.respondWith(staleWhileRevalidate(request));
      return;
    }

    if (isPageAsset(url) || /\.(webp|jpg|jpeg|png|svg|css|js|json)(?:$|\?)/i.test(url.pathname + url.search)) {
      event.respondWith(cacheFirst(request));
    }
  });
})();
