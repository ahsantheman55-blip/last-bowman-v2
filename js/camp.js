/* The Last Bowman - camp crafting logic (pure). Rhythm tasks for chopping and smithing, a careful slow pull for fletching. */
(function (root) {
  'use strict';
  // kind: 'chop' or 'smith'. t0: time (s) when the count-in starts. loose: wider timing windows (button mode).
  function Rhythm(kind, t0, o) {
    o = o || {};
    this.kind = kind; this.beat = kind === 'chop' ? 0.85 : 0.62; this.n = kind === 'chop' ? 16 : 14;
    this.loose = o.loose ? 1.6 : 1; this.bonus = o.bonus ? 1.3 : 1;
    this.countIn = 4; this.start = t0 + this.countIn * this.beat;
    this.times = [];
    for (var i = 0; i < this.n; i++) {
      var extra = kind === 'smith' && i >= 7 ? 2.0 : 0; // reheat in the forge half way
      this.times.push(this.start + i * this.beat + extra);
    }
    this.used = []; this.points = 0; this.res = { perfect: 0, good: 0, ok: 0, off: 0, missed: 0 }; this.done = false; this.end = this.times[this.n - 1] + 0.6;
  }
  Rhythm.prototype.tap = function (t) {
    if (this.done) return { q: 'done' };
    var bi = -1, bd = 1e9;
    for (var i = 0; i < this.n; i++) { if (this.used[i]) continue; var d = Math.abs(t - this.times[i]); if (d < bd) { bd = d; bi = i; } }
    if (bi < 0 || bd > 0.42 * this.loose || t < this.start - 0.4) { this.res.off++; return { q: 'off' }; }
    this.used[bi] = true;
    var q = bd < 0.08 * this.loose ? 'perfect' : bd < 0.16 * this.loose ? 'good' : bd < 0.28 * this.loose ? 'ok' : 'off';
    this.res[q]++; this.points += { perfect: 1, good: 0.75, ok: 0.4, off: 0 }[q];
    return { q: q, i: bi, early: t < this.times[bi] };
  };
  // call every frame; returns beats that passed unhit since last call
  Rhythm.prototype.update = function (t) {
    var missed = [];
    for (var i = 0; i < this.n; i++) if (!this.used[i] && t > this.times[i] + 0.42 * this.loose) { this.used[i] = true; this.res.missed++; missed.push(i); }
    if (!this.done && t >= this.end) this.done = true;
    return missed;
  };
  Rhythm.prototype.yield = function () {
    var f = this.kind === 'chop' ? 0.62 : 0.52;
    return Math.round(this.points * f * this.bonus);
  };
  // Fletching: pull slowly to full in 1.0 to 3.5 seconds.
  function fletchResult(secs, loose) {
    var lo = loose ? 0.6 : 1.0, hi = loose ? 5 : 3.5;
    if (secs < lo) return 'fast';
    if (secs > hi) return 'slow';
    return 'ok';
  }
  var api = { Rhythm: Rhythm, fletchResult: fletchResult };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LBCamp = api;
})(this);
