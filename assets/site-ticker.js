/* ZAHA Lab shared site ticker — slim bottom banner for UK sites only.
   One shared script + one shared config (site-ticker-config.js) live on zahalab.com.
   Timing rule: the ticker is rendered immediately in the same fixed bottom slot as the
   cookie consent bar, with a lower z-index, so the cookie bar sits on top of it. When
   the bar is dismissed (Accept or Decline) the ticker is revealed from behind it. If no
   cookie bar is shown (consent already stored), the ticker shows immediately.
   No external requests. */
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

  var reduced = false;
  try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var rotateMs = CFG.rotateMs || 5000;
  var idx = 0, paused = false, hoverPaused = false, tapPaused = false;
  var rotateTimer = null, watchTimer = null;
  var bar, inner, link, closeBtn;

  var css = [
    '.zt-bar{position:fixed;left:0;right:0;bottom:0;z-index:2147482999;background:#0b1220;color:#fff;',
    'height:calc(40px + env(safe-area-inset-bottom,0px));padding-bottom:env(safe-area-inset-bottom,0px);',
    'box-sizing:border-box;display:flex;align-items:center;overflow:hidden;',
    'font:15px/1.25 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;',
    'box-shadow:0 -2px 12px rgba(0,0,0,.28);-webkit-tap-highlight-color:transparent}',
    '.zt-bar.zt-await{visibility:hidden}',
    '.zt-view{flex:1 1 auto;min-width:0;height:40px;overflow:hidden;position:relative;display:flex;align-items:center;justify-content:center;padding:0 8px;box-sizing:border-box}',
    '.zt-inner{display:inline-block;white-space:nowrap;will-change:transform;',
    'animation:zt-scroll var(--zt-dur,16s) linear infinite;color:#fff;font-weight:700;letter-spacing:.01em;font-size:15px;position:relative}',
    '.zt-inner a{color:#fff;text-decoration:none;border-bottom:1px solid rgba(255,255,255,.45)}',
    '.zt-inner a:hover,.zt-inner a:focus-visible{border-bottom-color:#fbbf24;color:#fde68a}',
    '.zt-bar.zt-paused .zt-inner{animation-play-state:paused}',
    '.zt-close{flex:0 0 34px;width:34px;height:40px;border:0;margin:0;padding:0;background:transparent;',
    'color:#fff;font-size:22px;line-height:1;cursor:pointer;opacity:.9;touch-action:manipulation}',
    '.zt-close:hover,.zt-close:focus-visible{opacity:1;color:#fde68a;outline:2px solid #fde68a;outline-offset:-3px}',
    '@keyframes zt-scroll{0%{transform:translateX(var(--zt-start,0px))}50%{transform:translateX(var(--zt-end,0px))}100%{transform:translateX(var(--zt-start,0px))}}',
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
    // centre the line: offset by half the viewport minus half the text width, then scroll
    // smoothly across the full width from right to left.
    var view = bar ? bar.querySelector('.zt-view') : null;
    var tw = inner.offsetWidth || 0;
    var vw = view ? view.clientWidth : window.innerWidth;
    if (reduced || !tw || tw >= vw - 12) {
      // Fits on one line: centre it statically (no drift needed).
      inner.style.animation = 'none';
      inner.style.transform = 'translateX(0)';
    } else {
      // Too wide for the viewport: centred gentle drift from centre to slightly left.
      var centre = Math.round((vw - tw) / 2);
      inner.style.setProperty('--zt-start', centre + 'px');
      inner.style.setProperty('--zt-end', Math.round(centre - Math.min(40, Math.max(12, tw * 0.04))) + 'px');
      inner.style.transform = 'translateX(var(--zt-start))';
    }
  }
  function reserveSpace() {
    if (!bar) return;
    var h = bar.offsetHeight || 36;
    document.documentElement.style.setProperty('--zt-h', h + 'px');
  }
  function startRotation() {
    if (rotateTimer) return;
    rotateTimer = setInterval(function () {
      if (paused) return;
      setMessage(idx + 1, !reduced);
      reserveSpace();
    }, rotateMs);
  }
  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch (e) {}
    if (rotateTimer) clearInterval(rotateTimer);
    if (watchTimer) clearInterval(watchTimer);
    if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    document.documentElement.classList.remove('zt-visible');
    document.documentElement.style.removeProperty('--zt-h');
  }

  function init() {
    if (!document.body) return;
    setMessage(0, false);
    document.documentElement.classList.add('zt-visible');
    reserveSpace();
    window.addEventListener('resize', reserveSpace);
    if (hasConsent()) {
      // No cookie bar will render; ticker is revealed immediately.
      startRotation();
      return;
    }
    // First visit: cookie bar is coming. Keep the ticker rendered underneath it.
    // Hide for the first few frames while the cookie bar slides in, then the bar
    // covers it (lower z-index) and removal simply reveals the ticker.
    bar.classList.add('zt-await');
    var tries = 0;
    watchTimer = setInterval(function () {
      var cb = document.querySelector('.lgc-wrap');
      if (!cb || cb.classList.contains('lgc-in')) {
        clearInterval(watchTimer); watchTimer = null;
        bar.classList.remove('zt-await');
        startRotation();
      } else if (++tries > 40) {
        // No bar arrived: show rather than stay invisible.
        clearInterval(watchTimer); watchTimer = null;
        bar.classList.remove('zt-await');
        startRotation();
      }
    }, 40);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
