// The game's rules and state, with no drawing and no browser in it: the seeded mountain
// pass of nine connected regions, the quest, the gear, the enemies and their behaviours,
// combat, the changing pass on the way back, and the run's outcome. One player action is
// one turn; the enemies act after it. Everything random comes from the seeded generator,
// so the same seed always plays the same way.
import { createRandom } from './random.js';
import { ENEMY, GEAR, MAP, PLAYER, QUESTS, REGIONS, T } from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_KILL = 4;
export const EVENT_CLUE = 8;
export const EVENT_CHANGED = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_SHOT = 128;

const COLS = MAP.cols;
const ROWS = MAP.rows;
/** Sector size: the map is a 3x3 grid of region sectors. */
const SECTOR_W = 21;
const SECTOR_H = 11;

const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function idx(x, y) { return y * COLS + x; }
function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
/** The region a cell belongs to, by its sector. */
export function regionOf(x, y) {
  const c = Math.min(2, Math.floor(x / SECTOR_W));
  const r = Math.min(2, Math.floor(y / SECTOR_H));
  return r * 3 + c;
}
function sectorOrigin(region) {
  return { x: (region % 3) * SECTOR_W, y: Math.floor(region / 3) * SECTOR_H };
}
/** Chebyshev distance, the roguelike's ruler. */
function dist(ax, ay, bx, by) { return Math.max(Math.abs(ax - bx), Math.abs(ay - by)); }

/** Bresenham line of sight: true when no sight-blocking tile lies between the two cells. */
function los(tiles, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    if (!(x === x0 && y === y0) && !(x === x1 && y === y1)) {
      const t = tiles[idx(x, y)];
      if (t === T.WALL || t === T.ROCK || t === T.PINE || t === 'C') return false;
    }
    if (x === x1 && y === y1) return true;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

export function createWorld(seed) {
  // The generator is re-created from the seed on every generate(), so a reset
  // replays the same pass exactly: the same seed always plays the same way.
  let random = createRandom(seed);
  const state = {
    seed,
    tiles: [],
    explored: new Uint8Array(COLS * ROWS),
    visible: new Uint8Array(COLS * ROWS),
    player: { x: 0, y: 0, hp: PLAYER.maxHp },
    enemies: [],
    items: [],
    shrine: { x: 0, y: 0 },
    sign: { x: 0, y: 0 },
    quest: { type: 'relic', targetRegion: 8, clue: '', clueFound: false },
    gear: { rope: false, lantern: false, climb: false, bow: false, arrows: 0, herbs: 0 },
    relicCarried: false,
    turns: 0,
    kills: 0,
    region: 0,
    maxRegion: 0,
    visited: [true, false, false, false, false, false, false, false, false],
    changed: [false, false, false, false, false, false, false, false, false],
    changedCount: 0,
    log: [],
    over: false,
    won: false,
    outcome: '',
    cause: '',
  };
  const rooms = []; // {x, y, w, h, cx, cy} per region

  function say(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  }

  function carveRoom(x, y, w, h) {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        if (inBounds(xx, yy)) state.tiles[idx(xx, yy)] = T.FLOOR;
      }
    }
  }

  function carveCorridor(x0, y0, x1, y1) {
    let x = x0;
    let y = y0;
    while (x !== x1) {
      if (inBounds(x, y)) state.tiles[idx(x, y)] = T.FLOOR;
      x += x1 > x ? 1 : -1;
    }
    while (y !== y1) {
      if (inBounds(x, y)) state.tiles[idx(x, y)] = T.FLOOR;
      y += y1 > y ? 1 : -1;
    }
    if (inBounds(x, y)) state.tiles[idx(x, y)] = T.FLOOR;
  }

  function randomFloorIn(region, margin = 1) {
    const room = rooms[region];
    for (let tries = 0; tries < 60; tries += 1) {
      const x = random.range(room.x + margin, room.x + room.w - 1 - margin);
      const y = random.range(room.y + margin, room.y + room.h - 1 - margin);
      if (state.tiles[idx(x, y)] === T.FLOOR && !occupied(x, y)) return { x, y };
    }
    return { x: room.cx, y: room.cy };
  }

  function occupied(x, y) {
    if (state.player.x === x && state.player.y === y) return true;
    for (const e of state.enemies) if (e.x === x && e.y === y) return true;
    for (const it of state.items) if (it.x === x && it.y === y) return true;
    return false;
  }

  function addEnemy(kind, region, near) {
    const spot = near ?? randomFloorIn(region);
    const def = ENEMY[kind];
    state.enemies.push({ kind, x: spot.x, y: spot.y, hp: def.hp, hidden: kind === 'bat' });
  }

  function addItem(kind, region, near) {
    const spot = near ?? randomFloorIn(region);
    state.items.push({ kind, x: spot.x, y: spot.y });
  }

  /** Build the pass: rooms, corridors, terrain, quest, gear and enemies. */
  function generate() {
    random = createRandom(seed);
    state.tiles = new Array(COLS * ROWS).fill(T.WALL);
    state.enemies = [];
    state.items = [];
    rooms.length = 0;
    for (let r = 0; r < 9; r += 1) {
      const o = sectorOrigin(r);
      const w = random.range(13, 16);
      const h = random.range(7, 9);
      const x = o.x + random.range(2, SECTOR_W - w - 2);
      const y = o.y + random.range(1, SECTOR_H - h - 1);
      rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
      carveRoom(x, y, w, h);
    }
    // Corridors between every pair of neighbouring regions: the pass is a looped
    // network, never a single forced line, so routes are a choice.
    const edges = [
      [0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8],
      [0, 3], [1, 4], [2, 5], [3, 6], [4, 7], [5, 8],
    ];
    for (const [a, b] of edges) {
      carveCorridor(rooms[a].cx, rooms[a].cy, rooms[b].cx, rooms[b].cy);
    }

    // Theme terrain.
    for (let r = 0; r < 9; r += 1) {
      const room = rooms[r];
      const theme = REGIONS[r].theme;
      const scatter = (glyph, n, floorOnly = true) => {
        for (let i = 0; i < n; i += 1) {
          const x = random.range(room.x + 1, room.x + room.w - 2);
          const y = random.range(room.y + 1, room.y + room.h - 2);
          if (!floorOnly || state.tiles[idx(x, y)] === T.FLOOR) state.tiles[idx(x, y)] = glyph;
        }
      };
      if (theme === 'meadow' || theme === 'pines') {
        scatter(T.PINE, theme === 'pines' ? 7 : 3);
        scatter(T.SNOW, 4);
        if (theme === 'meadow') scatter(T.WATER, 3);
      } else if (theme === 'track' || theme === 'scree') {
        scatter(T.ROCK, theme === 'scree' ? 5 : 3);
        scatter(T.SCREE, theme === 'scree' ? 8 : 2);
      } else if (theme === 'summit') {
        scatter(T.SNOW, 10);
        scatter(T.ROCK, 4);
      } else if (theme === 'dark') {
        scatter(T.ROCK, 5);
      }
    }

    // The Chasm (region 4): a vertical band of open chasm across the room, with a
    // single narrow bridge on the entrance corridor's row. The rope lets you
    // cross anywhere; without it, the bridge is the only way over — a choke
    // point worth fighting for. The band sits east of the room's centre, so
    // the corridors south to the Cliff Face stay open.
    {
      const room = rooms[4];
      const bandX = room.cx + 3;
      const bridgeY = room.cy - 1;
      for (let y = room.y; y < room.y + room.h; y += 1) {
        state.tiles[idx(bandX, y)] = y === bridgeY ? T.BRIDGE : T.CHASM;
      }
    }

    // The Cliff Face (region 6): a sheer column of rock down the room. Climbing
    // gear lets you scale it; without it you must go the long way round.
    {
      const room = rooms[6];
      const wallX = room.cx;
      for (let y = room.y; y < room.y + room.h; y += 1) {
        state.tiles[idx(wallX, y)] = 'C';
      }
    }

    // The shrine in the Old Shrine (region 5), and the signpost in the Pinewood.
    state.shrine = { x: rooms[5].cx, y: rooms[5].cy };
    state.tiles[idx(state.shrine.x, state.shrine.y)] = T.SHRINE;
    state.sign = { x: rooms[1].cx + 2, y: rooms[1].cy };
    state.tiles[idx(state.sign.x, state.sign.y)] = T.SIGN;

    // The seed's one quest.
    const questType = random.pick(['relic', 'curse', 'beast']);
    state.quest.type = questType;
    if (questType === 'relic') {
      state.quest.targetRegion = random.pick([6, 7, 8]);
    } else if (questType === 'curse') {
      state.quest.targetRegion = 5;
    } else {
      state.quest.targetRegion = 8;
    }
    const target = REGIONS[state.quest.targetRegion].name;
    const need =
      questType === 'relic' && state.quest.targetRegion === 6 ? 'climbing gear to scale the Cliff Face'
      : questType === 'relic' && state.quest.targetRegion === 7 ? 'a lantern to see in the Dark Hollow'
      : questType === 'curse' ? 'a lantern to break it'
      : questType === 'beast' ? 'a stout heart and a sharp blade'
      : 'steady feet';
    state.quest.clue = `The ${questType === 'relic' ? 'golden relic' : questType === 'curse' ? 'curse' : 'Beast'} lies in ${target} — bring ${need}.`;

    // Gear, placed before the danger it answers: the bow before the first
    // real fights, rope before the Chasm, lantern and climbing gear before
    // the Cliff Face and the Dark Hollow.
    addItem('rope', 2);
    addItem('lantern', 3);
    addItem('climb', 3);
    addItem('bow', 1);
    addItem('arrows', 1);
    addItem('arrows', 5);
    for (const r of [0, 2, 4, 6, 8]) addItem('herb', r);

    // The quest's heart.
    if (questType === 'relic') {
      const spot = randomFloorIn(state.quest.targetRegion);
      state.items.push({ kind: 'relic', x: spot.x, y: spot.y });
      addEnemy('warden', state.quest.targetRegion, { x: spot.x + 1, y: spot.y });
    } else if (questType === 'beast') {
      const room = rooms[8];
      state.enemies.push({ kind: 'beast', x: room.cx + 2, y: room.cy, hp: ENEMY.beast.hp, hidden: false });
    }

    // Enemies, heavier the higher you climb.
    addEnemy('goat', 0);
    addEnemy('goat', 1); addEnemy('goat', 1);
    addEnemy('goat', 2); addEnemy('wolf', 2);
    addEnemy('wolf', 3); addEnemy('thrower', 3);
    addEnemy('thrower', 4); addEnemy('goat', 4); addEnemy('goat', 4);
    addEnemy('warden', 5); addEnemy('thrower', 5);
    addEnemy('wolf', 6); addEnemy('wolf', 6);
    addEnemy('bat', 7); addEnemy('bat', 7); addEnemy('bat', 7); addEnemy('wolf', 7);
    addEnemy('wolf', 8); addEnemy('wolf', 8);
    if (questType !== 'beast') addEnemy('goat', 8);

    // The adventurer starts in the Low Meadow.
    state.player.x = rooms[0].cx - 3;
    state.player.y = rooms[0].cy;
    state.player.hp = PLAYER.maxHp;
    state.turns = 0;
    state.kills = 0;
    state.region = 0;
    state.maxRegion = 0;
    state.visited = [true, false, false, false, false, false, false, false, false];
    state.changed = [false, false, false, false, false, false, false, false, false];
    state.changedCount = 0;
    state.log = [];
    state.over = false;
    state.won = false;
    state.outcome = '';
    state.cause = '';
    state.relicCarried = false;
    state.quest.clueFound = false;
    state.gear = { rope: false, lantern: false, climb: false, bow: false, arrows: 0, herbs: 0 };
    say(`Seed ${seed}. ${QUESTS[questType].verb}. ${QUESTS[questType].goal}`);
    say('A weathered signpost stands in the Pinewood. Read it.');
    computeSight();
  }

  /** Can a creature step on this cell? Gear opens chasms and cliff faces. */
  function walkable(x, y, isPlayer) {
    if (!inBounds(x, y)) return false;
    const t = state.tiles[idx(x, y)];
    if (t === T.WALL || t === T.ROCK || t === T.WATER || t === T.PINE) return false;
    if (t === T.CHASM) return isPlayer && state.gear.rope;
    if (t === 'C') return isPlayer && state.gear.climb;
    return true;
  }

  function enemyAt(x, y) {
    for (const e of state.enemies) if (e.x === x && e.y === y) return e;
    return null;
  }

  function itemAt(x, y) {
    for (const it of state.items) if (it.x === x && it.y === y) return it;
    return null;
  }

  function sightRadius() {
    if (state.gear.lantern) return PLAYER.lanternSight;
    if (REGIONS[state.region].dark) return PLAYER.darkSight;
    return PLAYER.sight;
  }

  function computeSight() {
    const radius = sightRadius();
    state.visible.fill(0);
    const px = state.player.x;
    const py = state.player.y;
    for (let y = Math.max(0, py - radius); y <= Math.min(ROWS - 1, py + radius); y += 1) {
      for (let x = Math.max(0, px - radius); x <= Math.min(COLS - 1, px + radius); x += 1) {
        if (dist(px, py, x, y) <= radius && los(state.tiles, px, py, x, y)) {
          state.visible[idx(x, y)] = 1;
          state.explored[idx(x, y)] = 1;
        }
      }
    }
    // A lantern's light, or closeness, gives the bats away.
    for (const e of state.enemies) {
      if (e.kind === 'bat' && e.hidden) {
        const d = dist(px, py, e.x, e.y);
        if (d <= 3 || (state.gear.lantern && state.visible[idx(e.x, e.y)])) {
          e.hidden = false;
          say('Something stirs in the dark — a cave bat!');
        }
      }
    }
  }

  function pickUp(item) {
    const g = state.gear;
    if (item.kind === 'relic') {
      state.relicCarried = true;
      say('You lift the golden relic. It is warm. Carry it back to the shrine.');
    } else if (item.kind === 'arrows') {
      g.arrows += 4;
      say('You take a quiver of arrows. (+4 arrows)');
    } else if (item.kind === 'herb') {
      g.herbs += 1;
      say('You gather mountain herb. (press q to use)');
    } else {
      g[item.kind] = true;
      say(`You take the ${GEAR[item.kind].name} — ${GEAR[item.kind].blurb}.`);
    }
    state.items.splice(state.items.indexOf(item), 1);
    return EVENT_PICKUP;
  }

  function hurtPlayer(dmg, from) {
    state.player.hp -= dmg;
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      state.over = true;
      state.won = false;
      state.cause = from;
      state.outcome = `You died in ${REGIONS[state.region].name}, ${state.turns} turns in, slain by ${from}. The mountain keeps its silence.`;
      say(state.outcome);
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function enemyStep(e) {
    const def = ENEMY[e.kind];
    const p = state.player;
    const d = dist(e.x, e.y, p.x, p.y);
    if (e.kind === 'bat' && e.hidden) return 0;
    // Beyond a short aggro range a foe minds its own ground: it wanders instead
    // of crossing the whole mountain to find you. Only the Beast hunts far.
    if (d > 8 && e.kind !== 'beast') return wander(e);
    // The stone-thrower keeps its distance and throws when it can see you.
    if (e.kind === 'thrower') {
      if (d <= def.ranged && d > 1 && los(state.tiles, e.x, e.y, p.x, p.y)) {
        if (d <= 3) {
          // Too close: back off instead of throwing.
          return moveAway(e, p);
        }
        if (random.chance(0.6)) {
          say(`The ${def.name} hurls a stone at you! (-${def.dmg})`);
          return hurtPlayer(def.dmg, `a ${def.name}`);
        }
        say(`The ${def.name}'s stone whistles past you.`);
        return 0;
      }
      if (d <= 1) return attackPlayer(e);
      return moveToward(e, p);
    }
    if (d <= 1) return attackPlayer(e);
    if (d > 8) return wander(e);
    return moveToward(e, p);
  }

  function attackPlayer(e) {
    const def = ENEMY[e.kind];
    say(`The ${def.name} strikes you! (-${def.dmg})`);
    return hurtPlayer(def.dmg, `a ${def.name}`);
  }

  function moveToward(e, p) {
    let best = null;
    let bestD = dist(e.x, e.y, p.x, p.y);
    for (const [dx, dy] of random.shuffle([...DIRS8])) {
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (!walkable(nx, ny, false) || enemyAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
      const d = dist(nx, ny, p.x, p.y);
      if (d < bestD) { bestD = d; best = [nx, ny]; }
    }
    if (best) { e.x = best[0]; e.y = best[1]; }
    return 0;
  }

  function moveAway(e, p) {
    let best = null;
    let bestD = dist(e.x, e.y, p.x, p.y);
    for (const [dx, dy] of random.shuffle([...DIRS8])) {
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (!walkable(nx, ny, false) || enemyAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
      const d = dist(nx, ny, p.x, p.y);
      if (d > bestD) { bestD = d; best = [nx, ny]; }
    }
    if (best) { e.x = best[0]; e.y = best[1]; }
    return 0;
  }

  function wander(e) {
    const [dx, dy] = random.pick(DIRS4);
    const nx = e.x + dx;
    const ny = e.y + dy;
    if (walkable(nx, ny, false) && !enemyAt(nx, ny) && !(nx === state.player.x && ny === state.player.y)) {
      e.x = nx; e.y = ny;
    }
    return 0;
  }

  function enemiesAct() {
    let events = 0;
    for (const e of [...state.enemies]) {
      if (state.over) break;
      const def = ENEMY[e.kind];
      for (let step = 0; step < def.speed; step += 1) {
        if (state.over) break;
        if (dist(e.x, e.y, state.player.x, state.player.y) <= 1 && e.kind !== 'thrower') {
          events |= attackPlayer(e);
          break;
        }
        events |= enemyStep(e);
        if (dist(e.x, e.y, state.player.x, state.player.y) <= 1 && e.kind !== 'thrower') {
          events |= attackPlayer(e);
          break;
        }
      }
    }
    return events;
  }

  /** The pass changes behind you: rockfall blocks the old way, new things stir,
   *  and a fresh gap opens somewhere. Called when you re-enter a region you left. */
  function changePass(region) {
    const room = rooms[region];
    let blocked = 0;
    for (let tries = 0; tries < 40 && blocked < 3; tries += 1) {
      const x = random.range(room.x + 1, room.x + room.w - 2);
      const y = random.range(room.y + 1, room.y + room.h - 2);
      const t = state.tiles[idx(x, y)];
      if (t === T.FLOOR && !occupied(x, y) && !(x === state.player.x && y === state.player.y)) {
        state.tiles[idx(x, y)] = T.ROCK;
        blocked += 1;
      }
    }
    // A new gap opens: one wall cell on the room's edge becomes a passage.
    const side = random.pick(['n', 's', 'e', 'w']);
    if (side === 'n' || side === 's') {
      const y = side === 'n' ? room.y - 1 : room.y + room.h;
      const x = random.range(room.x + 1, room.x + room.w - 2);
      if (inBounds(x, y) && state.tiles[idx(x, y)] === T.WALL) state.tiles[idx(x, y)] = T.FLOOR;
    } else {
      const x = side === 'w' ? room.x - 1 : room.x + room.w;
      const y = random.range(room.y + 1, room.y + room.h - 2);
      if (inBounds(x, y) && state.tiles[idx(x, y)] === T.WALL) state.tiles[idx(x, y)] = T.FLOOR;
    }
    addEnemy(random.pick(['goat', 'wolf']), region);
    if (random.chance(0.5)) addEnemy('thrower', region);
    state.changed[region] = true;
    state.changedCount += 1;
    say(`The pass has changed behind you! Rockfall blocks the old way through ${REGIONS[region].name} — and something new stirs.`);
    return EVENT_CHANGED;
  }

  function checkRegion() {
    let events = 0;
    const r = regionOf(state.player.x, state.player.y);
    if (r !== state.region) {
      state.region = r;
      if (!state.visited[r]) {
        state.visited[r] = true;
        say(`You enter ${REGIONS[r].name} — ${REGIONS[r].blurb}.`);
      }
      if (r > state.maxRegion) state.maxRegion = r;
      else if (r < state.maxRegion && !state.changed[r] && state.maxRegion >= 2) {
        events |= changePass(r);
      }
    }
    return events;
  }

  function checkSign() {
    const s = state.sign;
    if (!state.quest.clueFound && dist(state.player.x, state.player.y, s.x, s.y) <= 1) {
      state.quest.clueFound = true;
      say(`The signpost reads: "${state.quest.clue}"`);
      return EVENT_CLUE;
    }
    return 0;
  }

  function checkWin() {
    const p = state.player;
    if (state.quest.type === 'relic' && state.relicCarried
      && p.x === state.shrine.x && p.y === state.shrine.y) {
      return win('You lay the golden relic on the shrine. The mountain is quiet again — the pass is yours.');
    }
    if (state.quest.type === 'curse' && state.gear.lantern
      && p.x === state.shrine.x && p.y === state.shrine.y) {
      return win('Your lantern light falls on the cursed shrine — the curse breaks like ice in spring. The pass is yours.');
    }
    if (state.quest.type === 'curse' && !state.gear.lantern
      && p.x === state.shrine.x && p.y === state.shrine.y) {
      say('The shrine is cursed and cold. It needs lantern light to break.');
    }
    return 0;
  }

  function win(text) {
    state.over = true;
    state.won = true;
    state.outcome = `${text} (${state.turns} turns, ${state.kills} foes beaten, ${state.visited.filter(Boolean).length} regions crossed.)`;
    say(state.outcome);
    return EVENT_WIN | EVENT_OVER;
  }

  function fireBow(dx, dy) {
    const g = state.gear;
    if (!g.bow) { say('You have no bow. (A short bow lies somewhere in the pass.)'); return 0; }
    if (g.arrows <= 0) { say('Your quiver is empty.'); return 0; }
    g.arrows -= 1;
    let x = state.player.x;
    let y = state.player.y;
    for (let step = 0; step < 10; step += 1) {
      x += dx; y += dy;
      if (!inBounds(x, y)) { say('Your arrow flies into the dark.'); return EVENT_SHOT; }
      const t = state.tiles[idx(x, y)];
      if (t === T.WALL || t === T.ROCK || t === T.PINE || t === 'C') {
        say('Your arrow clatters off stone.');
        return EVENT_SHOT;
      }
      const e = enemyAt(x, y);
      if (e) {
        e.hp -= 2;
        say(`Your arrow strikes the ${ENEMY[e.kind].name}! (-2)`);
        if (e.hp <= 0) {
          state.enemies.splice(state.enemies.indexOf(e), 1);
          state.kills += 1;
          say(`The ${ENEMY[e.kind].name} falls.`);
          if (e.kind === 'beast') return EVENT_SHOT | EVENT_KILL | win('You loose the last arrow — the Beast of the Pass falls. The pass is yours.');
          return EVENT_SHOT | EVENT_KILL;
        }
        return EVENT_SHOT;
      }
    }
    say('Your arrow flies wide.');
    return EVENT_SHOT;
  }

  /**
   * One turn. `action` is {type:'move',dx,dy} | {type:'wait'} | {type:'use'}
   * | {type:'fire',dx,dy}. Returns event flags; the caller reads state.
   */
  function act(action) {
    if (state.over) return 0;
    let events = 0;
    const p = state.player;

    if (action.type === 'use') {
      if (state.gear.herbs > 0) {
        if (p.hp >= PLAYER.maxHp) say('You are already hale.');
        else {
          state.gear.herbs -= 1;
          p.hp = Math.min(PLAYER.maxHp, p.hp + 5);
          say(`You chew mountain herb and feel stronger. (HP ${p.hp}/${PLAYER.maxHp})`);
        }
      } else say('You carry no herb.');
    } else if (action.type === 'fire') {
      events |= fireBow(action.dx, action.dy);
    } else if (action.type === 'move') {
      const nx = p.x + action.dx;
      const ny = p.y + action.dy;
      const foe = inBounds(nx, ny) ? enemyAt(nx, ny) : null;
      if (foe) {
        foe.hp -= PLAYER.melee;
        say(`You strike the ${ENEMY[foe.kind].name} with your blade! (-${PLAYER.melee})`);
        if (foe.hp <= 0) {
          state.enemies.splice(state.enemies.indexOf(foe), 1);
          state.kills += 1;
          say(`The ${ENEMY[foe.kind].name} falls.`);
          events |= EVENT_KILL;
          if (foe.kind === 'beast') {
            events |= win('Your blade finds the Beast of the Pass — it falls, and the pass is yours.');
          }
        } else {
          events |= EVENT_HIT;
        }
      } else if (walkable(nx, ny, true)) {
        p.x = nx; p.y = ny;
        const item = itemAt(nx, ny);
        if (item) events |= pickUp(item);
        events |= checkWin();
      } else if (inBounds(nx, ny)) {
        const t = state.tiles[idx(nx, ny)];
        if (t === T.CHASM) say('The chasm gapes below. You need a rope to cross it here.');
        else if (t === 'C') say('The cliff face is sheer. You need climbing gear to scale it.');
        else if (t === T.WATER) say('The water is cold and deep. No crossing here.');
        else say('The way is blocked.');
      }
    }
    // Waiting also passes a turn: enemies close in while you catch your breath.

    if (!state.over) {
      events |= enemiesAct();
      if (!state.over) {
        state.turns += 1;
        events |= checkRegion();
        events |= checkSign();
        events |= checkWin();
        computeSight();
      }
    }
    return events;
  }

  function reset() {
    generate();
  }

  generate();
  return { state, reset, act, regionOf, walkable, rooms };
}
