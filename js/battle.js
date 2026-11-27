/* The Last Bowman - battle logic. Pure simulation, no DOM or audio: the app feeds input and time,
   and drains events (this.ev) to make sounds and speech. Angles in degrees, positive = to the right. */
(function (root) {
  'use strict';
  var D = (typeof module !== 'undefined' && module.exports) ? require('./data.js') : root.LBData;
  var R2D = 180 / Math.PI;
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function wrap(d) { d = (d + 540) % 360; if (d < 0) d += 360; return d - 180; }
  var LEN = { easy: 4.6, normal: 3.4, hard: 2.4 };      // extra aiming leeway (degrees)
  var EACC = { easy: 0.6, normal: 1, hard: 1.35 };       // enemy accuracy multiplier
  var AIM_LIMIT = 75;

  function Battle(mission, o) {
    o = o || {};
    this.o = o; this.m = mission; this.mode = o.mode || 'battle';
    this.diff = o.diff || 'normal'; this.aimDiff = o.aimDiff || 'normal'; this.up = o.up || {};
    this.r = rng(o.seed || 12345);
    this.t = 0; this.ev = []; this.over = null; this.enemies = []; this.comps = []; this.waveI = 0; this.lastWaveAt = 0;
    var up = this.up;
    var maxHp = 100 + (up.coat ? 25 : 0);
    var q = o.quiver || { arrows: 30, bodkin: 0, fire: 0 };
    this.p = { hp: maxHp, maxHp: maxHp, q: { arrows: q.arrows, bodkin: q.bodkin || 0, fire: q.fire || 0 }, sel: 'arrows', pos: 0, ducked: false, standAt: 0,
      moveUntil: 0, moveTo: -1, shieldUntil: 0, shieldReadyAt: 0, shieldUpAt: -9, nockAt: 0, aim: 0, x: 0, y: 0,
      draw: { on: false, d: 0, full: false, fullAt: 0, tired: false, start: 0 } };
    this.positions = (mission && mission.positions) || [{ cover: 'wall', x: 0, y: 0, label: 'wall' }];
    var p0 = this.positions[0]; this.p.x = p0.x; this.p.y = p0.y;
    this.wind = mission && mission.wind ? (this.r() < 0.5 ? -1 : 1) * mission.wind : 0; // m/s, + blows from left to right
    this.stats = { shots: 0, hits: 0, kills: 0, officers: 0, snapHits: 0, fullHits: 0, longest: 0, streak: 0, best: 0, blocked: 0, perfect: 0, taken: 0, misses: 0, points: 0, fireBursts: 0, routed: 0, volleys: 0, shotsAt: 0 };
    this.spent = { arrows: 0, bodkin: 0, fire: 0 };
    this.nextId = 1;
    if (this.mode === 'range') this.setupRange();
  }
  var B = Battle.prototype;
  B.emit = function (type, d) { d = d || {}; d.type = type; d.t = this.t; this.ev.push(d); return d; };
  B.drain = function () { var e = this.ev; this.ev = []; return e; };
  B.cover = function () { return D.COVER[this.positions[this.p.pos].cover] || D.COVER.wall; };
  B.bearing = function (e) { return Math.atan2(e.x - this.p.x, e.y - this.p.y) * R2D; };
  B.dist = function (e) { return Math.sqrt((e.x - this.p.x) * (e.x - this.p.x) + (e.y - this.p.y) * (e.y - this.p.y)); };
  B.alive = function () { return this.enemies.filter(function (e) { return e.st !== 'down' && e.st !== 'fled'; }); };
  B.shieldUp = function () { return this.t < this.p.shieldUntil; };
  B.moving = function () { return this.t < this.p.moveUntil; };
  B.bowLvl = function () { return this.up.bow || 0; };

  // ---------- practice range ----------
  B.setupRange = function () {
    var self = this, d = this.o.rangeDists || [18, 30, 50, 70, 90];
    var list = this.o.targets || d.map(function (dist, i) { return { dist: dist, bearing: (i - (d.length - 1) / 2) * 14 }; });
    list.forEach(function (t) {
      var dist = t.dist, b = t.bearing;
      self.enemies.push({ id: self.nextId++, kind: 'butt', role: 'butt', x: Math.sin(b / R2D) * dist, y: Math.cos(b / R2D) * dist, hp: 1e9, st: 'idle', comp: null, butt: true, dist0: dist });
    });
    this.p.q = { arrows: 1e9, bodkin: 0, fire: 0 };
    this.wavesDone = true;
  };

  // ---------- spawning ----------
  B.spawnWave = function (w) {
    var K = D.KINDS[w.kind], self = this;
    var c = { id: this.comps.length, kind: w.kind, K: K, morale: K.morale, phase: null, phaseAt: 0, lastVolley: -99, officer: null, drummer: null, routed: false, volleys: 0 };
    this.comps.push(c);
    var spacing = w.kind === 'line' || w.kind === 'grenadier' ? 1.6 : w.kind === 'guerrilla' ? 6 : w.kind === 'rifleman' ? 18 : 12;
    var half = (w.n - 1) * spacing / 2;
    for (var i = 0; i < w.n; i++) {
      var e = { id: this.nextId++, comp: c, kind: w.kind, role: w.kind === 'rifleman' ? 'rifleman' : 'soldier', x: w.x - half + i * spacing + (this.r() - 0.5) * 0.6, y: w.y + (this.r() - 0.5) * (spacing > 5 ? 12 : 1.5),
        hp: K.hp, st: K.ambush ? 'advance' : 'advance', loaded: true, until: 0, cover: !!K.cover };
      if (K.cover) { e.st = 'hide'; e.until = this.t + 3 + this.r() * 6; }
      this.enemies.push(e);
    }
    if (w.officer || w.leader) {
      var of = { id: this.nextId++, comp: c, kind: w.kind, role: w.leader ? 'leader' : 'officer', x: w.x + half + 6, y: w.y - 2, hp: 1, st: 'advance', loaded: false, until: 0, cover: false };
      this.enemies.push(of); c.officer = of;
    }
    if (w.drummer) {
      var dr = { id: this.nextId++, comp: c, kind: w.kind, role: 'drummer', x: w.x - half - 6, y: w.y + 1, hp: 1, st: 'advance', loaded: false, until: 0, cover: false };
      this.enemies.push(dr); c.drummer = dr;
    }
    var sample = this.enemies[this.enemies.length - 1];
    this.emit('wave', { comp: c, kind: w.kind, n: w.n + (w.officer || w.leader ? 1 : 0) + (w.drummer ? 1 : 0), bearing: Math.atan2(w.x - this.p.x, w.y - this.p.y) * R2D, dist: Math.round(Math.sqrt(Math.pow(w.x - this.p.x, 2) + Math.pow(w.y - this.p.y, 2))), ambush: !!K.ambush, officer: !!(w.officer || w.leader), drummer: !!w.drummer });
    return sample;
  };
  B.waves = function () {
    if (this.mode === 'range') return;
    var W = this.m.waves, self = this;
    while (this.waveI < W.length) {
      var w = W[this.waveI], go = false;
      if (w.at === 'with') go = this.waveI > 0;
      else if (w.after === 'clear') go = this.alive().length === 0 && this.t - this.lastClear > 3;
      else go = this.t >= (w.at || 0);
      if (!go) break;
      this.spawnWave(w); this.waveI++; this.lastWaveAt = this.t;
    }
    if (this.alive().length === 0 && this.lastClear == null) this.lastClear = this.t;
    if (this.alive().length) this.lastClear = null;
    this.wavesDone = this.waveI >= W.length;
  };

  // ---------- main step ----------
  B.step = function (dt) {
    if (this.over) return;
    dt = Math.min(dt, 0.1); this.t += dt;
    var p = this.p, t = this.t, self = this;
    if (this.lastClear === undefined) this.lastClear = null;
    this.waves();
    // player bits
    if (p.moveTo >= 0 && t >= p.moveUntil) { p.pos = p.moveTo; var np = this.positions[p.pos]; p.x = np.x; p.y = np.y; p.moveTo = -1; this.emit('moved', { label: np.label, cover: this.cover().name }); }
    if (p.shieldWas && !this.shieldUp()) { p.shieldWas = false; this.emit('shieldDown'); }
    if (p.shieldReadyAt && t >= p.shieldReadyAt && !p.shieldReadyTold) { p.shieldReadyTold = true; this.emit('shieldReady'); }
    if (p.draw.on && p.draw.full) {
      var lim = this.holdLimit(), held = t - p.draw.fullAt;
      if (held > lim && !p.draw.tired) { p.draw.tired = true; this.emit('tiring'); }
      if (held > lim + 5) { this.letDown('arm'); }
    }
    if (this.mode === 'range') return;
    // enemies
    this.comps.forEach(function (c) { if (!c.routed) self.company(c, dt); });
    this.enemies.forEach(function (e) { if (e.st !== 'down' && e.st !== 'fled') self.enemy(e, dt); });
    // end conditions
    if (p.hp <= 0) { p.hp = 0; this.finish('lose', 'wounded'); return; }
    if (this.wavesDone && this.alive().length === 0) { this.finish('win'); return; }
    if (p.q.arrows + p.q.bodkin + p.q.fire <= 0 && !p.draw.on && this.alive().length && !this.toldEmpty) { this.toldEmpty = true; this.emit('outOfArrows'); }
  };
  B.holdLimit = function () { return 3.5 + (this.up.bracer ? 2.5 : 0) + this.bowLvl() * 0.8; };
  B.finish = function (res, why) {
    if (this.over) return; this.over = res; this.cancelDraw();
    this.emit('over', { result: res, why: why || '' });
  };
  B.retreat = function () { this.finish('lose', 'retreat'); };

  // company orders: volleys for line troops
  B.company = function (c, dt) {
    var self = this, t = this.t, K = c.K;
    var men = this.enemies.filter(function (e) { return e.comp === c && e.st !== 'down' && e.st !== 'fled'; });
    if (!men.length) return;
    if (c.morale < 25) { this.rout(c, men); return; }
    if (!K.volley) return;
    var off = c.officer && c.officer.st !== 'down' && c.officer.st !== 'fled' ? c.officer : null;
    var sold = men.filter(function (e) { return e.role === 'soldier'; });
    if (!sold.length) { this.rout(c, men); return; }
    var lead = off || sold[0], d = this.dist(lead), b = this.bearing(lead);
    if (!off) return; // without an officer, soldiers fire raggedly on their own (see enemy())
    if (c.phase === null) {
      var loaded = sold.filter(function (e) { return e.loaded && e.st !== 'reload'; }).length;
      var gap = c.drummer && c.drummer.st !== 'down' ? 7 : 10;
      if (d <= 135 && loaded >= Math.max(1, Math.ceil(sold.length * 0.5)) && t - c.lastVolley > gap) {
        c.phase = 'ready'; c.phaseAt = t + 2.3; sold.forEach(function (e) { if (e.loaded) e.st = 'aim'; });
        this.emit('makeReady', { comp: c, bearing: b, dist: d, drum: !!(c.drummer && c.drummer.st !== 'down') });
      }
    } else if (c.phase === 'ready' && t >= c.phaseAt) {
      c.phase = 'present'; c.phaseAt = t + 1.4 + (this.diff === 'easy' ? 0.5 : 0);
      this.emit('present', { comp: c, bearing: b, dist: d });
    } else if (c.phase === 'present' && t >= c.phaseAt) {
      c.phase = null; c.lastVolley = t; c.volleys++;
      var shooters = sold.filter(function (e) { return e.loaded && e.st === 'aim'; });
      this.emit('fireCall', { comp: c, bearing: b });
      this.volley(c, shooters);
    }
  };
  B.rout = function (c, men) {
    if (c.routed) return; c.routed = true; var self = this;
    men.forEach(function (e) { e.st = 'fled'; });
    this.stats.routed++;
    this.emit('rout', { comp: c, n: men.length, kind: c.kind, bearing: men[0] ? this.bearing(men[0]) : 0 });
  };
  B.reload = function (e) {
    var K = D.KINDS[e.kind], slow = e.comp.drummer && e.comp.drummer.st === 'down' ? 3 : 0;
    e.loaded = false; e.st = 'reload'; e.until = this.t + K.reload[0] + this.r() * (K.reload[1] - K.reload[0]) + slow;
    this.emit('ramrod', { e: e, bearing: this.bearing(e), dist: this.dist(e), dur: e.until - this.t });
  };
  // probability one ball hits the archer
  B.hitChance = function (e) {
    var K = D.KINDS[e.kind], d = this.dist(e);
    var p = K.acc * EACC[this.diff] / (1 + Math.pow(d / K.fall, 2));
    if (e.comp && e.comp.K.volley && !(e.comp.officer && e.comp.officer.st !== 'down')) p *= 0.6;
    if (this.p.ducked) p *= 1 - this.cover().q;
    else if (this.moving()) p *= 0.75;
    else p *= 1 - this.cover().q * 0.35; // standing behind cover still hides part of you
    return p;
  };
  B.incoming = function (shooters, gun, bearing, volleyComp) {
    var self = this, hits = 0, blocked = 0, p = this.p, shield = this.shieldUp();
    shooters.forEach(function (e) {
      var pr = self.hitChance(e);
      if (self.r() < pr) { if (shield) blocked++; else hits++; }
      else if (shield && self.r() < 0.5) blocked++;
    });
    this.stats.shotsAt += shooters.length;
    var dmg = 0;
    if (hits) { var K = D.KINDS[shooters[0].kind]; dmg = Math.round(hits * K.dmg * (volleyComp ? 0.8 : 1)); p.hp -= dmg; this.stats.taken += dmg; this.stats.streak = 0; }
    var perfect = shield && this.t - p.shieldUpAt < 0.9;
    if (shield) { this.stats.blocked += blocked; if (perfect) this.stats.perfect++; }
    return { hits: hits, blocked: blocked, dmg: dmg, shield: shield, perfect: perfect, ducked: p.ducked };
  };
  B.volley = function (c, shooters) {
    var self = this; if (!shooters.length) return;
    this.stats.volleys++;
    var res = this.incoming(shooters, 'musket', 0, c);
    var b = shooters.reduce(function (a, e) { return a + self.bearing(e); }, 0) / shooters.length;
    this.emit('volley', { comp: c, n: shooters.length, bearing: b, dist: this.dist(shooters[0]), res: res, hp: Math.max(0, this.p.hp) });
    shooters.forEach(function (e) { self.reload(e); });
  };
  B.enemy = function (e, dt) {
    var K = D.KINDS[e.kind], t = this.t, d = this.dist(e), self = this;
    if (e.st === 'reload' && t >= e.until) { e.loaded = true; e.st = K.cover ? 'hide' : 'advance'; if (K.cover) e.until = t + 2 + this.r() * 5; this.emit('reloaded', { e: e, bearing: this.bearing(e) }); }
    // movement
    var c = e.comp, inVolley = c && c.phase;
    var moveOK = (e.st === 'advance' || e.st === 'hide') && !inVolley && d > K.minDist;
    if (moveOK && !(K.volley && e.role === 'soldier' && !e.loaded)) {
      var sp = K.speed * (e.st === 'hide' ? 0.5 : 1) * dt, ux = (this.p.x - e.x) / d, uy = (this.p.y - e.y) / d;
      e.x += ux * sp; e.y += uy * sp;
      if (K.ambush) e.x += Math.sign(this.p.x - e.x) * 0.15 * sp;
      if (!e.stepT || t - e.stepT > 2.5) { e.stepT = t; if (e.role === 'officer' || e.role === 'leader' || e.role === 'rifleman' || (K.ambush && this.r() < 0.3)) this.emit('march', { e: e, bearing: this.bearing(e), dist: d, kind: e.kind }); }
    }
    if (e.role === 'officer' || e.role === 'drummer' || e.role === 'leader') return;
    var volleyLed = K.volley && c.officer && c.officer.st !== 'down' && c.officer.st !== 'fled';
    if (volleyLed) return; // the officer gives the orders
    // individual fire: jäger, riflemen, guerrillas, and leaderless line troops
    var range = K.volley ? 120 : e.kind === 'guerrilla' ? 45 : e.kind === 'rifleman' ? 280 : 170;
    if (e.loaded && (e.st === 'advance' || e.st === 'hide') && d <= range && t >= (e.until || 0)) {
      e.st = 'aim'; e.until = t + (e.kind === 'rifleman' ? 2.8 : e.kind === 'jager' ? 2.2 : e.kind === 'guerrilla' ? 1.5 : 1.8);
      e.cover = false;
      this.emit('takeAim', { e: e, bearing: this.bearing(e), dist: d, kind: e.kind });
    } else if (e.st === 'aim' && !K.volley && t >= e.until) {
      this.fireOne(e);
    } else if (e.st === 'aim' && K.volley && t >= e.until) {
      this.fireOne(e);
    }
  };
  B.fireOne = function (e) {
    var res = this.incoming([e], D.KINDS[e.kind].gun, this.bearing(e));
    this.emit('shot', { e: e, kind: e.kind, gun: D.KINDS[e.kind].gun, bearing: this.bearing(e), dist: this.dist(e), res: res, hp: Math.max(0, this.p.hp) });
    if (D.KINDS[e.kind].cover) e.cover = true;
    this.reload(e);
  };

  // ---------- player actions ----------
  B.setAim = function (deg) { this.p.aim = clamp(deg, -AIM_LIMIT, AIM_LIMIT); };
  B.nudgeAim = function (dd) { this.setAim(this.p.aim + dd); };
  B.canDraw = function () {
    var p = this.p;
    if (this.over) return 'over';
    if (p.ducked || this.t < p.standAt) return 'ducked';
    if (this.moving()) return 'moving';
    if (this.shieldUp()) return 'shield';
    if (this.t < p.nockAt) return 'nocking';
    if (p.q[p.sel] <= 0) { var alt = ['arrows', 'bodkin', 'fire'].filter(function (k) { return p.q[k] > 0; })[0]; if (!alt) return 'empty'; p.sel = alt; this.emit('arrowType', { sel: alt, auto: true }); }
    return '';
  };
  B.startDraw = function () {
    var why = this.canDraw();
    if (why) { this.emit('cantDraw', { why: why }); return false; }
    var dr = this.p.draw; dr.on = true; dr.d = 0; dr.full = false; dr.tired = false; dr.start = this.t;
    this.emit('drawStart'); return true;
  };
  B.setDraw = function (d) {
    var dr = this.p.draw; if (!dr.on) return;
    dr.d = clamp(d, 0, 1);
    if (dr.d >= 0.96 && !dr.full) { dr.full = true; dr.fullAt = this.t; this.emit('fullDraw'); }
    else if (dr.d < 0.88 && dr.full) { dr.full = false; dr.tired = false; }
  };
  B.cancelDraw = function () { var dr = this.p.draw; if (dr.on) { dr.on = false; dr.d = 0; dr.full = false; } };
  B.letDown = function (why) { if (!this.p.draw.on) return; this.cancelDraw(); this.emit('letDown', { why: why || '' }); };
  B.wobble = function () {
    var dr = this.p.draw; if (!dr.on || !dr.full) return 0;
    var over = Math.max(0, this.t - dr.fullAt - this.holdLimit());
    var amp = 0.25 + over * 1.4;
    return amp * Math.sin(this.t * 4.1) * Math.cos(this.t * 2.3);
  };
  var AIMLEN = { easy: 5.0, normal: 3.4, hard: 2.0 };   // aim difficulty: extra half-width of the hit window (degrees)
  // what a release with draw d and arrow type would be
  B.shotParams = function (d, type) {
    var full = d >= 0.96, bow = this.bowLvl(), maxR = full ? 245 + 35 * bow : 75 + 15 * bow + d * 20;
    if (type === 'bodkin') maxR *= 0.9;
    return { full: full, maxR: maxR, snapR: 75 + 15 * bow, type: type };
  };
  // half-width of the hit window (degrees) for enemy e and shot sp. 0 = cannot hit (out of range)
  B.window = function (e, sp) {
    var d = this.dist(e), len = AIMLEN[this.aimDiff] || AIMLEN.normal;
    var w = e.butt ? Math.atan(0.6 / d) * R2D + len * 0.9 : Math.atan(0.45 / Math.max(d, 1)) * R2D + len;
    if (!sp.full && d > sp.snapR) w *= Math.max(0.35, 1 - (d - sp.snapR) / 120);
    if (!e.butt && e.cover && e.st !== 'aim' && sp.type === 'arrows') w *= 0.5;
    if (d > sp.maxR) w = 0;
    return w;
  };
  B.cone = function (e) { return this.window(e, this.shotParams(1, 'arrows')); };
  B.drift = function (d, full) { return this.wind * d / 100 * (full ? 0.45 : 0.7); };
  // THE single source of truth for both the aiming sounds and the hit test.
  // err > 0 means the target is to the RIGHT of where the arrow would fly (so move right).
  B.aimAt = function (e, o) {
    o = o || {}; var p = this.p;
    var d = o.d != null ? o.d : (p.draw.on ? p.draw.d : 1);
    var sp = this.shotParams(d, o.type || p.sel), dist = this.dist(e);
    var aim = (o.aim != null ? o.aim : p.aim) + this.wobble();
    var err = wrap(this.bearing(e) - aim - this.drift(dist, sp.full));
    var win = this.window(e, sp);
    return { e: e, err: err, win: win, cone: win, dist: dist, inRange: dist <= sp.maxR, locked: win > 0 && Math.abs(err) <= win, full: sp.full };
  };
  B.target = function () { if (this.sel && (this.sel.st === 'down' || this.sel.st === 'fled')) this.sel = null; return this.sel || null; };
  B.select = function (e) { this.sel = e || null; return this.sel; };
  B.focus = function () { var t = this.target(); return t ? this.aimAt(t) : null; };
  B.release = function () {
    var p = this.p, dr = p.draw, self = this;
    if (!dr.on) return null;
    var d = dr.d;
    if (d < 0.22) { dr.on = false; this.emit('letDown', { why: 'short' }); return null; }
    var full = d >= 0.96, type = p.sel, bow = this.bowLvl();
    if (p.q[type] <= 0) { dr.on = false; this.emit('cantDraw', { why: 'empty' }); return null; }
    // judge the shot exactly as the aiming sound did, before the draw state changes
    var best = null, sel = this.target();
    if (sel) { var a = this.aimAt(sel, { d: d, type: type }); if (a.locked) best = a; }
    if (!best) {
      var be = 1e9;
      this.enemies.forEach(function (e) {
        if (e.st === 'down' || e.st === 'fled') return;
        var x = self.aimAt(e, { d: d, type: type }), sc = x.win > 0 ? Math.abs(x.err) / x.win : 1e6 + Math.abs(x.err);
        if (sc < be) { be = sc; best = x; }
      });
    }
    dr.on = false;
    p.q[type]--; this.spent[type]++; this.stats.shots++;
    p.nockAt = this.t + (full ? 0.95 : 0.55);
    var shot = { shot: full ? 'full' : 'snap', arrow: type, draw: d, aimErr: best ? best.err : 0, onSel: !!(best && best.e === sel) };
    if (!best) { this.stats.misses++; return this.emit('miss', shot); }
    var e = best.e; shot.dist = best.dist; shot.bearing = this.bearing(e); shot.target = e;
    if (!best.inRange) { shot.short = true; this.stats.misses++; this.stats.streak = 0; this.emit('miss', shot); return shot; }
    if (e.butt) return this.rangeHit(best, shot);
    if (Math.abs(best.err) > best.win) {
      shot.side = best.err > 0 ? 'left' : 'right'; // target is right of where it went => arrow went left
      this.stats.misses++; this.stats.streak = 0;
      if (type === 'fire' && Math.abs(best.err) < best.cone * 2.2) { shot.burst = this.burst(e, true); }
      if (Math.abs(best.err) < best.cone * 1.6) shot.close = true;
      this.emit('miss', shot); return shot;
    }
    // a hit
    var dmg = full ? 2 : (bow >= 2 && best.dist < 45 ? 2 : 1);
    if (type === 'bodkin') dmg += 1;
    shot.centre = Math.abs(best.err) < best.cone * 0.3;
    shot.dmg = dmg; this.stats.hits++; this.stats.streak++; this.stats.best = Math.max(this.stats.best, this.stats.streak);
    if (full) this.stats.fullHits++; else this.stats.snapHits++;
    this.stats.longest = Math.max(this.stats.longest, Math.round(best.dist));
    this.damage(e, dmg, shot);
    if (type === 'fire') shot.burst = this.burst(e, false);
    this.emit('hit', shot);
    if (shot.killed) this.emitDown(e, shot);
    (shot.burst || []).forEach(function (x) { self.emitDown(x, { burst: true }); });
    return shot;
  };
  B.damage = function (e, dmg, shot) {
    e.hp -= dmg;
    var c = e.comp;
    if (e.hp <= 0) {
      e.st = 'down'; e.loaded = false; shot.killed = true; this.stats.kills++;
      var pts = 10, role = e.role;
      if (role === 'officer' || role === 'leader') { pts = 30; this.stats.officers++; if (c) c.morale -= 28; }
      else if (role === 'drummer') { pts = 20; if (c) c.morale -= 14; }
      else if (role === 'rifleman') { pts = 30; if (c) c.morale -= 50; }
      else if (c) c.morale -= 8;
      if (shot.dist > 150) pts += 10; if (shot.centre) pts += 5;
      this.stats.points += pts; shot.points = (shot.points || 0) + pts;
      // nearby companions flinch
      if (c && c.phase && (role === 'officer')) { c.phase = null; this.enemies.forEach(function (x) { if (x.comp === c && x.st === 'aim') x.st = 'advance'; }); shot.brokeVolley = true; }
    } else { shot.wounded = true; if (c) c.morale -= 4; this.stats.points += 3; }
  };
  B.emitDown = function (e, shot) {
    var c = e.comp;
    this.emit('down', { e: e, role: e.role, kind: e.kind, bearing: this.bearing(e), dist: this.dist(e), morale: c ? c.morale : 0, burst: !!shot.burst, left: this.alive().length });
    if (c && c.morale < 25 && !c.routed) { var men = this.enemies.filter(function (x) { return x.comp === c && x.st !== 'down' && x.st !== 'fled'; }); if (men.length) this.rout(c, men); }
    else if (c && (e.role === 'officer' || e.role === 'leader' || e.role === 'drummer') && !c.routed) this.emit('wavering', { comp: c, bearing: this.bearing(e) });
  };
  B.burst = function (e, near) {
    var self = this, out = [];
    this.stats.fireBursts++;
    this.enemies.forEach(function (x) {
      if (x === e || x.st === 'down' || x.st === 'fled') return;
      var dx = x.x - e.x, dy = x.y - e.y;
      if (dx * dx + dy * dy < 20 && self.r() < (near ? 0.45 : 0.6)) {
        var s = { dist: self.dist(x) }; self.damage(x, 1, s); self.stats.hits++; if (s.killed) out.push(x);
      }
    });
    if (e.comp) e.comp.morale -= 8;
    if (near) { var s2 = { dist: this.dist(e) }; if (this.r() < 0.5) { this.damage(e, 1, s2); if (s2.killed) out.push(e); } }
    return out;
  };
  B.rangeHit = function (best, shot) {
    var ring = Math.abs(best.err) <= best.win ? Math.max(5, 10 - Math.floor(Math.abs(best.err) / best.win * 5.999)) : 0;
    shot.ring = ring; shot.dist = Math.round(best.dist);
    if (ring > 0) { this.stats.hits++; this.stats.points += ring; this.stats.streak++; this.stats.best = Math.max(this.stats.best, this.stats.streak); this.emit('hit', shot); }
    else { shot.side = best.err > 0 ? 'left' : 'right'; this.stats.misses++; this.stats.streak = 0; this.emit('miss', shot); }
    return shot;
  };
  B.raiseShield = function (how) {
    var p = this.p;
    if (this.over) return false;
    if (this.shieldUp()) return false;
    if (this.t < p.shieldReadyAt) { this.emit('shieldNotReady', { wait: p.shieldReadyAt - this.t }); return false; }
    if (p.draw.on) this.letDown('shield');
    var cd = this.up.shield ? 1.8 : 3.0, up = 1.7;
    p.shieldUpAt = this.t; p.shieldUntil = this.t + up; p.shieldReadyAt = this.t + up + cd; p.shieldWas = true; p.shieldReadyTold = false;
    this.emit('shieldUp', { how: how || 'tap' }); return true;
  };
  B.duck = function (on) {
    var p = this.p; if (this.over) return;
    if (on && !p.ducked) { if (p.draw.on) this.letDown('duck'); p.ducked = true; this.emit('duck', { on: true }); }
    else if (!on && p.ducked) { p.ducked = false; p.standAt = this.t + 0.3; this.emit('duck', { on: false }); }
  };
  B.moveNext = function () {
    var p = this.p;
    if (this.over || this.positions.length < 2 || this.moving()) return false;
    if (p.draw.on) this.letDown('move');
    p.ducked = false;
    var to = (p.pos + 1) % this.positions.length;
    p.moveTo = to; p.moveUntil = this.t + 2.5;
    this.emit('moving', { label: this.positions[to].label, cover: (D.COVER[this.positions[to].cover] || {}).name }); return true;
  };
  B.selectArrow = function (k) {
    var p = this.p, order = ['arrows', 'bodkin', 'fire'];
    if (k === 'next' || k === 'prev') {
      var i = order.indexOf(p.sel), n = 0;
      do { i = (i + (k === 'next' ? 1 : 2)) % 3; n++; } while (p.q[order[i]] <= 0 && n < 3);
      k = order[i];
    }
    if (p.q[k] <= 0 && k !== 'arrows') { this.emit('arrowType', { sel: p.sel, none: k }); return p.sel; }
    p.sel = k; this.emit('arrowType', { sel: k }); return k;
  };
  B.summary = function () {
    var a = this.alive(), self = this, p = this.p;
    var comps = this.comps.filter(function (c) { return !c.routed && a.some(function (e) { return e.comp === c; }); }).map(function (c) {
      var men = a.filter(function (e) { return e.comp === c; });
      var mb = men.reduce(function (s, e) { return s + self.bearing(e); }, 0) / men.length;
      var md = men.reduce(function (s, e) { return s + self.dist(e); }, 0) / men.length;
      return { kind: c.kind, n: men.length, bearing: mb, dist: md, reloading: men.filter(function (e) { return e.st === 'reload'; }).length,
        aiming: men.filter(function (e) { return e.st === 'aim'; }).length, officer: men.filter(function (e) { return e.role === 'officer' || e.role === 'leader'; })[0] || null,
        drummer: men.filter(function (e) { return e.role === 'drummer'; })[0] || null, morale: c.morale, phase: c.phase };
    });
    return { hp: Math.max(0, Math.round(p.hp)), maxHp: p.maxHp, q: p.q, sel: p.sel, enemies: a.length, comps: comps, shieldReady: this.t >= p.shieldReadyAt && !this.shieldUp(),
      cover: this.cover().name, label: this.positions[p.pos].label, wind: this.wind, wavesLeft: this.m ? this.m.waves.length - this.waveI : 0 };
  };
  var api = { Battle: Battle, rng: rng, wrap: wrap, clamp: clamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LBBattle = api;
})(this);
