/* ZAHA Lab shared site ticker — slim bottom banner for UK sites only.
   One shared script + one shared config (site-ticker-config.js) live on zahalab.com.
   Behaviour: waits for the existing cookie consent choice, reuses its localStorage flag,
   sits in the same bottom slot, alternates messages, pauses on hover/tap, honours
   prefers-reduced-motion, remembers dismissal, and reserves space so it never covers
   footer links or the affiliate disclosure. No external requests. */
(function () {
  var CFG = window.ZAHA_TICKER_CONFIG;
  if (!CFG || !CFG.sites || !CFG.messages) return;
  var host = (location.hostname || '').replace(/^www\./i, '').toLowerCase();
  var siteCfg = CFG.sites[host];
  if (!siteCfg) return; // safety: only configured UK hosts run this
  var consentKey = typeof siteCfg === 'string' ? siteCfg : (siteCfg.consentKey || '');
  if (!consentKey) return;
  var DISMISS_KEY = 'zaha_site_ticker_dismissed_v1';
  try { if (localStorage.getItem(DISMISS_KEY) === '1') return; } catch (e) {}

  function excluded(m) {
    var list = m.exclude || [];
    for (var i = 0; i < list.length; i++) {
      var h = String(list[i]).toLowerCase();
      if (host === h || host.slice(-(h.length + 1)) === '.' + h) return true;
    }
    return false;
  }
  var messages = (CFG.messages || []).filter(function (m) { return m && m.text && m.url && !excluded(m); });
  if (!messages.length) return;

  function withUtm(raw) {
    try {
      var u = new URL(raw, location.href);
      u.searchParams.set('utm_source', host);
      u.searchParams.set('utm_medium', 'ticker');
      return u.toString();
    } catch (e) {
      var sep = raw.indexOf('?') === -1 ? '?' : '&';
      var hash = raw.indexOf('#');
      var base = hash === -1 ? raw : raw.slice(0, hash);
      var frag = hash === -1 ? '' : raw.slice(hash);
      return base + sep + 'utm_source=' + encodeURIComponent(host) + '&utm_medium=ticker' + frag;
    }
  }
  function hasConsent() {
    try { return !!localStorage.getItem(consentKey); } catch (e) { return false; }
  }
  function barPresent() {
    var el = document.querySelector('.lgc-wrap');
    return !!(el && document.body && document.body.contains(el));
  }

  var reduced = false;
  try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var rotateMs = CFG.rotateMs || 5000;
  var idx = 0, shown = false, paused = false, hoverPaused = false, tapPaused = false;
  var rotateTimer = null, consentTimer = null, barWait = null;
  var bar, inner, link, closeBtn;

  var css = [
    '.zt-bar{position:fixed;left:0;right:0;bottom:0;z-index:2147482999;background:#0b1220;color:#fff;',
    'height:calc(36px + env(safe-area-inset-bottom,0px));padding-bottom:env(safe-area-inset-bottom,0px);',
    'box-sizing:border-box;display:flex;align-items:center;overflow:hidden;',
    'font:14px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
    'box-shadow:0 -2px 12px rgba(0,0,0,.28);-webkit-tap-highlight-color:transparent}',
    '.zt-view{flex:1 1 auto;min-width:0;height:36px;overflow:hidden;position:relative;display:flex;align-items:center}',
    '.zt-inner{display:inline-block;white-space:nowrap;padding-left:100%;will-change:transform;',
    'animation:zt-scroll var(--zt-dur,16s) linear infinite;color:#fff;font-weight:600;letter-spacing:.01em}',
    '.zt-inner a{color:#fff;text-decoration:none;border-bottom:1px solid rgba(255,255,255,.45)}',
    '.zt-inner a:hover,.zt-inner a:focus-visible{border-bottom-color:#fbbf24;color:#fde68a}',
    '.zt-bar.zt-paused .zt-inner{animation-play-state:paused}',
    '.zt-close{flex:0 0 34px;width:34px;height:36px;border:0;margin:0;padding:0;background:transparent;',
    'color:#fff;font-size:22px;line-height:1;cursor:pointer;opacity:.9;touch-action:manipulation}',
    '.zt-close:hover,.zt-close:focus-visible{opacity:1;color:#fde68a;outline:2px solid #fde68a;outline-offset:-3px}',
    '.zt-close[aria-label]{letter-spacing:0}',
    '@keyframes zt-scroll{from{transform:translateX(0)}to{transform:translateX(-100%)}}',
    '@media (prefers-reduced-motion:reduce){.zt-inner{animation:none!important;padding-left:12px;',
    'white-space:normal;display:block;line-height:1.2;max-height:36px;overflow:hidden;padding-right:8px}',
    '.zt-bar{height:auto;min-height:36px}}',
    'html.zt-visible body{padding-bottom:var(--zt-h,36px)!important}'
  ].join('');
  var style = document.createElement('style');
  style.id = 'zt-style';
  style.textContent = css;
  document.head.appendChild(style);

  function applyPause() {
    paused = hoverPaused || tapPaused;
    if (bar) bar.classList.toggle('zt-paused', paused);
  }
  function setMessage(i, restart) {
    idx = ((i % messages.length) + messages.length) % messages.length;
    var m = messages[idx];
    var href = withUtm(m.url);
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'zt-bar';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Site announcement');
      bar.innerHTML = '<div class="zt-view"><span class="zt-inner"></span></div>' +
                      '<button class="zt-close" type="button" aria-label="Dismiss announcement">&times;</button>';
      (document.body || document.documentElement).appendChild(bar);
      inner = bar.querySelector('.zt-inner');
      closeBtn = bar.querySelector('.zt-close');
      bar.addEventListener('mouseenter', function () { hoverPaused = true; applyPause(); });
      bar.addEventListener('mouseleave', function () { hoverPaused = false; applyPause(); });
      bar.addEventListener('touchstart', function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('.zt-close')) return;
        tapPaused = !tapPaused; applyPause();
      }, { passive: true });
      bar.addEventListener('focusin', function () { hoverPaused = true; applyPause(); });
      bar.addEventListener('focusout', function () { hoverPaused = false; applyPause(); });
      closeBtn.addEventListener('click', dismiss);
    }
    // Build the link and text safely (textContent)
    inner.textContent = '';
    link = document.createElement('a');
    link.href = href;
    link.target = '_self';
    link.rel = 'noopener';
    link.textContent = m.text;
    inner.appendChild(link);
    if (restart && !reduced) {
      inner.style.animation = 'none';
      void inner.offsetWidth;
      inner.style.animation = '';
    }
    var chars = m.text.length;
    inner.style.setProperty('--zt-dur', Math.max(11, Math.min(26, chars * 0.19)) + 's');
  }
  function reserveSpace() {
    if (!bar) return;
    var h = bar.offsetHeight || 36;
    document.documentElement.style.setProperty('--zt-h', h + 'px');
  }
  function show() {
    if (shown || !document.body) return;
    shown = true;
    setMessage(0, false);
    document.documentElement.classList.add('zt-visible');
    reserveSpace();
    window.addEventListener('resize', reserveSpace);
    if (reduced) {
      // static text, alternating without motion
      rotateTimer = setInterval(function () {
        if (paused) return;
        setMessage(idx + 1, false);
        reserveSpace();
      }, rotateMs);
    } else {
      rotateTimer = setInterval(function () {
        if (paused) return;
        setMessage(idx + 1, true);
        reserveSpace();
      }, rotateMs);
    }
    if (rotateTimer && rotateTimer.unref) rotateTimer.unref();
  }
  function showWhenReady(delay) {
    setTimeout(function () {
      if (barPresent()) {
        if (barWait) clearInterval(barWait);
        var tries = 0;
        barWait = setInterval(function () {
          tries++;
          if (!barPresent() || tries > 80) {
            clearInterval(barWait); barWait = null;
            if (!barPresent()) show();
          }
        }, 100);
      } else {
        show();
      }
    }, delay || 0);
  }
  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
    if (rotateTimer) clearInterval(rotateTimer);
    if (barWait) clearInterval(barWait);
    if (consentTimer) clearInterval(consentTimer);
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    document.documentElement.classList.remove('zt-visible');
    document.documentElement.style.removeProperty('--zt-h');
  }

  function init() {
    if (hasConsent()) {
      // Returning visitor: consent flag exists, so cookie bar will not render; show at once.
      showWhenReady(0);
      return;
    }
    // First visit: wait for the cookie bar's own consent:change event (or its saved flag).
    document.addEventListener('consent:change', function () {
      showWhenReady(380);
    });
    consentTimer = setInterval(function () {
      if (hasConsent() && !shown) showWhenReady(380);
    }, 600);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
