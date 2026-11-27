/* The Last Bowman - app: menus, campaign, camp, battle screen, touch and motion input, speech and sound glue. */
(function () {
  'use strict';
  var D = window.LBData, BT = window.LBBattle, C = window.LBCamp, M = window.LBMotion, W = window.LBWords;
  function $(id) { return document.getElementById(id); }
  var KEY = 'lastbowman.v2';
  var DEF = { coin: 40, arrows: 30, bodkin: 0, fire: 0, shafts: 0, heads: 0, up: {}, done: {}, reached: 1, tut: false,
    controls: 'touch', aim: 'slide', shield: 'flick', tiltGain: '3', swingGain: '1.4', slideGain: '1', flick: '200', swap: '0', diff: 'normal', talk: 'fun', rate: '1.1', voice: '',
    aimDiff: 'normal', buzzMode: 'pan', strongPan: '1', tapRate: '1', guideCalls: '1', swapAudio: '0', buzzWhen: 'draw',
    vol: { master: 0.9, amb: 0.5, enemy: 0.85, bow: 0.9, aim: 0.7, tap: 0.8, camp: 0.8 } };
  function load() { var o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {} var r = {}; for (var k in DEF) r[k] = o[k] != null ? o[k] : (typeof DEF[k] === 'object' ? JSON.parse(JSON.stringify(DEF[k])) : DEF[k]); for (var v in DEF.vol) if (r.vol[v] == null) r.vol[v] = DEF.vol[v]; return r; }
  try { if (!localStorage.getItem(KEY) && localStorage.getItem('lastbowman.v1')) localStorage.setItem(KEY, localStorage.getItem('lastbowman.v1')); } catch (e) {}
  var st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  var snd = new window.LBSound(); window.LBSoundPrefetch();
  var ann = new window.LBAnnouncer(); ann.onDuck = function (on) { snd.setDuck(on); };
  var mo = new M.Motion();
  var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  mo.gsign = IOS ? -1 : 1;
  var narr = new W.Narrator();
  var G = { mode: 'menu', b: null, mi: -1, mission: null, timer: 0, last: 0, paused: false, cal: { tilt0: null, yaw0: null }, T: null, taps: [], 
    auto: null, tut: -1, after: null, task: null, rangeEnd: [], stats: { ticks: 0, slow: 0, max: 0 }, lastRam: 0, listening: false, motionPerm: 'unknown', loops: {} };
  window.__lb = { G: G, st: st, snd: snd, ann: ann, mo: mo, narr: narr, save: save, D: D, BT: BT, W: W };

  function applySettings() {
    ann.rate = +st.rate; ann.voiceURI = st.voice; narr.on = st.talk === 'fun';
    mo.flickThr = +st.flick;
    for (var k in st.vol) snd.setVol(k, +st.vol[k]);
  }
  applySettings();
  function status(msg) { var el = $('status'); el.textContent = ''; setTimeout(function () { el.textContent = msg; }, 30); }
  function say(text, prio, o) { o = o || {}; o.prio = prio == null ? 1 : prio; return ann.say(text, o); }
  function comment(cat, chance, force) {
    var now = performance.now() / 1000;
    if (ann.busy() && !force) return;
    var line = narr.pick(cat, now, { chance: chance == null ? 0.7 : chance, force: force });
    if (line) say(line, 0, { queue: !!force });
  }
  function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }
  function prepare() { snd.unlock(); ann.unlock(); }
  function quiverSize() { return D.QUIVER[st.up.quiver || 0]; }

  // ---------- motion ----------
  function listen() {
    if (G.listening) return; G.listening = true;
    window.addEventListener('devicemotion', function (e) { mo.onMotion(e); }, { passive: true });
    window.addEventListener('deviceorientation', function (e) { mo.onOrientation(e); }, { passive: true });
  }
  var needsPerm = (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') || (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function');
  if (!needsPerm) { listen(); G.motionPerm = 'granted'; }
  function wantsMotion() { return st.aim !== 'slide' || st.shield === 'flick'; }
  function askMotion() {
    if (!needsPerm || G.motionPerm === 'granted') { listen(); return Promise.resolve(true); }
    var reqs = [];
    try { if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') reqs.push(DeviceMotionEvent.requestPermission()); } catch (e) {}
    try { if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') reqs.push(DeviceOrientationEvent.requestPermission()); } catch (e) {}
    return Promise.all(reqs.map(function (p) { return Promise.resolve(p).catch(function () { return 'denied'; }); })).then(function (r) {
      var ok = r.indexOf('granted') >= 0; G.motionPerm = ok ? 'granted' : 'denied'; listen(); return ok;
    });
  }
  function centreAim(silent) {
    G.cal.tilt0 = mo.theta; G.cal.yaw0 = mo.yawOK || mo.orientSeen ? mo.yaw : null;
    G.calPending = G.cal.tilt0 == null || G.cal.yaw0 == null;
    if (G.b) G.b.setAim(0);
    if (!silent) { snd.ok(); say('Aim centred, straight ahead.', 2); }
  }
  function motionAim() {
    if (!G.b || st.aim === 'slide' || st.controls === 'buttons') return;
    if (G.calPending) { if (G.cal.tilt0 == null && mo.theta != null) G.cal.tilt0 = mo.theta; if (G.cal.yaw0 == null && (mo.yawOK || mo.orientSeen)) G.cal.yaw0 = mo.yaw; G.calPending = G.cal.tilt0 == null || G.cal.yaw0 == null; }
    var a = st.aim === 'tilt' ? mo.tiltAim(G.cal, +st.tiltGain, st.swap === '1') : mo.swingAim(G.cal, +st.swingGain, st.swap === '1');
    if (a != null) G.b.setAim(a);
  }
  mo.onFlick = function () {
    G.flicks = (G.flicks || 0) + 1;
    if (G.motionTest) { say('Flick!', 2); return; }
    if (st.shield !== 'flick' || !G.b || G.paused || G.b.over) return;
    if (G.mode === 'battle' || G.mode === 'range') G.b.raiseShield('flick');
  };

  // ---------- menus ----------
  function show(id) {
    var vs = document.querySelectorAll('.view');
    for (var i = 0; i < vs.length; i++) vs[i].hidden = vs[i].id !== id;
    if (id === 'vHome') renderHome(); if (id === 'vMap') renderMap(); if (id === 'vCamp') renderCamp(); if (id === 'vSettings') renderSettings();
    var h = $(id).querySelector('h1, h2');
    if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); setTimeout(function () { try { h.focus(); } catch (e) {} }, 30); }
    G.view = id;
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-go]'); if (b) { prepare(); show(b.getAttribute('data-go')); } });
  function nextMission() { for (var i = 0; i < D.MISSIONS.length; i++) if (!st.done[D.MISSIONS[i].id]) return i; return D.MISSIONS.length - 1; }
  function stores() { return st.coin + ' coin, ' + plural(st.arrows, 'arrow') + (st.bodkin ? ', ' + st.bodkin + ' bodkin' : '') + (st.fire ? ', ' + st.fire + ' fire' : ''); }
  function renderHome() {
    var n = nextMission(), m = D.MISSIONS[n], won = Object.keys(st.done).length;
    $('homeInfo').textContent = 'Battles won: ' + won + ' of 12. Next: ' + m.name + '. Stores: ' + stores() + '.';
    $('bContinue').textContent = 'Next battle: ' + m.name;
  }
  function renderMap() {
    var box = $('mapList'); box.innerHTML = ''; var region = '';
    D.MISSIONS.forEach(function (m, i) {
      if (m.region !== region) { region = m.region; var h = document.createElement('h3'); h.textContent = region; box.appendChild(h); }
      var b = document.createElement('button'); b.className = 'b';
      var d = st.done[m.id], open = i < st.reached || d;
      b.textContent = (i + 1) + '. ' + m.name + (d ? ', won, ' + plural(d.stars, 'star') : open ? ', not yet won' : ', locked');
      b.disabled = !open;
      b.addEventListener('click', function () { brief(i); });
      box.appendChild(b);
    });
  }
  function enemyList(m) {
    return m.waves.map(function (w) { return w.n + ' ' + W.kindName(w.kind, w.n) + (w.officer ? ' with an officer' : w.leader ? ' with a leader' : '') + (w.drummer ? ' and a drummer' : ''); });
  }
  function brief(i) {
    G.mi = i; var m = D.MISSIONS[i];
    $('briefTitle').textContent = (i + 1) + '. ' + m.name;
    $('briefText').textContent = m.brief;
    var L = $('briefList'); L.innerHTML = '';
    var items = ['Enemies: ' + enemyList(m).join('; then ') + '.', 'Cover: ' + m.positions.map(function (p) { return p.label + ' (' + D.COVER[p.cover].name + ')'; }).join(', ') + '.',
      'Wind: ' + ['calm', 'light', 'moderate', 'fresh', 'strong'][Math.min(4, m.wind)] + '.', 'You carry ' + Math.min(st.arrows, quiverSize()) + ' arrows (quiver holds ' + quiverSize() + ')' + (st.bodkin ? ', ' + Math.min(6, st.bodkin) + ' bodkin' : '') + (st.fire ? ', ' + Math.min(6, st.fire) + ' fire' : '') + '.'];
    items.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; L.appendChild(li); });
    show('vBrief');
  }
  function renderCamp() {
    $('campInfo').textContent = 'Stores: ' + stores() + '. Shafts ' + st.shafts + ', arrowheads ' + st.heads + '. Quiver holds ' + quiverSize() + '.';
    $('bFletch').textContent = 'Fletch arrows (' + Math.min(st.shafts, st.heads) + ' ready to make)';
    var box = $('shopList'); box.innerHTML = '';
    D.SHOP.forEach(function (it) {
      var owned = it.up && (st.up[it.up] || 0) >= it.lvl, blocked = it.needs && (st.up[it.up] || 0) < it.needs;
      if (owned) return;
      var b = document.createElement('button'); b.className = 'b';
      b.textContent = it.name + ', ' + it.cost + ' coin' + (blocked ? ' (buy the one before first)' : '');
      b.disabled = !!blocked;
      b.addEventListener('click', function () { buy(it); });
      box.appendChild(b);
    });
  }
  function buy(it) {
    prepare();
    if (st.coin < it.cost) { snd.bad(); status('Not enough coin. You have ' + st.coin + '.'); return; }
    st.coin -= it.cost;
    if (it.give) for (var k in it.give) st[k] += it.give[k];
    if (it.up) st.up[it.up] = it.lvl;
    save(); snd.ok(); snd.play('anvil2', { gain: 0.4, layer: 'camp' });
    status('Bought: ' + it.name.split('.')[0] + '. ' + stores() + '.');
    renderCamp();
  }
  // settings
  function renderSettings() {
    var ds = document.querySelectorAll('[data-set]');
    for (var i = 0; i < ds.length; i++) (function (div) {
      var key = div.getAttribute('data-set'), opts = div.getAttribute('data-opts').split('|');
      div.innerHTML = '';
      var p = document.createElement('p'); p.className = 'gl'; p.textContent = div.getAttribute('data-label'); var gid = 'g_' + key; p.id = gid; div.appendChild(p);
      var grp = document.createElement('div'); grp.setAttribute('role', 'group'); grp.setAttribute('aria-labelledby', gid); div.appendChild(grp);
      opts.forEach(function (o) {
        var v = o.split(':')[0], label = o.slice(v.length + 1);
        var b = document.createElement('button'); b.className = 'b'; b.textContent = label; b.setAttribute('aria-pressed', String(String(st[key]) === v));
        b.addEventListener('click', function () { st[key] = v; save(); applySettings(); renderSettings(); prepare(); status(div.getAttribute('data-label') + ': ' + label); setTimeout(function () { try { div.querySelector('[aria-pressed="true"]').focus(); } catch (e) {} }, 40); });
        grp.appendChild(b);
      });
    })(ds[i]);
    var sl = $('sliders');
    if (!sl.childNodes.length) {
      [['master', 'Overall volume'], ['amb', 'Ambience: wind, birds, river, distant battle'], ['enemy', 'Enemies: muskets, drums, ramrods, shouts'], ['bow', 'Your bow, arrows and shield'], ['aim', 'Aiming buzz and cues'], ['tap', 'Guide knock'], ['camp', 'Camp work']].forEach(function (x) {
        var p = document.createElement('p'); p.className = 'gl'; var lab = document.createElement('label'); lab.htmlFor = 'v_' + x[0]; lab.textContent = x[1]; p.appendChild(lab); sl.appendChild(p);
        var r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5; r.id = 'v_' + x[0]; r.value = Math.round(st.vol[x[0]] * 100);
        r.setAttribute('aria-valuetext', r.value + ' percent');
        r.addEventListener('input', function () { prepare(); st.vol[x[0]] = r.value / 100; r.setAttribute('aria-valuetext', r.value + ' percent'); snd.setVol(x[0], st.vol[x[0]]); save(); });
        r.addEventListener('change', function () { if (x[0] === 'enemy') snd.gun('musket', 0, 60); else if (x[0] === 'bow') snd.loose(true); else if (x[0] === 'aim') snd.ok(); else if (x[0] === 'tap') snd.guideTap({ err: 0, win: 1, dist: 30 }); else if (x[0] === 'camp') snd.play('chop', { layer: 'camp' }); });
        sl.appendChild(r);
      });
    }
    fillVoices();
  }
  function fillVoices() {
    var sel = $('sVoice'); var vs = ann.voices().filter(function (v) { return /^en/i.test(v.lang); });
    if (sel.options.length - 1 === vs.length) return;
    sel.innerHTML = '<option value="">Automatic British voice</option>';
    vs.forEach(function (v) { var o = document.createElement('option'); o.value = v.voiceURI; o.textContent = v.name + ' (' + v.lang + ')'; if (v.voiceURI === st.voice) o.selected = true; sel.appendChild(o); });
  }
  $('sVoice').addEventListener('change', function () { st.voice = $('sVoice').value; save(); applySettings(); });
  try { speechSynthesis.addEventListener('voiceschanged', fillVoices); } catch (e) {}
  $('bTestVoice').addEventListener('click', function () { prepare(); ann.clear(); say('Make ready! Present! Shield up, bowman.', 2); });
  $('preBed').addEventListener('click', function () { st.aim = 'slide'; st.shield = 'tap'; save(); applySettings(); renderSettings(); prepare(); status('Bed / gentle: finger slide aim, two-finger tap shield.'); });
  $('preAction').addEventListener('click', function () { st.aim = 'swing'; st.shield = 'flick'; save(); applySettings(); renderSettings(); prepare(); askMotion(); status('Action day: arm swing aim, wrist flick shield.'); });
  $('bReset').addEventListener('click', function () {
    if (!G.resetAsk) { G.resetAsk = true; status('Press Reset again to erase all progress, coin and arrows.'); setTimeout(function () { G.resetAsk = false; }, 6000); return; }
    G.resetAsk = false; var keep = {}; ['controls', 'aim', 'shield', 'tiltGain', 'swingGain', 'slideGain', 'flick', 'swap', 'diff', 'talk', 'rate', 'voice', 'vol', 'aimDiff', 'buzzMode', 'strongPan', 'tapRate', 'guideCalls', 'swapAudio', 'buzzWhen'].forEach(function (k) { keep[k] = st[k]; });
    var fresh = JSON.parse(JSON.stringify(DEF)); for (var k in fresh) st[k] = fresh[k]; for (var k2 in keep) st[k2] = keep[k2];
    save(); status('Progress reset.');
  });
  $('bMotionTest').addEventListener('click', function () {
    prepare();
    askMotion().then(function (ok) {
      if (!ok) { say('Motion was not allowed. Finger slide and tap shield still work. To allow it, close Safari fully and open the game again.', 2); return; }
      centreAim(true); G.motionTest = true; G.flicks = 0;
      say('Motion on and centred. ' + (st.aim === 'tilt' ? 'Tip the phone left and right.' : 'Swing your arm left and right.') + ' Flick your wrist to test the shield.', 2);
      var n = 0, iv = setInterval(function () {
        n++;
        var a = st.aim === 'tilt' ? mo.tiltAim(G.cal, +st.tiltGain, st.swap === '1') : mo.swingAim(G.cal, +st.swingGain, st.swap === '1');
        if (a == null) say('No motion readings yet.', 1); else say(Math.abs(a) < 4 ? 'Centre' : Math.round(Math.abs(a)) + (a < 0 ? ' left' : ' right'), 1, { key: 'mt' });
        if (n >= 8) { clearInterval(iv); G.motionTest = false; say('Test finished. ' + plural(G.flicks, 'flick') + ' felt.', 1, { queue: true }); }
      }, 1500);
    });
  });

  // ---------- play screen ----------
  function openPlay(mode) {
    G.mode = mode; G.paused = false; G.after = null;
    $('play').classList.add('on'); $('play').setAttribute('aria-hidden', 'false'); $('menu').setAttribute('aria-hidden', 'true');
    var battleLike = mode === 'battle' || mode === 'range';
    $('bar1').hidden = !battleLike; $('bar2').hidden = !(battleLike && st.controls === 'buttons'); $('bar3').hidden = true;
    setBar3(null);
    $('pCentre').hidden = st.aim === 'slide' && st.controls !== 'buttons' ? true : st.controls === 'buttons';
    G.last = performance.now();
    clearInterval(G.timer); G.timer = setInterval(tick, 30);
    wake(true);
  }
  function closePlay() {
    clearInterval(G.timer); G.timer = 0; G.mode = 'menu'; G.b = null; G.drill = null; G.task = null; G.tut = -1; G.auto = null;
    snd.stopAll(); ann.clear();
    $('play').classList.remove('on'); $('play').setAttribute('aria-hidden', 'true'); $('menu').setAttribute('aria-hidden', 'false');
    wake(false);
  }
  var wl = null;
  function wake(on) { try { if (on && !wl && navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (l) { wl = l; }).catch(function () {}); if (!on && wl) { wl.release(); wl = null; } } catch (e) {} }
  document.addEventListener('visibilitychange', function () { if (document.hidden && G.b && !G.paused && !G.b.over) pause(); });
  // bar3 doubles as pause and after-battle buttons
  function setBar3(list) {
    var bar = $('bar3'); bar.innerHTML = '';
    if (!list) return;
    list.forEach(function (x) { var b = document.createElement('button'); b.textContent = x[0]; if (x[2]) b.className = 'p'; b.addEventListener('click', function () { prepare(); x[1](); }); bar.appendChild(b); });
    bar.hidden = false;
  }
  function ambFor(m) {
    var a = m.amb;
    if (a === 'farm' || a === 'village') snd.loop('amb', 'village', { layer: 'amb', gain: 0.8 });
    else if (a === 'river') snd.loop('amb', 'river', { layer: 'amb', gain: 0.9 });
    else if (a === 'forest') snd.loop('amb', 'forest', { layer: 'amb', gain: 1 });
    else snd.loop('amb', 'wind', { layer: 'amb', gain: 0.7 });
    if (a === 'castle' || a === 'wind') snd.loop('amb2', 'distant', { layer: 'amb', gain: 0.5 });
    if (m.wind >= 3 && a !== 'wind' && a !== 'castle') snd.loop('amb2', 'wind', { layer: 'amb', gain: 0.45 });
  }
  function windWords(w) {
    if (!w) return 'No wind.';
    var a = Math.abs(w), s = ['', 'Light', 'Moderate', 'Fresh', 'Strong'][Math.min(4, a)] + ' wind from the ' + (w > 0 ? 'left' : 'right');
    return s + (a >= 2 ? '. The buzz already allows for it.' : '.');
  }
  function controlsTip() {
    if (st.controls === 'buttons') return 'Use Next target, then Snap shot or Full draw. Listen for the whistle while drawing; Aim left and Aim right fine-tune. Shield and Duck are in the top row.';
    var aim = st.aim === 'slide' ? 'slide your finger left or right to aim' : st.aim === 'tilt' ? 'tip the phone gently to aim' : 'swing your arm to aim';
    return 'Pull one finger down to draw, ' + aim + ', and let go to shoot. ' + (st.shield === 'flick' ? 'Flick your wrist' : 'Tap with two fingers') + ' for your shield. Follow the guide\'s knock and the buzz; flick one finger left or right to change target.';
  }
  function startBattle(kind, mi) {
    prepare();
    var m = kind === 'quick' ? makeQuick() : D.MISSIONS[mi];
    var q = { arrows: Math.min(st.arrows, quiverSize()), bodkin: Math.min(st.bodkin, 6), fire: Math.min(st.fire, 6) };
    if (q.arrows + q.bodkin + q.fire <= 0) { snd.bad(); status('You have no arrows. Go to camp to make or buy some.'); say('You have no arrows. Go to camp to make or buy some.', 2); return; }
    G.kind = kind; G.mi = mi; G.mission = m;
    G.b = new BT.Battle(m, { seed: (Date.now() % 1e9) + 7, diff: st.diff, aimDiff: st.aimDiff, up: st.up, quiver: q });
    var go = function () {
      openPlay('battle'); centreAim(true); ambFor(m); G.hadTarget = false; G.gc = null; G.drill = null;
      ann.clear();
      var b = G.b, first = !st.done.m1 && kind === 'campaign' && mi === 0;
      say(m.name + '. ' + b.positions[0].label + ', behind a ' + b.cover().name + '. ' + windWords(b.wind) + ' ' + plural(q.arrows, 'arrow') + '.', 2, { queue: true });
      if (first || G.tipsLeft > 0) say(controlsTip(), 2, { queue: true });
      setTimeout(function () { comment('start', 1); }, 4000);
      if (st.controls === 'touch') say('Remember: VoiceOver off for touch controls. Triple-click the side button.', 1, { queue: true });
    };
    if (wantsMotion() && st.controls === 'touch') askMotion().then(function (ok) { if (!ok && st.aim !== 'slide') say('Motion not allowed, so aim with finger slide.', 2, { queue: true }); go(); }); else go();
  }
  function makeQuick() {
    var lvl = Math.min(12, Math.max(1, st.reached)), r = BT.rng(Date.now() % 100000);
    var kinds = ['line', 'line', 'guerrilla', 'jager', 'grenadier', 'rifleman'].slice(0, 2 + Math.min(4, Math.floor(lvl / 2)));
    var waves = [], nw = 1 + Math.min(2, Math.floor(lvl / 4));
    for (var i = 0; i < nw; i++) {
      var k = kinds[Math.floor(r() * kinds.length)], K = D.KINDS[k];
      waves.push({ kind: k, n: k === 'rifleman' ? 1 + (lvl > 8 ? 1 : 0) : 3 + Math.floor(r() * (2 + lvl / 2)), officer: K.volley || (k === 'jager' && r() < 0.5), drummer: K.volley && r() < 0.6, leader: k === 'guerrilla', x: Math.round((r() - 0.5) * (K.ambush ? 120 : 50)), y: k === 'rifleman' ? 210 : K.ambush ? 55 : 140 + Math.round(r() * 30), at: i === 0 ? 4 : undefined, after: i ? 'clear' : undefined });
    }
    var spots = [['wall', 'stone wall'], ['hedge', 'hedge'], ['tree', 'old oak'], ['rock', 'boulder'], ['window', 'cottage window']];
    var a = spots[Math.floor(r() * 5)], c = spots[Math.floor(r() * 5)];
    return { id: 'quick', name: 'Quick battle', amb: ['farm', 'forest', 'river', 'village', 'castle'][Math.floor(r() * 5)], wind: Math.floor(r() * 4), reward: 30 + lvl * 8, brief: '', positions: [{ cover: a[0], x: 0, y: 0, label: a[1] }, { cover: c[0], x: 16, y: -8, label: c[1] + ' to the right' }], waves: waves };
  }
  function startRange(tutorial) {
    prepare();
    G.kind = 'range'; G.mission = { id: 'range', name: 'Practice range', amb: 'farm', wind: 0, waves: [], positions: [{ cover: 'hedge', x: 0, y: 0, label: 'shooting line' }] };
    G.b = new BT.Battle(G.mission, { mode: 'range', diff: st.diff, aimDiff: st.aimDiff, up: st.up, seed: Date.now() % 1e9 }); G.b.select(G.b.enemies[2]);
    var go = function () {
      openPlay('range'); centreAim(true); snd.loop('amb', 'forest', { layer: 'amb', gain: 0.8 }); G.rangeEnd = []; G.drill = null;
      ann.clear();
      if (tutorial) { G.tut = 0; tutSay(); }
      else { G.tut = -1; say('Practice range. Five straw targets: 18 metres far left, 30 left, 50 ahead, 70 right, 90 metres far right. Arrows are free here. Scores are counted in ends of six. ' + controlsTip(), 2, { queue: true }); }
    };
    if (wantsMotion() && st.controls === 'touch') askMotion().then(go); else go();
  }
  function tick() {
    var now = performance.now(), dt = (now - G.last) / 1000; G.last = now;
    G.stats.ticks++; if (dt > 0.1) G.stats.slow++; G.stats.max = Math.max(G.stats.max, dt);
    if (G.paused) return;
    if (G.mode === 'camp-chop' || G.mode === 'camp-smith' || G.mode === 'camp-fletch') { campTick(now / 1000); return; }
    var b = G.b; if (!b || b.over) { if (b && b.over && G.mode !== 'result') { /* handled by event */ } return; }
    motionAim(); autoDraw(dt);
    var sdt = Math.min(0.25, dt) * (G.speed || 1); while (sdt > 1e-4 && !b.over) { var sd = Math.min(0.05, sdt); b.step(sd); sdt -= sd; }
    var ev = b.drain(); for (var i = 0; i < ev.length; i++) handle(ev[i]);
    if (!G.b) return;
    autoTarget(); aimFeedback(); if (G.drill) drillTick();
    if (G.stats.ticks % 8 === 0) { companyLoops(); hud(); }
  }
  // ---------- blind-sport aiming: guide tap, alignment buzz, lock, guide calls ----------
  function priority(b, e) { return (e.role === 'officer' || e.role === 'leader' ? 0 : e.role === 'rifleman' ? 1 : e.role === 'drummer' ? 2 : 3) * 1000 + b.dist(e); }
  function announceTarget(e, prefix) {
    var b = G.b; if (!e) return;
    say((prefix || 'Target: ') + W.roleName(e.role, e.kind) + ', ' + W.dir(b.bearing(e)) + ', ' + W.metres(b.dist(e)) + (e.st === 'reload' ? ', reloading' : e.st === 'aim' ? ', aiming' : '') + '.', 1, { key: 'tgt' });
  }
  function autoTarget() {
    var b = G.b; if (!b || b.target() || G.mode !== 'battle') return;
    var a = b.alive(); if (!a.length) return;
    var e = a.slice().sort(function (x, y) { return priority(b, x) - priority(b, y); })[0];
    b.select(e); G.lastTapAt = -1e9; announceTarget(e, G.hadTarget ? 'Next target: ' : 'Target: '); G.hadTarget = true;
  }
  function selectBy(dir) {
    var b = G.b; if (!b) return; var list = targetOrder(); if (!list.length) { say('No targets.', 1); return; }
    var i = list.indexOf(b.target()); i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    b.select(list[i]); G.lastTapAt = -1e9; snd.tone({ f: 900, dur: 0.05, gain: 0.15 }); announceTarget(list[i]);
  }
  function aimAudio() { return { mode: st.buzzMode, strong: st.strongPan === '1', swap: st.swapAudio === '1' }; }
  function aimFeedback() {
    var b = G.b, dr = b.p.draw, now = performance.now();
    var f = b.focus(), touching = G.T && G.T.mode === 'one' && (st.aim === 'slide' || st.controls === 'buttons');
    // the guide's tap, about once a second, from where the target is compared with where you aim
    var rate = +st.tapRate;
    if (f && rate > 0 && now - (G.lastTapAt || 0) >= rate * 1000) {
      G.lastTapAt = now; var ai = aimAudio();
      snd.guideTap({ err: f.err, win: f.win, dist: f.dist, strong: ai.strong, swap: ai.swap });
    }
    if (dr.on) { var sp = (dr.d - (G.lastD || 0)) / 0.03; G.lastD = dr.d; snd.drawSet(dr.d, sp, dr.full && dr.tired ? b.wobble() : 0); } else G.lastD = 0;
    var buzzOn = f && (dr.on || touching || st.buzzWhen === 'always');
    if (!buzzOn) { snd.buzzOff(); G.lockOn = false; return; }
    var o = aimAudio(); o.err = f.err; o.win = f.win; o.locked = f.locked; o.wob = dr.tired ? b.wobble() : 0;
    snd.buzzSet(o);
    G.aimState = { err: f.err, win: f.win, locked: f.locked, pan: snd.bz ? snd.bz.p : null, f: snd.bz ? snd.bz.f : null, t: now };
    guideCall(f, now);
    G.lockOn = f.locked;
  }
  // short spoken guide calls, like a sighted guide: left, right, little left, hold
  function guideCall(f, now) {
    if (st.guideCalls !== '1') return;
    var g = G.gc || (G.gc = { last: 0, word: '', best: 1e9, bestAt: now });
    var a = Math.abs(f.err), word;
    if (f.locked) word = 'hold';
    else if (!f.inRange) word = G.b.p.draw.on && G.b.p.draw.d < 0.96 ? 'pull further' : 'too far';
    else word = (a > 10 ? '' : 'little ') + (f.err < 0 ? 'left' : 'right');
    if (a < g.best - 0.5) { g.best = a; g.bestAt = now; }
    var stuck = now - g.bestAt > 1200;
    var due = word === 'hold' ? (g.word !== 'hold' && now - g.last > 600) : (now - g.last > 2200 && (word !== g.word || stuck || a > 10));
    if (!due) return;
    if (word !== 'hold' && !stuck && a <= 10 && g.word && g.word !== 'hold') return; // close and improving: let the buzz do the work
    g.last = now; g.word = word; g.best = a; g.bestAt = now;
    say(word, 1, { key: 'guide' });
  }
  function companyLoops() {
    var b = G.b, self = this;
    b.comps.forEach(function (c) {
      var key = 'c' + c.id;
      var men = b.enemies.filter(function (e) { return e.comp === c && e.st !== 'down' && e.st !== 'fled'; });
      var moving = men.filter(function (e) { return e.st === 'advance' && b.dist(e) > D.KINDS[e.kind].minDist + 1; });
      if (c.routed || !moving.length || c.phase) { if (snd.loops[key]) snd.stopLoop(key, 0.4); return; }
      var mb = moving.reduce(function (s, e) { return s + b.bearing(e); }, 0) / moving.length, md = moving.reduce(function (s, e) { return s + b.dist(e); }, 0) / moving.length;
      if (!snd.loops[key]) snd.loop(key, c.drummer && c.drummer.st !== 'down' ? 'march' : 'steps', { bearing: mb, pan: snd.panOf(mb), dist: md, gain: 0.9, layer: 'enemy' });
      else snd.moveLoop(key, mb, md, 0.9);
    });
  }
  function hud() {
    var b = G.b; if (!b) return; var s = b.summary();
    $('hud').textContent = G.mode === 'range' ? 'Range. Score ' + b.stats.points : 'Health ' + s.hp + '  Arrows ' + s.q.arrows + (s.q.bodkin ? ' +' + s.q.bodkin + 'B' : '') + (s.q.fire ? ' +' + s.q.fire + 'F' : '') + '  Enemies ' + s.enemies;
    $('hud2').textContent = 'Aim ' + Math.round(b.p.aim) + '°' + (b.p.draw.on ? '  Draw ' + Math.round(b.p.draw.d * 100) + '%' : '') + (b.shieldUp() ? '  SHIELD' : '') + (b.p.ducked ? '  DUCKED' : '');
  }
  function statusSpeech() {
    var b = G.b; if (!b) return;
    var s = b.summary(), parts = [];
    if (G.mode === 'range') { say('Score ' + b.stats.points + ' from ' + plural(b.stats.shots, 'arrow') + '. Aim ' + (Math.abs(b.p.aim) < 3 ? 'straight ahead' : Math.round(Math.abs(b.p.aim)) + ' degrees ' + (b.p.aim < 0 ? 'left' : 'right')) + '.', 2, { key: 'status' }); return; }
    parts.push('Health ' + s.hp + '.');
    parts.push(plural(s.q.arrows, 'arrow') + (s.q.bodkin ? ', ' + s.q.bodkin + ' bodkin' : '') + (s.q.fire ? ', ' + s.q.fire + ' fire' : '') + (s.sel !== 'arrows' ? ', ' + (s.sel === 'fire' ? 'fire' : 'bodkin') + ' nocked' : '') + '.');
    parts.push(s.shieldReady ? 'Shield ready.' : 'Shield recovering.');
    if (!s.comps.length) parts.push(s.wavesLeft ? 'No enemies in sight yet.' : 'Field clear.');
    s.comps.forEach(function (c) {
      var t = W.kindName(c.kind, c.n) + ', ' + c.n + ', ' + W.dir(c.bearing) + ', ' + W.metres(c.dist);
      if (c.phase) t += ', making ready to fire';
      else if (c.reloading) t += ', ' + c.reloading + ' reloading';
      if (c.aiming && !c.phase) t += ', ' + c.aiming + ' aiming';
      if (c.officer) t += '. ' + W.roleName(c.officer.role) + ' ' + W.dir(b.bearing(c.officer));
      if (c.drummer) t += ', drummer ' + W.dir(b.bearing(c.drummer));
      parts.push(t + '.');
    });
    var tg = b.focus(); if (tg) parts.push('Target: ' + W.roleName(tg.e.role, tg.e.kind) + ', ' + (tg.locked ? 'you are on it.' : 'move ' + (tg.err < 0 ? 'left' : 'right') + (Math.abs(tg.err) < 10 ? ' a little.' : '.')));
    if (ann.speakingPrio() < 3) ann.clear();
    say(parts.join(' '), 2, { key: 'status', queue: true });
  }

  // ---------- battle events -> sound and speech ----------
  function flightT(d) { return Math.min(1.2, 0.15 + (d || 0) / 220); }
  function later(fn, s) { var b = G.b; setTimeout(function () { if (G.b === b) fn(); }, s * 1000); }
  function resolveFire(res, bearing, n) {
    var b = G.b;
    if (res.shield && res.blocked) { snd.shieldHit(Math.min(4, res.blocked), !!st.up.shield); if (res.perfect) comment('perfect', 0.8); else comment('blocked', 0.4); }
    if (res.hits) {
      snd.hurt(); say('Hit! Health ' + Math.max(0, Math.round(b.p.hp)) + '.', 3, { key: 'hurt' });
      if (b.p.hp < 35) later(function () { comment('low', 0.8); }, 1.5); else later(function () { comment('hurt', 0.4); }, 1.5);
    } else {
      for (var i = 0; i < Math.min(3, n || 1); i++) if (!res.shield || i > 0) snd.whiz(bearing + (Math.random() - 0.5) * 20);
      if (!res.shield) snd.ballThud();
      if (res.shield && res.blocked && !narr.on) say('Blocked.', 1);
    }
    if (G.tut >= 0) tutEvent({ type: 'fired' });
  }
  function handle(e) {
    var b = G.b;
    if (G.tut >= 0) tutEvent(e);
    if (G.drill) drillEvent(e);
    switch (e.type) {
      case 'wave': {
        var desc = W.kindName(e.kind, e.n) + ', ' + e.n + ', ' + W.dir(e.bearing) + ', ' + W.metres(e.dist) + (e.officer ? (e.kind === 'guerrilla' ? ', with their leader' : ', with an officer') : '') + (e.drummer ? ' and a drummer' : '') + '.';
        if (e.ambush) { snd.shout(e.bearing, e.dist, 'order'); snd.shout(e.bearing + 5, e.dist, 'order', 0.3); say('Ambush! ' + desc, 3); }
        else {
          if (e.kind === 'jager') snd.play('horn', { bearing: e.bearing, dist: e.dist, gain: 0.7, layer: 'enemy' });
          else if (e.kind === 'rifleman') snd.play('whistle', { bearing: e.bearing, dist: e.dist, gain: 0.8, layer: 'enemy' });
          else snd.play('horse', { bearing: e.bearing, dist: e.dist + 40, gain: 0.5, layer: 'amb' });
          say(desc, 2, { queue: true });
        }
        break;
      }
      case 'makeReady':
        if (e.drum) snd.play('drumroll', { bearing: e.bearing, dist: e.dist, gain: 0.9, layer: 'enemy', dur: 2.3 });
        snd.shout(e.bearing, e.dist, 'order');
        say('Make ready, ' + W.dir(e.bearing) + '!', 3, { key: 'volley' }); break;
      case 'present':
        snd.shout(e.bearing, e.dist, 'order'); snd.warn();
        say('Present!', 3, { key: 'volley' }); break;
      case 'fireCall': snd.shout(e.bearing, 60, 'order'); break;
      case 'volley': snd.volleySound(e.bearing, e.dist, e.n); resolveFire(e.res, e.bearing, e.n); break;
      case 'takeAim': {
        snd.play(Math.random() < 0.5 ? 'cock' : 'cock2', { bearing: e.bearing, dist: e.dist * 0.6, gain: 1, layer: 'enemy' });
        var who = e.kind === 'rifleman' ? 'Rifleman aiming, ' : e.kind === 'jager' ? 'Jäger aiming, ' : e.kind === 'guerrilla' ? 'Guerrilla aiming, ' : 'Musket aiming, ';
        say(who + W.dir(e.bearing) + '!', e.kind === 'line' || e.kind === 'grenadier' ? 2 : 3, { key: 'aimwarn' }); break;
      }
      case 'shot': snd.gun(e.gun, e.bearing, e.dist); resolveFire(e.res, e.bearing, 1); break;
      case 'ramrod': {
        var now = performance.now();
        if (now - G.lastRam > 900) { G.lastRam = now; snd.play('ramrod', { bearing: e.bearing, dist: e.dist * 0.6, gain: 0.8, layer: 'enemy', at: 1.2 + Math.random() }); snd.play('ramrod', { bearing: e.bearing, dist: e.dist * 0.6, gain: 0.6, layer: 'enemy', at: 3 + Math.random() * 2, rate: 1.1 }); }
        break;
      }
      case 'reloaded': if (e.e.kind === 'rifleman' || e.e.kind === 'jager') snd.play('cock2', { bearing: e.bearing, dist: b.dist(e.e), gain: 0.4, layer: 'enemy' }); break;
      case 'march': if (e.kind === 'guerrilla') snd.noiseHit({ f: 1500, dur: 0.25, gain: 0.15, pan: snd.panOf(e.bearing), dist: e.dist, layer: 'enemy' }); break;
      case 'hit': onHit(e); break;
      case 'miss': onMiss(e); break;
      case 'down': snd.fall(e.bearing, e.dist, e.burst ? 0.2 : 0); break;
      case 'wavering': later(function () { say('Their line is wavering!', 2, { queue: true }); }, 1.2); break;
      case 'rout':
        for (var i = 0; i < 3; i++) snd.shout(e.bearing + (Math.random() - 0.5) * 15, 80, 'panic', 0.5 + i * 0.3);
        snd.stopLoop('c' + e.comp.id, 0.5);
        later(function () { say(W.kindName(e.kind, 2) + ' are running!', 2, { queue: true }); later(function () { comment('rout', 0.9); }, 1.5); }, 1.4);
        break;
      case 'shieldUp': snd.shieldUp(); break;
      case 'shieldDown': snd.shieldDown(); break;
      case 'shieldNotReady': snd.notReady(); say('Shield not ready.', 1, { key: 'shield' }); break;
      case 'shieldReady': snd.readyCue(); break;
      case 'duck': snd.noiseHit({ f: 600, f2: 250, dur: 0.25, gain: 0.2, layer: 'bow' }); say(e.on ? 'Ducked.' : 'Up.', 1, { key: 'duck' }); break;
      case 'moving': snd.play('steps', { gain: 0.8, layer: 'bow', dur: 2.4, rate: 1.6 }); say('Running to the ' + e.label + '.', 2); break;
      case 'moved': say('At the ' + e.label + ', ' + e.cover + '. ' + coverWord(), 2, { queue: true }); break;
      case 'arrowType': say(e.none ? 'No ' + arrowName(e.none) + ' left.' : arrowName(e.sel) + ', ' + b.p.q[e.sel] + (e.auto ? ' left. Switched.' : ''), 2, { key: 'arrow' }); break;
      case 'cantDraw':
        if (e.why === 'nocking') { snd.tone({ f: 600, dur: 0.03, gain: 0.08 }); }
        else if (e.why === 'ducked') say('Stand up first.', 1, { key: 'cd' });
        else if (e.why === 'moving') say('Still running.', 1, { key: 'cd' });
        else if (e.why === 'empty') say('Quiver empty.', 2, { key: 'cd' });
        break;
      case 'drawStart': snd.drawStart(); break;
      case 'fullDraw': snd.fullClick(); break;
      case 'tiring': say('Arm tiring.', 2, { key: 'tire' }); later(function () { comment('tired', 0.5); }, 1); break;
      case 'letDown': snd.letDownSound(); if (e.why === 'arm') say('Your arm gave out. Arrow let down.', 2); break;
      case 'outOfArrows': say('Out of arrows! Hold on, or pause and retreat.', 3); break;
      case 'over': later(function () { endBattle(e); }, e.result === 'win' ? 1.6 : 0.8); break;
    }
  }
  function arrowName(k) { return { arrows: 'Plain arrows', bodkin: 'Bodkin arrows', fire: 'Fire arrows' }[k] || k; }
  function coverWord() { var q = G.b.cover().q; return q >= 0.9 ? 'Strong cover.' : q >= 0.7 ? 'Good cover.' : q >= 0.5 ? 'Fair cover.' : 'Light cover.'; }
  function onHit(e) {
    var b = G.b, ft = flightT(e.dist);
    snd.hitEnemy(e.bearing, e.dist, !!e.target.butt);
    if (e.burst) snd.fireBurst(e.bearing, e.dist);
    if (e.target.butt) {
      var ring = e.ring, name = ring >= 9 ? 'Gold' : ring >= 7 ? 'Red' : ring >= 5 ? 'Blue' : ring >= 3 ? 'Black' : 'White';
      later(function () { say(name + ', ' + ring + '.', 2, { key: 'res' }); }, ft);
      rangeEnd(ring); return;
    }
    var role = e.target.role, t;
    if (e.killed) t = role === 'soldier' ? 'Hit! Down.' : 'Hit! ' + W.roleName(role, e.target.kind) + ' down!';
    else t = 'Hit, ' + W.roleName(role, e.target.kind).toLowerCase() + ' still standing.';
    if (e.burst && e.burst.length) t += ' Fire catches ' + plural(e.burst.length, 'more') + '.';
    if (e.brokeVolley) t += ' Volley broken!';
    later(function () {
      say(t, 2, { key: 'res' });
      var s = b.stats;
      if (role === 'officer' || role === 'leader') comment('officer', 0.9);
      else if (role === 'drummer') comment('drummer', 0.9);
      else if (role === 'rifleman') comment('rifleman', 0.9);
      else if (e.burst && e.burst.length) comment('fire', 0.8);
      else if (s.streak === 5) comment('streak5', 1);
      else if (s.streak === 3) comment('streak3', 0.8);
      else if (e.dist > 150) comment('long', 0.8);
      else comment(e.shot === 'full' ? 'full' : 'snap', 0.3);
    }, ft);
  }
  function onMiss(e) {
    var ft = flightT(e.dist);
    snd.missLand(G.b.p.aim, e.dist || 80);
    if (e.burst) snd.fireBurst(e.bearing, e.dist);
    var t = e.short ? 'Short. Pull all the way back.' : 'Miss, ' + (e.close ? 'just ' : '') + 'wide ' + (e.side || 'left') + '.';
    if (e.burst && e.burst.length) t += ' But the fire caught ' + plural(e.burst.length, 'man', 'men') + '!';
    later(function () { say(t, 2, { key: 'res' }); if (e.short) comment('short', 0.5); else if (e.close) comment('close', 0.5); else comment('miss', 0.35); }, ft);
    if (e.target && e.target.butt) rangeEnd(0);
  }
  function rangeEnd(score) {
    G.rangeEnd.push(score);
    if (G.rangeEnd.length >= 6 && G.tut < 0) { var tot = G.rangeEnd.reduce(function (a, x) { return a + x; }, 0); G.rangeEnd = []; later(function () { say('End of six arrows: ' + tot + ' out of 60.', 2, { queue: true }); }, 2); }
  }
  // the player's own shot
  function loose() {
    var b = G.b; if (!b || !b.p.draw.on) return null;
    var full = b.p.draw.d >= 0.96;
    var shot = b.release();
    snd.aimSet(false);
    if (shot) { snd.loose(full); snd.flight(shot.bearing == null ? b.p.aim : shot.bearing, shot.dist || 80); }
    else snd.drawEnd();
    var ev = b.drain(); for (var i = 0; i < ev.length; i++) handle(ev[i]);
    return shot;
  }

  // ---------- end of battle ----------
  function endBattle(e) {
    var b = G.b; if (!b || G.mode === 'result') return;
    snd.aimSet(false); snd.drawEnd();
    Object.keys(snd.loops).forEach(function (k) { if (k[0] === 'c') snd.stopLoop(k, 0.5); });
    var s = b.stats, m = G.mission, win = e.result === 'win', lines = [], coin = 0, back = 0;
    if (G.kind !== 'range') {
      var firstWin = win && G.kind === 'campaign' && !st.done[m.id];
      coin = s.kills * 2 + s.officers * 8 + (win ? (firstWin || G.kind === 'quick' ? m.reward : Math.round(m.reward / 2)) : 0);
      back = win ? Math.min(b.spent.arrows, Math.round(s.misses * 0.5 + s.hits * 0.3)) : 0;
      st.coin += coin; st.arrows = Math.max(0, st.arrows - b.spent.arrows + back); st.bodkin = Math.max(0, st.bodkin - b.spent.bodkin); st.fire = Math.max(0, st.fire - b.spent.fire);
      var acc = s.shots ? s.hits / s.shots : 0, hpf = b.p.hp / b.p.maxHp;
      var stars = win ? (hpf >= 0.7 && acc >= 0.55 ? 3 : hpf >= 0.4 ? 2 : 1) : 0;
      if (win && G.kind === 'campaign') {
        var old = st.done[m.id]; st.done[m.id] = { stars: Math.max(stars, old ? old.stars : 0), best: Math.max(s.points, old ? old.best : 0) };
        st.reached = Math.max(st.reached, G.mi + 2);
      }
      save();
      lines.push(win ? 'Victory at ' + m.name + '!' + (stars ? ' ' + plural(stars, 'star') + '.' : '') : (e.why === 'retreat' ? 'You retreated from ' + m.name + '.' : 'Defeat at ' + m.name + '. You are wounded and carried from the field.'));
      lines.push(plural(s.kills, 'enemy', 'enemies') + ' down' + (s.officers ? ', ' + plural(s.officers, 'officer') : '') + (s.routed ? ', ' + plural(s.routed, 'company', 'companies') + ' routed' : '') + '.');
      lines.push(plural(s.shots, 'arrow') + ' shot, ' + plural(s.hits, 'hit') + '. Best streak ' + s.best + '.' + (s.longest ? ' Longest hit ' + s.longest + ' metres.' : ''));
      lines.push('Health ' + Math.round(Math.max(0, b.p.hp)) + '. Shield blocks ' + s.blocked + (s.perfect ? ', ' + s.perfect + ' perfect' : '') + '.');
      lines.push('Earned ' + coin + ' coin.' + (back ? ' Gathered ' + plural(back, 'arrow') + ' back from the field.' : ''));
      lines.push('Now: ' + stores() + '.');
      if (win) snd.play('cheer', { gain: 0.6, layer: 'amb' }); else snd.bad();
    } else {
      lines.push('Range finished. Score ' + s.points + ' from ' + plural(s.shots, 'arrow') + '.');
    }
    G.mode = 'result'; G.lastResult = { win: win, lines: lines, coin: coin, back: back };
    $('bar1').hidden = true; $('bar2').hidden = true;
    var nextLabel = win && G.kind === 'campaign' && G.mi < 11 ? 'Next battle' : 'Fight again';
    setBar3([[nextLabel, resultNext, true], ['Go to camp', function () { closePlay(); show('vCamp'); }], ['Main menu', function () { closePlay(); show('vHome'); }]]);
    G.after = { again: resultNext, back: function () { closePlay(); show('vHome'); } };
    ann.clear();
    say(lines.join(' '), 2, { queue: true });
    setTimeout(function () { if (G.mode === 'result') { if (win) comment('win', 1, true); else comment('lose', 1, true); say('Double-tap for ' + nextLabel.toLowerCase() + '. Three-finger tap for the menu.', 1, { queue: true }); } }, 300);
    // mirror into the menu result view
    $('resTitle').textContent = win ? 'Victory' : 'Battle over';
    var L = $('resList'); L.innerHTML = ''; lines.forEach(function (t) { var li = document.createElement('li'); li.textContent = t; L.appendChild(li); });
  }
  function resultNext() {
    var r = G.lastResult; closePlay();
    if (G.kind === 'campaign') { var n = r && r.win && G.mi < 11 ? G.mi + 1 : G.mi; brief(n); }
    else if (G.kind === 'quick') startBattle('quick');
    else show('vHome');
  }
  function pause() {
    if (!G.b || G.paused || G.mode !== 'battle' && G.mode !== 'range') return;
    G.paused = true; if (G.b.p.draw.on) G.b.cancelDraw(); snd.aimSet(false); snd.drawEnd(); G.auto = null;
    setBar3([['Carry on', resume, true], ['Retreat', retreat], ['Status', statusSpeech]]);
    ann.clear(); say('Paused. Tap with three fingers, or Carry on, to continue. Retreat ends the battle.', 2);
    setTimeout(function () { if (G.paused) snd.suspend(); }, 400);
  }
  function resume() { if (!G.paused) return; G.paused = false; snd.resume(); setBar3(null); $('bar3').hidden = true; G.last = performance.now(); say('Go.', 2); }
  function retreat() { if (!G.b) return; G.paused = false; snd.resume(); setBar3(null); if (G.mode === 'range') { closePlay(); show('vHome'); return; } G.b.retreat(); var ev = G.b.drain(); ev.forEach(function (e) { if (e.type === 'over') endBattle(e); }); }

  // ---------- touch input ----------
  var pad = $('pad');
  function pt(e, i) { var t = e.touches && e.touches[i || 0]; return t ? { x: t.clientX, y: t.clientY } : { x: 0, y: 0 }; }
  function drawPx() { return Math.max(110, Math.min(230, (window.innerHeight || 600) * 0.32)); }
  function onTouch(e) {
    if (G.mode === 'menu') return;
    if (e.cancelable) e.preventDefault();
    prepare();
    var n = e.touches ? e.touches.length : 0, now = performance.now(), T = G.T;
    if (G.mode === 'camp-chop' || G.mode === 'camp-smith' || G.mode === 'camp-fletch') { campTouch(e, n, now); return; }
    if (G.mode === 'result' || G.mode === 'after') { afterTouch(e, n, now); return; }
    var b = G.b; if (!b) return;
    if (e.type === 'touchstart') {
      if (!T) T = G.T = { max: 0, t0: now, mode: 'one' };
      T.max = Math.max(T.max, n);
      if (n === 1 && T.max === 1) {
        var p = pt(e); T.x0 = T.x = T.lx = p.x; T.y0 = T.y = p.y; T.lt = now; T.moved = false; T.drawing = false; T.aim0 = b.p.aim; T.mode = 'one';
        clearTimeout(T.long); T.long = setTimeout(function () { if (G.T === T && !T.moved && !T.drawing && T.max === 1) { T.longDone = true; if (st.aim !== 'slide') centreAim(); else { var f = b.focus(); if (f) announceTarget(f.e); else say('No target.', 1); } } }, 900);
      } else if (n === 2) {
        clearTimeout(T.long); if (T.drawing) { b.letDown('two'); T.drawing = false; }
        T.mode = 'two'; T.t2 = now; clearTimeout(T.hold); var p2 = pt(e); T.y2 = p2.y; T.y2last = p2.y;
        T.hold = setTimeout(function () { if (G.T === T && T.mode === 'two') { T.ducked = true; b.duck(true); } }, 450);
      } else if (n >= 3) { clearTimeout(T.long); clearTimeout(T.hold); if (T.drawing) { b.letDown('three'); T.drawing = false; } T.mode = 'three'; }
      return;
    }
    if (!T) return;
    if (e.type === 'touchmove') {
      if (T.mode === 'two' && n >= 1) { var q2 = pt(e); T.y2last = q2.y; if (T.y2 - q2.y > 60 && !T.ducked) clearTimeout(T.hold); return; }
      if (T.mode !== 'one' || n !== 1 || G.paused) return;
      var q = pt(e), dx = q.x - T.lx, dtm = Math.max(1, now - T.lt);
      if (Math.abs(q.x - T.x0) > 14 || Math.abs(q.y - T.y0) > 14) T.moved = true;
      if (st.aim === 'slide' || st.controls === 'buttons') {
        var v = Math.abs(dx) / dtm, gain = (0.1 + Math.min(0.4, v * 0.25)) * +st.slideGain;
        b.nudgeAim(dx * gain);
      }
      T.lx = q.x; T.lt = now; T.x = q.x; T.y = q.y;
      var dy = q.y - T.y0;
      if (!T.drawing && dy > 12 && !b.p.draw.on) { if (b.startDraw()) { T.drawing = true; T.dy0 = 10; } }
      if (T.drawing && b.p.draw.on) b.setDraw((dy - T.dy0) / drawPx());
      else if (T.drawing && !b.p.draw.on) T.drawing = false;
      return;
    }
    // end or cancel
    if (n > 0) { if (T.mode === 'two' && n === 1 && T.ducked) { /* still one finger down: stay ducked */ } return; }
    clearTimeout(T.long); clearTimeout(T.hold);
    var dur = now - T.t0;
    if (T.mode === 'one' && T.max === 1) {
      if (T.drawing && b.p.draw.on) loose();
      else if (T.longDone) { /* done */ }
      else if (!T.moved && dur < 320) {
        G.taps = G.taps.filter(function (t) { return now - t < 400; }); G.taps.push(now);
        if (G.taps.length >= 2) { G.taps = []; statusSpeech(); if (G.tut >= 0) tutEvent({ type: 'status' }); }
      } else if (T.moved && dur < 380 && !T.drawing) {
        var fx = T.x - T.x0, fy = T.y - T.y0;
        if (Math.abs(fx) > 50 && Math.abs(fx) > Math.abs(fy) * 1.5) { b.setAim(T.aim0); selectBy(fx > 0 ? 1 : -1); }
        else if (fy < -50 && Math.abs(fy) > Math.abs(fx)) b.selectArrow('next');
      }
    } else if (T.mode === 'two') {
      if (T.ducked) b.duck(false);
      else if (T.y2 - T.y2last > 60) b.moveNext();
      else if (now - T.t2 < 400) b.raiseShield('tap');
    } else if (T.mode === 'three') { if (G.paused) resume(); else pause(); }
    G.T = null;
  }
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (t) { pad.addEventListener(t, onTouch, { passive: false }); });
  // mouse, for testing on a computer
  var mdown = false;
  function mouseAsTouch(type, ev) { var fake = { type: type, cancelable: false, touches: type === 'touchend' ? [] : [{ clientX: ev.clientX, clientY: ev.clientY }], preventDefault: function () {} }; onTouch(fake); }
  pad.addEventListener('mousedown', function (ev) { if ('ontouchstart' in window) return; mdown = true; mouseAsTouch('touchstart', ev); });
  window.addEventListener('mousemove', function (ev) { if (mdown) mouseAsTouch('touchmove', ev); });
  window.addEventListener('mouseup', function (ev) { if (mdown) { mdown = false; mouseAsTouch('touchend', ev); } });
  function afterTouch(e, n, now) {
    var T = G.T;
    if (e.type === 'touchstart') { if (!T) T = G.T = { max: 0, t0: now }; T.max = Math.max(T.max, n); return; }
    if (e.type !== 'touchend' && e.type !== 'touchcancel') return;
    if (n > 0 || !T) return;
    G.T = null;
    if (T.max >= 3) { if (G.after) G.after.back(); return; }
    if (T.max === 1 && now - T.t0 < 320) { G.taps = G.taps.filter(function (t) { return now - t < 400; }); G.taps.push(now); if (G.taps.length >= 2) { G.taps = []; if (G.after) G.after.again(); } }
  }
  // buttons
  $('pStatus').addEventListener('click', function () { prepare(); statusSpeech(); if (G.tut >= 0) tutEvent({ type: 'status' }); });
  $('pShield').addEventListener('click', function () { prepare(); if (G.b) G.b.raiseShield('button'); });
  $('pDuck').addEventListener('click', function () { prepare(); if (G.b) G.b.duck(!G.b.p.ducked); $('pDuck').textContent = G.b && G.b.p.ducked ? 'Stand' : 'Duck'; });
  $('pArrow').addEventListener('click', function () { prepare(); if (G.b) G.b.selectArrow('next'); });
  $('pMove').addEventListener('click', function () { prepare(); if (G.b && !G.b.moveNext()) say('Nowhere else to go here.', 1); });
  $('pCentre').addEventListener('click', function () { prepare(); centreAim(); });
  $('pPause').addEventListener('click', function () { prepare(); if (G.paused) resume(); else pause(); });
  function targetOrder() {
    var b = G.b; return b.alive().slice().sort(function (x, y) { return b.bearing(x) - b.bearing(y); });
  }
  function pickTarget(dir) {
    var b = G.b; if (!b) return; var list = targetOrder(); if (!list.length) { say('No targets.', 1); return; }
    var i = list.indexOf(G.btnTarget); i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length;
    var e = G.btnTarget = list[i], d = b.dist(e); b.select(e); G.lastTapAt = -1e9;
    var err = (Math.random() + Math.random() - 1) * { easy: 0.8, normal: 1.4, hard: 2 }[st.diff];
    b.setAim(b.bearing(e) - b.drift(d, d > 70) + err);
    snd.tone({ f: 900, dur: 0.05, gain: 0.15, pan: snd.panOf(b.bearing(e)) });
    say(W.roleName(e.role, e.kind) + ', ' + W.dir(b.bearing(e)) + ', ' + W.metres(d) + (e.st === 'reload' ? ', reloading' : e.st === 'aim' ? ', aiming' : ''), 2, { key: 'tgt' });
  }
  $('pNext').addEventListener('click', function () { prepare(); pickTarget(1); });
  $('pPrev').addEventListener('click', function () { prepare(); pickTarget(-1); });
  function startAuto(full) {
    var b = G.b; if (!b || G.auto || G.paused) return;
    if (G.btnTarget && (G.btnTarget.st === 'down' || G.btnTarget.st === 'fled')) { G.btnTarget = null; say('That one is gone. Pick another target.', 1); return; }
    if (b.startDraw()) { G.auto = { full: full, t: 0 }; }
  }
  function autoDraw(dt) {
    var a = G.auto, b = G.b; if (!a || !b) return;
    if (!b.p.draw.on) { G.auto = null; return; }
    a.t += dt; var dur = a.full ? 1.0 : 0.35;
    b.setDraw(a.full ? a.t / dur : Math.min(0.6, a.t / dur * 0.6));
    if (a.t >= dur + (a.full ? 0.3 : 0.05)) { G.auto = null; loose(); }
  }
  $('pSnap').addEventListener('click', function () { prepare(); startAuto(false); });
  $('pFull').addEventListener('click', function () { prepare(); startAuto(true); });

  // ---------- tutorial (on the practice range) ----------
  function tutSteps() {
    var btn = st.controls === 'buttons';
    var aim = btn ? 'Double-tap Next target to pick a straw target; the aim moves to it.' : st.aim === 'slide' ? 'While you draw, slide your finger left or right.' : st.aim === 'tilt' ? 'While you draw, tip the phone gently left or right.' : 'While you draw, swing your arm and the phone left or right.';
    return [
      { say: 'Tutorial. Step 1: shoot one arrow. ' + (btn ? 'Double-tap Snap shot.' : 'Touch the screen with one finger, pull it slowly down towards you and listen to the bow creak. Then lift your finger to shoot.'), ok: function (e) { return e.type === 'hit' || e.type === 'miss'; } },
      { say: 'Step 2: aim, the blind-sport way. The guide knocks on your target once a second, from the side it is on. ' + aim + ' While you draw, the buzz plays: low and rough far off, rising and cleaner as you line up, and in the ear you need to move towards. A steady pure whistle with a bell means on target: let go. Hit the target.', ok: function (e) { return e.type === 'hit'; } },
      { say: 'Step 3: full draw. ' + (btn ? 'Pick the target at 70 or 90 metres, then double-tap Full draw.' : 'Flick one finger to the right to pick the next target, until you hear 70 or 90 metres. Then pull all the way down until you hear the click: a full draw, slow but it flies far and hits hard. Hit it.'), ok: function (e) { return e.type === 'hit' && e.shot === 'full' && e.dist >= 60; } },
      { say: 'Step 4: snap shot. ' + (btn ? 'Pick the 18 metre target, far left, and double-tap Snap shot.' : 'Flick one finger to the left to pick the 18 or 30 metre target. Then a short, quick pull and release: a snap shot, fast, for close enemies. Hit it.'), ok: function (e) { return e.type === 'hit' && e.shot === 'snap' && e.dist <= 40; } },
      { say: 'Step 5: shield. In battle, when you hear Present!, the volley comes a moment later. ' + (btn ? 'Double-tap the Shield button.' : st.shield === 'flick' ? 'Flick your wrist quickly, or tap with two fingers.' : 'Tap the screen once with two fingers.'), ok: function (e) { return e.type === 'shieldUp'; } },
      { say: 'Step 6: duck behind cover. ' + (btn ? 'Double-tap Duck, and again to stand.' : 'Hold two fingers on the screen, then lift them to stand.'), ok: function (e) { return e.type === 'duck' && e.on; } },
      { say: 'Step 7: status. ' + (btn ? 'Double-tap Status.' : 'Double-tap with one finger.') + ' In battle it tells you your health, arrows, and where every enemy group is.', ok: function (e) { return e.type === 'status'; } }
    ];
  }
  function tutSay() { var s = tutSteps()[G.tut]; if (s) say(s.say, 2, { queue: true }); }
  function tutEvent(e) {
    if (G.tut < 0) return; var s = tutSteps()[G.tut]; if (!s || !s.ok(e)) return;
    G.tut++;
    later(function () {
      snd.ok();
      if (G.tut >= tutSteps().length) {
        st.tut = true; save(); G.tut = -1;
        say('Tutorial complete. Well shot! Remember: officers first, shield on Present, and listen for ramrods. Three-finger tap to leave, or stay and practise.', 2, { queue: true });
      } else { say('Good.', 2, { queue: true }); tutSay(); }
    }, 1.3);
  }

  // ---------- lining-up drill (practice range) ----------
  function howToMove() {
    if (st.controls === 'buttons') return 'press Next target, which aims at it for you, then Aim left or Aim right to fine-tune';
    return st.aim === 'slide' ? 'slide your finger left or right on the screen' : st.aim === 'tilt' ? 'tip the phone gently left or right' : 'swing your arm and the phone left or right';
  }
  function drillSteps() {
    var mv = howToMove(), btn = st.controls === 'buttons';
    var drawWord = btn ? 'Double-tap Full draw' : 'Pull one finger down to draw';
    return [
      { t: { bearing: -45, dist: 30 }, need: 'centre', say: 'Lining-up drill. In blind shooting, a sighted guide stands by the target and taps it, so you can hear where it is. Here the guide knocks once a second. The knock comes from the side the target is on, compared with where your bow points. Your first target is hard left, so the knock is in your left ear. To turn towards it, ' + mv + ' until the knock sounds in the middle of your head. Then hold still.' },
      { t: { bearing: 45, dist: 30 }, need: 'hit', say: 'Well done. Now the buzz: the sound blind air-rifle shooters use. ' + (btn ? 'Double-tap Snap shot or Full draw, and the buzz plays while you draw.' : 'Draw the bow and hold it: pull one finger down and keep it there.') + ' Far off, the buzz is low and rough. As you line up it rises in pitch and gets cleaner. It sits in the ear you need to move towards. When it turns into a steady pure whistle with a small bell, you are on target: let go. The target is now hard right.' },
      { t: { bearing: 0, dist: 50 }, need: 'hitfull', say: 'Good shot. Target straight ahead, 50 metres. ' + drawWord + ' all the way to the click for a full draw. Line up the buzz, and release on the whistle.' },
      { t: { bearing: -18, dist: 18 }, need: 'hit', say: 'Near target, 18 metres, a little left. A quick, short snap shot is enough this close. Follow the knock, then the buzz.' },
      { t: { bearing: 25, dist: 90 }, need: 'hit', say: 'Far target, 90 metres, a little right. Only a full draw reaches it. If you are not pulled back far enough, the buzz cannot reach the whistle and the guide says pull further.' }
    ];
  }
  function startDrill() {
    prepare();
    G.kind = 'range'; G.mission = { id: 'drill', name: 'Lining-up drill', amb: 'farm', wind: 0, waves: [], positions: [{ cover: 'hedge', x: 0, y: 0, label: 'shooting line' }] };
    var go = function () {
      G.drill = { step: 0, hold: 0 }; drillTarget(); openPlay('range'); centreAim(true); G.b.setAim(0);
      snd.loop('amb', 'forest', { layer: 'amb', gain: 0.6 }); G.rangeEnd = []; G.tut = -1;
      ann.clear(); say(drillSteps()[0].say, 2, { queue: true });
    };
    if (wantsMotion() && st.controls === 'touch') askMotion().then(go); else go();
  }
  function drillTarget() {
    var sp = drillSteps()[G.drill.step], aim = G.b ? G.b.p.aim : 0;
    G.b = new BT.Battle(G.mission, { mode: 'range', diff: st.diff, aimDiff: st.aimDiff, up: st.up, seed: 5, targets: [sp.t] });
    G.b.setAim(aim); G.b.select(G.b.enemies[0]); G.lastTapAt = -1e9; G.gc = null;
  }
  function drillEvent(e) {
    if (!G.drill) return; var sp = drillSteps()[G.drill.step]; if (!sp) return;
    var ok = (sp.need === 'hit' && e.type === 'hit') || (sp.need === 'hitfull' && e.type === 'hit' && e.shot === 'full');
    if (ok) drillNext();
  }
  function drillTick() {
    var d = G.drill, sp = drillSteps()[d.step]; if (!sp || sp.need !== 'centre' || d.wait) return;
    var f = G.b.focus(); if (!f) return;
    if (Math.abs(f.err) <= Math.max(4, f.win)) { if (!d.since) d.since = performance.now(); else if (performance.now() - d.since > 1000) drillNext(); }
    else d.since = 0;
  }
  function drillNext() {
    var d = G.drill; if (d.wait) return; d.wait = true;
    later(function () {
      d.wait = false; d.since = 0; d.step++;
      snd.ok();
      var steps = drillSteps();
      if (d.step >= steps.length) {
        G.drill = null; st.drill = true; save();
        say('Drill complete. You know the guide knock, the buzz and the whistle. In battle the guide taps whichever enemy is your target. Flick one finger left or right to change target. Guide calls like little left and hold can be switched off in Settings. Three-finger tap to leave, or stay and practise.', 2, { queue: true });
        G.b.select(G.b.enemies[0]);
        return;
      }
      drillTarget();
      say(steps[d.step].say, 2, { queue: true });
    }, 1.4);
  }

  // ---------- camp tasks ----------
  function campStart(kind) {
    prepare();
    if (kind === 'fletch' && Math.min(st.shafts, st.heads) < 1) { snd.bad(); var need = st.shafts < 1 ? 'shafts: chop wood first' : 'arrowheads: forge some first'; status('No ' + need + '.'); say('No ' + need + '.', 2); return; }
    openPlay('camp-' + kind); $('bar1').hidden = true; $('bar2').hidden = true;
    snd.loop('amb', 'fire', { layer: 'camp', gain: 0.6 });
    ann.clear();
    var now = performance.now() / 1000, btn = st.controls === 'buttons';
    if (kind === 'fletch') {
      G.task = { kind: 'fletch', made: 0, torn: 0 };
      say('Fletching. ' + (btn ? 'Double-tap Start pull, wait one or two seconds, then double-tap Finish pull.' : 'Pull one finger slowly and steadily down the screen, taking one to three seconds, all the way to the click.') + ' Each one makes an arrow. You have materials for ' + Math.min(st.shafts, st.heads) + '.', 2);
      if (btn) setBar3([['Start pull', function () { fletchStart(performance.now()); }, true], ['Finish pull', function () { fletchFinish(performance.now(), 1); }], ['Stop', campFinish]]);
      else setBar3([['Stop', campFinish]]);
      return;
    }
    var intro = kind === 'chop' ? 'Chop wood. Listen to four counting knocks, then tap the screen on every beat. Sixteen strokes.' : 'The forge. Four counting knocks, then tap on every hammer beat. Half way, the iron goes back in the fire for a moment, then carry on. Fourteen strikes.';
    say(intro + (btn ? ' Double-tap the Strike button on the beat.' : ''), 2);
    G.pendingTask = { kind: kind };
    var wait = Math.max(2.5, ann.secs(intro) + 0.6);
    setBar3(btn ? [['Strike', function () { campHit(performance.now()); }, true], ['Stop', campFinish]] : [['Stop', campFinish]]);
    setTimeout(function () { if (G.mode !== 'camp-' + kind) return; beginRhythm(kind); }, wait * 1000);
  }
  function beginRhythm(kind) {
    var now = performance.now() / 1000;
    var r = new C.Rhythm(kind, now + 0.5, { loose: st.controls === 'buttons', bonus: kind === 'chop' ? !!st.up.axe : !!st.up.tongs });
    G.task = r; r.lat = snd.ctx ? (snd.ctx.outputLatency || snd.ctx.baseLatency || 0) : 0;
    for (var i = 0; i < r.countIn; i++) snd.knock(i === 0, r.start - (r.countIn - i) * r.beat - now);
    r.times.forEach(function (t, j) { snd.tone({ f: kind === 'chop' ? 520 : 1400, dur: 0.04, gain: 0.07, layer: 'camp', at: t - now }); if (kind === 'chop') snd.noiseHit({ f: 500, f2: 1400, dur: 0.22, gain: 0.08, layer: 'camp', at: t - now - 0.24 }); });
    if (kind === 'smith') { var h = r.times[6] + 0.5 - now; snd.noiseHit({ f: 250, f2: 900, dur: 1.2, gain: 0.25, ftype: 'lowpass', layer: 'camp', at: h }); snd.tone({ f: 660, dur: 0.08, gain: 0.15, layer: 'camp', at: h + 1.1 }); }
  }
  function campHit(nowMs) {
    var r = G.task; if (!r || !r.tap) return;
    var res = r.tap(nowMs / 1000 - (r.lat || 0));
    var chop = r.kind === 'chop';
    if (res.q === 'perfect' || res.q === 'good') snd.play(chop ? 'chop' : 'anvil', { gain: res.q === 'perfect' ? 1 : 0.8, layer: 'camp', rate: 0.95 + Math.random() * 0.1 });
    else if (res.q === 'ok') snd.play(chop ? 'chop2' : 'anvil2', { gain: 0.6, layer: 'camp', rate: 0.85 });
    else if (res.q === 'off') snd.play('thudwood', { gain: 0.4, layer: 'camp', rate: 0.7 });
    if (!chop && res.q !== 'off' && res.q !== 'done') snd.noiseHit({ f: 5000, dur: 0.15, gain: 0.08, layer: 'camp', at: 0.02 });
  }
  function campTick(t) {
    var r = G.task; if (!r) return;
    if (r.update) { r.update(t - (r.lat || 0)); if (r.done && !r.told) { r.told = true; campFinish(); } }
  }
  function fletchStart(nowMs) { var f = G.task; if (!f || f.kind !== 'fletch') return; f.t0 = nowMs; f.on = true; f.d = 0; snd.drawStart(); }
  function fletchMove(nowMs, d) { var f = G.task; if (!f || !f.on) return; var sp = (d - f.d) / 0.03; f.d = d; snd.drawSet(d * 0.7, sp, 0); if (d >= 0.96) fletchFinish(nowMs, d); }
  function fletchFinish(nowMs, d) {
    var f = G.task; if (!f || !f.on) return; f.on = false; snd.drawEnd();
    if (d < 0.96) { say('Pull all the way down.', 1); return; }
    var res = C.fletchResult((nowMs - f.t0) / 1000, st.controls === 'buttons');
    if (res === 'ok') {
      st.arrows++; st.shafts--; st.heads--; f.made++; save();
      snd.noiseHit({ f: 3000, f2: 6000, dur: 0.2, gain: 0.12, layer: 'camp' }); snd.ok();
      var left = Math.min(st.shafts, st.heads);
      say('Arrow made. ' + (left ? left + ' more possible.' : 'Out of materials.'), 2, { key: 'fl' });
      if (!left) setTimeout(campFinish, 1500);
    } else if (res === 'fast') { f.torn++; snd.bad(); say('Too quick, the feather tore. Slower.', 2, { key: 'fl' }); }
    else { snd.bad(); say('Too slow, the glue set. A little quicker.', 2, { key: 'fl' }); }
  }
  function campTouch(e, n, now) {
    if (G.mode === 'camp-fletch') {
      if (e.type === 'touchstart' && n === 1) { var p = pt(e); G.fl = { y0: p.y }; fletchStart(now); }
      else if (e.type === 'touchmove' && G.fl && n === 1) { var q = pt(e); fletchMove(now, Math.max(0, (q.y - G.fl.y0) / drawPx())); }
      else if ((e.type === 'touchend' || e.type === 'touchcancel') && n === 0) { if (G.task && G.task.on) fletchFinish(now, G.task.d || 0); G.fl = null; }
      if (e.type === 'touchstart' && n >= 3) campFinish();
      return;
    }
    if (e.type === 'touchstart') { if (n >= 3) { campFinish(); return; } campHit(now); }
  }
  function campFinish() {
    var r = G.task, kind = G.mode.replace('camp-', ''), msg;
    if (!r) { if (G.pendingTask) { closePlay(); show('vCamp'); } return; }
    if (r.kind === 'fletch') { msg = 'Fletching done. ' + plural(r.made, 'arrow') + ' made.'; if (r.made >= 3) comment('campGood', 0.6, true); }
    else {
      var n = r.yield(); r.done = true; r.told = true;
      if (r.kind === 'chop') st.shafts += n; else st.heads += n; save();
      var good = r.res.perfect + r.res.good;
      msg = (r.kind === 'chop' ? 'Wood chopped: ' + plural(n, 'shaft') : 'Forging done: ' + plural(n, 'arrowhead')) + '. ' + good + ' clean ' + (r.kind === 'chop' ? 'chops' : 'strikes') + ' out of ' + r.n + '.';
      later2(function () { comment(good >= r.n * 0.6 ? 'campGood' : 'campBad', 0.8, true); }, 0.1);
    }
    G.task = null; G.mode = 'after';
    msg += ' You have ' + st.shafts + ' shafts, ' + st.heads + ' heads, ' + st.arrows + ' arrows.';
    G.after = { again: function () { closePlay(); campStart(kind); }, back: function () { closePlay(); show('vCamp'); } };
    setBar3([['Do it again', G.after.again, true], ['Back to camp', G.after.back]]);
    ann.clear(); say(msg + ' Double-tap to do it again, three-finger tap to go back to camp.', 2, { queue: true });
    status(msg);
  }
  function later2(fn, s) { setTimeout(fn, s * 1000); }

  // ---------- wiring ----------
  $('bContinue').addEventListener('click', function () { prepare(); brief(nextMission()); });
  $('bQuick').addEventListener('click', function () { startBattle('quick'); });
  $('bRange').addEventListener('click', function () { startRange(false); });
  $('bTutorial').addEventListener('click', function () { startRange(true); });
  $('bDrill').addEventListener('click', function () { startDrill(); });
  $('pLeft').addEventListener('click', function () { prepare(); if (G.b) G.b.nudgeAim(-3); });
  $('pRight').addEventListener('click', function () { prepare(); if (G.b) G.b.nudgeAim(3); });
  $('bCamp').addEventListener('click', function () { prepare(); show('vCamp'); setTimeout(function () { comment('camp', 0.8); }, 600); });
  $('bFight').addEventListener('click', function () { startBattle('campaign', G.mi); });
  $('bBriefHear').addEventListener('click', function () { prepare(); ann.clear(); var m = D.MISSIONS[G.mi]; say(m.name + '. ' + m.brief + ' Enemies: ' + enemyList(m).join('; then ') + '.', 2); });
  $('bBriefCamp').addEventListener('click', function () { prepare(); show('vCamp'); });
  $('bCampHear').addEventListener('click', function () { prepare(); ann.clear(); say('Stores: ' + stores() + '. ' + st.shafts + ' shafts and ' + st.heads + ' arrowheads.', 2); });
  $('bChop').addEventListener('click', function () { campStart('chop'); });
  $('bSmith').addEventListener('click', function () { campStart('smith'); });
  $('bFletch').addEventListener('click', function () { campStart('fletch'); });
  $('resNext').addEventListener('click', function () { resultNext(); });
  $('resAgain').addEventListener('click', function () { if (G.kind === 'campaign') startBattle('campaign', G.mi); else startBattle('quick'); });
  $('resCamp').addEventListener('click', function () { show('vCamp'); });
  window.__lb.api = { startDrill: startDrill, selectBy: selectBy, startBattle: startBattle, startRange: startRange, campStart: campStart, campFinish: campFinish, statusSpeech: statusSpeech, pause: pause, resume: resume, loose: loose, endBattle: endBattle, centreAim: centreAim, brief: brief, show: show, makeQuick: makeQuick };
  show('vHome');
})();
