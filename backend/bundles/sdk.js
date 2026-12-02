/* Curiomate activity bridge. Added to every page of an interactive activity.
 *
 *   Curiomate.ready()                        the activity has loaded
 *   Curiomate.progress(0.5)                  how far along the learner is (0 to 1)
 *   Curiomate.complete({ score: 3, total: 4 })  finished; the app shows the result and gives XP
 *   Curiomate.close()                        leave without finishing
 *   Curiomate.user  -> { name, language }    Curiomate.theme -> "light" | "dark"
 */
(function () {
  if (window.Curiomate) return;
  var started = Date.now();
  var finished = false;

  function config() {
    var c = window.__CURIOMATE__ || {};
    var h = {};
    (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) h[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
    });
    return { name: c.name || h.cm_name || '', language: c.language || h.cm_lang || 'en', theme: c.theme || h.cm_theme || 'light' };
  }

  function send(msg) {
    msg.source = 'curiomate';
    var text = JSON.stringify(msg);
    try {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
      else if (window.parent && window.parent !== window) window.parent.postMessage(text, '*');
    } catch (e) {}
  }

  function int(v, lo, hi) {
    v = Math.round(Number(v));
    return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
  }

  window.Curiomate = {
    version: 1,
    get user() { var c = config(); return { name: c.name, language: c.language }; },
    get theme() { return config().theme; },
    ready: function () { send({ type: 'ready' }); },
    progress: function (value) { send({ type: 'progress', value: Math.min(1, Math.max(0, Number(value) || 0)) }); },
    complete: function (result) {
      if (finished) return;
      finished = true;
      result = result || {};
      var total = int(result.total == null ? 1 : result.total, 1, 1000);
      var score = int(result.score == null ? total : result.score, 0, total);
      send({ type: 'complete', score: score, total: total, seconds: Math.round((Date.now() - started) / 1000) });
    },
    close: function () { send({ type: 'close' }); },
    log: function () { send({ type: 'log', text: Array.prototype.slice.call(arguments).join(' ').slice(0, 500) }); }
  };

  window.addEventListener('error', function (e) { send({ type: 'error', text: String(e.message || 'Script error').slice(0, 300) }); });
  document.documentElement.setAttribute('data-theme', config().theme);
})();
