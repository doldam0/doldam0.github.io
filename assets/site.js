// Everything here is an enhancement. With JS off the page is complete, static,
// and in English.
(function () {
  var root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Language ----------------------------------------------------------
  // All three translations live in the markup; this picks the visible one.
  // Order: ?lang= in the URL, the visitor's own choice, then the system
  // language. Until the visitor picks one, the page keeps following the system.
  var LANGS = { en: 'en', ko: 'ko', zh: 'zh-Hans' };
  var TITLES = { en: 'Jinwoo Jang', ko: '장진우 Jinwoo Jang', zh: 'Jinwoo Jang' };

  function stored() {
    try {
      return localStorage.getItem('lang');
    } catch (e) {
      return null;
    }
  }

  function fromSystem() {
    var prefs = navigator.languages && navigator.languages.length
      ? navigator.languages
      : [navigator.language || 'en'];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i]).toLowerCase().split('-')[0];
      if (LANGS[code]) return code;
    }
    return 'en';
  }

  function applyLang(lang) {
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', LANGS[lang]);
    // Demo pages keep their own titles.
    if (location.pathname.indexOf('/demo/') === -1) document.title = TITLES[lang];
    var buttons = document.querySelectorAll('.langs button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].value === lang));
    }
    document.dispatchEvent(new CustomEvent('langchange'));
  }

  var fromUrl = new URLSearchParams(location.search).get('lang');
  var chosen = LANGS[fromUrl] ? fromUrl : LANGS[stored()] ? stored() : null;
  applyLang(chosen || fromSystem());

  window.addEventListener('languagechange', function () {
    if (!chosen) applyLang(fromSystem());
  });

  document.addEventListener('DOMContentLoaded', function () {
    applyLang(chosen || fromSystem());

    var langButtons = document.querySelectorAll('.langs button');
    for (var i = 0; i < langButtons.length; i++) {
      langButtons[i].addEventListener('click', function () {
        chosen = this.value;
        applyLang(chosen);
        try {
          localStorage.setItem('lang', chosen);
        } catch (e) {}
        var url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      });
    }

    menu();
    scrollChrome();
    reveals();
    wordFill();
    cardGlow();
    mixer();
    copyEmail();
  });

  // ---- Menu --------------------------------------------------------------
  function menu() {
    var button = document.getElementById('menu-btn');
    var panel = document.getElementById('menu');
    if (!button || !panel) return;

    function set(open) {
      button.setAttribute('aria-expanded', String(open));
      panel.classList.toggle('is-open', open);
    }

    button.addEventListener('click', function () {
      set(button.getAttribute('aria-expanded') !== 'true');
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a')) set(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') set(false);
    });

    // Mark the section on screen in the menu.
    var links = panel.querySelectorAll('a[href^="#"]');
    var byId = {};
    for (var i = 0; i < links.length; i++) byId[links[i].hash.slice(1)] = links[i];
    if (!('IntersectionObserver' in window)) return;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        for (var id in byId) byId[id].removeAttribute('aria-current');
        if (byId[entry.target.id]) byId[entry.target.id].setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (var id in byId) {
      var section = document.getElementById(id);
      if (section) spy.observe(section);
    }
  }

  // ---- Menu bar hide/show and the progress line --------------------------
  function scrollChrome() {
    var nav = document.getElementById('nav');
    var button = document.getElementById('menu-btn');
    if (!nav) return;
    var last = window.scrollY;
    var ticking = false;

    function update() {
      ticking = false;
      var y = window.scrollY;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      nav.style.setProperty('--progress', max > 0 ? Math.min(1, y / max) : 0);
      var menuOpen = button && button.getAttribute('aria-expanded') === 'true';
      if (!reduceMotion && !menuOpen) {
        if (y > last + 6 && y > 240) nav.classList.add('is-hidden');
        else if (y < last - 6 || y <= 240) nav.classList.remove('is-hidden');
      }
      last = y;
    }

    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    nav.addEventListener('focusin', function () {
      nav.classList.remove('is-hidden');
    });
    update();
  }

  // ---- Scroll reveals ----------------------------------------------------
  function reveals() {
    var items = document.querySelectorAll('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < items.length; i++) items[i].classList.add('in');
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    for (var j = 0; j < items.length; j++) io.observe(items[j]);
  }

  // ---- Words that light up as the paragraph scrolls by -------------------
  function wordFill() {
    var paragraphs = document.querySelectorAll('.fill');
    if (reduceMotion || !paragraphs.length) return;

    function split(p) {
      var text = p.textContent;
      var parts;
      if (p.lang.indexOf('zh') === 0) {
        parts = window.Intl && Intl.Segmenter
          ? Array.from(new Intl.Segmenter('zh', { granularity: 'word' }).segment(text), function (s) { return s.segment; })
          : text.split('');
      } else {
        parts = text.split(/(\s+)/);
      }
      p.setAttribute('aria-label', text);
      p.textContent = '';
      parts.forEach(function (part) {
        if (!part.trim()) {
          p.appendChild(document.createTextNode(part));
          return;
        }
        var span = document.createElement('span');
        span.className = 'w';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = part;
        p.appendChild(span);
      });
    }

    for (var i = 0; i < paragraphs.length; i++) split(paragraphs[i]);

    var ticking = false;
    function update() {
      ticking = false;
      var vh = window.innerHeight;
      for (var i = 0; i < paragraphs.length; i++) {
        var p = paragraphs[i];
        if (!p.offsetParent) continue;
        var rect = p.getBoundingClientRect();
        // 0 when the top reaches 85% of the screen, 1 when the bottom reaches 55%.
        var start = vh * 0.85;
        var end = vh * 0.55 - rect.height;
        var progress = Math.max(0, Math.min(1, (start - rect.top) / (start - end)));
        var words = p.children;
        for (var k = 0; k < words.length; k++) {
          var lit = progress * (words.length + 4) - k;
          words[k].style.setProperty('--o', Math.max(0.45, Math.min(1, lit / 4)));
        }
      }
    }
    function request() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    document.addEventListener('langchange', request);
    update();
  }

  // ---- Card glow follows the pointer -------------------------------------
  function cardGlow() {
    var cards = document.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      cards[i].addEventListener('pointermove', function (e) {
        var rect = this.getBoundingClientRect();
        this.style.setProperty('--mx', (e.clientX - rect.left) + 'px');
        this.style.setProperty('--my', (e.clientY - rect.top) + 'px');
      });
    }
  }

  // ---- The hero: three world models, mixed by where the pointer is -------
  // Each colour field has a home position. The closer the pointer (the
  // "environment") is to a field, the larger its share of the mix. With no
  // pointer, the environment wanders on its own.
  function mixer() {
    var hero = document.querySelector('.hero');
    if (!hero) return;
    var blobs = hero.querySelectorAll('.blob');
    var fills = hero.querySelectorAll('.mix-fill');
    var pcts = hero.querySelectorAll('.mix-pct');
    if (blobs.length !== 3) return;

    var homes = [[0.16, 0.18], [0.84, 0.3], [0.5, 0.92]];
    var env = { x: 0.5, y: 0.5 };
    var pointerAt = 0;
    var weights = [1 / 3, 1 / 3, 1 / 3];
    var shown = weights.slice();
    var visible = true;
    var lastText = 0;

    function target() {
      var raw = homes.map(function (h) {
        var dx = env.x - h[0];
        var dy = env.y - h[1];
        return Math.exp(-Math.sqrt(dx * dx + dy * dy) * 3.2);
      });
      var sum = raw[0] + raw[1] + raw[2];
      return raw.map(function (r) { return r / sum; });
    }

    function render(now) {
      for (var i = 0; i < 3; i++) {
        var driftX = Math.sin(now / 5200 + i * 2.1) * 4;
        var driftY = Math.cos(now / 6100 + i * 1.3) * 4;
        var scale = 0.55 + shown[i] * 1.5;
        blobs[i].style.transform =
          'translate(' + driftX + 'vmax,' + driftY + 'vmax) scale(' + scale.toFixed(3) + ')';
        if (fills[i]) fills[i].style.setProperty('--w', shown[i].toFixed(3));
      }
      if (now - lastText > 120) {
        lastText = now;
        var a = Math.round(shown[0] * 100);
        var b = Math.round(shown[1] * 100);
        var values = [a, b, 100 - a - b];
        for (var k = 0; k < pcts.length; k++) pcts[k].textContent = values[k] + '%';
      }
    }

    if (reduceMotion) {
      render(0);
      return;
    }

    hero.addEventListener('pointermove', function (e) {
      var rect = hero.getBoundingClientRect();
      env.x = (e.clientX - rect.left) / rect.width;
      env.y = (e.clientY - rect.top) / rect.height;
      pointerAt = performance.now();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var was = visible;
        visible = entries[0].isIntersecting;
        if (visible && !was) requestAnimationFrame(frame);
      }).observe(hero);
    }

    function frame(now) {
      if (!visible || document.hidden) return;
      // No recent pointer: let the environment drift by itself.
      if (now - pointerAt > 2500) {
        env.x = 0.5 + Math.sin(now / 3300) * 0.42;
        env.y = 0.5 + Math.cos(now / 4700) * 0.42;
      }
      var goal = target();
      for (var i = 0; i < 3; i++) shown[i] += (goal[i] - shown[i]) * 0.06;
      render(now);
      requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && visible) requestAnimationFrame(frame);
    });
    requestAnimationFrame(frame);
  }

  // ---- Copy the email address --------------------------------------------
  function copyEmail() {
    var button = document.getElementById('copy-email');
    if (!button) return;
    if (!navigator.clipboard) {
      button.hidden = true;
      return;
    }
    var timer;
    button.addEventListener('click', function () {
      navigator.clipboard.writeText(button.getAttribute('data-email')).then(function () {
        button.classList.add('is-copied');
        clearTimeout(timer);
        timer = setTimeout(function () {
          button.classList.remove('is-copied');
        }, 2000);
      });
    });
  }
})();
