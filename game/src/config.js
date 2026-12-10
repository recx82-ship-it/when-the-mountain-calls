// Every tuning number, name and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. The map is a 64x34 grid of ASCII cells, drawn in a monospace font.

export const FIELD = { width: 1280, height: 720 };

/** Map grid, in cells. */
export const MAP = { cols: 64, rows: 34, cellW: 14, cellH: 18, x0: 8, y0: 44 };

/** Right-hand panel, in pixels. */
export const PANEL = { x: 912, width: 360 };

export const PLAYER = { maxHp: 14, melee: 2, sight: 8, darkSight: 4, lanternSight: 11 };

export const ENEMY = {
  goat: { glyph: 'g', name: 'mountain goat', hp: 3, dmg: 1, speed: 1, ranged: 0, colour: '#d8b36a' },
  wolf: { glyph: 'w', name: 'grey wolf', hp: 2, dmg: 1, speed: 2, ranged: 0, colour: '#9aa3ad' },
  thrower: { glyph: 's', name: 'stone-thrower', hp: 2, dmg: 1, speed: 1, ranged: 5, colour: '#c98a5a' },
  bat: { glyph: 'b', name: 'cave bat', hp: 1, dmg: 1, speed: 1, ranged: 0, colour: '#8f7fd4' },
  warden: { glyph: 'G', name: 'stone warden', hp: 6, dmg: 1, speed: 1, ranged: 0, colour: '#b9c4cc' },
  beast: { glyph: 'B', name: 'the Beast of the Pass', hp: 12, dmg: 2, speed: 1, ranged: 0, colour: '#e5534b' },
};

/** The nine regions of the pass, in order along the climb. */
export const REGIONS = [
  { name: 'Low Meadow', theme: 'meadow', dark: false, blurb: 'grass and pine' },
  { name: 'Pinewood', theme: 'pines', dark: false, blurb: 'close dark trees' },
  { name: 'Goat Track', theme: 'track', dark: false, blurb: 'narrow and steep' },
  { name: 'Scree Slope', theme: 'scree', dark: false, blurb: 'loose stone' },
  { name: 'The Chasm', theme: 'chasm', dark: false, blurb: 'a rope-width gap' },
  { name: 'Old Shrine', theme: 'shrine', dark: false, blurb: 'cold standing stones' },
  { name: 'Cliff Face', theme: 'cliff', dark: false, blurb: 'sheer rock' },
  { name: 'Dark Hollow', theme: 'dark', dark: true, blurb: 'no light reaches here' },
  { name: 'The Summit', theme: 'summit', dark: false, blurb: 'wind and thin air' },
];

/** Terrain glyphs. */
export const T = {
  WALL: '#', FLOOR: '.', ROCK: '^', WATER: '~', CHASM: '=', BRIDGE: '+',
  PINE: 'T', SNOW: '*', SCREE: ',', SHRINE: '&', RELIC: '$', SIGN: '?',
  STAIR_UP: '>', STAIR_DOWN: '<',
};

/** Gear the pass can hold. `glyph` is the ground glyph, `blurb` what it lets you do. */
export const GEAR = {
  rope: { glyph: '=', name: 'rope', blurb: 'cross a chasm' },
  lantern: { glyph: 'o', name: 'lantern', blurb: 'light the dark' },
  climb: { glyph: 'x', name: 'climbing gear', blurb: 'scale a cliff face' },
  bow: { glyph: '}', name: 'short bow', blurb: 'shoot at range' },
  herb: { glyph: '%', name: 'mountain herb', blurb: 'heal 5 (press q)' },
};

export const QUESTS = {
  relic: { verb: 'Recover the relic', goal: 'Carry the golden relic back to the shrine in the Low Meadow.' },
  curse: { verb: 'Break the curse', goal: 'Reach the cursed shrine and break it with lantern light.' },
  beast: { verb: 'Drive out the beast', goal: 'Slay the Beast of the Pass on the Summit.' },
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#141821',
  panelLine: '#2a3040',
  text: '#e8e4d8',
  muted: '#8b93a3',
  bright: '#f2c94c',
  hp: '#e5534b',
  hpGood: '#7bc96f',
  floor: '#9aa08a',
  floorDim: '#4a4f45',
  wall: '#6b7280',
  wallDim: '#33373f',
  rock: '#8a7a5a',
  water: '#4f8fbf',
  chasm: '#1a1d26',
  pine: '#5d8a4f',
  snow: '#cfd6dd',
  scree: '#a08a68',
  shrine: '#c98ad4',
  relic: '#f2c94c',
  sign: '#7fd4c9',
  player: '#ffd94d',
  log: '#b9c0cc',
  danger: '#e5534b',
  ok: '#7bc96f',
};

export const FONT = '"DejaVu Sans Mono", "Cascadia Mono", Menlo, Consolas, monospace';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'when-the-mountain-calls.best';
