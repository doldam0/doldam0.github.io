// Language switch. All three translations live in the markup; this only picks
// which one is visible. Order of precedence: ?lang= in the URL, the visitor's
// last choice, then the browser language. Without JS the page stays in English.
(function () {
  var LANGS = { en: 'en', ko: 'ko', zh: 'zh-Hans' };
  var root = document.documentElement;

  function stored() {
    try {
      return localStorage.getItem('lang');
    } catch (e) {
      return null;
    }
  }

  function fromBrowser() {
    var prefs = navigator.languages || [navigator.language || 'en'];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i]).toLowerCase().slice(0, 2);
      if (LANGS[code]) return code;
    }
    return 'en';
  }

  function apply(lang) {
    root.setAttribute('data-lang', lang);
    root.setAttribute('lang', LANGS[lang]);
    var buttons = document.querySelectorAll('.langs button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', String(buttons[i].value === lang));
    }
  }

  var fromUrl = new URLSearchParams(location.search).get('lang');
  var initial = LANGS[fromUrl] ? fromUrl : LANGS[stored()] ? stored() : fromBrowser();
  apply(initial);

  document.addEventListener('DOMContentLoaded', function () {
    apply(initial);
    var buttons = document.querySelectorAll('.langs button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function () {
        var lang = this.value;
        apply(lang);
        try {
          localStorage.setItem('lang', lang);
        } catch (e) {}
        var url = new URL(location.href);
        if (lang === 'en') url.searchParams.delete('lang');
        else url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
      });
    }
  });
})();
