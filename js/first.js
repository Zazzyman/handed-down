// Runs before anything is drawn, so the app opens straight onto the right cover with no white flash.
(function () {
  var root = document.documentElement;
  var look = null;
  var last = 0;
  try { look = JSON.parse(localStorage.getItem('handed-down:look')); last = +localStorage.getItem('handed-down:opened') || 0; } catch (e) { /* first time, or storage is off */ }
  var dark = matchMedia('(prefers-color-scheme: dark)').matches;
  var set = function (o) { for (var k in o) if (/^--[a-z0-9-]+$/.test(k)) root.style.setProperty(k, o[k]); };
  if (look) {
    dark = look.look === 'dark' || (look.look !== 'light' && dark);
    set(look.cloth);
    set(dark ? look.dark : look.light);
    root.dataset.text = look.text;
    root.style.setProperty('--book-title', JSON.stringify(String(look.title)));
    root.style.setProperty('--title-size', String(+look.size || 1));
  }
  root.dataset.theme = dark ? 'dark' : 'light';
  // The whole opening plays once a day. After that the cover just swings open, and if she's going
  // straight back to something (a step she was cooking, a present, a recipe) it stays out of the way.
  var where = location.hash.replace(/^#\/?/, '');
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches || (look && look.scenes === 'off');
  var today = new Date().toDateString() === new Date(last).toDateString();
  root.dataset.opening = calm || (where && where !== 'install') ? 'none' : today ? 'quick' : 'full';
})();
