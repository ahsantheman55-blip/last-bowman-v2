/* The Last Bowman - phrasing: directions, distances, and the cheeky narrator (Humorous commentary). */
(function (root) {
  'use strict';
  function dir(b) {
    var a = Math.abs(b), s = b < 0 ? 'left' : 'right';
    if (a < 6) return 'dead ahead'; if (a < 20) return 'slightly ' + s; if (a < 45) return s; return 'far ' + s;
  }
  function metres(d) { d = Math.round(d / 5) * 5; return d + ' metres'; }
  function kindName(k, n) {
    var one = { line: 'line infantry', grenadier: 'grenadiers', jager: 'jäger', guerrilla: 'guerrillas', rifleman: n === 1 ? 'rifleman' : 'riflemen' }[k];
    return one || k;
  }
  function roleName(r, k) { return { officer: 'Officer', leader: 'Guerrilla leader', drummer: 'Drummer', rifleman: 'Rifleman', butt: 'Target' }[r] || (k === 'jager' ? 'Jäger' : k === 'guerrilla' ? 'Guerrilla' : k === 'grenadier' ? 'Grenadier' : 'Soldier'); }
  var LINES = {
    start: ['Right then. Quiver full, nerves less so.', 'Lovely day for it. Shame about the muskets.', 'They have gunpowder. You have a stick and a string. Fair fight.', 'Deep breath. Fletchings straight. Off we go.', 'Another day, another army that thinks bows are old-fashioned.'],
    full: ['Thwack. Proper longbow work.', 'Full draw, full marks.', 'That one had your name on it. Well, theirs.', 'Textbook. Somebody write that down.', 'The old ways, delivered at speed.'],
    snap: ['Quick as a sparrow.', 'Snap shot! Did not even see you draw.', 'Fast hands, fair play.', 'Shoot first, think later. It worked.'],
    long: ['From that range? Show-off.', 'That arrow needed a packed lunch.', 'Long shot! The riflemen will be furious.', 'Somewhere a Baker rifle is feeling inadequate.'],
    officer: ['Officer down. His men are suddenly very interested in going home.', 'No officer, no orders. Chaos, beautifully.', 'There goes the fancy hat. Morale is wobbling.', 'Officer removed from the conversation.'],
    drummer: ['Drummer silenced. The rhythm section has left the building.', 'No more drum. Their volleys will be all over the place.', 'Drummer down. Finally, some peace and quiet.'],
    rifleman: ['Rifleman down. That is the most dangerous man on the field, dealt with.', 'One less Baker rifle. Your hat thanks you.'],
    streak3: ['Three in a row. Getting the hang of this.', 'Hat-trick! Robin Hood would be nodding politely.'],
    streak5: ['Five straight! Are you even human?', 'Five in a row. They will write ballads. Bad ones, but ballads.'],
    miss: ['That arrow is now a lovely gift for a farmer.', 'Missed. The hedge is very frightened, though.', 'Close enough to worry him, not to stop him.', 'An arrow wasted is an arrow some squirrel enjoys.', 'Wind, probably. Definitely the wind.'],
    close: ['Ooh, close. He felt the breeze from that one.', 'A whisker wide. Nudge it over.'],
    short: ['Fell short. Pull all the way back for the long ones.', 'Not enough draw for that distance. Full pull next time.'],
    perfect: ['Perfect block! Shield up right on the word.', 'Clang, clang, clang. Not today, gentlemen.', 'Beautiful timing. The shield earns its supper.'],
    blocked: ['Shield took it. Good oak, that.', 'Blocked. Splinters, but no holes in you.'],
    hurt: ['Ouch. Keep your head down when they say Present.', 'That stung. Shield up on Present, remember.', 'Grazed. Annoying, not fatal.'],
    low: ['You are badly hurt. Duck, shield, and pick your shots.', 'Health low. Perhaps fewer heroics.'],
    rout: ['They are running! Off home for tea and excuses.', 'Routed! Their nerve broke before your quiver did.', 'And off they go. Very fast, for people with heavy muskets.'],
    fire: ['Fire arrow! That got everyone dancing.', 'Whoosh. The whole group just had a very bad day.'],
    tired: ['Your arm is shaking. Loose it or let it down.'],
    win: ['Victory! The valley is safe, and you are insufferable.', 'Battle won. Somebody fetch the bowman a pie.', 'They came with muskets. They left with regrets.'],
    lose: ['Not this time. Patch yourself up, make more arrows, try again.', 'A setback. Even legends visit the camp surgeon.'],
    camp: ['Back at camp. Arrows do not make themselves. Well, they do, but only with you.', 'Camp. The fire is warm and the work is waiting.'],
    campGood: ['Lovely rhythm. Very satisfying.', 'Craftsman quality, that.'],
    campBad: ['Bit wonky. They will still fly. Mostly.', 'Rough work. Practice makes arrows.']
  };
  function Narrator() { this.last = {}; this.lastAny = -99; this.on = true; this.rnd = Math.random; }
  // returns a line or '' if it is too soon or the narrator is off
  Narrator.prototype.pick = function (cat, now, o) {
    o = o || {};
    if (!this.on || !LINES[cat]) return '';
    var gap = o.force ? 0 : 9;
    if (now - this.lastAny < gap) return '';
    if (!o.force && o.chance != null && this.rnd() > o.chance) return '';
    var arr = LINES[cat], used = this.last[cat] || [];
    var pool = arr.filter(function (x) { return used.indexOf(x) < 0; });
    if (!pool.length) { used = []; pool = arr; }
    var s = pool[Math.floor(this.rnd() * pool.length)];
    used.push(s); if (used.length > Math.max(1, arr.length - 2)) used.shift(); this.last[cat] = used; this.lastAny = now;
    return s;
  };
  var api = { dir: dir, metres: metres, kindName: kindName, roleName: roleName, LINES: LINES, Narrator: Narrator };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LBWords = api;
})(this);
