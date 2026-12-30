// Landing behaviour: fade-up on scroll, and a play button with a waveform over the plain audio player. Nothing here is needed to read the page. The hero scene is hero.js.
(function () {
  document.documentElement.classList.add('js');
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    document.querySelectorAll('[data-player]').forEach(function (box) {
      var audio = box.querySelector('audio'), ui = box.querySelector('.player-ui'), bars = ui.querySelectorAll('i'), button = ui.querySelector('button');
      audio.hidden = true; ui.hidden = false;
      function paint() {
        var at = audio.duration ? audio.currentTime / audio.duration : 0;
        bars.forEach(function (b, i) { b.classList.toggle('past', at > 0 && i / bars.length < at); });
        if (!audio.paused) requestAnimationFrame(paint);
      }
      button.addEventListener('click', function () { if (audio.paused) audio.play(); else audio.pause(); });
      ['play', 'pause', 'ended'].forEach(function (e) {
        audio.addEventListener(e, function () {
          if (e === 'ended') audio.currentTime = 0;
          ui.classList.toggle('playing', !audio.paused);
          button.setAttribute('aria-label', audio.paused ? 'Hear Millie' : 'Pause');
          paint();
        });
      });
    });
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (still || !('IntersectionObserver' in window)) { items.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (e) { io.observe(e); });
  });
})();
// The footer's keycaps dial the number, one key at a time, each time they come on screen.
(function () {
  var keys = document.getElementById('keys');
  if (!keys || !('IntersectionObserver' in window) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var caps = Array.prototype.slice.call(keys.children), busy = false;
  new IntersectionObserver(function (e) {
    if (!e[0].isIntersecting || busy) return; busy = true;
    caps.forEach(function (k, i) {
      setTimeout(function () { k.classList.add('down'); }, 300 + i * 170);
      setTimeout(function () { k.classList.remove('down'); if (i === caps.length - 1) busy = false; }, 300 + i * 170 + 260);
    });
  }, { threshold: .8 }).observe(keys);
})();
