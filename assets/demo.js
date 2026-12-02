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
  // Three linked views of one toy model.
  //  1. A scene graph. At layer L an object has gathered information from
  //     objects up to L-1 steps away.
  //  2. The prototype space of the selected layer. Vectors share a large common
  //     part at shallow layers (objects look alike everywhere) and none at the
  //     deepest layer (scenes differ).
  //  3. The routing weights of every layer: softmax over the top 3 cosine
  //     similarities.
  // "Next step" brings a new observation and applies the paper's update rule
  // (Eq. 6) at every layer.
  function tmow(root) {
    var SVG = 'http://www.w3.org/2000/svg';
    var R = 88;
    var LAYERS = 4;
    var SHARED = [0.85, 0.6, 0.3, 0];
    var TOP_K = 3;
    var TAU = 0.15;
    var ALPHA = 0.3;
    var TAU_R = 0.3;
    var HOME = [20, 110, 200, 290];
    // One graph shape for every scene; only the objects on it change.
    var POS = [[12, 20], [32, 38], [54, 30], [76, 16], [90, 42], [50, 60], [22, 62]];
    var EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6]];

    var names = document.getElementById('tmow-names').content;
    var labels = document.getElementById('tmow-labels').content;
    var scenes = root.querySelectorAll('[data-scene]');
    var layerInput = root.querySelector('#tmow-layer');
    var graph = root.querySelector('.graph');
    var edgesSvg = root.querySelector('.graph-edges');
    var reach = root.querySelector('.reach');
    var ring = root.querySelector('.ring');
    var llm = root.querySelector('.llm');
    var text = document.getElementById('tmow-llm').content;
    var out = {};
    Array.prototype.forEach.call(root.querySelectorAll('[data-out]'), function (el) {
      out[el.dataset.out] = el;
    });

    var base = 20;
    var angle = 20;
    var focus = 0;
    var steps = 0;
    var protos = [];
    var nodes = [];
    var edgeEls = [];
    var ringEls = { links: [], dots: [] };

    function unit(v) {
      var n = Math.hypot(v[0], v[1]) || 1;
      return [v[0] / n, v[1] / n];
    }
    function embed(deg, layer) {
      var a = deg * Math.PI / 180;
      var c = SHARED[layer];
      return unit([(1 - c) * Math.cos(a), -c + (1 - c) * Math.sin(a)]);
    }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1]; }
    function make(tag, attrs, parent) {
      var el = document.createElementNS(SVG, tag);
      for (var key in attrs) el.setAttribute(key, attrs[key]);
      parent.appendChild(el);
      return el;
    }

    // Steps from the focus object to every other object.
    function hops() {
      var dist = POS.map(function () { return Infinity; });
      dist[focus] = 0;
      var queue = [focus];
      while (queue.length) {
        var at = queue.shift();
        EDGES.forEach(function (e) {
          var next = e[0] === at ? e[1] : e[1] === at ? e[0] : -1;
          if (next !== -1 && dist[next] === Infinity) {
            dist[next] = dist[at] + 1;
            queue.push(next);
          }
        });
      }
      return dist;
    }

    function route(layer) {
      var env = embed(angle, layer);
      var sims = protos[layer].map(function (p) { return dot(p.v, env); });
      var order = sims.map(function (x, i) { return i; }).sort(function (a, b) { return sims[b] - sims[a]; });
      var top = order.slice(0, TOP_K);
      var w = softmax(top.map(function (i) { return sims[i]; }), TAU);
      var weights = sims.map(function () { return 0; });
      top.forEach(function (i, n) { weights[i] = w[n]; });
      return { env: env, weights: weights };
    }

    function buildGraph() {
      EDGES.forEach(function (e) {
        edgeEls.push(make('line', {
          x1: POS[e[0]][0], y1: POS[e[0]][1], x2: POS[e[1]][0], y2: POS[e[1]][1]
        }, edgesSvg));
      });
      POS.forEach(function (pos, i) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'node';
        button.style.left = pos[0] + '%';
        button.style.top = (pos[1] / 70 * 100) + '%';
        button.addEventListener('click', function () {
          focus = i;
          update();
        });
        graph.appendChild(button);
        nodes.push(button);
      });
    }

    function buildModels() {
      ring.textContent = '';
      ringEls = { links: [], dots: [] };
      make('circle', { class: 'ring-line', r: R }, ring);
      protos[0].forEach(function (p) {
        ringEls.links.push(make('line', { class: 'ring-link p' + p.k }, ring));
      });
      protos[0].forEach(function (p) {
        ringEls.dots.push(make('circle', { class: 'ring-proto p' + p.k, r: 8 }, ring));
      });
      ringEls.env = make('circle', { class: 'ring-env', r: 11 }, ring);

      // The LLM, drawn bottom-up: input, its layers, output. Every layer is the
      // frozen base plus the LoRA world models mixed by that layer's weights.
      function label(key) { return text.querySelector('[data-k="' + key + '"]').innerHTML; }
      llm.textContent = '';
      var legend = document.createElement('p');
      legend.className = 'llm-legend';
      legend.innerHTML = protos[0].map(function (p) {
        return '<span class="p' + p.k + '"><i class="swatch"></i>' +
          names.querySelector('[data-k="' + p.k + '"]').innerHTML + '</span>';
      }).join('');
      llm.appendChild(legend);
      var top = document.createElement('p');
      top.className = 'llm-io';
      top.innerHTML = label('out');
      llm.appendChild(top);
      for (var l = LAYERS - 1; l >= 0; l--) {
        var row = document.createElement('button');
        row.type = 'button';
        row.className = 'llm-layer';
        row.dataset.layer = l + 1;
        row.innerHTML =
          '<span class="llm-name">' + label('layer') + ' ' + (l + 1) + '</span>' +
          '<span class="llm-base">' + label('base') + '</span>' +
          '<span class="llm-mix">' + protos[0].map(function (p) {
            return '<span class="llm-seg p' + p.k + '"></span>';
          }).join('') + '</span>';
        row.addEventListener('click', function () {
          layerInput.value = this.dataset.layer;
          update();
        });
        llm.appendChild(row);
      }
      var bottom = document.createElement('p');
      bottom.className = 'llm-io';
      bottom.innerHTML = label('in');
      llm.appendChild(bottom);
    }

    function update() {
      var layer = Number(layerInput.value) - 1;
      out.layer.textContent = layer + 1;
      out.steps.textContent = steps;

      // 1. graph
      var dist = hops();
      nodes.forEach(function (node, i) {
        node.classList.toggle('is-focus', i === focus);
        node.classList.toggle('is-seen', dist[i] <= layer);
        node.setAttribute('aria-pressed', String(i === focus));
      });
      EDGES.forEach(function (e, i) {
        edgeEls[i].classList.toggle('is-seen', dist[e[0]] <= layer && dist[e[1]] <= layer);
      });
      reach.dataset.current = layer + 1;

      // 2. prototype space of this layer
      var here = route(layer);
      ringEls.env.setAttribute('cx', here.env[0] * R);
      ringEls.env.setAttribute('cy', here.env[1] * R);
      protos[layer].forEach(function (p, i) {
        var w = here.weights[i];
        ringEls.dots[i].setAttribute('cx', p.v[0] * R);
        ringEls.dots[i].setAttribute('cy', p.v[1] * R);
        var link = ringEls.links[i];
        link.setAttribute('x1', here.env[0] * R);
        link.setAttribute('y1', here.env[1] * R);
        link.setAttribute('x2', p.v[0] * R);
        link.setAttribute('y2', p.v[1] * R);
        link.style.strokeWidth = (w * 9).toFixed(2);
        link.style.opacity = w > 0 ? 0.85 : 0;
      });

      // 3. every LLM layer's mix
      var rows = llm.querySelectorAll('.llm-layer');
      for (var r = 0; r < rows.length; r++) {
        var l = Number(rows[r].dataset.layer) - 1;
        var weights = l === layer ? here.weights : route(l).weights;
        var segs = rows[r].querySelectorAll('.llm-seg');
        for (var c = 0; c < segs.length; c++) {
          segs[c].style.flexGrow = weights[c].toFixed(3);
          segs[c].textContent = weights[c] >= 0.14 ? Math.round(weights[c] * 100) + '%' : '';
        }
        rows[r].classList.toggle('is-current', l === layer);
        rows[r].setAttribute('aria-pressed', String(l === layer));
      }
    }

    function setScene(button) {
      for (var i = 0; i < scenes.length; i++) {
        scenes[i].setAttribute('aria-pressed', String(scenes[i] === button));
      }
      base = Number(button.dataset.angle);
      angle = base;
      button.dataset.nodes.split(' ').forEach(function (key, n) {
        nodes[n].innerHTML = labels.querySelector('[data-k="' + key + '"]').innerHTML;
      });
      focus = 0;
      update();
    }

    function reset() {
      steps = 0;
      angle = base;
      protos = [];
      for (var l = 0; l < LAYERS; l++) {
        protos.push(HOME.map(function (deg, k) { return { v: embed(deg, l), k: k }; }));
      }
      root.querySelector('[data-act="augment"]').disabled = false;
      buildModels();
      update();
    }

    // One step of the test: a new observation arrives, so the environment
    // moves a little within the same scene, and the prototypes are refined on
    // it. Eq. 6: each prototype moves toward a blend of the prototypes similar
    // to it, by a step proportional to its similarity to the current
    // environment.
    function nextStep() {
      var offset = angle - base + (Math.random() - 0.5) * 36;
      angle = base + Math.max(-28, Math.min(28, offset));
      protos.forEach(function (layerProtos, l) {
        var env = embed(angle, l);
        var old = layerProtos.map(function (p) { return p.v; });
        layerProtos.forEach(function (p, j) {
          var sim = Math.max(0, dot(old[j], env));
          var r = softmax(old.map(function (q) { return dot(old[j], q); }), TAU_R);
          var blend = [0, 0];
          old.forEach(function (q, k) {
            blend[0] += r[k] * q[0];
            blend[1] += r[k] * q[1];
          });
          var step = ALPHA * sim;
          p.v = unit([(1 - step) * old[j][0] + step * blend[0], (1 - step) * old[j][1] + step * blend[1]]);
        });
      });
      steps += 1;
      update();
    }

    // A new world model registers its own prototype at the current environment.
    function augment() {
      protos.forEach(function (layerProtos, l) {
        layerProtos.push({ v: embed(angle, l), k: 4 });
      });
      root.querySelector('[data-act="augment"]').disabled = true;
      buildModels();
      update();
    }

    for (var i = 0; i < scenes.length; i++) {
      scenes[i].addEventListener('click', function () { setScene(this); });
    }
    layerInput.addEventListener('input', update);
    root.querySelector('[data-act="step"]').addEventListener('click', nextStep);
    root.querySelector('[data-act="augment"]').addEventListener('click', augment);
    root.querySelector('[data-act="reset"]').addEventListener('click', reset);

    buildGraph();
    reset();
    setScene(scenes[2]);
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
