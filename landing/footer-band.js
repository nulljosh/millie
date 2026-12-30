// The footer's handset, a symbol in one ink: every square is wholly ink or wholly paper, so it sits in the page and not
// on it. It rings twice, rests, and rings again; the circles go out from it; the dots lean away from the pointer.
// 30 pictures a second, only while on screen; under prefers-reduced-motion one still picture. No WebGL: no band.
(function () {
  var box = document.querySelector('.foot-landscape'), canvas = box && box.querySelector('canvas');
  var gl = canvas && canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return;
  var FRAG = [
    'precision highp float;',
    'uniform vec2 res; uniform float time; uniform float grow; uniform vec3 paper; uniform vec3 ink; uniform sampler2D img; uniform vec3 mouse;',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float b2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }',
    'float b8(vec2 a) { return b2(0.25 * a) * 0.0625 + b2(0.5 * a) * 0.25 + b2(a); }',   // Bayer's 8 by 8, without a table
    'float at(vec2 t) { return (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) ? 0.0 : texture2D(img, t).r; }',
    'void main() {',
    '  vec2 id = floor(gl_FragCoord.xy), n = res;',
    '  float high = min(n.y * 0.62, n.x * 0.5);',                                                         // the handset, in dots
    '  float ph = mod(time, 4.6);',                                                       // ring, ring, rest
    '  float bell = smoothstep(0.0, 0.12, ph) * smoothstep(1.0, 0.85, ph) + smoothstep(1.35, 1.47, ph) * smoothstep(2.35, 2.2, ph);',
    '  vec2 c = id + 0.5 - n * vec2(0.5, 0.52); c.y -= sin(time * 0.8) * 1.4;',            // it floats
    '  float ang = sin(time * 40.0) * 0.075 * bell, ca = cos(ang), sa = sin(ang);',        // and shakes while it rings
    '  vec2 q0 = c / high, q = vec2(q0.x * ca - q0.y * sa, q0.x * sa + q0.y * ca);',
    '  vec2 m = (id + 0.5) - mouse.xy; float md = length(m);',
    '  float push = mouse.z * exp(-md * md / 260.0);',
    '  vec2 bend = push * normalize(m + 0.001) * 0.035;',                                 // the dots lean away from the pointer
    // coming together: each dot has its own moment, from the middle out, and drifts in from below
    '  float when = hash(id) * 0.55 + length(q0) * 0.35, here = smoothstep(when, when + 0.12, grow * 1.3);',
    '  vec2 t = (q - bend) + 0.5; t.y += (1.0 - here) * 0.10;',
    '  float solid = step(0.5, at(t)), th = b8(id) + 0.008, e = 1.0 / high;',
    '  float inner = min(min(at(t + vec2(e, 0.0)), at(t - vec2(e, 0.0))), min(at(t + vec2(0.0, e)), at(t - vec2(0.0, e))));',
    '  float edge = solid * step(inner, 0.5);',
    // its own shade, and a soft light going round it
    '  float light = sin(q.x * 3.4 + q.y * 2.2 - time * 0.9);',
    '  float body = step(th, 0.66 - 0.24 * light + push * 0.5) * solid;',
    // outside: circles going out, dithered, louder while it rings, gone before the edge
    '  float d = length(q0);',
    '  float wave = pow(0.5 + 0.5 * cos((d * 2.4 - time * 0.42) * 6.2832), 5.0) * exp(-(d - 0.5) * 0.9) * (0.26 + 0.3 * bell) * smoothstep(0.52, 0.8, d);',
    '  vec2 uv = id / n; float rim = smoothstep(0.01, 0.2, uv.x) * smoothstep(0.99, 0.8, uv.x) * smoothstep(0.01, 0.2, uv.y) * smoothstep(0.99, 0.8, uv.y);',
    '  float ring = mouse.z * exp(-md * 0.09) * pow(0.5 + 0.5 * cos(md * 0.45 - time * 7.0), 3.0) * 0.5;',
    '  float air = step(th, (wave + ring) * rim * smoothstep(0.5, 1.0, grow)) * (1.0 - solid);',
    '  float on = max(max(edge, body), air);',
    '  on *= step(0.5, here + (1.0 - solid));',
    '  gl_FragColor = vec4(mix(paper, ink, on), 1.0);',
    '}'].join('\n');
  var VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  var prog = gl.createProgram();
  [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (t) {
    var sh = gl.createShader(t[0]); gl.shaderSource(sh, t[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
  });
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var at = {}; ['res', 'time', 'grow', 'paper', 'ink', 'img', 'mouse'].forEach(function (n) { at[n] = gl.getUniformLocation(prog, n); });

  // the mark, drawn once from the icon's own path: white on black, read as one channel
  var mark = document.createElement('canvas'); mark.width = mark.height = 256;
  var mc = mark.getContext('2d'); mc.fillStyle = '#000'; mc.fillRect(0, 0, 256, 256);
  mc.translate(20, 20); mc.scale(9, 9); mc.fillStyle = '#fff';
  mc.fill(new Path2D('M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z'));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mark);
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.uniform1i(at.img, 0);

  function rgb(css) {
    var c = document.createElement('canvas').getContext('2d'); c.fillStyle = css; var h = c.fillStyle;
    if (h.charAt(0) === '#') return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; });
    return (h.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(function (n) { return +n / 255; });
  }
  function colours() {
    var cs = getComputedStyle(document.documentElement);
    gl.uniform3fv(at.paper, rgb(cs.getPropertyValue('--bg').trim() || '#f5f6f8')); gl.uniform3fv(at.ink, rgb(cs.getPropertyValue('--accent').trim() || '#0847c4'));
  }
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, raf = 0, on = false, last = 0, t = still ? 3 : 0, grow = still ? 1 : 0;
  var ptr = { x: -999, y: -999, to: 0, z: 0 };
  function draw() {
    var w = Math.ceil(box.clientWidth / 3), h = Math.ceil(box.clientHeight / 3);   // in dots, each drawn 3 px wide
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; canvas.style.width = w * 3 + 'px'; canvas.style.height = h * 3 + 'px'; }
    gl.viewport(0, 0, w, h); gl.uniform2f(at.res, w, h); gl.uniform1f(at.time, t); gl.uniform1f(at.grow, grow);
    gl.uniform3f(at.mouse, ptr.x / 3, h - ptr.y / 3, ptr.z);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) {
    raf = on && !still ? requestAnimationFrame(loop) : 0;
    if (now - last < 30) return;
    var dt = Math.min(.1, (now - last) / 1000); last = now;
    t += dt; grow = Math.min(1, grow + dt / 1.8); ptr.z += (ptr.to - ptr.z) * Math.min(1, dt * 6);
    draw();
  }
  // nothing here takes a click: the page reports where the pointer is
  if (!still) addEventListener('pointermove', function (e) {
    if (!on) return; var b = box.getBoundingClientRect(); ptr.to = e.clientY > b.top && e.clientY < b.bottom ? 1 : 0; if (ptr.to) { ptr.x = e.clientX - b.left; ptr.y = e.clientY - b.top; }
  }, { passive: true });
  colours(); box.classList.add('live'); draw();
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) {
    on = e[0].isIntersecting; cancelAnimationFrame(raf); if (!on) return;
    last = performance.now(); raf = requestAnimationFrame(loop);
  }, { rootMargin: '0px 0px -12% 0px' }).observe(box);
  addEventListener('resize', draw);
  if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { colours(); draw(); });
})();
