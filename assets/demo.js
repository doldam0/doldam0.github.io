// Interactive demos for WorMI, TMoW, and MuSix. Each one is a small toy model
// of the method, written to show the mechanism, not to reproduce the numbers.
// All visible text lives in the HTML; this file only moves things.
(function () {
  var stage = document.querySelector('.stage[data-demo]');
  if (!stage) return;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var demos = { wormi: wormi, tmow: tmow, musix: musix };
  if (demos[stage.dataset.demo]) demos[stage.dataset.demo](stage);

  function softmax(values, temperature) {
    var max = Math.max.apply(null, values);
    var exps = values.map(function (v) { return Math.exp((v - max) / temperature); });
    var sum = exps.reduce(function (a, b) { return a + b; }, 0);
    return exps.map(function (e) { return e / sum; });
  }

  // ---- WorMI -------------------------------------------------------------
  // Scene = a set of objects. Each world model knows a set of objects. The
  // closest three are "implanted", and the LLM's attention over them is a
  // softmax of the same closeness.
  function wormi(root) {
    var chips = root.querySelectorAll('.chip');
    var models = Array.prototype.map.call(root.querySelectorAll('.wm'), function (el) {
      return { el: el, objs: el.dataset.objs.split(' ') };
    });
    var attn = root.querySelector('.attn');
    var empty = root.querySelector('.empty');
    var K = 3;

    function scene() {
      var on = [];
      for (var i = 0; i < chips.length; i++) {
        if (chips[i].getAttribute('aria-pressed') === 'true') on.push(chips[i].dataset.obj);
      }
      return on;
    }

    function update() {
      var seen = scene();
      models.forEach(function (m) {
        var shared = m.objs.filter(function (o) { return seen.indexOf(o) !== -1; }).length;
        m.sim = seen.length ? shared / Math.sqrt(seen.length * m.objs.length) : 0;
        m.el.querySelector('.meter-fill').style.setProperty('--w', m.sim.toFixed(3));
        m.el.querySelector('.meter-val').textContent = m.sim.toFixed(2);
      });
      var chosen = models
        .filter(function (m) { return m.sim > 0; })
        .sort(function (a, b) { return b.sim - a.sim; })
        .slice(0, K);
      models.forEach(function (m) {
        m.el.classList.toggle('is-on', chosen.indexOf(m) !== -1);
      });

      var weights = softmax(chosen.map(function (m) { return m.sim; }), 0.2);
      attn.textContent = '';
      chosen.forEach(function (m, i) {
        var li = document.createElement('li');
        li.innerHTML =
          '<p class="attn-name">' + m.el.querySelector('.wm-name').innerHTML + '</p>' +
          '<p class="meter"><span class="meter-track"><span class="meter-fill"></span></span>' +
          '<span class="meter-val">' + Math.round(weights[i] * 100) + '%</span></p>';
        li.querySelector('.meter-fill').style.setProperty('--w', weights[i].toFixed(3));
        attn.appendChild(li);
      });
      empty.hidden = chosen.length > 0;
    }

    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function () {
        this.setAttribute('aria-pressed', String(this.getAttribute('aria-pressed') !== 'true'));
        update();
      });
    }
    var presets = root.querySelectorAll('[data-preset]');
    for (var p = 0; p < presets.length; p++) {
      presets[p].addEventListener('click', function () {
        var want = this.dataset.preset.split(' ');
        for (var c = 0; c < chips.length; c++) {
          chips[c].setAttribute('aria-pressed', String(want.indexOf(chips[c].dataset.obj) !== -1));
        }
        update();
      });
    }
    presets[2].click();
  }

  // ---- TMoW --------------------------------------------------------------
  // Prototypes and the environment are unit vectors. Deep layer: the vectors
  // point wherever the domain says. Shallow layer: every vector shares a large
  // common part, so they sit close together. Routing = softmax over the top 3
  // cosine similarities. "Refine" applies the paper's update rule (Eq. 6).
  function tmow(root) {
    var SVG = 'http://www.w3.org/2000/svg';
    var R = 88;
    var TOP_K = 3;
    var TAU = 0.15;
    var ALPHA = 0.3;
    var TAU_R = 0.3;
    var HOME = [20, 110, 200, 290];
    var names = document.getElementById('tmow-names').content;
    var slider = root.querySelector('#tmow-env');
    var stepsOut = root.querySelector('[data-out="steps"]');
    var layers = Array.prototype.map.call(root.querySelectorAll('.ring-panel'), function (panel) {
      return {
        shallow: panel.dataset.layer === 'shallow',
        svg: panel.querySelector('.ring'),
        bars: panel.querySelector('.mixbars'),
        protos: []
      };
    });
    var steps = 0;

    function unit(v) {
      var n = Math.hypot(v[0], v[1]) || 1;
      return [v[0] / n, v[1] / n];
    }
    function embed(deg, shallow) {
      var a = deg * Math.PI / 180;
      var v = [Math.cos(a), Math.sin(a)];
      return shallow ? unit([0.28 * v[0], -1 + 0.28 * v[1]]) : v;
    }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }

    function reset() {
      steps = 0;
      layers.forEach(function (layer) {
        layer.protos = HOME.map(function (deg, k) {
          return { v: embed(deg, layer.shallow), k: k };
        });
      });
      root.querySelector('[data-act="augment"]').disabled = false;
      build();
      update();
    }

    function make(tag, attrs, parent) {
      var el = document.createElementNS(SVG, tag);
      for (var key in attrs) el.setAttribute(key, attrs[key]);
      parent.appendChild(el);
      return el;
    }

    function build() {
      layers.forEach(function (layer) {
        layer.svg.textContent = '';
        layer.bars.textContent = '';
        make('circle', { class: 'ring-line', r: R }, layer.svg);
        layer.protos.forEach(function (p) {
          p.link = make('line', { class: 'ring-link p' + p.k }, layer.svg);
        });
        layer.protos.forEach(function (p) {
          p.dot = make('circle', { class: 'ring-proto p' + p.k, r: 8 }, layer.svg);
          var li = document.createElement('li');
          li.className = 'p' + p.k;
          li.innerHTML =
            '<span class="swatch"></span><span class="mix-name">' +
            names.querySelector('[data-k="' + p.k + '"]').innerHTML + '</span>' +
            '<span class="meter-track"><span class="meter-fill"></span></span>' +
            '<span class="meter-val">0%</span>';
          layer.bars.appendChild(li);
          p.bar = li;
        });
        layer.env = make('circle', { class: 'ring-env', r: 11 }, layer.svg);
      });
    }

    function route(layer, env) {
      var sims = layer.protos.map(function (p) { return dot(p.v, env); });
      var order = sims.map(function (s, i) { return i; }).sort(function (a, b) { return sims[b] - sims[a]; });
      var top = order.slice(0, TOP_K);
      var w = softmax(top.map(function (i) { return sims[i]; }), TAU);
      var weights = sims.map(function () { return 0; });
      top.forEach(function (i, n) { weights[i] = w[n]; });
      return { sims: sims, weights: weights };
    }

    function update() {
      var deg = Number(slider.value);
      layers.forEach(function (layer) {
        var env = embed(deg, layer.shallow);
        var result = route(layer, env);
        layer.env.setAttribute('cx', env[0] * R);
        layer.env.setAttribute('cy', env[1] * R);
        layer.protos.forEach(function (p, i) {
          var w = result.weights[i];
          p.dot.setAttribute('cx', p.v[0] * R);
          p.dot.setAttribute('cy', p.v[1] * R);
          p.link.setAttribute('x1', env[0] * R);
          p.link.setAttribute('y1', env[1] * R);
          p.link.setAttribute('x2', p.v[0] * R);
          p.link.setAttribute('y2', p.v[1] * R);
          p.link.style.strokeWidth = (w * 9).toFixed(2);
          p.link.style.opacity = w > 0 ? 0.85 : 0;
          p.bar.classList.toggle('is-off', w === 0);
          p.bar.querySelector('.meter-fill').style.setProperty('--w', w.toFixed(3));
          p.bar.querySelector('.meter-val').textContent = Math.round(w * 100) + '%';
        });
      });
      stepsOut.textContent = steps;
    }

    // Eq. 6: each prototype moves toward a blend of the prototypes similar to
    // it, by a step proportional to its similarity to the current environment.
    function refine() {
      var deg = Number(slider.value);
      layers.forEach(function (layer) {
        var env = embed(deg, layer.shallow);
        var old = layer.protos.map(function (p) { return p.v; });
        layer.protos.forEach(function (p, j) {
          var s = Math.max(0, dot(old[j], env));
          var r = softmax(old.map(function (q) { return dot(old[j], q); }), TAU_R);
          var blend = [0, 0];
          old.forEach(function (q, k) {
            blend[0] += r[k] * q[0];
            blend[1] += r[k] * q[1];
          });
          var step = ALPHA * s;
          p.v = unit([(1 - step) * old[j][0] + step * blend[0], (1 - step) * old[j][1] + step * blend[1]]);
        });
      });
      steps += 1;
      update();
    }

    // A new world model gets its own prototype at the current environment.
    function augment() {
      var deg = Number(slider.value);
      layers.forEach(function (layer) {
        layer.protos.push({ v: embed(deg, layer.shallow), k: 4 });
      });
      root.querySelector('[data-act="augment"]').disabled = true;
      build();
      update();
    }

    slider.addEventListener('input', update);
    root.querySelector('[data-act="refine"]').addEventListener('click', refine);
    root.querySelector('[data-act="augment"]').addEventListener('click', augment);
    root.querySelector('[data-act="reset"]').addEventListener('click', reset);

    // Dragging on the deep ring moves the environment too.
    var deep = layers.filter(function (l) { return !l.shallow; })[0];
    if (deep) {
      var dragging = false;
      var drag = function (e) {
        var rect = deep.svg.getBoundingClientRect();
        var x = e.clientX - rect.left - rect.width / 2;
        var y = e.clientY - rect.top - rect.height / 2;
        slider.value = Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
        update();
      };
      deep.svg.addEventListener('pointerdown', function (e) {
        dragging = true;
        deep.svg.setPointerCapture(e.pointerId);
        drag(e);
      });
      deep.svg.addEventListener('pointermove', function (e) { if (dragging) drag(e); });
      deep.svg.addEventListener('pointerup', function () { dragging = false; });
      deep.svg.addEventListener('pointercancel', function () { dragging = false; });
    }

    reset();
  }

  // ---- MuSix -------------------------------------------------------------
  // A toy room that can catch fire, flood, or be swapped for a new one. The
  // observation is three numbers. Experiential distance is how far the current
  // observation sits from an exponentially weighted picture of recent ones.
  function musix(root) {
    var COLS = 12;
    var ROWS = 6;
    var TICK = 350;
    var BETA = 0.12;
    // Forgetting rate per group: alpha_max * exp(-gamma * (g - 1)), 0.3 and 1.
    var FORGET = [0.3, 0.3 * Math.exp(-1), 0.3 * Math.exp(-2)];
    // Group weights at low, middle, and high distance (paper, Figure 5).
    var ANCHORS = [
      [0.03, [0.58, 0.28, 0.14]],
      [0.42, [0.52, 0.33, 0.15]],
      [0.89, [0.09, 0.21, 0.70]]
    ];
    var world = root.querySelector('.world');
    var stateText = root.querySelector('.world-state');
    var canvas = root.querySelector('.chart');
    var ctx = canvas.getContext('2d');
    var out = {};
    Array.prototype.forEach.call(root.querySelectorAll('[data-out]'), function (el) {
      out[el.dataset.out] = el;
    });
    var cells = [];
    var s;
    var timer = null;

    for (var i = 0; i < COLS * ROWS; i++) {
      var cell = document.createElement('span');
      world.appendChild(cell);
      cells.push(cell);
    }
    var FURNITURE = [[14, 15, 26, 27, 45, 57, 20, 21], [3, 4, 5, 30, 42, 54, 33, 34, 46]];

    function reset() {
      s = {
        mode: 'calm', room: 0, fire: {}, water: 0, t: 0,
        mean: [0, 0, 0], variance: [0.03, 0.03, 0.03],
        history: [], memory: [0, 0, 0], delta: 0
      };
      draw();
    }

    function neighbours(i) {
      var list = [];
      var x = i % COLS;
      if (x > 0) list.push(i - 1);
      if (x < COLS - 1) list.push(i + 1);
      if (i >= COLS) list.push(i - COLS);
      if (i < COLS * (ROWS - 1)) list.push(i + COLS);
      return list;
    }

    function evolve() {
      if (s.mode === 'fire') {
        var burning = Object.keys(s.fire).map(Number);
        if (!burning.length) s.fire[Math.floor(COLS * ROWS / 2) + 3] = true;
        burning.forEach(function (i) {
          neighbours(i).forEach(function (n) {
            if (Math.random() < 0.16) s.fire[n] = true;
          });
        });
      }
      if (s.mode === 'flood' && s.t % 4 === 0 && s.water < ROWS - 1) s.water += 1;
    }

    function observe() {
      var noise = function () { return (Math.random() - 0.5) * 0.3; };
      return [
        Object.keys(s.fire).length / (COLS * ROWS) * 5 + noise(),
        s.water / ROWS * 5 + noise(),
        s.room * 3 + noise()
      ];
    }

    function weightsFor(delta) {
      if (delta <= ANCHORS[0][0]) return ANCHORS[0][1];
      for (var a = 1; a < ANCHORS.length; a++) {
        if (delta <= ANCHORS[a][0]) {
          var lo = ANCHORS[a - 1];
          var hi = ANCHORS[a];
          var f = (delta - lo[0]) / (hi[0] - lo[0]);
          return lo[1].map(function (v, g) { return v + (hi[1][g] - v) * f; });
        }
      }
      return ANCHORS[ANCHORS.length - 1][1];
    }

    function tick() {
      s.t += 1;
      evolve();
      var x = observe();
      var d2 = 0;
      for (var k = 0; k < 3; k++) d2 += Math.pow(x[k] - s.mean[k], 2) / (s.variance[k] + 0.02);
      var distance = Math.sqrt(d2);
      s.delta = 1 - Math.exp(-0.5 * Math.max(0, distance - 0.6));
      // The mean follows quickly; the spread follows slowly and is capped, so
      // a long disturbance stops being surprising but a new one still is.
      for (var m = 0; m < 3; m++) {
        var diff = x[m] - s.mean[m];
        s.mean[m] += BETA * diff;
        s.variance[m] = Math.min(0.6, s.variance[m] + 0.03 * (diff * diff - s.variance[m]));
      }
      var w = weightsFor(s.delta);
      for (var g = 0; g < 3; g++) {
        s.memory[g] = (1 - FORGET[g]) * s.memory[g] + w[g] * s.delta;
      }
      s.history.push(s.delta);
      if (s.history.length > 110) s.history.shift();
      draw();
    }

    function draw() {
      world.dataset.room = s.room;
      for (var i = 0; i < cells.length; i++) {
        var row = Math.floor(i / COLS);
        var kind = '';
        if (FURNITURE[s.room].indexOf(i) !== -1) kind = 'thing';
        if (row >= ROWS - s.water) kind = 'water';
        if (s.fire[i]) kind = 'fire';
        cells[i].className = kind;
      }
      stateText.dataset.current = s.mode;

      var w = weightsFor(s.delta);
      out.delta.textContent = s.delta.toFixed(2);
      for (var g = 0; g < 3; g++) {
        out['w' + (g + 1)].style.setProperty('--w', w[g].toFixed(3));
        out['w' + (g + 1) + 't'].textContent = Math.round(w[g] * 100) + '%';
        out['k' + (g + 1)].style.setProperty('--w', Math.min(1, s.memory[g] * FORGET[g] * 1.4).toFixed(3));
      }
      chart();
    }

    function chart() {
      var ratio = window.devicePixelRatio || 1;
      var width = canvas.clientWidth;
      var height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      var style = getComputedStyle(root);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = style.getPropertyValue('--line').trim() || '#ccc';
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach(function (level) {
        var y = height - 8 - level * (height - 16);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      });
      if (!s.history.length) return;
      ctx.strokeStyle = style.getPropertyValue('--model-a').trim() || '#f60';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      s.history.forEach(function (value, n) {
        var x = width - (s.history.length - 1 - n) * (width / 109);
        var y = height - 8 - value * (height - 16);
        if (n === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    function play(on) {
      clearInterval(timer);
      timer = on ? setInterval(tick, TICK) : null;
      root.classList.toggle('is-playing', on);
    }

    var actions = {
      fire: function () { s.mode = 'fire'; s.water = 0; play(true); },
      flood: function () { s.mode = 'flood'; s.fire = {}; play(true); },
      room: function () { s.mode = 'room'; s.room = 1 - s.room; s.fire = {}; s.water = 0; play(true); },
      toggle: function () { play(!timer); },
      reset: function () { reset(); play(!reduceMotion); }
    };
    Array.prototype.forEach.call(root.querySelectorAll('[data-act]'), function (button) {
      button.addEventListener('click', function () {
        actions[button.dataset.act]();
        draw();
      });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && timer) {
        play(false);
        root.dataset.resume = '1';
      } else if (!document.hidden && root.dataset.resume) {
        delete root.dataset.resume;
        play(true);
      }
    });
    window.addEventListener('resize', chart);

    reset();
    play(!reduceMotion);
  }
})();
