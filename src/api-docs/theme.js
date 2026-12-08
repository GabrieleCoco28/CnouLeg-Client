// Tema chiaro/scuro della documentazione, condiviso con l'app: stessa chiave
// "cnouleg-theme" in localStorage (stesso sito) e, se manca, il tema di sistema.
// Caricato nell'<head>: la classe c'è già prima del primo disegno, senza lampi bianchi.
(function () {
  var KEY = 'cnouleg-theme';
  var root = document.documentElement;
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  function isDark() {
    var saved = localStorage.getItem(KEY);
    return saved ? saved === 'dark-theme' : systemDark.matches;
  }

  // Swagger UI ha già gli stili scuri sotto html.dark-mode
  function apply() {
    var dark = isDark();
    root.classList.toggle('dark-mode', dark);
    var button = document.getElementById('theme-toggle');
    if (button) {
      // Come nell'app: l'icona mostra il tema attuale
      button.innerHTML = dark ? ICON_DARK : ICON_LIGHT;
      button.setAttribute('aria-label', dark ? 'Passa al tema chiaro' : 'Passa al tema scuro');
      button.title = button.getAttribute('aria-label');
    }
  }

  // Icone Material "dark_mode" e "light_mode" (senza caricare il font da Google)
  var ICON_DARK = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M480-120q-150 0-255-105T120-480q0-150 105-255t255-105q14 0 27.5 1t26.5 3q-41 29-65.5 75.5T444-660q0 90 63 153t153 63q55 0 101-24.5t75-65.5q2 13 3 26.5t1 27.5q0 150-105 255T480-120Z"/></svg>';
  var ICON_LIGHT = '<svg viewBox="0 -960 960 960" aria-hidden="true"><path d="M480-280q-83 0-141.5-58.5T280-480q0-83 58.5-141.5T480-680q83 0 141.5 58.5T680-480q0 83-58.5 141.5T480-280ZM200-440H40v-80h160v80Zm720 0H760v-80h160v80ZM440-760v-160h80v160h-80Zm0 720v-160h80v160h-80ZM256-650l-101-97 57-59 96 100-52 56Zm492 496-97-101 53-55 101 97-57 59Zm-98-550 97-101 59 57-100 96-56-52ZM154-212l101-97 55 53-97 101-59-57Z"/></svg>';

  apply();

  document.addEventListener('DOMContentLoaded', function () {
    var button = document.getElementById('theme-toggle');
    button.addEventListener('click', function () {
      localStorage.setItem(KEY, isDark() ? 'light-theme' : 'dark-theme');
      apply();
    });
    apply();
  });

  // Tema cambiato in un'altra scheda (anche nell'app) o nel sistema
  window.addEventListener('storage', function (event) {
    if (event.key === KEY) apply();
  });
  systemDark.addEventListener('change', apply);
})();
