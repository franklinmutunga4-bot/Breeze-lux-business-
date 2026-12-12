/* Keeps the side menu glued to the bottom of the header, whatever the header is doing.
   It measures where the menu and the header bar really are on screen and corrects any gap. */
(function () {
  var header = document.querySelector('.site-header');
  if (!header) return;
  var drawer = header.querySelector('.mobile-menu');
  var bar = header.querySelector('.main-bar');
  if (!drawer || !bar) return;

  var toggle = document.getElementById('menu-toggle');

  function fit() {
    if (toggle && !toggle.checked) return;     // only matters while the menu is open
    if (drawer.offsetParent === null) return; // hidden on desktop
    drawer.style.top = '100%';
    var gap = drawer.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
    if (Math.abs(gap) > 1) drawer.style.top = 'calc(100% - ' + gap + 'px)';
  }

  if (toggle) toggle.addEventListener('change', fit);

  header.addEventListener('transitionend', fit);
  window.addEventListener('resize', fit);
  window.addEventListener('scroll', function () { requestAnimationFrame(fit); }, { passive: true });

  if (window.MutationObserver) {
    new MutationObserver(fit).observe(header, { attributes: true, attributeFilter: ['class'] });
  }

  fit();
})();
