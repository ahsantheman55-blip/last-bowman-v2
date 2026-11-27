/* The Last Bowman - game data: enemy kinds, cover, missions, shop. Pure data, no DOM. */
(function (root) {
  'use strict';
  // acc: chance to hit an exposed archer at short range; fall: range (m) where accuracy halves.
  var KINDS = {
    line:     { name: 'French line infantry', short: 'line infantry', gun: 'musket', acc: 0.3, fall: 110, dmg: 16, reload: [15, 19], speed: 0.9, minDist: 55, hp: 1, volley: true, morale: 100 },
    grenadier:{ name: 'French grenadiers', short: 'grenadiers', gun: 'musket', acc: 0.32, fall: 110, dmg: 18, reload: [15, 18], speed: 0.9, minDist: 50, hp: 2, volley: true, morale: 130 },
    jager:    { name: 'Prussian jäger', short: 'jäger', gun: 'rifle', acc: 0.45, fall: 160, dmg: 20, reload: [20, 25], speed: 0.7, minDist: 80, hp: 1, cover: true, morale: 90 },
    guerrilla:{ name: 'Spanish guerrillas', short: 'guerrillas', gun: 'blunderbuss', acc: 0.45, fall: 40, dmg: 18, reload: [14, 17], speed: 2.4, minDist: 22, hp: 1, ambush: true, morale: 70 },
    rifleman: { name: 'British riflemen', short: 'riflemen', gun: 'baker', acc: 0.55, fall: 260, dmg: 34, reload: [26, 30], speed: 0.6, minDist: 170, hp: 1, cover: true, morale: 120 }
  };
  // Cover spots. x: metres left (-) or right (+) of the start, y: metres forward (+) or back (-). q: protection when ducked.
  var COVER = {
    wall:   { name: 'stone wall', q: 0.9 },
    window: { name: 'cottage window', q: 0.85 },
    tree:   { name: 'old oak', q: 0.65 },
    hedge:  { name: 'hedge', q: 0.4 },
    rampart:{ name: 'castle rampart', q: 0.95 },
    rock:   { name: 'boulder', q: 0.75 },
    tower:  { name: 'tower arrow slit', q: 0.95 }
  };
  function P(c, x, y, label) { return { cover: c, x: x, y: y, label: label }; }
  // Waves: { kind, n, officer, drummer, x (centre, m), y (distance, m), at (seconds) or after:'clear' }
  var MISSIONS = [
    { id: 'm1', name: 'Millbrook Farm', region: 'The Valley', amb: 'farm', wind: 0, reward: 60,
      brief: 'A small French foraging party is coming for the harvest. Five soldiers and an officer. Shoot the officer and the rest may lose heart.',
      positions: [P('wall', 0, 0, 'farmyard wall'), P('hedge', -20, 8, 'hedge by the orchard')],
      waves: [{ kind: 'line', n: 5, officer: true, x: 0, y: 140, at: 4 }] },
    { id: 'm2', name: 'The Old Mill Bridge', region: 'The Valley', amb: 'river', wind: 1, reward: 80,
      brief: 'A French company with a drummer is crossing the river. Hold the bridge. The drum beats before each volley: when you hear "Present!", raise your shield or duck.',
      positions: [P('wall', 0, 0, 'mill wall'), P('window', 18, -6, 'mill window')],
      waves: [{ kind: 'line', n: 7, officer: true, drummer: true, x: 5, y: 150, at: 4 }] },
    { id: 'm3', name: 'Ashwood Forest', region: 'The Valley', amb: 'forest', wind: 0, reward: 90,
      brief: 'Guerrillas lie in ambush among the trees. They strike from the sides and close fast. Snap shots are your friend here.',
      positions: [P('tree', 0, 0, 'great oak'), P('rock', 15, -10, 'mossy boulder')],
      waves: [{ kind: 'guerrilla', n: 3, leader: true, x: -45, y: 60, at: 5 }, { kind: 'guerrilla', n: 3, x: 50, y: 55, at: 22 }] },
    { id: 'm4', name: 'Hollow Lane', region: 'The Borderlands', amb: 'forest', wind: 2, reward: 100,
      brief: 'Prussian jäger skirmish from cover. They hide, rise to aim, and fire well. Listen for the click of a lock and shield up. Heavy bodkin arrows punch through their cover.',
      positions: [P('hedge', 0, 0, 'sunken lane hedge'), P('tree', -15, -8, 'ash tree'), P('wall', 12, -15, 'field wall')],
      waves: [{ kind: 'jager', n: 4, officer: true, x: 0, y: 130, at: 4 }] },
    { id: 'm5', name: "St Aldric's Church", region: 'The Borderlands', amb: 'village', wind: 1, reward: 120,
      brief: 'French infantry with jäger in support, coming for the churchyard. Pick your targets: officers first.',
      positions: [P('wall', 0, 0, 'churchyard wall'), P('window', -10, -12, 'bell-tower window')],
      waves: [{ kind: 'line', n: 8, officer: true, drummer: true, x: 0, y: 160, at: 4 }, { kind: 'jager', n: 2, x: 40, y: 120, at: 25 }] },
    { id: 'm6', name: 'Ravenscar Castle', region: 'The Borderlands', amb: 'castle', wind: 3, reward: 150,
      brief: 'Two French companies storm the castle one after the other. The ramparts are strong cover. Grenadiers need two plain arrows, or one full-draw shot.',
      positions: [P('rampart', 0, 0, 'east rampart'), P('tower', 20, -5, 'gate tower')],
      waves: [{ kind: 'line', n: 8, officer: true, drummer: true, x: -10, y: 170, at: 4 }, { kind: 'grenadier', n: 5, officer: true, x: 15, y: 170, after: 'clear' }] },
    { id: 'm7', name: 'Thornfield at Dusk', region: 'The Highlands', amb: 'village', wind: 1, reward: 160,
      brief: 'Guerrillas raid the village while a French company marches in. Fire arrows break up tight groups.',
      positions: [P('window', 0, 0, 'inn window'), P('wall', -18, 5, 'pound wall'), P('hedge', 20, 10, 'garden hedge')],
      waves: [{ kind: 'line', n: 6, officer: true, drummer: true, x: 0, y: 150, at: 4 }, { kind: 'guerrilla', n: 4, leader: true, x: 60, y: 50, at: 20 }] },
    { id: 'm8', name: 'The Watchtower', region: 'The Highlands', amb: 'wind', wind: 2, reward: 190,
      brief: 'British riflemen with Baker rifles have the range of you. When you hear "Rifleman taking aim", shield up at once. Full draws reach them.',
      positions: [P('tower', 0, 0, 'watchtower slit'), P('rock', -14, -6, 'crag')],
      waves: [{ kind: 'rifleman', n: 2, x: 0, y: 210, at: 4 }, { kind: 'line', n: 6, officer: true, drummer: true, x: -20, y: 160, at: 18 }] },
    { id: 'm9', name: 'Greywater Ford', region: 'The Highlands', amb: 'river', wind: 4, reward: 210,
      brief: 'A strong crosswind over the ford. Aim a touch into the wind. Line infantry and jäger together.',
      positions: [P('rock', 0, 0, 'river boulder'), P('tree', 16, -10, 'willow'), P('wall', -16, -12, 'ford wall')],
      waves: [{ kind: 'line', n: 8, officer: true, drummer: true, x: 0, y: 160, at: 4 }, { kind: 'jager', n: 3, officer: true, x: -35, y: 130, at: 30 }] },
    { id: 'm10', name: 'Black Pine Pass', region: 'The Mountains', amb: 'forest', wind: 2, reward: 240,
      brief: 'Jäger in the pines and a rifleman on the heights, then guerrillas from the flank.',
      positions: [P('rock', 0, 0, 'pass boulder'), P('tree', -12, -8, 'black pine')],
      waves: [{ kind: 'jager', n: 5, officer: true, x: 0, y: 140, at: 4 }, { kind: 'rifleman', n: 1, x: 30, y: 215, at: 12 }, { kind: 'guerrilla', n: 4, leader: true, x: -60, y: 50, after: 'clear' }] },
    { id: 'm11', name: 'Kingsmere Gate', region: 'The Mountains', amb: 'castle', wind: 2, reward: 280,
      brief: 'Three waves against the great gate: line infantry, grenadiers, then riflemen covering a final push.',
      positions: [P('rampart', 0, 0, 'gatehouse rampart'), P('tower', -20, -4, 'west tower')],
      waves: [{ kind: 'line', n: 9, officer: true, drummer: true, x: 0, y: 170, at: 4 }, { kind: 'grenadier', n: 6, officer: true, drummer: true, x: 10, y: 170, after: 'clear' }, { kind: 'rifleman', n: 2, x: -25, y: 215, after: 'clear' }, { kind: 'line', n: 6, officer: true, x: 25, y: 150, at: 'with' }] },
    { id: 'm12', name: "The Last Stand at Bowman's Keep", region: 'Home', amb: 'castle', wind: 3, reward: 400,
      brief: 'Everyone comes for your home at once. Every company, every trick. Make every arrow count.',
      positions: [P('rampart', 0, 0, 'keep wall'), P('tower', 18, -6, 'keep tower'), P('window', -15, -8, 'hall window')],
      waves: [{ kind: 'line', n: 8, officer: true, drummer: true, x: 0, y: 170, at: 4 }, { kind: 'jager', n: 3, officer: true, x: 40, y: 130, at: 20 },
        { kind: 'guerrilla', n: 4, leader: true, x: -60, y: 50, after: 'clear' }, { kind: 'grenadier', n: 5, officer: true, drummer: true, x: -10, y: 170, at: 'with' }, { kind: 'rifleman', n: 2, x: 20, y: 215, after: 'clear' }] }
  ];
  var SHOP = [
    { id: 'arrows10', name: 'Bundle of 10 arrows', cost: 45, give: { arrows: 10 } },
    { id: 'bodkin3', name: '3 heavy bodkin arrows. Double damage, punch through cover', cost: 36, give: { bodkin: 3 } },
    { id: 'fire3', name: '3 fire arrows. Burst into flame and hit a whole group', cost: 48, give: { fire: 3 } },
    { id: 'bow2', name: 'Yew longbow. More range and power, steadier at full draw', cost: 180, up: 'bow', lvl: 1 },
    { id: 'bow3', name: "Master's war bow. Full draws reach anything, snap shots hit harder", cost: 420, up: 'bow', lvl: 2, needs: 1 },
    { id: 'quiver2', name: 'Bigger quiver, 40 arrows', cost: 90, up: 'quiver', lvl: 1 },
    { id: 'quiver3', name: 'Great quiver, 50 arrows', cost: 180, up: 'quiver', lvl: 2, needs: 1 },
    { id: 'bracer', name: 'Leather bracer. Hold full draw longer before your arm tires', cost: 110, up: 'bracer', lvl: 1 },
    { id: 'shield2', name: 'Iron-rimmed oak shield. Recovers faster', cost: 140, up: 'shield', lvl: 1 },
    { id: 'coat', name: 'Padded buff coat. More health', cost: 130, up: 'coat', lvl: 1 },
    { id: 'axe', name: 'Steel axe. More shafts from chopping', cost: 70, up: 'axe', lvl: 1 },
    { id: 'tongs', name: "Smith's tongs. More arrowheads from the forge", cost: 70, up: 'tongs', lvl: 1 }
  ];
  var QUIVER = [30, 40, 50];
  var api = { KINDS: KINDS, COVER: COVER, MISSIONS: MISSIONS, SHOP: SHOP, QUIVER: QUIVER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LBData = api;
})(this);
