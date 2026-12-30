// Hero scene. The window beside the title plays two real flows from the product, a call that ends in a text to Joshua
// and an outbound errand, lighting four stages in turn while a status strip prints what is happening. It waits while
// the hero is off screen or the round button has paused it. Reduced motion gets a still scene.
(function () {
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var el = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  // the words are the ones in the real test call and the real outbound example
  var SCENES = [
    { cmd: 'call +1 604 262 1424', file: 'call, +1 604 262 1424', stages: ['ring', 'answer', 'listen', 'text'], beats: [
      { s: 0, say: 'ringing' },
      { s: 1, say: 'picked up' },
      { s: 2, say: 'listening', head: 'Call, 3:43 PM', text: 'Hi, this is Dave from Fraser Valley Plumbing. Can you tell Joshua we can come Friday at 10 to fix the leak? My number is 604 555 0199.' },
      { s: 3, say: 'texted to Joshua', head: 'Text to Joshua, 3:44 PM', mine: true, text: 'Call from +16045550199: Hi, this is Dave from Fraser Valley Plumbing. Can you tell Joshua, we can come Friday at 10 to fix the leak...' }
    ] },
    { cmd: 'text it: call', file: 'text, +1 604 262 1424', stages: ['queue', 'dial', 'hold', 'text'], beats: [
      { s: 0, say: 'queued', head: 'You', mine: true, text: 'call +18005551234 get my phone bill down from $120' },
      { s: 1, say: 'dialing' },
      { s: 2, say: 'on hold, working the phone menu' },
      { s: 3, say: 'texting you the outcome' }
    ] }
  ];

  var board = document.getElementById('board'), card = document.querySelector('.hero-card');
  var cmd = document.getElementById('rCmd'), said = document.getElementById('rSaid');
  if (!board || !cmd || !said) return;
  var ed = board.appendChild(el('div', 'ed')), bar = ed.appendChild(el('div', 'ed-bar')), stages = [];
  bar.appendChild(el('i')); bar.appendChild(el('i')); bar.appendChild(el('i'));
  var file = bar.appendChild(el('b'));
  var st = bar.appendChild(el('span', 'stages'));
  for (var i = 0; i < 4; i++) stages.push(st.appendChild(el('span')));
  var thread = ed.appendChild(el('div', 'thread')), out = ed.appendChild(el('pre', 'ed-out'));

  var onscreen = true, paused = false;
  if ('IntersectionObserver' in window && card) new IntersectionObserver(function (es) { onscreen = es[0].isIntersecting; }).observe(card);
  var awake = function () { return (document.hidden || !onscreen || paused) ? wait(300).then(awake) : Promise.resolve(); };

  var pause = document.getElementById('hero-pause');
  if (pause && card && !still) {
    pause.hidden = false;
    pause.addEventListener('click', function () {
      paused = !paused; card.classList.toggle('paused', paused);
      pause.setAttribute('aria-label', paused ? 'Play the scene' : 'Pause the scene');
    });
  }

  function lit(n) { stages.forEach(function (s, i) { s.className = i < n ? 'done' : i === n ? 'on' : ''; }); }
  function say(sc, lines) { out.textContent = ''; out.appendChild(el('b', '', '$ ' + sc.cmd)); out.appendChild(document.createTextNode(lines.length ? '\n' + lines.join('\n') : '')); }
  function bubble(b) {
    if (b.head) thread.appendChild(el('p', 'when', b.head));
    return thread.appendChild(el('p', 'bub' + (b.mine ? ' r' : ''), ''));
  }

  function play(sc) {
    file.textContent = sc.file; thread.textContent = ''; lit(-1); cmd.textContent = sc.cmd; said.textContent = '';
    stages.forEach(function (s, i) { s.textContent = sc.stages[i]; });
    var lines = [];
    if (still) {
      sc.beats.forEach(function (b) { if (b.text) bubble(b).textContent = b.text; if (b.say) lines.push(b.say); });
      lit(4); say(sc, lines.slice(-3)); said.textContent = lines[lines.length - 1]; return Promise.resolve();
    }
    say(sc, lines);
    return sc.beats.reduce(function (p, b) {
      return p.then(awake).then(function () {
        lit(b.s); lines.push(b.say); say(sc, lines.slice(-3)); said.textContent = b.say + '...';
        if (!b.text) return wait(900);
        var node = bubble(b); node.classList.add('typing'); var q = wait(200);
        b.text.split('').forEach(function (ch) { q = q.then(awake).then(function () { node.textContent += ch; return wait(ch === ' ' ? 10 : 14 + Math.random() * 16); }); });
        return q.then(function () { node.classList.remove('typing'); return wait(700); });
      });
    }, Promise.resolve()).then(function () { lit(4); said.textContent = lines[lines.length - 1]; return wait(3400); });
  }
  if (still) play(SCENES[0]);
  else (function loop(i) { play(SCENES[i % SCENES.length]).then(awake).then(function () { loop(i + 1); }); })(0);
})();
