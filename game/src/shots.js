// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real rules
// forward from a fresh world, steered by a deterministic autopilot (breadth-first paths
// over the walkable grid, attack what stands next to you, shoot what lines up, use a herb
// when hurt), so the frame is what a short game really looks like and the same seed
// always gives the same frame.
import { createRandom } from './random.js';
import { MAP, PLAYER } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const DIRS8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/** Breadth-first first step from (sx, sy) toward (tx, ty) over player-walkable cells. */
export function firstStep(world, sx, sy, tx, ty) {
  const seen = new Uint8Array(MAP.cols * MAP.rows);
  const prev = new Int16Array(MAP.cols * MAP.rows).fill(-1);
  const queue = [sy * MAP.cols + sx];
  seen[sy * MAP.cols + sx] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const cx = cur % MAP.cols;
    const cy = Math.floor(cur / MAP.cols);
    if (cx === tx && cy === ty) break;
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= MAP.cols || ny >= MAP.rows) continue;
      const ni = ny * MAP.cols + nx;
      if (seen[ni]) continue;
      if (!world.walkable(nx, ny, true)) continue;
      // Enemy-occupied cells stay passable to the path: in a one-wide corridor
      // you fight through what blocks you rather than routing round the
      // mountain, and the autopilot attacks whatever it walks into.
      seen[ni] = 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  const target = ty * MAP.cols + tx;
  if (!seen[target]) return null;
  let cur = target;
  let step = null;
  while (prev[cur] !== -1) {
    step = cur;
    cur = prev[cur];
  }
  if (step === null) return null;
  return [step % MAP.cols - sx, Math.floor(step / MAP.cols) - sy];
}

function dist(ax, ay, bx, by) { return Math.max(Math.abs(ax - bx), Math.abs(ay - by)); }

/** One autopilot turn: fight what's next to you, shoot what's lined up, else walk. */
export function autopilotTurn(world, rng, goal) {
  const s = world.state;
  const p = s.player;
  // Hurt and holding herb: use it.
  if (p.hp <= 7 && s.gear.herbs > 0 && goal !== 'reckless') {
    return world.act({ type: 'use' });
  }
  // An adjacent foe is a fight, not a walk — unless you are nearly spent,
  // when falling back to breathe is the better turn.
  const adjacentFoe = (() => {
    for (const [dx, dy] of DIRS8) {
      const foe = s.enemies.find((e) => e.x === p.x + dx && e.y === p.y + dy);
      if (foe && !foe.hidden) return foe;
    }
    return null;
  })();
  if (adjacentFoe && p.hp <= 4 && goal !== 'reckless') {
    let bestStep = null;
    let bestD = dist(p.x, p.y, adjacentFoe.x, adjacentFoe.y);
    for (const [dx, dy] of DIRS8) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!world.walkable(nx, ny, true)) continue;
      if (s.enemies.some((e) => e.x === nx && e.y === ny)) continue;
      const d = dist(nx, ny, adjacentFoe.x, adjacentFoe.y);
      if (d > bestD) { bestD = d; bestStep = [dx, dy]; }
    }
    if (bestStep) return world.act({ type: 'move', dx: bestStep[0], dy: bestStep[1] });
  }
  if (adjacentFoe) return world.act({ type: 'move', dx: adjacentFoe.x - p.x, dy: adjacentFoe.y - p.y });
  // A lined-up foe at range is a shot, when you have the bow for it: the bow
  // shoots straight in any of the eight directions, so line up and loose.
  if (s.gear.bow && s.gear.arrows > 0) {
    for (const [dx, dy] of DIRS8) {
      for (let step = 2; step <= 6; step += 1) {
        const e = s.enemies.find((foe) => foe.x === p.x + dx * step && foe.y === p.y + dy * step && !foe.hidden);
        if (e) return world.act({ type: 'fire', dx, dy });
      }
    }
  }
  // Otherwise walk toward the goal: the nearest gear, a region, or the nearest foe.
  let tx;
  let ty;
  if (goal === 'reckless') {
    const foe = nearestFoe(s);
    if (foe) { tx = foe.x; ty = foe.y; }
    else { tx = 52; ty = 28; } // the Summit: where the danger lives
  } else if (goal && goal.region !== undefined) {
    // On the way to a region, detour for gear lying close by: it is the point
    // of the climb that the gear you find gets you past the danger. Herbs are
    // only worth a step aside for when they are nearly underfoot: chasing
    // every herb drags you off the pass.
    const gear = nearestGear(s);
    if (gear && dist(p.x, p.y, gear.x, gear.y) <= 12) { tx = gear.x; ty = gear.y; }
    else {
      const herb = nearestItem(s);
      const herbReach = p.hp < PLAYER.maxHp ? 6 : 3;
      if (herb && herb.kind === 'herb' && dist(p.x, p.y, herb.x, herb.y) <= herbReach) { tx = herb.x; ty = herb.y; }
      else { tx = goal.x; ty = goal.y; }
    }
  } else {
    const item = nearestItem(s);
    if (item) { tx = item.x; ty = item.y; }
    else { tx = goal?.x ?? 32; ty = goal?.y ?? 17; }
  }
  const step = firstStep(world, p.x, p.y, tx, ty);
  if (step) return world.act({ type: 'move', dx: step[0], dy: step[1] });
  // Already at the goal: hunt the nearest foe in reach, else hold ground.
  if (goal !== 'reckless') {
    const foe = nearestFoe(s);
    if (foe && dist(p.x, p.y, foe.x, foe.y) <= 8) {
      const hunt = firstStep(world, p.x, p.y, foe.x, foe.y);
      if (hunt) return world.act({ type: 'move', dx: hunt[0], dy: hunt[1] });
    }
    return world.act({ type: 'wait' });
  }
  // No path to a reckless goal: step somewhere walkable rather than standing still.
  const options = DIRS8.filter(([dx, dy]) => world.walkable(p.x + dx, p.y + dy, true));
  if (options.length) {
    const [dx, dy] = rng.pick(options);
    return world.act({ type: 'move', dx, dy });
  }
  return world.act({ type: 'wait' });
}

function nearestFoe(s) {
  let best = null;
  let bestD = Infinity;
  for (const e of s.enemies) {
    if (e.hidden) continue;
    const d = dist(s.player.x, s.player.y, e.x, e.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

function nearestItem(s) {
  let best = null;
  let bestD = Infinity;
  for (const it of s.items) {
    const d = dist(s.player.x, s.player.y, it.x, it.y);
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}

/** The nearest thing that is gear, not a herb: rope, lantern, climbing gear, bow, arrows. */
function nearestGear(s) {
  let best = null;
  let bestD = Infinity;
  for (const it of s.items) {
    if (it.kind === 'herb') continue;
    const d = dist(s.player.x, s.player.y, it.x, it.y);
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}

/** The centre of a region's room: the autopilot's waypoints up and down the pass. */
function regionCentre(world, region) {
  const room = world.rooms[region];
  return { x: room.cx, y: room.cy };
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const rng = createRandom(world.state.seed ^ 0x9e3779b9);
  const s = world.state;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Climb toward the Goat Track, picking up gear on the way: far enough to be
    // in a real encounter, and stop once a foe is close enough to show it.
    const waypoint = regionCentre(world, 2);
    for (let turn = 0; turn < 55; turn += 1) {
      if (s.over) break;
      autopilotTurn(world, rng, { region: 2, x: waypoint.x, y: waypoint.y });
      const close = s.enemies.some((e) => !e.hidden
        && Math.max(Math.abs(e.x - s.player.x), Math.abs(e.y - s.player.y)) <= 4);
      if (s.turns >= 25 && close) break;
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.turns };
  }
  if (name === 'return') {
    // Gear up by way of the Pinewood and the Goat Track, climb to the Old
    // Shrine, then turn back: the first re-entered region changes behind you.
    // The waypoints force the safer northern route up: the direct line to the
    // Goat Track runs through the Chasm, where an unbowed climber dies.
    // The Shrine stop is off the shrine tile itself, so the run is not won
    // on the way up.
    const stops = [
      regionCentre(world, 1),
      regionCentre(world, 2),
      { x: regionCentre(world, 5).x - 3, y: regionCentre(world, 5).y - 2 },
    ];
    const home = regionCentre(world, 0);
    let stop = 0;
    let changedAt = -1;
    for (let turn = 0; turn < 700; turn += 1) {
      if (s.over) break;
      if (stop < stops.length) {
        const goal = stops[stop];
        const region = stop === 0 ? 1 : stop === 1 ? 2 : 5;
        autopilotTurn(world, rng, { region, x: goal.x, y: goal.y });
        // A stop is done when the autopilot stands in the room with no gear
        // left close by — not merely when it crosses the region's border in
        // a corridor.
        const nearGoal = Math.max(Math.abs(s.player.x - goal.x), Math.abs(s.player.y - goal.y)) <= 3;
        const gearNear = nearestGear(s);
        const gearClose = gearNear && Math.max(Math.abs(s.player.x - gearNear.x), Math.abs(s.player.y - gearNear.y)) <= 8;
        if (nearGoal && !gearClose) stop += 1;
      } else {
        autopilotTurn(world, rng, { region: 0, x: home.x, y: home.y });
        if (s.changedCount >= 1 && changedAt === -1) changedAt = s.turns;
        if (changedAt !== -1 && s.turns >= changedAt + 4) break;
        if (s.region === 0) break;
      }
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.turns };
  }
  // end: charge at everything, never heal, never retreat.
  for (let turn = 0; turn < 900; turn += 1) {
    if (s.over) break;
    autopilotTurn(world, rng, 'reckless');
  }
  return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.turns };
}
