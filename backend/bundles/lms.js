/* LMSBridge for custom bundles. Added to every page of a custom bundle.
 *
 * The page calls:                       The app sends (as window events):
 *   LMSBridge.ready()                     lms:init   { text, payload, media, theme, mode, language, resumeState }
 *   LMSBridge.submit({ rawScore: 80 })    0-100, or the game's points when its manifest says "scoring": {"type": "points"}    lms:reset  before playing again
 *   LMSBridge.updateProgress(3, 10)       lms:pause, lms:resume, lms:timeup
 *   LMSBridge.updateScore(40)
 *   LMSBridge.saveState({...}), playSound(name), haptic(type), track(event), exitReview(), t(key)
 *
 * On a phone, messages go through the WebView; in the web app and the CMS preview, through the parent frame.
 * ready() is also sent once the page has loaded, so a bundle that never calls it still starts.
 */
(function () {
  if (window.LMSBridge) return;
  var sentReady = false;

  function post(msg) {
    msg.source = 'lms';
    var text;
    try {
      text = JSON.stringify(msg);
    } catch (e) {
      return;
    }
    try {
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
      else if (window.parent && window.parent !== window) window.parent.postMessage(text, '*');
    } catch (e) {}
  }

  function num(v) {
    v = Number(v);
    return isFinite(v) ? v : 0;
  }

  window.LMSBridge = {
    version: 1,
    ready: function () {
      if (sentReady) return;
      sentReady = true;
      post({ type: 'ready' });
    },
    submit: function (result) {
      result = result || {};
      post({
        type: 'submit',
        result: {
          status: result.status === 'expired' || result.status === 'abandoned' ? result.status : 'completed',
          rawScore: Math.max(0, Math.min(1000000, Math.round(num(result.rawScore == null ? 100 : result.rawScore)))),
          timeSpentMs: Math.max(0, Math.round(num(result.timeSpentMs))),
          responses: result.responses && typeof result.responses === 'object' ? result.responses : {},
          metadata: result.metadata && typeof result.metadata === 'object' ? result.metadata : {}
        }
      });
    },
    saveState: function (state) { post({ type: 'saveState', state: state }); },
    track: function (event) { post({ type: 'track', event: event }); },
    playSound: function (sound) { post({ type: 'playSound', sound: String(sound || '') }); },
    haptic: function (kind) { post({ type: 'haptic', hapticType: String(kind || '') }); },
    updateProgress: function (current, total) { post({ type: 'updateProgress', current: num(current), total: num(total) }); },
    updateScore: function (score) { post({ type: 'updateScore', score: num(score) }); },
    exitReview: function () { post({ type: 'exitReview' }); },
    requestAsset: function (name) {
      return Promise.resolve((window.__lms_media || {})[name] || '');
    },
    t: function (key) {
      var text = window.__lms_text || {};
      return Object.prototype.hasOwnProperty.call(text, key) ? text[key] : key;
    }
  };

  // What the app sends to the page.
  window.__lmsReceive = function (msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'init') {
      var d = msg.detail || {};
      window.__lms_text = d.text || {};
      window.__lms_media = d.media || {};
      if (d.theme) document.documentElement.setAttribute('data-theme', d.theme.dark ? 'dark' : 'light');
      if (d.language) document.documentElement.setAttribute('lang', d.language);
      window.dispatchEvent(new CustomEvent('lms:init', { detail: d }));
    } else if (/^lms:(reset|pause|resume|timeup)$/.test(msg.type)) {
      window.dispatchEvent(new CustomEvent(msg.type));
    }
  };
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || typeof e.data !== 'string') return;
    try {
      var m = JSON.parse(e.data);
      if (m && m.source === 'lms-host') window.__lmsReceive(m);
    } catch (err) {}
  });

  window.addEventListener('error', function (e) { post({ type: 'error', text: String(e.message || 'Script error').slice(0, 300) }); });
  window.addEventListener('load', function () { setTimeout(function () { window.LMSBridge.ready(); }, 0); });
})();
