/* ViviHub admin: the brand intro (SPEC 9.0, CONTRACTS 5.8). Owner: fx. Replaces the placeholder.
   Two looks share one overlay, lock-up, hand-off and contract; every play picks one at random:
     ribbons  two satin ribbons counter-rotate, then wind into the two arrows        (Canvas2D)
     strands  a blue/green vortex of fine strands pours into the arrows' lanes        (WebGL2)
   Shared: the harbour-ink ground, the glass lock-up ("ViviHub" in Sora, no tagline on the website, in
   Atkinson), the hand-off onto the page's mark ([data-vh-intro-target], else the top-bar mark; with
   no visible target the lock-up dissolves into the ground), skip, the 2.8 s cap, reduced motion.

     window.ViviIntro = {
       duration, variants: ['ribbons', 'strands'], last,
       play(variant | { target, variant }) -> Promise   resolves once the overlay has left the DOM
       skip()                                           fly or fade out from the current frame (200 ms)
       seek(seconds, variant, { target }) -> Promise    frozen frame for screenshots and tests
       stop()                                           remove at once, no animation
     }

   Contract kept from the placeholder: admin-head.js decides before first paint (html.vh-intro) and
   fx.css paints that first frame (plain ink, the same pixels as t = 0; the rules were fx-intro.css).
   admin-head.js loads this file only when the intro plays (async; window.ViviIntro exists only on
   those page views). This script plays when html.vh-intro is set and the page is young (< 1.5 s),
   starting at DOMContentLoaded at the earliest, adds html.vh-intro-on once its overlay is up,
   and at the end removes vh-intro / vh-intro-on and adds vh-intro-done. Events on document:
   vh:intro-start { variant } and vh:intro-end { skipped, variant }. The overlay is aria-hidden and
   pointer-events:none: pointerdown, keydown, wheel, touchmove and scroll skip it without being
   consumed, and focus is never moved or trapped. ?intro=ribbons|strands forces one look.
   CSP: no inline code or style attributes (CSSOM only), no eval, no workers, no network. GSAP and
   CustomEase are used when loaded (timeline + brand eases); without them the same tracks run on a
   built-in evaluator. WebGL2 is asked for with failIfMajorPerformanceCaveat: software rendering or
   no WebGL2 sends the strands pick to ribbons, as does a context lost before the mark has formed. */
(function (w, doc) {
  'use strict';
  if (w.ViviIntro) return;
  var root = doc.documentElement;
  var PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
  function now() { return w.performance.now(); }

  /* ---------------- timing (seconds unless noted) ---------------- */
  var TOTAL = 2.65;            // swirl -> mark formed (1.12) -> lock-up -> hold -> hand-off
  var FORM = 1.12;             // both looks have formed the exact mark by here
  var HANDOFF = 2.28;          // the hand-off starts (hold ~2.04 -> 2.28, lock-up complete from ~1.9)
  var HARD_MS = 2800;          // the overlay is gone by then, counted from the play() call
  var SLACK = 0.12;            // the clock may start at the first frame after set-up, at most this late
  var LATE_MS = 1500;          // auto-start does not play on a page older than this
  var QUICK = 0.2;             // skip: from the current frame to gone
  var RM_HOLD = 600, RM_FADE = 240;   // reduced motion (ms): the static lock-up, then a fade
  var LIST = ['ribbons', 'strands'];
  var SKIP_ON = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'];

  /* ---------------- the mark (exact 1dp paths, relative l-commands) ---------------- */
  var VB = [57.128, 28.682, 905.724, 771.668], ASPECT = VB[3] / VB[2];
  var PATHS = [
    'M281.5,568.8l-9.4-14.3-6.9-12-7.1-14-4.9-11-5.1-13-4.9-15-3.1-11-2.9-13-2-11-2.1-15-1.1-14-.2-20 .3-13 1.1-13 2.1-15 2.9-15 4-16 3-10 5-14 5-12 5.2-11 6.8-13 9.1-15 8.9-13 6.9-9 10.1-12 9.3-9.8 14-13.5 12-10.1 9-6.9 13-9 13-7.9 13-7.1 13-6.1 14-5.8 11-4 13-4 16-4 16-3 16-2.1 14-1.1 18-.3 154,.4 131,.7 .7-.4 .2-1 .4-80 .7-.8 138.6,133.8 .8,1-140.4,133.3-.6-.3-.2-1 .3-80-.5-.7-61-.6-156-.4-74-.4-13,.7-10,1.2-11,2-8,1.9-7,2-9,3-10,4-9,4.3-9,4.8-11,6.9-11,8.1-8,6.8-8.6,8.4-5.7,6-9,11-6.9,10-6.1,10-6.1,12-3.8,9-3.9,11-3.2,11-2,9-2.1,14-.9,13 0,13 1,13 1.9,13 2.2,10 2.8,10 3.1,9 5.1,12 5,10 4,7 3.8,6 7.1,10 4,5 7,8 9.3,9.3 7,6.1 10,7.7 9,6.2 10,5.8 9.6,4.9-.6,.4-64-.1-91-.6z',
    'M77.1,645.5l140.4-133.3 .7,.3 .1,1-.3,80 .5,.7 61,.6 156,.4 74,.4 12-.7 10-1.1 7-1.1 9-1.9 11-3 9-3 10-4 14-6.9 12-7.1 10-7 11-9 6.6-6.3 8.6-9 9-11 7-10 6.1-10 6.1-12 3.8-9 4.2-12 2.8-10 2.2-10 2-13 .9-13 0-12-1-14-1.1-8-1.8-10-2-8-2.1-7-3.1-9-5.9-14-7-13-4.9-8-7.2-10-3.9-5-7.1-8-9.2-9.2-7-6.2-9-7-10-6.8-10-5.9-9.6-4.9 .6-.4 5-.1 150,.8 1.3,.7 6,9 6.1,10 5,9 6,12 4.9,11 5.1,13 4.9,15 3.1,11 2.9,13 2.1,11 2,15 1,13 .3,20-.3,14-1.1,13-1.9,14-2.2,12-3,13-4,14-4.8,14-5.2,13-6.1,13-5.7,11-7,12-7.2,11-7.9,11-8,10-6.9,8-11.5,12-10.9,10.3-12,10.1-9,6.9-10,7-11,7-14,7.9-10,5-16,7.1-16,5.9-13,4-12,3.1-15,3.1-12,1.9-9,1.1-10,.8-15,.5-161-.4-131-.7-.7,.4-.2,1-.4,80-.7,.9-138.7-133.9z'
  ];
  var FLAT = ['#29ABDF', '#149348'];                      // the page's own mark (admin.css .m-blue/.m-green)
  var GRAD = [                                             // the brand finish, in mark units
    [240, 145, 750, 560, [[0, '#4DBCE8'], [0.43, '#29ABDF'], [1, '#168DBF']]],
    [220, 310, 700, 700, [[0, '#2DBA6A'], [0.48, '#149348'], [1, '#0C7F3D']]]
  ];

  /* ---------------- small utilities ---------------- */
  function c01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, x) { var t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function f4(v) { return v.toFixed(4); }
  function wrapPi(x) { x = (x + PI) % TAU; return (x < 0 ? x + TAU : x) - PI; }
  function rng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bezier(x1, y1, x2, y2) {             // CSS cubic-bezier(x1, y1, x2, y2) as p -> eased p
    return function (p) {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      var lo = 0, hi = 1, u = p, v, i;
      for (i = 0; i < 20; i++) {
        v = 1 - u;
        if (3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u < p) lo = u; else hi = u;
        u = (lo + hi) / 2;
      }
      v = 1 - u;
      return 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u;
    };
  }
  var EASE = {
    linear: function (p) { return p; },
    in: function (p) { return p * p; },                                            // power1.in
    inOut: function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(2 - 2 * p, 3) / 2; },  // power2.inOut
    sine: function (p) { return sin(p * PI / 2); }                                   // sine.out
  };
  // The brand curves: GSAP CustomEase when it is loaded (core.js registers vh-out / vh-move), else ours.
  function brandEase(id, c) {
    var CE = w.CustomEase, e = null;
    if (CE && w.gsap) {
      try { e = (CE.get && CE.get(id)) || CE.create(id, c.join(',')); } catch (x) { e = null; }
      if (typeof e === 'function' && abs(e(0.5) - bezier(c[0], c[1], c[2], c[3])(0.5)) > 0.02) e = null;
    }
    return typeof e === 'function' ? e : bezier(c[0], c[1], c[2], c[3]);
  }
  function eases() {
    if (EASE.out) return;
    EASE.out = brandEase('vh-out', [0.23, 1, 0.32, 1]);        // --ease-out
    EASE.move = brandEase('vh-move', [0.77, 0, 0.175, 1]);     // --ease-move
    EASE.travel = brandEase('vh-travel', [0.38, 0.22, 0.6, 1]); // strands: moving from frame one, long landing
  }

  var SVGNS = 'http://www.w3.org/2000/svg';
  function h(tag, attrs, kids, ns) {
    var n = ns ? doc.createElementNS(ns, tag) : doc.createElement(tag), k, i;
    if (attrs) for (k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (kids) for (i = 0; i < kids.length; i++) n.appendChild(typeof kids[i] === 'string' ? doc.createTextNode(kids[i]) : kids[i]);
    return n;
  }
  function s(tag, attrs, kids) { return h(tag, attrs, kids, SVGNS); }
  function emit(name, detail) {
    var ev;
    try { ev = new CustomEvent(name, { bubbles: true, detail: detail || null }); }
    catch (e) { ev = doc.createEvent('CustomEvent'); ev.initCustomEvent(name, true, false, detail || null); }
    doc.dispatchEvent(ev);
  }
  function media(q) { try { return w.matchMedia(q).matches; } catch (e) { return false; } }
  function visibleRect(n) {
    if (!n || !n.getBoundingClientRect) return null;
    var r = n.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > w.innerHeight || r.right < 0 || r.left > w.innerWidth) return null;
    return r;
  }

  /* ---------------- the timeline (one spec, GSAP or built-in) ---------------- */
  function tracks() {
    var T = [
      ['ground', 0, 1, 0, 0.6, 'out'],          // contours rise out of the ink
      ['drift', 0, 1, 0, TOTAL, 'linear'],      // the ground keeps turning, slowly and evenly, through the hold
      ['mark', 0, 1, FORM, 0.18, 'out'],        // the glass mark covers the formed silhouette
      ['fx', 1, 0, FORM + 0.18, 0.08, 'linear'], // the look's own layer leaves once covered (no dip)
      ['sweep', 0, 1, 1.16, 0.58, 'inOut'],     // one specular pass, while the mark rests and as it docks
      ['dock', 0, 1, 1.28, 0.5, 'move'],        // the mark moves to the lock-up and unveils the word
      ['tag', 0, 1, 1.6, 0.32, 'out'],
      ['out', 0, 1, HANDOFF, TOTAL - HANDOFF, 'linear']   // the hand-off; render() eases its parts
    ];
    for (var i = 0; i < 7; i++) T.push(['w' + i, 0, 1, 1.38 + i * 0.03, 0.42, 'out']);
    return T;
  }
  function Timeline(S) {
    var T = tracks(), g = w.gsap, tl = null, i;
    for (i = 0; i < T.length; i++) S[T[i][0]] = T[i][1];
    if (g && typeof g.timeline === 'function') {
      try {
        tl = g.timeline({ paused: true });
        T.forEach(function (k) {
          var a = {}, b = { duration: k[4], ease: EASE[k[5]] };
          a[k[0]] = k[1]; b[k[0]] = k[2];
          tl.fromTo(S, a, b, k[3]);
        });
      } catch (e) { tl = null; }
    }
    this.seek = tl ? function (t) { tl.time(min(t, TOTAL), true); } : function (t) {
      for (var j = 0; j < T.length; j++) { var k = T[j]; S[k[0]] = mix(k[1], k[2], EASE[k[5]](c01((t - k[3]) / k[4]))); }
    };
    this.kill = function () { if (tl) tl.kill(); };
  }

  /* ---------------- the ground: topographic contours on ink, drawn once per size ---------------- */
  function makeNoise(seed) {
    var r = rng(seed), p = new Uint8Array(512), perm = new Uint8Array(256), i;
    for (i = 0; i < 256; i++) perm[i] = i;
    for (i = 255; i > 0; i--) { var j = (r() * (i + 1)) | 0, t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (i = 0; i < 512; i++) p[i] = perm[i & 255];
    var G = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1], F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    function corner(gi, x, y) { var t = 0.5 - x * x - y * y; if (t < 0) return 0; t *= t; return t * t * (G[gi] * x + G[gi + 1] * y); }
    return function (xin, yin) {
      var sk = (xin + yin) * F2, i = Math.floor(xin + sk), j = Math.floor(yin + sk), t = (i + j) * G2;
      var x0 = xin - (i - t), y0 = yin - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      var x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2, ii = i & 255, jj = j & 255;
      return 70 * (corner((p[ii + p[jj]] & 7) << 1, x0, y0) + corner((p[ii + i1 + p[jj + j1]] & 7) << 1, x1, y1) +
        corner((p[ii + 1 + p[jj + 1]] & 7) << 1, x2, y2));
    };
  }
  function drawGround(cv, vw, vh, dpr) {
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var noise = makeNoise(7), cell = vw < 700 ? 6 : 7, cols = Math.ceil(vw / cell) + 2, rows = Math.ceil(vh / cell) + 2;
    var F = new Float32Array(cols * rows), unit = 1 / max(vw, vh, 900), i, j;
    var px1 = 0.7 * vw * unit, py1 = 0.34 * vh * unit, px2 = 0.2 * vw * unit, py2 = 0.82 * vh * unit;
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var nx = i * cell * unit, ny = j * cell * unit;
      var v = noise(nx * 1.7, ny * 1.7) * 0.62 + noise(nx * 3.7 + 3.1, ny * 3.7 - 1.7) * 0.2 + noise(nx * 8 - 5.2, ny * 8 + 2.4) * 0.05;
      var d1 = (nx - px1) * (nx - px1) * 0.8 + (ny - py1) * (ny - py1), d2 = (nx - px2) * (nx - px2) + (ny - py2) * (ny - py2) * 0.8;
      F[j * cols + i] = v + 1.15 * Math.exp(-d1 * 5.2) + 0.75 * Math.exp(-d2 * 7.5);
    }
    var step = 0.088;                                  // marching squares, one path for every level
    g.beginPath();
    for (j = 0; j < rows - 1; j++) for (i = 0; i < cols - 1; i++) {
      var a = F[j * cols + i], b = F[j * cols + i + 1], c = F[(j + 1) * cols + i + 1], d = F[(j + 1) * cols + i];
      var k0 = Math.ceil(min(a, b, c, d) / step), k1 = Math.floor(max(a, b, c, d) / step), x0 = i * cell, y0 = j * cell;
      for (var k = k0; k <= k1; k++) {
        var L = k * step + 1e-6, id = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
        if (id === 0 || id === 15) continue;
        var tx = x0 + cell * (L - a) / (b - a), ry = y0 + cell * (L - b) / (c - b), bx = x0 + cell * (L - d) / (c - d), ly = y0 + cell * (L - a) / (d - a);
        switch (id) {
          case 1: case 14: g.moveTo(x0, ly); g.lineTo(bx, y0 + cell); break;
          case 2: case 13: g.moveTo(bx, y0 + cell); g.lineTo(x0 + cell, ry); break;
          case 3: case 12: g.moveTo(x0, ly); g.lineTo(x0 + cell, ry); break;
          case 4: case 11: g.moveTo(tx, y0); g.lineTo(x0 + cell, ry); break;
          case 5: g.moveTo(tx, y0); g.lineTo(x0 + cell, ry); g.moveTo(x0, ly); g.lineTo(bx, y0 + cell); break;
          case 6: case 9: g.moveTo(tx, y0); g.lineTo(bx, y0 + cell); break;
          case 7: case 8: g.moveTo(x0, ly); g.lineTo(tx, y0); break;
          case 10: g.moveTo(x0, ly); g.lineTo(tx, y0); g.moveTo(bx, y0 + cell); g.lineTo(x0 + cell, ry); break;
        }
      }
    }
    var grad = g.createLinearGradient(0, 0, 0, vh);    // blue toward the top, green toward the bottom
    grad.addColorStop(0, 'rgba(56,160,214,0.62)'); grad.addColorStop(0.4, 'rgba(41,150,200,0.5)');
    grad.addColorStop(0.62, 'rgba(32,150,110,0.5)'); grad.addColorStop(1, 'rgba(36,170,96,0.62)');
    g.strokeStyle = grad; g.lineWidth = vw < 700 ? 1 : 1.15; g.lineCap = 'round';
    g.stroke();
    g.globalCompositeOperation = 'destination-out';    // a calm field where the mark forms
    var rg = g.createRadialGradient(vw / 2, vh * 0.48, 0, vw / 2, vh * 0.48, max(vw, vh) * 0.62);
    rg.addColorStop(0, 'rgba(0,0,0,0.78)'); rg.addColorStop(0.45, 'rgba(0,0,0,0.42)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, vw, vh);
    g.globalCompositeOperation = 'source-over';
    // seeded grain at ~2%: breaks up banding in the dark wash on 8-bit panels
    var seed = 7319, n = Math.floor(vw * vh / 170);
    g.fillStyle = '#c9e1e8'; g.globalAlpha = 0.024;
    for (i = 0; i < n; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; var gx = seed / 4294967296 * vw;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; g.fillRect(gx, seed / 4294967296 * vh, 0.8, 0.8);
    }
    g.globalAlpha = 1;
  }

  /* ---------------- the lock-up mark: flat (the page's own), finish (brand glass), sweep ---------------- */
  var HUGE = 'M-3000-3000H4000V4000H-3000Z';
  function stops(list) { return list.map(function (v) { return s('stop', { offset: v[0], 'stop-color': v[1], 'stop-opacity': v[2] == null ? 1 : v[2] }); }); }
  function svgBox(cls, kids) { return s('svg', { 'class': cls, viewBox: VB.join(' '), 'aria-hidden': 'true', focusable: 'false' }, kids); }
  function buildFlat() {
    return svgBox('vh-ix-flat', PATHS.map(function (d, i) { return s('path', { d: d, fill: FLAT[i] }); }));
  }
  // The finish follows inputs/vivihub-mark-glass.svg without its ten filters (a cold filter compile
  // stalls a frame): brand gradient fill, inner depth at the lower edge, a lit rim, one soft highlight
  // along the arc, a caustic and the tip glint. Edge bands are "shape minus shifted shape".
  function buildFinish(P) {
    function url(id) { return 'url(#' + P + id + ')'; }
    function band(i, dx, dy, color, op) {
      return s('path', { d: HUGE + PATHS[i], 'fill-rule': 'evenodd', fill: color, 'fill-opacity': op, transform: 'translate(' + dx + ' ' + dy + ')' });
    }
    function soft(d, stroke, width, op) {          // a blurred stroke, approximated by three widths
      return s('g', { fill: 'none', stroke: stroke, 'stroke-linecap': 'round' }, [
        s('path', { d: d, 'stroke-width': width * 1.25, 'stroke-opacity': op * 0.3 }),
        s('path', { d: d, 'stroke-width': width * 0.75, 'stroke-opacity': op * 0.4 }),
        s('path', { d: d, 'stroke-width': width * 0.35, 'stroke-opacity': op * 0.55 })
      ]);
    }
    var defs = [
      s('clipPath', { id: P + 'c0' }, [s('path', { d: PATHS[0] })]),
      s('clipPath', { id: P + 'c1' }, [s('path', { d: PATHS[1] })]),
      s('linearGradient', { id: P + 'pm', x1: 240, y1: 130, x2: 760, y2: 735, gradientUnits: 'userSpaceOnUse' }, stops([[0, '#FFFFFF', 0.75], [0.45, '#FFFFFF', 0.14], [1, '#FFFFFF', 0.4]])),
      s('linearGradient', { id: P + 'd0', x1: 260, y1: 350, x2: 840, y2: 144, gradientUnits: 'userSpaceOnUse' }, stops([[0, '#FFFFFF', 0], [0.22, '#FFFFFF', 0.3], [0.57, '#FFFFFF', 0.42], [1, '#FFFFFF', 0.08]])),
      s('linearGradient', { id: P + 'd1', x1: 180, y1: 604, x2: 770, y2: 430, gradientUnits: 'userSpaceOnUse' }, stops([[0, '#FFFFFF', 0.1], [0.38, '#FFFFFF', 0.34], [0.74, '#FFFFFF', 0.22], [1, '#FFFFFF', 0]]))
    ];
    GRAD.forEach(function (g, i) {
      defs.push(s('linearGradient', { id: P + 'g' + i, x1: g[0], y1: g[1], x2: g[2], y2: g[3], gradientUnits: 'userSpaceOnUse' }, stops(g[4])));
    });
    var SPEC = [
      { deep: '#0A6F9C', band: 'M253 395 C261 261 370 145 513 145 H793', bw: 17, caustic: 'M343 358 C323 443 359 523 423 561', cc: '#D2F6FF', co: 0.22, cw: 10, g1: 'M809 65 L845 100', g2: 'M811 68 L826 82' },
      { deep: '#06582D', band: 'M228 608 H508 C607 608 687 534 697 439', bw: 16, caustic: 'M597 269 C652 302 686 355 687 412', cc: '#DCFFE7', co: 0.24, cw: 12, g1: 'M96 643 L130 610', g2: 'M98 641 L114 625' }
    ];
    var kids = [s('defs', null, defs)];
    SPEC.forEach(function (o, i) {
      kids.push(s('g', { 'clip-path': url('c' + i) }, [
        s('path', { d: PATHS[i], fill: url('g' + i) }),
        band(i, -4.4, -6, o.deep, 0.34), band(i, -2.2, -3, o.deep, 0.36),     // depth, lower-right edge
        band(i, 9, 11.5, '#FFFFFF', 0.05), band(i, 5, 6.5, '#FFFFFF', 0.07), // rim bloom
        soft(o.band, url('d' + i), o.bw, 1),
        soft(o.caustic, o.cc, o.cw, o.co),
        s('path', { d: o.g1, stroke: '#FFFFFF', 'stroke-opacity': 0.28, 'stroke-width': 4.5, 'stroke-linecap': 'round' }),
        s('path', { d: o.g2, stroke: '#FFFFFF', 'stroke-opacity': 0.9, 'stroke-width': 1.2, 'stroke-linecap': 'round' }),
        band(i, 2.3, 3.2, '#FFFFFF', 0.42), band(i, 1.1, 1.6, '#FFFFFF', 0.4), // lit rim, upper-left edge
        s('path', { d: PATHS[i], fill: 'none', stroke: url('pm'), 'stroke-width': 1.3 })
      ]));
    });
    return svgBox('vh-ix-finish', kids);
  }
  function buildSweep(P) {
    var rect = s('rect', { x: -170, y: -500, width: 170, height: 1800, fill: 'url(#' + P + 'sw)' });
    var svg = svgBox('vh-ix-sweep', [
      s('defs', null, [
        s('clipPath', { id: P + 'all' }, [s('path', { d: PATHS[0] }), s('path', { d: PATHS[1] })]),
        s('linearGradient', { id: P + 'sw', x1: 0, y1: 0, x2: 1, y2: 0 }, stops([[0, '#FFFFFF', 0], [0.4, '#FFFFFF', 0.14], [0.5, '#FFFFFF', 0.5], [0.6, '#FFFFFF', 0.14], [1, '#FFFFFF', 0]]))
      ]),
      s('g', { 'clip-path': 'url(#' + P + 'all)' }, [s('g', { transform: 'rotate(22 510 414.5)' }, [rect])])
    ]);
    return { svg: svg, rect: rect };
  }

  /* ---------------- layout: formation box, lock-up, type ---------------- */
  function computeLayout(vw, vh, probe) {
    var stacked = vw < 640 || vw / vh < 0.9, L = { vw: vw, vh: vh, stacked: stacked };
    var fw = stacked ? min(vw * 0.62, vh * 0.34 / ASPECT, 300) : min(max(vw * 0.24, 250), 360, vh * 0.42 / ASPECT);
    L.form = { w: fw, cx: vw / 2, cy: vh * (stacked ? 0.46 : 0.5) };
    var mw, fs, ts;
    if (stacked) { mw = min(vw * 0.4, 168); fs = min(vw * 0.118, 50); ts = 0; }
    else { mw = clamp(vw * 0.11, 112, 170); fs = mw * 0.46; ts = 0; }
    probe.w.style.fontSize = fs + 'px'; probe.t.style.fontSize = ts + 'px';
    var ww = probe.w.getBoundingClientRect().width, tw = probe.t.getBoundingClientRect().width;
    var wh = fs * 1.16, th = ts * 1.35, mh = mw * ASPECT;
    L.fs = fs; L.ts = ts; L.ww = ww; L.wh = wh;
    if (stacked) {
      var g1 = fs * 0.5, g2 = ts * 0.45, top = (vh - (mh + g1 + wh + g2 + th)) / 2;
      L.lock = { w: mw, cx: vw / 2, cy: top + mh / 2 };
      L.word = { x: (vw - ww) / 2, y: top + mh + g1 };
      L.tag = { x: (vw - tw) / 2, y: L.word.y + wh + g2 };
    } else {
      var gap = mw * 0.2, left = (vw - (mw + gap + max(ww, tw))) / 2, block = wh + ts * 0.15 + th;
      L.lock = { w: mw, cx: left + mw / 2, cy: vh / 2 };
      L.word = { x: left + mw + gap - fs * 0.06, y: vh / 2 - block / 2 - fs * 0.04 };
      L.tag = { x: left + mw + gap, y: L.word.y + wh + ts * 0.15 };
    }
    L.dpr = min(w.devicePixelRatio || 1, 2);
    return L;
  }

  /* =====================================================================================
     Look 1, "strands": every strand rides a precomputed rail (a spiral prelude, then a lane of
     the arrow). The head position is closed-form in t, so any frame can be rendered exactly.
     Blue spirals in clockwise; green arrives counter-clockwise and S-bends into the shared
     clockwise ring. Each strand is clipped to the exact mark only along the part of its rail
     where it will rest, so overhangs never show and the swirl itself is never cut.
     ===================================================================================== */
  var CX = 510, CY = [408, 421.5], ROT = [0, PI], TAIL_DY = [161.3, 162.3];
  var R_IN = 174, R_OUT = 278, R_HEAD = 225, HEAD_HW = 134, S_BASE = 292, S_TIP = 432.7, S_END = 447, PHI_EXIT = 1.5 * PI;
  var RGB = { base: [[41, 171, 223], [20, 147, 72]], hi: [[77, 188, 232], [45, 186, 106]] };

  function Poly() { this.x = []; this.y = []; }
  Poly.prototype.add = function (x, y) { this.x.push(x); this.y.push(y); };
  Poly.prototype.len = function () {
    for (var L = 0, i = 1; i < this.x.length; i++) L += Math.hypot(this.x[i] - this.x[i - 1], this.y[i] - this.y[i - 1]);
    return L;
  };
  function lanePt(p, a, r, phi) { var th = phi + ROT[a]; p.add(CX + r * cos(th), CY[a] + r * sin(th)); }
  // A spiral landing tangentially on radius r at phiJoin. mode 1: clockwise; -1: counter-clockwise;
  // 0: counter-clockwise outside, flipping to clockwise inside a shear radius (the S-bend).
  function addPrelude(p, a, r, phiJoin, dR, omega, mode, us, bw) {
    var N = 160, du = 1 / N, G = new Float64Array(N + 1), k, u;
    for (k = 1; k <= N; k++) { u = (k - 0.5) * du; G[k] = G[k - 1] + (mode === 0 ? 1 - 2 * sstep(us - bw, us + bw, u) : mode) * du; }
    for (k = N; k >= 1; k--) { u = k * du; lanePt(p, a, r + dR * Math.pow(u, 1.35), phiJoin - omega * G[k]); }
  }
  function addArc(p, a, r, phi0, phi1) {
    var n = max(2, Math.ceil(abs(phi1 - phi0) * r / 5));
    for (var k = 0; k <= n; k++) lanePt(p, a, r, phi0 + (phi1 - phi0) * k / n);
  }
  function addStraight(p, a, r, s1) {
    var th = PHI_EXIT + ROT[a], ex = CX + r * cos(th), ey = CY[a] + r * sin(th), dx = cos(ROT[a]), dy = sin(ROT[a]), n = Math.ceil(s1 / 6);
    for (var k = 1; k <= n; k++) p.add(ex + dx * s1 * k / n, ey + dy * s1 * k / n);
  }
  function resample(p, step) {
    var X = p.x, Y = p.y, n = X.length, cum = new Float64Array(n), i, j = 0;
    for (i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
    var total = cum[n - 1], m = Math.ceil(total / step) + 1, rx = new Float32Array(m), ry = new Float32Array(m);
    for (var k = 0; k < m; k++) {
      var sv = min(k * step, total);
      while (j < n - 2 && cum[j + 1] < sv) j++;
      var seg = cum[j + 1] - cum[j], f = seg > 0 ? (sv - cum[j]) / seg : 0;
      rx[k] = X[j] + (X[j + 1] - X[j]) * f; ry[k] = Y[j] + (Y[j + 1] - Y[j]) * f;
    }
    return { x: rx, y: ry, n: m, step: step, len: total };
  }
  function strandConfig(L) {
    var k = L.form.w / VB[2], small = L.vw < 640 || L.vw * L.vh < 520000;
    var nb = clamp(Math.round(L.form.w / 19), 10, 18), reach = max(L.vw, L.vh) * 0.5 / k;
    return {
      nb: nb, amb: small ? 14 : 30, kLane: small ? 34 : 46, kBarb: small ? 10 : 12, kAmb: small ? 26 : 36, step: small ? 4 : 3,
      wLane: (R_OUT - R_IN) / nb * k * 1.6, wAmb: small ? 1.6 : 2.1, reach: reach, travel: reach * 1.45
    };
  }
  function buildStrands(cfg) {
    var rand = rng(20261015), out = [], a, k, span = R_OUT - R_IN, sp = span / cfg.nb;
    function angles(n) {
      var arr = [], i;
      for (i = 0; i < n; i++) arr.push((i + rand()) / n * TAU);          // stratified: the swirl fills evenly
      for (i = n - 1; i > 0; i--) { var j = (rand() * (i + 1)) | 0, tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; }
      return arr;
    }
    function spiral(p, a, r, phiJoin, phiStart) {
      var dR = cfg.reach * (0.5 + 0.45 * rand());
      if (a === 0) {
        var om = (phiJoin - phiStart) % TAU;
        if (om < 0) om += TAU;
        if (om < 0.55 * TAU) om += TAU;
        addPrelude(p, a, r, phiJoin, dR, om, 1, 0, 0);
      } else {
        var Om = (1.05 + 0.25 * rand()) * TAU;
        addPrelude(p, a, r, phiJoin, dR, Om, 0, clamp((1 + wrapPi(phiJoin - phiStart) / Om) / 2, 0.3, 0.7), 0.28);
      }
    }
    for (a = 0; a < 2; a++) {
      var rs = [], rr;
      for (rr = R_OUT + sp * 0.5; abs(rr - R_HEAD) < HEAD_HW - 18; rr += sp) rs.push(rr);
      for (rr = R_IN - sp * 0.5; abs(rr - R_HEAD) < HEAD_HW - 18; rr -= sp) rs.push(rr);
      var starts = angles(cfg.nb * 2 + rs.length), si = 0;
      /* band lanes, two strands each: the rear fills the arc, the front the shaft and head */
      for (k = 0; k < cfg.nb; k++) {
        var r = R_IN - 3 + (k + 0.5) * (span + 6) / cfg.nb;
        var phT = PI - Math.asin(clamp(TAIL_DY[a] / r, -1, 1)) - 0.035, laneLen = r * (PHI_EXIT - phT) + S_END;
        var split = 0.4 + 0.2 * rand(), across = (r - R_IN) / span, dr = abs(r - R_HEAD) / HEAD_HW;
        var shade = 0.16 + 0.34 * across + (k % 2 ? 0.07 : -0.03);
        for (var f = 0; f < 2; f++) {
          var p = new Poly(), phJ = phT - (f ? 0.35 + 1.9 * rand() : 0.35 + 1.3 * rand());
          spiral(p, a, r, phJ, starts[si++]);
          var preLen = p.len();
          addArc(p, a, r, phJ, PHI_EXIT);
          var sStr = p.len();
          addStraight(p, a, r, S_END);
          var rail = resample(p, cfg.step), L = f ? laneLen * (1 - split) + 42 : laneLen * split + 42;
          var sEnd = f ? rail.len : preLen + r * (phT - phJ) + L;
          out.push({
            rail: rail, kind: 0, a: a, L: L, sEnd: sEnd, d: min(cfg.travel, sEnd), sStr: sStr,
            // the ring settles first, then shafts and heads open from the centre line out
            t1: f ? 1.04 + 0.035 * dr + 0.004 * rand() : 0.97 + 0.06 * rand(), t0: -0.1 + 0.25 * rand(), ts: f ? -0.1 : -0.1 - 0.08 * rand(),
            K: cfg.kLane, w: cfg.wLane, shade: shade, ph: rand() * TAU
          });
        }
      }
      /* barb lanes fill the arrowhead wings: long in flight, short at rest */
      for (k = 0; k < rs.length; k++) {
        var rb = rs[k], db = abs(rb - R_HEAD) / HEAD_HW, inHead = (S_TIP - S_BASE) * (1 - db), pb = new Poly();
        var phB = PHI_EXIT - (0.9 + 2.4 * rand());
        spiral(pb, a, rb, phB, starts[si++]);
        addArc(pb, a, rb, phB, PHI_EXIT);
        var sStrB = pb.len();
        addStraight(pb, a, rb, S_BASE + inHead + 12);
        var railB = resample(pb, cfg.step);
        out.push({
          rail: railB, kind: 1, a: a, L: inHead + 30, Lm: 300 + 120 * rand(), sEnd: railB.len, d: min(cfg.travel, railB.len), sStr: sStrB,
          t1: 1.04 + 0.035 * db + 0.004 * rand(), t0: -0.08 + 0.25 * rand(), ts: -0.1, K: cfg.kBarb, w: cfg.wLane, shade: 0.2 + 0.3 * rand(), ph: rand() * TAU
        });
      }
    }
    /* ambient strands swirl and dissolve; green ones keep turning the other way */
    var amb = angles(cfg.amb);
    for (k = 0; k < cfg.amb; k++) {
      a = k % 2;
      var pa = new Poly(), ra = R_OUT + 60 + 380 * rand(), phA = amb[k], dir = a === 0 ? 1 : -1;
      addPrelude(pa, a, ra, phA, cfg.reach * (0.3 + 0.55 * rand()), (0.45 + 0.4 * rand()) * TAU, dir, 0, 0);
      addArc(pa, a, ra, phA, phA + dir * 1.6 * TAU);
      var railA = resample(pa, cfg.step);
      out.push({
        rail: railA, kind: 2, a: a, L: 260 + 320 * rand(), sEnd: railA.len * 0.9, d: railA.len * 0.9, t0: -0.14 + 0.3 * rand(), t1: 1.9 + 0.5 * rand(), ts: 0,
        fade: 0.5 + 0.38 * rand(), K: cfg.kAmb, w: cfg.wAmb * (0.6 + 0.5 * rand()), shade: 0.3, ph: rand() * TAU
      });
    }
    function layer(q) { return q.kind === 2 ? 0 : q.a === 1 ? 1 : 2; }   // ambient, green, then blue on top
    out.sort(function (p, q) { return layer(p) - layer(q); });
    return out;
  }

  /* per-frame ribbon geometry for every strand: K centre samples with width, colour, alpha, clip */
  function Geometry(strands) {
    var total = 0, i;
    for (i = 0; i < strands.length; i++) { strands[i].off = total; total += strands[i].K; if (strands[i].kind === 2) strands[i].ts = strands[i].t0; }
    this.n = total; this.strands = strands;
    this.px = new Float32Array(total * 2); this.nx = new Float32Array(total * 2);
    this.hw = new Float32Array(total); this.m = new Float32Array(total); this.al = new Float32Array(total);
    this.cl = new Float32Array(total); this.fe = new Float32Array(total);
  }
  Geometry.prototype.update = function (t, travel) {
    var st = this.strands, P = this.px, N = this.nx, HW = this.hw, M = this.m, A = this.al, C = this.cl, FE = this.fe, i, j;
    for (i = 0; i < st.length; i++) {
      var q = st[i], K = q.K, o = q.off, R = q.rail, amb = q.kind === 2;
      // travel shares one clock (q.ts), so heads in parallel lanes arrive on one clean wavefront;
      // the random q.t0 only staggers when each strand surfaces out of the ink, already moving
      var p = c01((t - q.ts) / (q.t1 - q.ts));
      var ga = c01((t - q.t0) / 0.16) * sstep(0.12, 0.4, t);
      ga *= amb ? 1 - sstep(q.fade, q.fade + 0.32, t) : 1;
      var hd = q.sEnd - q.d * (1 - travel(p));                       // one travel distance: one wavefront
      var Lc = q.Lm ? mix(q.Lm, q.L, sstep(0.55, 1, p)) : q.L;
      var tl = max(q.sEnd - q.d, hd - Lc), len = hd - tl;
      if (ga <= 0.001 || len < 1) { for (j = 0; j < K; j++) { A[o + j] = 0; HW[o + j] = 0; } continue; }
      var settle = amb ? 0 : sstep(0.55, 1, p), mf = 1 - settle;
      var tailT = 0.38 * mf, headT = 0.035 + 0.075 * mf, headA = 0.03 + 0.14 * mf;
      var clipS = amb ? 0 : sstep(0.68, 0.9, p), rest0 = q.sEnd - q.L, fe = mix(0.62, 0.14, settle);
      for (j = 0; j < K; j++) {
        var u = j / (K - 1), sv = tl + len * u, fi = sv / R.step, ii = fi | 0, fr = fi - ii, x, y;
        if (ii >= R.n - 1) { x = R.x[R.n - 1]; y = R.y[R.n - 1]; }
        else { x = R.x[ii] + (R.x[ii + 1] - R.x[ii]) * fr; y = R.y[ii] + (R.y[ii + 1] - R.y[ii]) * fr; }
        P[(o + j) * 2] = x; P[(o + j) * 2 + 1] = y;
        var face = abs(cos(sv * 0.016 + t * 6.5 + q.ph));
        var wt = tailT > 0 ? sstep(0, tailT, u) : 1, wh = sstep(1, 1 - headT, u);
        var wd = q.w * (0.12 + 0.88 * wt) * (0.2 + 0.8 * wh) * (1 - 0.38 * mf * (1 - face));
        var al = ga * (1 - mf * 0.75 * (1 - u) * (1 - u)) * sstep(1, 1 - headA, u);   // soft heads: silk, not a smear
        if (wd < 1) { al *= wd; wd = 1; }
        HW[o + j] = wd * 0.5; A[o + j] = al;
        M[o + j] = mix(0.12 + 0.88 * face * face * face * (0.35 + 0.65 * u), q.shade, settle);
        // Clipped to the exact mark where it will rest (the tail-cut overshoot, the tip) and along the
        // shaft. Wing strands (kind 1) run outside the shaft: they fade out where it starts and come
        // back, clipped, inside the arrowhead, so they never streak past the shaft or the gap under it.
        var cl = clipS * max(sstep(rest0 - 6, rest0 + 2, sv), sstep(q.sStr - 24, q.sStr, sv));
        if (q.kind === 1) { var hb = q.sStr + S_BASE - 30; A[o + j] = al * (1 - sstep(q.sStr - 30, q.sStr, sv) * (1 - sstep(hb - 24, hb, sv))); }
        C[o + j] = cl;
        FE[o + j] = fe;
      }
      for (j = 0; j < K; j++) {
        var j0 = j > 0 ? j - 1 : 0, j1 = j < K - 1 ? j + 1 : K - 1;
        var dx = P[(o + j1) * 2] - P[(o + j0) * 2], dy = P[(o + j1) * 2 + 1] - P[(o + j0) * 2 + 1], dl = Math.hypot(dx, dy) || 1;
        N[(o + j) * 2] = -dy / dl; N[(o + j) * 2 + 1] = dx / dl;
      }
    }
  };
  function maskCanvas(size) {
    var cv = doc.createElement('canvas'), hh = Math.round(size * ASPECT), k = size / VB[2], g;
    cv.width = size; cv.height = hh;
    g = cv.getContext('2d');
    g.setTransform(k, 0, 0, k, -VB[0] * k, -VB[1] * k);
    g.fillStyle = '#fff';
    for (var i = 0; i < 2; i++) g.fill(new w.Path2D(PATHS[i]));
    return cv;
  }
  var VS = '#version 300 es\n' +
    'layout(location=0) in vec2 aP;layout(location=1) in vec4 aA;layout(location=2) in float aF;' +
    'uniform vec3 uX;uniform vec2 uV;uniform vec4 uB;out vec4 vA;out vec2 vU;out float vS;out float vF;' +
    'void main(){vec2 q=aP*uX.x+uX.yz;gl_Position=vec4(q.x/uV.x*2.-1.,1.-q.y/uV.y*2.,0.,1.);' +
    'vU=(aP-uB.xy)/uB.zw;vA=aA;vF=aF;vS=(gl_VertexID&1)==0?1.:-1.;}';
  var FS = '#version 300 es\nprecision mediump float;' +
    'in vec4 vA;in vec2 vU;in float vS;in float vF;uniform sampler2D uM;uniform vec3 uB0,uH0,uB1,uH1;out vec4 o;' +
    'void main(){vec3 c=mix(mix(uB0,uB1,vA.z),mix(uH0,uH1,vA.z),vA.x);' +
    'float a=vA.y*(1.-smoothstep(1.-vF,1.,abs(vS)))*mix(1.,texture(uM,vU).a,vA.w);o=vec4(c*a,a);}';

  function Strands(run) { this.run = run; this.ok = false; }
  Strands.prototype.init = function (host, L) {
    if (!w.WebGL2RenderingContext || !w.Path2D) throw new Error('no webgl2');
    var cv = h('canvas', { 'class': 'vh-ix-fx' }), self = this;
    var gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
    if (!gl) throw new Error('no webgl2');
    this.cv = cv; this.gl = gl;
    this.pc = gl.getExtension('KHR_parallel_shader_compile');
    var pr = this.pr = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (v) {
      var o = gl.createShader(v[0]); gl.shaderSource(o, v[1]); gl.compileShader(o); gl.attachShader(pr, o);
    });
    gl.linkProgram(pr);                     // status is read later, so a parallel compile never blocks
    var geo = this.geo = new Geometry(buildStrands(strandConfig(L)));
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas(1024));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var nv = geo.n * 2, idx = new Uint16Array((geo.n - geo.strands.length) * 6), ip = 0;
    if (nv > 65535) throw new Error('too many vertices');
    geo.strands.forEach(function (q) {
      for (var j = 0; j < q.K - 1; j++) {
        var v = (q.off + j) * 2;
        idx[ip++] = v; idx[ip++] = v + 1; idx[ip++] = v + 2; idx[ip++] = v + 1; idx[ip++] = v + 3; idx[ip++] = v + 2;
      }
    });
    this.count = ip;
    this.verts = new Float32Array(nv * 7);
    gl.bindVertexArray(gl.createVertexArray());
    this.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 8);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; self.run.lookFailed(); });
    host.appendChild(cv);
    this.resize(L);
    this.ready = new Promise(function (res, rej) {
      (function poll() {
        try { if (self.lost) return rej(new Error('lost')); if (self.check()) return res(); } catch (e) { return rej(e); }
        w.requestAnimationFrame(poll);
      })();
    });
    this.ready.catch(function () { /* the run falls back on its own */ });
  };
  Strands.prototype.check = function () {   // true once the program is linked and wired
    if (this.ok) return true;
    var gl = this.gl, pr = this.pr, U = {}, i;
    if (this.pc && !gl.getProgramParameter(pr, this.pc.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    ['uX', 'uV', 'uB', 'uM', 'uB0', 'uH0', 'uB1', 'uH1'].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    function c3(v) { return [v[0] / 255, v[1] / 255, v[2] / 255]; }
    for (i = 0; i < 2; i++) { gl.uniform3fv(U['uB' + i], c3(RGB.base[i])); gl.uniform3fv(U['uH' + i], c3(RGB.hi[i])); }
    gl.uniform4f(U.uB, VB[0], VB[1], VB[2], VB[3]); gl.uniform1i(U.uM, 0);
    this.U = U; this.ok = true;
    return true;
  };
  Strands.prototype.resize = function (L) {
    this.cv.width = Math.round(L.vw * L.dpr); this.cv.height = Math.round(L.vh * L.dpr);
    this.cv.style.width = L.vw + 'px'; this.cv.style.height = L.vh + 'px';
    this.vw = L.vw; this.vh = L.vh;
  };
  Strands.prototype.clear = function () {
    var gl = this.gl;
    if (this.lost) return;
    gl.viewport(0, 0, this.cv.width, this.cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  };
  Strands.prototype.draw = function (t, xf) {
    if (this.lost) return;
    this.clear();
    if (!this.check()) return;
    var gl = this.gl, g = this.geo, V = this.verts, st = g.strands, k = xf.k, i, j;
    g.update(t, EASE.travel);
    for (i = 0; i < st.length; i++) {
      var q = st[i], ci = q.a;
      for (j = 0; j < q.K; j++) {
        var n = q.off + j, b = n * 14, cx = g.px[n * 2], cy = g.px[n * 2 + 1], hw = g.hw[n] / k;
        var nx = g.nx[n * 2] * hw, ny = g.nx[n * 2 + 1] * hw, al = g.al[n], mm = g.m[n], cl = g.cl[n], fe = g.fe[n];
        V[b] = cx + nx; V[b + 1] = cy + ny; V[b + 2] = mm; V[b + 3] = al; V[b + 4] = ci; V[b + 5] = cl; V[b + 6] = fe;
        V[b + 7] = cx - nx; V[b + 8] = cy - ny; V[b + 9] = mm; V[b + 10] = al; V[b + 11] = ci; V[b + 12] = cl; V[b + 13] = fe;
      }
    }
    gl.uniform3f(this.U.uX, k, xf.ox, xf.oy); gl.uniform2f(this.U.uV, this.vw, this.vh);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  };
  Strands.prototype.dispose = function () {
    try { var ext = this.gl && this.gl.getExtension('WEBGL_lose_context'); if (ext && !this.lost) ext.loseContext(); } catch (e) { /* gone */ }
    if (this.cv && this.cv.parentNode) this.cv.parentNode.removeChild(this.cv);
  };

  /* =====================================================================================
     Look 2, "ribbons": each ribbon IS its arrow's outline (360 boundary samples). Every sample
     knows where it sits along the arrow (u, tail to tip) and across it (v), so the same polygon
     can be drawn as a tapered satin ribbon on a spiral, and wound, in polar coordinates around
     the arc's centre, into the exact silhouette. Blue turns clockwise all the way in; green turns
     counter-clockwise, slows, reverses and winds in clockwise: they counter-rotate, then lock.
     ===================================================================================== */
  var GUIDES = [[350, 557, 234, 434, 278, 184, 510, 182, 943, 183], [661, 272, 786, 407, 732, 647, 510, 647, 77, 646]];
  var NBND = 360, NG = 240, R_MID = (R_IN + R_OUT) / 2, SPAN = 1.25 * PI, SHAPES = null;
  function pathPoints(d) {
    var n = d.match(/-?(?:\d+\.?\d*|\.\d+)/g).map(Number), pts = [n[0], n[1]], x = n[0], y = n[1];
    for (var i = 2; i + 1 < n.length; i += 2) { x += n[i]; y += n[i + 1]; pts.push(x, y); }
    return pts;
  }
  function resampleLine(pts, n, closed) {   // n points evenly spaced along a polyline
    var m = pts.length / 2, cum = [0], i, j = 0;
    for (i = 1; i <= (closed ? m : m - 1); i++) {
      var a = (i - 1) % m, b = i % m;
      cum.push(cum[i - 1] + Math.hypot(pts[b * 2] - pts[a * 2], pts[b * 2 + 1] - pts[a * 2 + 1]));
    }
    var total = cum[cum.length - 1], X = new Float32Array(n), Y = new Float32Array(n), div = closed ? n : n - 1;
    for (var k = 0; k < n; k++) {
      var sv = total * k / div;
      while (j < cum.length - 2 && cum[j + 1] < sv) j++;
      var a2 = j % m, b2 = (j + 1) % m, f = (sv - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
      X[k] = mix(pts[a2 * 2], pts[b2 * 2], f); Y[k] = mix(pts[a2 * 2 + 1], pts[b2 * 2 + 1], f);
    }
    return { x: X, y: Y };
  }
  function ribbonShapes() {
    if (SHAPES) return SHAPES;
    SHAPES = [];
    for (var a = 0; a < 2; a++) {
      var B = resampleLine(pathPoints(PATHS[a]), NBND, true), G = GUIDES[a], raw = [], i, k;
      for (i = 0; i <= 120; i++) {
        var u = i / 120, v = 1 - u;
        raw.push(v * v * v * G[0] + 3 * v * v * u * G[2] + 3 * v * u * u * G[4] + u * u * u * G[6],
          v * v * v * G[1] + 3 * v * v * u * G[3] + 3 * v * u * u * G[5] + u * u * u * G[7]);
      }
      raw.push(G[8], G[9]);
      var g = resampleLine(raw, NG + 1, false), cx = CX, cy = CY[a];
      var gth = new Float32Array(NG + 1), grr = new Float32Array(NG + 1);
      for (k = 0; k <= NG; k++) {
        var th = Math.atan2(g.y[k] - cy, g.x[k] - cx);
        gth[k] = k ? gth[k - 1] + wrapPi(th - gth[k - 1]) : th;
        grr[k] = Math.hypot(g.x[k] - cx, g.y[k] - cy);
      }
      var U = new Float32Array(NBND), V = new Float32Array(NBND), TH = new Float32Array(NBND), RR = new Float32Array(NBND);
      for (i = 0; i < NBND; i++) {
        var bx = B.x[i], by = B.y[i], best = Infinity, kb = 0;
        for (k = 0; k <= NG; k++) { var dx = bx - g.x[k], dy = by - g.y[k], dd = dx * dx + dy * dy; if (dd < best) { best = dd; kb = k; } }
        var k0 = max(0, kb - 1), k1 = min(NG, kb + 1), tx = g.x[k1] - g.x[k0], ty = g.y[k1] - g.y[k0], tl = Math.hypot(tx, ty) || 1;
        U[i] = kb / NG;
        V[i] = ((bx - g.x[kb]) * -ty + (by - g.y[kb]) * tx) / tl / 52;
        TH[i] = gth[kb] + wrapPi(Math.atan2(by - cy, bx - cx) - gth[kb]);
        RR[i] = Math.hypot(bx - cx, by - cy);
      }
      SHAPES.push({ u: U, v: V, th: TH, r: RR, gth: gth, grr: grr, cx: cx, cy: cy });
    }
    return SHAPES;
  }
  function Ribbons(run) { this.run = run; this.ready = Promise.resolve(); this.ok = true; }
  Ribbons.prototype.init = function (host, L) {
    var cv = this.cv = h('canvas', { 'class': 'vh-ix-fx' }), g = this.g = cv.getContext('2d');
    if (!g) throw new Error('no canvas');
    this.sh = ribbonShapes();
    this.small = L.vw < 640;
    this.out = new Float32Array(NBND * 2); this.wfs = new Float32Array(NBND);
    this.fill = GRAD.map(function (d) {
      var lg = g.createLinearGradient(d[0], d[1], d[2], d[3]);
      d[4].forEach(function (st) { lg.addColorStop(st[0], st[1]); });
      return lg;
    });
    host.appendChild(cv);
    this.resize(L);
  };
  Ribbons.prototype.resize = function (L) {
    // only the formation needs pixels: a box around it, not the whole viewport
    var half = L.form.w * 0.74, x0 = max(0, L.form.cx - half), y0 = max(0, L.form.cy - half);
    var x1 = min(L.vw, L.form.cx + half), y1 = min(L.vh, L.form.cy + half), dpr = min(L.dpr, L.vw < 640 ? 1.5 : 2);
    this.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, dpr: dpr };
    this.cv.width = Math.round(this.box.w * dpr); this.cv.height = Math.round(this.box.h * dpr);
    this.cv.style.width = this.box.w + 'px'; this.cv.style.height = this.box.h + 'px';
    this.cv.style.transform = 'translate(' + x0 + 'px,' + y0 + 'px)';
  };
  Ribbons.prototype.clear = function () {
    this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.cv.width, this.cv.height);
  };
  // angle of the whole ribbon (radians, + is clockwise on screen), reaching 0 as the mark forms
  function spin(a, t) {
    var x = c01(t / FORM);
    if (a === 0) return -1.55 * PI * Math.pow(1 - x, 2.4);              // blue: clockwise, landing softly
    return 1.5 * PI * (1 - x) * (1 - x) * (1 - 2.5 * x);                  // green: counter-clockwise, then reverses
  }
  // Where sample (u, v) of ribbon a sits at time t (target polar tht, rt); writes this.px/py in mark
  // units and returns its morph (0 swirl .. 1 formed). In the swirl each ribbon is a tapered satin
  // band on a spiral arm that twists as it flows (its width passes through zero and flips, showing
  // the reverse side); the twist, the arm and the tilt all relax into the flat arrow as it forms.
  Ribbons.prototype.place = function (a, u, v, tht, rt, t, F) {
    var sh = this.sh[a], mi = EASE.move(c01((t - 0.5 - 0.12 * u) / 0.5));
    var ths = sh.gth[0] + SPAN * 0.5 + (u - 0.5) * SPAN * F.span + F.phi[a];
    var arm = a ? 0.95 + 0.85 * u : 1.05 + 0.85 * (1 - u);              // blue: tail outside; green: head outside
    var rs = R_MID * arm * F.kappa + 12 * sin(u * 6.5 - t * 7 + a * 2.1) * (1 - mi);
    var wf = this.wf = mix(cos(PI * (2.2 * u - 1.7 * t) + a * 1.3 + 0.4), 1, mi);
    rs += clamp(v, -1, 1) * 66 * Math.pow(max(0, sin(PI * u)), 0.55) * F.rev * wf;   // barbs fold into the band
    var th = mix(ths, tht, mi), r = mix(rs, rt, mi), x = r * cos(th), y = r * sin(th), e = 1 - mi;
    if (e > 0) {                                                          // a tilted orbit that faces us as it forms
      var c = F.tc, sn = F.ts, xr = x * c + y * sn, yr = -x * sn + y * c;
      xr *= 1 + 0.05 * e; yr *= 1 - 0.16 * e;
      x = xr * c - yr * sn; y = xr * sn + yr * c;
    }
    this.px = sh.cx + x; this.py = sh.cy + y;
    return mi;
  };
  Ribbons.prototype.draw = function (t, xf) {
    var g = this.g, b = this.box, F = this.frame || (this.frame = { phi: [0, 0] }), sh, a, i, j, k;
    this.clear();
    F.rev = EASE.out(c01(t / 0.5)); F.span = mix(0.35, 1, F.rev);
    F.kappa = 1 + 0.38 * (1 - EASE.out(c01(t / 0.95)));                   // the arms sweep in from wide
    F.phi[0] = spin(0, t); F.phi[1] = spin(1, t);
    var psi = -0.42 + 0.3 * t; F.tc = cos(psi); F.ts = sin(psi);
    g.setTransform(b.dpr * xf.k, 0, 0, b.dpr * xf.k, b.dpr * (xf.ox - b.x), b.dpr * (xf.oy - b.y));
    var alpha = sstep(0, 0.18, t), px = 1 / xf.k, O = this.out, W = this.wfs, lines = this.small ? 7 : 11;
    for (a = 1; a >= 0; a--) {                                              // green first, blue over it
      sh = this.sh[a];
      var mAvg = 0;
      for (i = 0; i < NBND; i++) {
        mAvg += this.place(a, sh.u[i], sh.v[i], sh.th[i], sh.r[i], t, F);
        O[i * 2] = this.px; O[i * 2 + 1] = this.py; W[i] = this.wf;
      }
      mAvg /= NBND;
      g.save();
      g.globalAlpha = alpha;
      g.beginPath(); g.moveTo(O[0], O[1]);
      for (i = 1; i < NBND; i++) g.lineTo(O[i * 2], O[i * 2 + 1]);
      g.closePath();
      g.fillStyle = this.fill[a]; g.fill();
      var satin = 1 - mAvg;
      if (satin > 0.01) {
        g.strokeStyle = a ? '#8CDBAC' : '#91DDF6'; g.lineWidth = 0.8 * px; g.globalAlpha = alpha * 0.35 * satin; g.stroke();
        g.clip();
        // the reverse side: wherever the twist has flipped the band, a deeper shade of its colour
        g.fillStyle = a ? '#0B5E30' : '#0D6690'; g.globalAlpha = alpha * 0.5 * satin;
        this.backFaces(sh, O, W);
        for (j = 0; j < lines; j++) {                                         // curve-following striations
          var vv = (j / (lines - 1) - 0.5) * 1.7;
          g.beginPath();
          for (k = 0; k <= 72; k++) {
            var u = k / 72, kk = Math.round(u * NG);
            this.place(a, u, vv, sh.gth[kk], sh.grr[kk] + vv * 52, t, F);
            if (k) g.lineTo(this.px, this.py); else g.moveTo(this.px, this.py);
          }
          g.strokeStyle = a ? '#B1E9C7' : '#C0ECFA';
          g.lineWidth = (j % 3 === 0 ? 1.1 : 0.55) * px;
          g.globalAlpha = alpha * satin * (0.08 + (j % 3) * 0.04);
          g.stroke();
        }
      }
      g.restore();
    }
  };
  // The reverse side as closed pieces. Samples run along the outer edge (tail to tip) and back along
  // the inner edge, so one flipped stretch of the band shows up as two runs of samples: pair the runs
  // whose stretches overlap and draw each pair as one piece (the pinch points close it cleanly).
  Ribbons.prototype.backFaces = function (sh, O, W) {
    var runs = [], st = -1, n, g = this.g;
    for (n = 0; n < NBND; n++) {
      var back = W[n] < 0;
      if (back && st < 0) st = n;
      if (!back && st >= 0) { runs.push([st, n - 1]); st = -1; }
    }
    if (st >= 0) runs.push([st, NBND - 1]);
    if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] === NBND - 1) { var l = runs.pop(); runs[0] = [l[0], runs[0][1] + NBND]; }
    var groups = [];
    runs.forEach(function (r) {
      var lo = 1, hi = 0;
      for (var i = r[0]; i <= r[1]; i++) { var u = sh.u[i % NBND]; if (u < lo) lo = u; if (u > hi) hi = u; }
      for (var k = 0; k < groups.length; k++) if (lo <= groups[k].hi + 0.01 && hi >= groups[k].lo - 0.01) { groups[k].runs.push(r); return; }
      groups.push({ lo: lo, hi: hi, runs: [r] });
    });
    g.beginPath();
    groups.forEach(function (gr) {
      var started = false;
      gr.runs.forEach(function (r) {
        for (var i = r[0]; i <= r[1]; i++) { var ii = i % NBND; if (started) g.lineTo(O[ii * 2], O[ii * 2 + 1]); else { g.moveTo(O[ii * 2], O[ii * 2 + 1]); started = true; } }
      });
      g.closePath();
    });
    g.fill();
  };
  Ribbons.prototype.dispose = function () { if (this.cv && this.cv.parentNode) this.cv.parentNode.removeChild(this.cv); };

  var LOOKS = { ribbons: Ribbons, strands: Strands };

  /* =====================================================================================
     A run: one overlay from mount to removal (live, reduced, or frozen for seek)
     ===================================================================================== */
  function defaultTarget() {
    return doc.querySelector('[data-vh-intro-target]') || doc.querySelector('.vh-top .brand .vh-mark, .vh-top .brand img');
  }
  function wordTarget(mark) {
    var host = mark && mark.closest ? mark.closest('[data-vh-intro-lockup], .lockup, .brand') : null;
    return doc.querySelector('[data-vh-intro-word]') || (host && host.querySelector('.word, .vh-word')) || null;
  }
  function forced() {
    var m = /[?&]intro=(ribbons|strands)\b/.exec(w.location.search || '');
    return m ? m[1] : null;
  }
  function pick(v) {
    if (LIST.indexOf(v) >= 0) return v;
    return forced() || LIST[Math.random() < 0.5 ? 0 : 1];
  }

  function Run(opts) {
    var self = this;
    this.opts = opts; this.S = {}; this.t = 0; this.cache = new Map();
    this.done = false; this.frozen = !!opts.frozen;
    this.promise = new Promise(function (res) { self.resolve = res; });
  }
  Run.prototype.css = function (n, prop, val) {
    var m = this.cache.get(n);
    if (!m) { m = {}; this.cache.set(n, m); }
    if (m[prop] !== val) { m[prop] = val; n.style[prop] = val; }
  };
  Run.prototype.mount = function () {
    var P = 'vhix' + ((Math.random() * 1e6) | 0) + '-', self = this;
    var ov = h('div', { 'class': 'vh-intro vh-ix', 'aria-hidden': 'true' });
    var back = h('div', { 'class': 'vh-ix-back' }), ground = h('canvas', { 'class': 'vh-ix-ground' });
    back.appendChild(ground);
    var mark = h('div', { 'class': 'vh-ix-mark' }), sweep = buildSweep(P), finish = buildFinish(P);
    mark.appendChild(buildFlat()); mark.appendChild(finish); mark.appendChild(sweep.svg);
    var letters = 'ViviHub'.split('').map(function (c) { return h('span', null, [c]); });
    var word = h('p', { 'class': 'vh-ix-word' }, letters);
    var tag = h('p', { 'class': 'vh-ix-tag' }, null);
    var pw = h('p', { 'class': 'vh-ix-word vh-ix-probe' }, ['ViviHub']), pt = h('p', { 'class': 'vh-ix-tag vh-ix-probe' }, null);
    [back, mark, word, tag, pw, pt].forEach(function (n) { ov.appendChild(n); });
    doc.body.appendChild(ov);
    this.el = { root: ov, back: back, ground: ground, mark: mark, finish: finish, sweep: sweep.rect, sweepSvg: sweep.svg, word: word, letters: letters, tag: tag };
    this.probe = { w: pw, t: pt };
    var tgt = this.opts.target;                        // an element, a selector, or false for none
    if (typeof tgt === 'string') tgt = doc.querySelector(tgt);
    this.tgt = { mark: tgt === false ? null : tgt || defaultTarget() };
    this.tgt.word = this.tgt.mark ? wordTarget(this.tgt.mark) : null;
    this.layout();
    this.tl = new Timeline(this.S);
    this.warm = 3;
    // the brand faces load now if the page has not asked for them yet; the lock-up re-measures once in
    var fl = doc.fonts && doc.fonts.load ? Promise.race([
      Promise.all(['700 48px Sora', '500 16px "Atkinson Hyperlegible Next"', '700 16px "Atkinson Hyperlegible Next"'].map(function (f) {
        return doc.fonts.load(f).catch(function () {});
      })),
      new Promise(function (r) { setTimeout(r, 1200); })
    ]) : Promise.resolve();
    this.fonts = fl.then(function () { if (!self.done) { self.layout(); self.render(self.t); } });
    this.onResize = function () {
      clearTimeout(self.rz);
      self.rz = setTimeout(function () {
        if (self.done) return;
        self.layout(); self.paintGround();
        if (self.look) self.look.resize(self.L);
        self.render(self.t);
      }, 80);
    };
    w.addEventListener('resize', this.onResize);
  };
  Run.prototype.layout = function () {
    var L = this.L = computeLayout(w.innerWidth, w.innerHeight, this.probe), el = this.el;
    el.word.style.fontSize = L.fs + 'px'; el.tag.style.fontSize = L.ts + 'px';
    this.sizeMark(L.form.w);
    this.cache = new Map();
  };
  Run.prototype.sizeMark = function (wpx) {           // the mark is rastered at this size, then transformed
    this.markW = wpx;
    this.el.mark.style.width = wpx + 'px'; this.el.mark.style.height = wpx * ASPECT + 'px';
  };
  Run.prototype.paintGround = function () { drawGround(this.el.ground, this.L.vw, this.L.vh, this.L.dpr); this.grounded = true; };
  // Build the chosen look. A strands pick without usable WebGL2 becomes ribbons before anything shows.
  Run.prototype.initLook = function () {
    var name = this.vname, look;
    try { look = new LOOKS[name](this); look.init(this.el.back, this.L); }
    catch (e) {
      if (look && look.dispose) look.dispose();
      if (name !== 'strands') throw e;
      this.vname = 'ribbons'; this.fell = true;
      look = new Ribbons(this); look.init(this.el.back, this.L);
    }
    this.look = look;
    this.el.root.setAttribute('data-variant', this.vname);
    api.last = this.vname;
  };
  // WebGL died mid-run: before the mark has formed, carry on as ribbons; after, the glass covers it.
  Run.prototype.lookFailed = function () {
    var self = this;
    setTimeout(function () {
      if (self.done || !self.look || self.vname !== 'strands') return;
      self.look.dispose();
      if (self.t < FORM - 0.25) { self.vname = 'ribbons'; self.fell = true; self.look = new Ribbons(self); self.look.init(self.el.back, self.L); }
      else self.look = null;
    }, 0);
  };
  Run.prototype.markBox = function () {
    var L = this.L, d = this.S.dock;
    return { w: mix(L.form.w, L.lock.w, d), cx: mix(L.form.cx, L.lock.cx, d), cy: mix(L.form.cy, L.lock.cy, d) };
  };

  // Paint frame t. qp: progress of a skip (0..1), when one is under way.
  Run.prototype.render = function (t, qp) {
    var S = this.S, L = this.L, el = this.el, qk = this.quick, i;
    this.t = t;
    this.tl.seek(t);
    var warm = this.warm > 0;
    if (warm) this.warm--;

    /* ground */
    this.css(el.ground, 'opacity', f4(this.grounded ? S.ground : 0));
    this.css(el.ground, 'transform', 'scale(' + (1.05 - 0.05 * S.drift).toFixed(5) + ') rotate(' + f4(1.2 - 1.2 * S.drift) + 'deg)');

    /* the look's own layer (swirl -> formed silhouette), until the glass mark covers it */
    var box = this.markBox(), k = box.w / VB[2];
    if (this.look) {
      var on = S.fx > 0.001 && t < FORM + 0.4;
      try {
        var xf = { k: k, ox: box.cx - box.w / 2 - VB[0] * k, oy: box.cy - box.w * ASPECT / 2 - VB[1] * k };
        // first use: draw a busy frame once and overwrite it in the same frame, so the GPU compiles
        // its shaders here (in the ground beat) and not as the swirl first becomes visible
        if (on && !this.lookWarm && (!this.look.check || this.look.check())) { this.look.draw(0.95, xf); this.lookWarm = true; }
        if (on) { this.look.draw(t, xf); this.lookClear = false; }
        else if (!this.lookClear) { this.look.clear(); this.lookClear = true; }
      } catch (e) { this.lookFailed(); }
      this.css(this.look.cv, 'opacity', f4(S.fx));
      if (!on && !this.frozen && t > FORM + 0.4) { this.look.dispose(); this.look = null; }   // GPU memory back early
    }

    /* the hand-off: the normal one from HANDOFF, or a skip's quick one from the current frame */
    var hp = qk ? (qk.formed ? qp : 0) : S.out, handing = hp > 0 || (qk && qk.formed);
    var mk = this.tgt.mark, T = handing && mk ? visibleRect(mk) : null;
    var finishOp = 1, wordOp = 1, tagOp = S.tag, bg = 1, lockOp = 1, wordXf = null, mb = box, sweepOn = S.sweep > 0 && S.sweep < 1;
    if (handing) {
      sweepOn = false;
      var from = qk ? qk.box : { w: L.lock.w, cx: L.lock.cx, cy: L.lock.cy }, fromW = from.w * ASPECT;
      if (T) {                                        // fly onto the page's mark, landing as its flat self
        // the flight ends at 92%: the last frames are a still landing while the page finishes clearing
        var hf = c01(hp / 0.92), q = EASE.move(hf), qy = EASE.move(min(1, hf * 1.14));
        var x0 = from.cx - from.w / 2, y0 = from.cy - fromW / 2, ww = mix(from.w, T.width, q);
        mb = { w: ww, cx: mix(x0, T.left, q) + ww / 2, cy: mix(y0, T.top, qy) + ww * ASPECT / 2 };
        finishOp = 1 - sstep(0.1, 0.8, hp);
        var TW = this.tgt.word && (!qk || qk.t >= 2.0) ? visibleRect(this.tgt.word) : null;
        if (TW) {                                     // the word lands on the page's word
          if (!this.tws) { var cs = w.getComputedStyle(this.tgt.word); this.tws = parseFloat(cs.fontSize) / L.fs || 1; }
          // beside the mark (desktop) the word may rise first; under it (stacked) it moves aside first
          var sy = this.tws, sx = TW.width / L.ww, qwx = L.stacked ? qy : q, qwy = L.stacked ? EASE.move(c01((hf - 0.12) / 0.88)) : qy;
          wordXf = 'translate(' + mix(L.word.x, TW.left, qwx).toFixed(2) + 'px,' + mix(L.word.y, TW.top + TW.height / 2 - sy * L.wh / 2, qwy).toFixed(2) +
            'px) scale(' + mix(1, sx, q).toFixed(5) + ',' + mix(1, sy, q).toFixed(5) + ')';
        } else wordOp = 1 - EASE.in(c01(hp / (qk ? 0.5 : 0.32)));     // gone before the page shows through
        tagOp *= 1 - c01(hp / (qk ? 0.4 : 0.27));
        // the page shows through only once the flight is past its body text (move ease at ~65%), so
        // the flying mark and word never double-expose over the card; they land as it clears
        bg = 1 - EASE.inOut(c01((hp - 0.5) / 0.5));
      } else {                                        // no target: the lock-up dissolves into the ground,
        lockOp = 1 - sstep(0, 0.5, hp);               // then the ground gives way to the page's own
        bg = 1 - EASE.inOut(c01((hp - 0.38) / 0.62));
        var sc = 1 - 0.035 * EASE.out(hp);
        mb = { w: box.w * sc, cx: box.cx, cy: box.cy - 4 * EASE.out(hp) };
      }
    }

    /* backdrop: 0.995, never 1, so the page under it is always rastered and the reveal does not hitch */
    this.css(el.back, 'opacity', f4(bg * 0.995));
    this.css(el.root, 'opacity', qk && !qk.formed ? f4(1 - EASE.out(qp)) : '1');

    /* mark: raster at the formation size, at the lock-up size once docked, and at its true size in flight */
    var want = handing && T ? mb.w : S.dock >= 1 && t >= 2 ? L.lock.w : L.form.w;   // re-raster in the hold
    if (abs(want - this.markW) > 0.25) this.sizeMark(want);
    var mw = this.markW, sc2 = mb.w / mw;
    this.css(el.mark, 'opacity', warm ? '0.01' : f4(S.mark * lockOp));
    this.css(el.mark, 'transform', 'translate(' + (mb.cx - mb.w / 2).toFixed(2) + 'px,' + (mb.cy - mb.w * ASPECT / 2).toFixed(2) + 'px) scale(' + sc2.toFixed(5) + ')');
    this.css(el.finish, 'opacity', f4(finishOp));
    this.css(el.finish, 'visibility', finishOp > 0.004 ? 'visible' : 'hidden');
    var sx2 = (warm ? 600 : 60 + 1140 * S.sweep).toFixed(1);
    if (this.lastSweep !== sx2) { this.lastSweep = sx2; el.sweep.setAttribute('transform', 'translate(' + sx2 + ' 0)'); }
    this.css(el.sweepSvg, 'opacity', warm ? '0.01' : sweepOn ? '1' : '0.001');

    /* word: letters rise in the mark's wake; transparent for the first part of the rise (no fragments) */
    for (i = 0; i < 7; i++) {
      var v = S['w' + i];
      this.css(el.letters[i], 'opacity', warm ? '0.01' : f4(sstep(0.22, 0.78, v)));
      this.css(el.letters[i], 'transform', 'translateY(' + f4(warm ? 0 : (1 - v) * 0.5) + 'em)');
    }
    var clipW = 'none', clipT = 'none';
    if (!handing) {
      var wakeX = mb.cx + mb.w / 2 + L.fs * 0.1, wakeY = mb.cy + mb.w * ASPECT / 2 + L.fs * 0.15;
      var cw = L.stacked ? wakeY - L.word.y : wakeX - L.word.x, ct = L.stacked ? wakeY - L.tag.y : wakeX - L.tag.x;
      if (cw > 0) clipW = L.stacked ? 'inset(' + cw.toFixed(1) + 'px 0 0 0)' : 'inset(0 0 0 ' + cw.toFixed(1) + 'px)';
      if (ct > 0) clipT = L.stacked ? 'inset(' + ct.toFixed(1) + 'px 0 0 0)' : 'inset(0 0 0 ' + ct.toFixed(1) + 'px)';
    }
    this.css(el.word, 'clipPath', clipW); this.css(el.tag, 'clipPath', clipT);
    this.css(el.word, 'opacity', f4(wordOp * lockOp));
    this.css(el.word, 'transform', wordXf || 'translate(' + L.word.x.toFixed(2) + 'px,' + (L.word.y - (handing && !T ? 4 * EASE.out(hp) : 0)).toFixed(2) + 'px)');
    this.css(el.tag, 'opacity', warm ? '0.01' : f4(tagOp * lockOp));
    this.css(el.tag, 'transform', 'translate(' + L.tag.x.toFixed(2) + 'px,' + (L.tag.y + (1 - S.tag) * 8 - (handing && !T ? 4 * EASE.out(hp) : 0)).toFixed(2) + 'px)');
  };

  // The page's mark (and word) hide while the intro is up, so the flight lands on an empty slot.
  Run.prototype.hideTargets = function () {
    var self = this;
    this.hidden = [];
    [this.tgt.mark, this.tgt.word].forEach(function (n) {
      if (n && n.style) { self.hidden.push([n, n.style.visibility]); n.style.visibility = 'hidden'; }
    });
  };
  Run.prototype.showTargets = function () {
    (this.hidden || []).forEach(function (p) { p[0].style.visibility = p[1]; });
    this.hidden = [];
  };
  Run.prototype.listen = function (fn) {
    var y0 = w.pageYOffset, self = this;
    this.onSkip = function (e) { if (e.type !== 'scroll' || abs(w.pageYOffset - y0) > 2) fn.call(self); };
    SKIP_ON.forEach(function (n) { w.addEventListener(n, self.onSkip, { capture: true, passive: true }); });
  };

  /* live playback */
  Run.prototype.start = function () {
    var self = this;
    this.call = now();
    this.vname = api.last = pick(this.opts.variant);
    root.classList.add('vh-intro');
    if (!doc.body || media('(forced-colors: active)')) { this.vname = null; this.finish(true); return this.promise; }
    this.hard = setTimeout(function () { self.finish(!self.ended); }, HARD_MS);
    try {
      this.mount();
      root.classList.add('vh-intro-on');            // the CSS first frame steps aside in the same frame
      if (media('(prefers-reduced-motion: reduce)')) { this.emitStart(); return this.reduced(); }
      this.hideTargets();
      this.listen(this.skip);
      this.render(0);
    } catch (e) { this.finish(true); return this.promise; }
    // set-up that costs time (ground, the look) runs after the overlay's first paint
    this.raf = w.requestAnimationFrame(function () {
      if (self.done) return;
      try { self.paintGround(); if (!self.quick) self.initLook(); } catch (e) { self.finish(true); return; }
      self.emitStart();                             // after set-up, so it names the look that really plays
      self.loop();
    });
    return this.promise;
  };
  Run.prototype.loop = function () {
    var self = this;
    function frame(ts) {
      if (self.done) return;
      if (self.t0 == null) self.t0 = min(ts, self.call + SLACK * 1000);
      if (self.quick) {
        var qp = c01((ts - self.quick.at) / (QUICK * 1000));
        self.render(self.quick.formed ? self.quick.t : max(0, (ts - self.t0) / 1000), qp);
        if (qp >= 1) { self.finish(true); return; }
      } else {
        var t = (ts - self.t0) / 1000;
        if (t >= TOTAL) { self.render(TOTAL); self.ended = true; self.finish(false); return; }
        self.render(max(0, t));
      }
      self.raf = w.requestAnimationFrame(frame);
    }
    this.raf = w.requestAnimationFrame(frame);
  };
  // Skip: from the current frame, 200 ms to gone. Once the mark has formed it flies to the page's
  // mark; before that the whole overlay fades while the swirl keeps moving under it.
  Run.prototype.skip = function () {
    if (this.done || this.quick || this.frozen) return;
    if (this.reducedRun) { this.fadeNow(true); return; }
    var t = this.t0 == null ? 0 : (now() - this.t0) / 1000;
    if (t >= HANDOFF) return;                       // already handing off
    var formed = this.S.mark >= 0.99 && !!visibleRect(this.tgt.mark);
    this.quick = { at: now(), t: t, formed: formed, box: this.markBox() };
    if (!formed) this.showTargets();
  };

  /* reduced motion: the finished lock-up, still, ~600 ms on the wall clock, then a short fade */
  Run.prototype.reduced = function () {
    var self = this;
    this.reducedRun = true;
    this.paintGround();
    this.tl.seek(2.1); this.warm = 0;
    this.render(2.1);
    this.css(this.el.sweepSvg, 'opacity', '0.001');
    this.listen(function () { this.fadeNow(true); });
    this.rmTimer = setTimeout(function () { self.fadeNow(false); }, RM_HOLD);
    return this.promise;
  };
  Run.prototype.fadeNow = function (skipped) {
    if (this.done || this.fading) return;
    var self = this, t0 = now();
    this.fading = true;
    clearTimeout(this.rmTimer);
    (function f() {
      if (self.done) return;
      var p = c01((now() - t0) / RM_FADE);
      self.css(self.el.root, 'opacity', f4(1 - p));
      if (p >= 1) { self.finish(!!skipped); return; }
      self.raf = w.requestAnimationFrame(f);
    })();
  };

  Run.prototype.emitStart = function () {
    if (this.frozen || this.startSent) return;
    this.startSent = true;
    emit('vh:intro-start', { variant: this.vname || null });
  };
  /* everything goes: overlay, listeners, timers, GPU context; the page's mark comes back */
  Run.prototype.finish = function (skipped) {
    if (this.done) return;
    this.emitStart();                               // start always precedes end
    this.done = true;
    var self = this;
    w.cancelAnimationFrame(this.raf);
    clearTimeout(this.hard); clearTimeout(this.rz); clearTimeout(this.rmTimer);
    if (this.onSkip) SKIP_ON.forEach(function (n) { w.removeEventListener(n, self.onSkip, true); });
    if (this.onResize) w.removeEventListener('resize', this.onResize);
    if (this.tl) this.tl.kill();
    if (this.look) { this.look.dispose(); this.look = null; }
    this.showTargets();
    if (this.el && this.el.root.parentNode) this.el.root.parentNode.removeChild(this.el.root);
    if (run === this) run = null;
    if (!this.frozen) {
      root.classList.add('vh-intro-done');
      root.classList.remove('vh-intro', 'vh-intro-on');
      emit('vh:intro-end', { skipped: !!skipped, variant: this.vname || null });
    }
    this.resolve();
  };

  /* frozen frames (seek): deterministic, dismissable by any input */
  Run.prototype.freeze = function () {
    this.vname = pick(this.opts.variant);
    this.mount();
    this.warm = 0;
    this.paintGround();
    this.initLook();
    this.hideTargets();
    this.listen(function () { this.finish(true); });
    var self = this;
    this.ready = Promise.all([this.fonts, this.look.ready.catch(function () {
      if (!self.done && self.vname === 'strands') { self.look.dispose(); self.vname = 'ribbons'; self.look = new Ribbons(self); self.look.init(self.el.back, self.L); }
    })]);
  };

  /* ---------------- public API ---------------- */
  var run = null;
  var api = {
    duration: TOTAL,
    variants: LIST.slice(),
    last: null,
    play: function (arg) {
      var opts = typeof arg === 'string' ? { variant: arg } : (arg || {});
      if (run && !run.done) {
        if (!run.frozen) return run.promise;
        run.finish(true);
      }
      eases();
      run = new Run(opts);
      return run.start();
    },
    skip: function () { if (run && !run.done) { if (run.frozen) run.finish(true); else run.skip(); } },
    seek: function (sec, variant, opts) {
      var t = Math.max(0, +sec || 0);
      if (run && !run.done && !run.frozen) run.finish(true);
      if (t >= TOTAL) { if (run) run.finish(false); return Promise.resolve(); }
      eases();
      var want = variant || (run && run.frozen ? run.opts.variant || run.vname : null);
      if (!run || run.done || (want && want !== run.vname && !(want === 'strands' && run.fell))) {
        if (run) run.finish(true);
        run = new Run({ frozen: true, variant: want, target: opts && opts.target });
        try { run.freeze(); } catch (e) { run.finish(true); return Promise.resolve(); }
      }
      var it = run;
      it.render(t);
      return it.ready.then(function () { if (!it.done) { it.layout(); it.render(t); } });
    },
    stop: function () { if (run) run.finish(true); }
  };
  w.ViviIntro = api;

  /* auto-start: admin-head.js set html.vh-intro before first paint and, only then, loaded this file
     (async: it may run while the page is still parsing, or after DOMContentLoaded). It starts at
     DOMContentLoaded, once the deferred scripts (GSAP and CustomEase among them) have run and the
     page's mark is in the DOM, or at once when it arrives later than that; fx.css paints the first
     frame until then. */
  function domLoaded() {
    if (doc.readyState === 'complete') return true;
    try {
      var nav = w.performance.getEntriesByType('navigation')[0];
      if (nav) return nav.domContentLoadedEventStart > 0;
    } catch (e) { /* old engine */ }
    return doc.readyState !== 'loading';
  }
  function autoStart() {
    if (!root.classList.contains('vh-intro')) return;   // admin-head.js's 3.2s cap came first
    if (now() > LATE_MS || doc.visibilityState === 'hidden') {
      // too late to be the page's first moment (or nobody is looking): hand straight to the page
      emit('vh:intro-start', { variant: null });
      root.classList.add('vh-intro-done'); root.classList.remove('vh-intro', 'vh-intro-on');
      emit('vh:intro-end', { skipped: true, variant: null, late: true });
    } else api.play({ target: defaultTarget() });
  }
  if (root.classList.contains('vh-intro')) {
    if (domLoaded()) autoStart();
    else doc.addEventListener('DOMContentLoaded', autoStart);
  }
})(window, document);
