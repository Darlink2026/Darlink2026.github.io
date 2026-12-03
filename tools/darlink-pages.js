/*
 * Darlink on GitHub Pages: send the app's backend calls to the live server.
 *
 * The app was written for a server where nginx serves the pages and proxies /api, /chat ...
 * to the backend on the same origin. GitHub Pages only serves files, so this script (loaded
 * first in every page) rewrites those same-origin calls to the server's public address.
 * The address can change (Cloudflare quick tunnel), so it is read from a small JSON file the
 * server keeps up to date, and cached for the iframe pages.
 *
 * Override for testing: open any page with ?api=https://your-server (saved until ?api=reset).
 */
(function () {
  "use strict";
  if (window.__darlinkPages) return;

  var BACKEND_JSON = "https://alitaxky.icu/darlink/backend.json";
  var STORE_KEY = "darlink-pages-backend";
  var OVERRIDE_KEY = "darlink-pages-backend-override";
  var MAX_AGE_MS = 10 * 60 * 1000;
  var BACKEND_PATH = /^\/(api|chat|personas|profile|distill)(\/|\?|$)|^\/health(\?|$)/;

  function clean(url) {
    url = String(url || "").trim().replace(/\/+$/, "");
    return /^https?:\/\/[^/\s]+$/.test(url) ? url : "";
  }
  function readStore(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (_e) { return null; }
  }
  function writeStore(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (_e) { /* private mode: keep it in memory only */ }
  }

  // ?api=... override (handy for a local backend or a new server)
  try {
    var param = new URLSearchParams(location.search).get("api");
    if (param === "reset") writeStore(OVERRIDE_KEY, null);
    else if (clean(param)) writeStore(OVERRIDE_KEY, { url: clean(param) });
  } catch (_e) { /* old browser */ }

  var override = readStore(OVERRIDE_KEY);
  var cached = readStore(STORE_KEY);
  var base = (override && clean(override.url)) || (cached && clean(cached.url)) || "";
  var fresh = Boolean(override && clean(override.url)) ||
    Boolean(base && cached && Date.now() - (cached.at || 0) < MAX_AGE_MS);
  var isTop = window.top === window;

  function setBase(url) {
    base = url;
    window.DARLINK_API_BASE_URL = url; // read by prototype-engine.js resolveApiUrl()
  }
  if (base) setBase(base);

  var nativeFetch = window.fetch ? window.fetch.bind(window) : null;

  function lookup() {
    if (!nativeFetch) return Promise.resolve(base);
    return nativeFetch(BACKEND_JSON + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        var url = clean(data && data.url);
        if (url && !(override && clean(override.url))) {
          writeStore(STORE_KEY, { url: url, at: Date.now() });
          setBase(url);
        }
        return base;
      })
      .catch(function () { return base; });
  }

  // The top page always checks the address; iframe pages reuse a fresh cached one.
  var ready;
  if (fresh) {
    ready = Promise.resolve(base);
    if (isTop) lookup(); // refresh quietly for the next page
  } else {
    ready = lookup();
  }

  function backendPath(input) {
    var raw = typeof input === "string" ? input : input && input.url ? input.url : String(input || "");
    var u;
    try { u = new URL(raw, location.href); } catch (_e) { return null; }
    if (u.origin !== location.origin || !BACKEND_PATH.test(u.pathname)) return null;
    return u.pathname + u.search + u.hash;
  }
  function toServer(path) { return base ? base + path : path; }

  window.__darlinkPages = {
    ready: ready,
    base: function () { return base; },
    resolve: function (url) { var p = backendPath(url); return p ? toServer(p) : url; },
  };

  if (nativeFetch) {
    window.fetch = function (input, init) {
      var path = backendPath(input);
      if (!path) return nativeFetch(input, init);
      return ready.then(function () {
        var target = toServer(path);
        if (typeof input === "string" || input instanceof URL) return nativeFetch(target, init);
        return nativeFetch(new Request(target, input), init);
      });
    };
  }

  if (window.XMLHttpRequest) {
    var open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var path = backendPath(url);
      if (path) arguments[1] = toServer(path);
      return open.apply(this, arguments);
    };
  }

  if (window.EventSource) {
    var NativeES = window.EventSource;
    var PatchedES = function (url, config) {
      var path = backendPath(url);
      return new NativeES(path ? toServer(path) : url, config);
    };
    PatchedES.prototype = NativeES.prototype;
    ["CONNECTING", "OPEN", "CLOSED"].forEach(function (k) { PatchedES[k] = NativeES[k]; });
    window.EventSource = PatchedES;
  }
})();
