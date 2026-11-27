/* The Last Bowman - phone motion: gentle tilt aim (gravity roll, either orientation), arm-swing aim
   (yaw from integrated rotation rate about the vertical), and a wrist-flick detector for the shield. */
(function (root) {
  'use strict';
  var D2R = Math.PI / 180;
  function wrap(d) { d = (d + 540) % 360; if (d < 0) d += 360; return d - 180; }
  function angleFromGravity(gx, gy) { return Math.atan2(gx, gy) / D2R; }
  function gravityFromEuler(beta, gamma) { var b = beta * D2R, g = gamma * D2R; return { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) }; }
  function Motion() {
    this.theta = null; this.g = null; this.yaw = 0; this.yawOK = false; this.lastT = null; this.count = 0; this.motionSeen = 0; this.orientSeen = 0;
    this.flickThr = 200; this.flickGap = 0.7; this.lastFlick = -9; this.onFlick = null; this.peak = 0; this.alpha = null; this.smooth = null;
    // iOS reports gravity with the opposite sign on every axis (force, not acceleration). Normalise to the W3C convention.
    this.gsign = 1;
  }
  Motion.prototype.now = function (tms) { return (tms == null ? (typeof performance !== 'undefined' ? performance.now() : Date.now()) : tms) / 1000; };
  Motion.prototype.onMotion = function (e, tms) {
    var t = this.now(tms), a = e && e.accelerationIncludingGravity, r = e && e.rotationRate;
    this.motionSeen++; this.count++;
    var dt = this.lastT == null ? 0 : Math.max(0, Math.min(0.1, t - this.lastT)); this.lastT = t;
    if (a && a.x != null && a.y != null) {
      var gs = this.gsign, ax = a.x * gs, ay = a.y * gs, gz = (a.z || 0) * gs, m = Math.sqrt(ax * ax + ay * ay + gz * gz) || 1;
      var g = { x: ax / m, y: ay / m, z: gz / m };
      // light smoothing of the gravity direction so hand shake does not move the aim
      if (this.g) { var k = 0.35; g = { x: this.g.x + (g.x - this.g.x) * k, y: this.g.y + (g.y - this.g.y) * k, z: this.g.z + (g.z - this.g.z) * k }; }
      this.g = g;
      var th = angleFromGravity(g.x, g.y);
      this.theta = this.theta == null ? th : wrap(this.theta + wrap(th - this.theta) * 0.5);
    }
    if (r && r.alpha != null && this.g) {
      // device frame: beta about x, gamma about y, alpha about z (degrees per second)
      var wx = r.beta || 0, wy = r.gamma || 0, wz = r.alpha || 0, G = this.g;
      var vert = wx * G.x + wy * G.y + wz * G.z; // positive = turning left (anticlockwise seen from above)
      var hx = wx - vert * G.x, hy = wy - vert * G.y, hz = wz - vert * G.z, hor = Math.sqrt(hx * hx + hy * hy + hz * hz);
      this.yaw += vert * dt; this.yawOK = true; this.vert = vert; this.hor = hor;
      if (hor > this.flickThr && hor > Math.abs(vert) * 1.3 && t - this.lastFlick > this.flickGap) {
        this.lastFlick = t; if (this.onFlick) this.onFlick(hor);
      }
    }
  };
  Motion.prototype.onOrientation = function (e, tms) {
    if (!e || e.beta == null || e.gamma == null) return;
    this.orientSeen++;
    if (e.alpha != null) { if (this.alpha != null && !(this.motionSeen > 3 && this.yawOK)) this.yaw += wrap(e.alpha - this.alpha); this.alpha = e.alpha; }
    if (this.motionSeen > 3) return;
    var g = gravityFromEuler(e.beta, e.gamma); this.g = g;
    this.theta = angleFromGravity(g.x, g.y);
  };
  // Aim helpers. cal = { tilt0, yaw0 }. gain: degrees of aim per degree of phone movement.
  Motion.prototype.tiltAim = function (cal, gain, swap) { if (this.theta == null || cal.tilt0 == null) return null; return -wrap(this.theta - cal.tilt0) * gain * (swap ? -1 : 1); };
  Motion.prototype.swingAim = function (cal, gain, swap) { if (cal.yaw0 == null) return null; return -(this.yaw - cal.yaw0) * gain * (swap ? -1 : 1); };
  var api = { Motion: Motion, wrap: wrap, angleFromGravity: angleFromGravity, gravityFromEuler: gravityFromEuler };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LBMotion = api;
})(this);
