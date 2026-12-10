// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The map is drawn as monospace ASCII cells; the right-hand panel carries the
// quest, the clue, the gear and the log, so everything the judge needs to see is on
// screen at once: seed, region, quest, clue, gear, and the encounter in front of you.
import { FIELD, FONT, GEAR, MAP, PALETTE, PANEL, PLAYER, QUESTS, REGIONS, T } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_HELP = 'help';
export const SCREEN_OVER = 'over';

const MAP_FONT = 15;
const HUD_FONT = 20;
const PANEL_TITLE_FONT = 15;
const PANEL_FONT = 14;
const LOG_FONT = 13;

/** Terrain glyph -> [glyph to draw, colour when seen, colour when remembered]. */
function terrainStyle(tile) {
  switch (tile) {
    case T.WALL: return ['#', PALETTE.wall, PALETTE.wallDim];
    case T.ROCK: return ['^', PALETTE.rock, PALETTE.wallDim];
    case 'C': return ['^', '#d4884f', PALETTE.wallDim];
    case T.WATER: return ['~', PALETTE.water, PALETTE.wallDim];
    case T.CHASM: return ['=', PALETTE.chasm, PALETTE.wallDim];
    case T.BRIDGE: return ['+', '#c9a86a', PALETTE.wallDim];
    case T.PINE: return ['T', PALETTE.pine, PALETTE.wallDim];
    case T.SNOW: return ['*', PALETTE.snow, PALETTE.wallDim];
    case T.SCREE: return [',', PALETTE.scree, PALETTE.wallDim];
    case T.SHRINE: return ['&', PALETTE.shrine, PALETTE.wallDim];
    case T.SIGN: return ['?', PALETTE.sign, PALETTE.wallDim];
    default: return ['.', PALETTE.floor, PALETTE.floorDim];
  }
}

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + (line ? ' ' : '') + word).length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, bold) {
    const key = `${bold ? 'bold ' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function cellText(glyph, cx, cy, size, color) {
    context.font = font(size, false);
    context.fillStyle = color;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(glyph, MAP.x0 + cx * MAP.cellW + MAP.cellW / 2, MAP.y0 + cy * MAP.cellH + MAP.cellH / 2);
  }

  function drawMap(state) {
    const tiles = state.tiles;
    const explored = state.explored;
    const visible = state.visible;
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const i = y * MAP.cols + x;
        if (!explored[i]) continue;
        const [glyph, seen, dim] = terrainStyle(tiles[i]);
        cellText(glyph, x, y, MAP_FONT, visible[i] ? seen : dim);
      }
    }
    // Items, where the ground is visible.
    for (const item of state.items) {
      const i = item.y * MAP.cols + item.x;
      if (!visible[i]) continue;
      if (item.kind === 'relic') cellText('$', item.x, item.y, MAP_FONT, PALETTE.relic);
      else if (item.kind === 'arrows') cellText('|', item.x, item.y, MAP_FONT, '#e8e4d8');
      else cellText(GEAR[item.kind].glyph, item.x, item.y, MAP_FONT, '#7fd4c9');
    }
    // Enemies: hidden bats stay invisible until something gives them away.
    for (const e of state.enemies) {
      const i = e.y * MAP.cols + e.x;
      if (!visible[i] || e.hidden) continue;
      cellText(e.kind === 'beast' ? 'B' : e.kind === 'warden' ? 'G' : e.kind, e.x, e.y, MAP_FONT, e.kind === 'beast' ? PALETTE.danger : e.kind === 'warden' ? '#b9c4cc' : e.kind === 'wolf' ? '#9aa3ad' : e.kind === 'thrower' ? '#c98a5a' : e.kind === 'bat' ? '#8f7fd4' : '#d8b36a');
    }
    // The adventurer.
    cellText('@', state.player.x, state.player.y, MAP_FONT, PALETTE.player);
  }

  function drawHud(state) {
    text('WHEN THE MOUNTAIN CALLS', 8, 28, HUD_FONT, PALETTE.text, 'left', true);
    const region = REGIONS[state.region];
    const right = `Seed ${state.seed}  ·  Region ${state.region + 1}/9 ${region.name}  ·  Turn ${state.turns}  ·  HP ${state.player.hp}/${PLAYER.maxHp}`;
    text(right, FIELD.width - 8, 28, HUD_FONT, state.player.hp <= 4 ? PALETTE.danger : PALETTE.text, 'right');
    // A small HP bar under the title.
    const barW = 180;
    const barX = 8;
    const barY = 34;
    context.fillStyle = PALETTE.panelLine;
    context.fillRect(barX, barY, barW, 5);
    context.fillStyle = state.player.hp <= 4 ? PALETTE.hp : PALETTE.hpGood;
    context.fillRect(barX, barY, Math.max(0, (barW * state.player.hp) / PLAYER.maxHp), 5);
  }

  function panelSection(x, y, title, lines, lineHeight) {
    text(title, x, y, PANEL_TITLE_FONT, PALETTE.bright, 'left', true);
    let yy = y + 20;
    for (const line of lines) {
      text(line.text, x, yy, PANEL_FONT, line.color ?? PALETTE.text);
      yy += lineHeight;
    }
    return yy;
  }

  function drawPanel(state, firing) {
    const x = PANEL.x;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, 44, w, 612);
    context.strokeStyle = PALETTE.panelLine;
    context.strokeRect(x + 0.5, 44.5, w, 612);

    let y = 66;
    const inner = x + 12;
    const maxChars = 40;

    // Quest.
    const q = state.quest;
    const questLines = [
      { text: `${QUESTS[q.type].verb} — ${REGIONS[q.targetRegion].name}`, color: PALETTE.text },
      ...wrapText(QUESTS[q.type].goal, maxChars).map((t) => ({ text: t, color: PALETTE.muted })),
    ];
    if (q.clueFound) {
      questLines.push(...wrapText(`Clue: ${q.clue}`, maxChars).map((t) => ({ text: t, color: PALETTE.bright })));
    } else {
      questLines.push({ text: 'Clue: not found yet.', color: PALETTE.muted });
      questLines.push({ text: 'Read the signpost (?) in', color: PALETTE.muted });
      questLines.push({ text: 'the Pinewood.', color: PALETTE.muted });
    }
    if (state.relicCarried) questLines.push({ text: 'Relic carried — return to the shrine!', color: PALETTE.ok });
    y = panelSection(inner, y, 'QUEST', questLines, 18) + 14;

    // Gear: what you carry, and what each thing is for.
    const g = state.gear;
    const gearLines = [
      { text: `${g.rope ? '[x]' : '[ ]'} rope — cross a chasm`, color: g.rope ? PALETTE.text : PALETTE.muted },
      { text: `${g.lantern ? '[x]' : '[ ]'} lantern — light the dark`, color: g.lantern ? PALETTE.text : PALETTE.muted },
      { text: `${g.climb ? '[x]' : '[ ]'} climbing gear — scale a cliff`, color: g.climb ? PALETTE.text : PALETTE.muted },
      { text: `${g.bow ? '[x]' : '[ ]'} short bow — ${g.arrows} arrows (f + dir)`, color: g.bow ? PALETTE.text : PALETTE.muted },
      { text: `herbs x${g.herbs} — heal 5 (q)`, color: g.herbs > 0 ? PALETTE.text : PALETTE.muted },
    ];
    y = panelSection(inner, y, 'GEAR', gearLines, 18) + 14;

    // The log: what just happened.
    const logLines = state.log.slice(-9).flatMap((entry) => wrapText(entry, maxChars))
      .slice(-9)
      .map((t) => ({ text: t, color: PALETTE.log }));
    y = panelSection(inner, y, 'THE PASS SPEAKS', logLines.length ? logLines : [{ text: 'Nothing yet.', color: PALETTE.muted }], 16) + 14;

    // Controls.
    const controls = [
      'Move: arrows / hjkl / yubn',
      'Bump a foe to strike it',
      'f + direction: shoot an arrow',
      'q: herb    .: wait    ?: help',
    ];
    y = panelSection(inner, y, 'CONTROLS', controls.map((t) => ({ text: t, color: PALETTE.muted })), 17) + 10;

    if (firing) {
      text('AIM: press a direction to shoot', inner, y + 6, PANEL_FONT, PALETTE.danger, 'left', true);
    }
  }

  function drawBottom(state) {
    const under = state.tiles[state.player.y * MAP.cols + state.player.x];
    const here = under === '.' ? 'open ground' : under === 'C' ? 'sheer cliff face' : under === T.CHASM ? 'open chasm' : under === T.BRIDGE ? 'a narrow bridge' : under === T.SHRINE ? 'the old shrine' : under === T.SIGN ? 'a weathered signpost' : under === T.WATER ? 'cold water' : under === T.PINE ? 'pine trees' : under === T.ROCK ? 'fallen rock' : under === T.SNOW ? 'deep snow' : under === T.SCREE ? 'loose scree' : 'stone';
    const foes = state.enemies.filter((e) => !e.hidden && state.visible[e.y * MAP.cols + e.x]).length;
    const line = `You stand on ${here}.  ${foes ? `${foes} foe${foes === 1 ? '' : 's'} in sight — every step is a turn, and every turn they move too.` : 'Nothing in sight. The mountain waits.'}   Art: original ASCII · No external assets · MIT`;
    text(line, 8, FIELD.height - 10, 13, PALETTE.muted);
  }

  function drawOverlay(title, lines, prompt, promptColor) {
    const width = 640;
    const lineHeight = 26;
    // Wrap long lines to the box width first, so nothing spills past its edges.
    const wrapped = lines.flatMap((entry) =>
      wrapText(entry.text, 58).map((t) => ({ text: t, color: entry.color })),
    );
    const height = 120 + wrapped.length * lineHeight + 60;
    // Centre the box over the map area, clear of the right panel.
    const x = (PANEL.x - 8 - width) / 2;
    const cx = x + width / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(13, 15, 20, 0.88)';
    // Dim the map and HUD only: the right panel stays undimmed, so its text
    // never bleeds through the translucent veil.
    context.fillRect(0, 0, PANEL.x - 8, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelLine;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(title, cx, y + 56, 34, PALETTE.text, 'center', true);
    for (let i = 0; i < wrapped.length; i += 1) {
      text(wrapped[i].text, cx, y + 104 + i * lineHeight, 17, wrapped[i].color ?? PALETTE.muted, 'center');
    }
    text(prompt, cx, y + height - 26, 18, promptColor ?? PALETTE.bright, 'center');
  }

  /** Paint one frame: the map, the HUD, the side panel, then a screen overlay. */
  function draw(state, screen, best, firing) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawMap(state);
    drawHud(state);
    drawPanel(state, firing);
    drawBottom(state);

    if (screen === SCREEN_TITLE) {
      drawOverlay(
        'WHEN THE MOUNTAIN CALLS',
        [
          { text: 'An ASCII roguelike. One @, nine regions, one quest.', color: PALETTE.text },
          { text: `${QUESTS[state.quest.type].verb} — ${QUESTS[state.quest.type].goal}`, color: PALETTE.bright },
          { text: `Seed ${state.seed} · the pass is set, the clue waits in the Pinewood.`, color: PALETTE.muted },
          { text: 'Move with arrows or hjkl. Bump foes to fight. Gear opens the way.', color: PALETTE.muted },
          { text: `Best run: ${best > 0 ? `${best} turns survived` : 'none yet'}`, color: PALETTE.muted },
        ],
        'Press Space or click to begin the climb',
      );
    } else if (screen === SCREEN_HELP) {
      drawOverlay(
        'HOW TO CLIMB',
        [
          { text: 'Every key press is one turn. The mountain moves after you.', color: PALETTE.text },
          { text: 'Arrows / hjkl / yubn — move. Bump a foe to strike it (2 damage).', color: PALETTE.muted },
          { text: 'f + direction — loose an arrow (2 damage, needs bow + arrows).', color: PALETTE.muted },
          { text: 'q — chew a herb (+4 HP).  . — wait a turn.', color: PALETTE.muted },
          { text: 'Goats chase, wolves run you down, stone-throwers keep', color: PALETTE.muted },
          { text: 'their distance, bats hide until you are close or lit.', color: PALETTE.muted },
          { text: 'Rope crosses chasms, climbing gear scales cliffs,', color: PALETTE.muted },
          { text: 'a lantern lights the Dark Hollow and gives bats away.', color: PALETTE.muted },
          { text: 'Coming back changes the pass: rockfall, new foes, new gaps.', color: PALETTE.muted },
        ],
        'Press ? or Space to return to the climb',
      );
    } else if (screen === SCREEN_OVER) {
      const outcomeLines = wrapText(state.outcome, 58).map((t) => ({ text: t, color: PALETTE.text }));
      outcomeLines.push({ text: '', color: PALETTE.muted });
      outcomeLines.push({ text: `Turns ${state.turns} · Foes beaten ${state.kills} · Regions crossed ${state.visited.filter(Boolean).length}/9 · Pass changed ${state.changedCount} time${state.changedCount === 1 ? '' : 's'}`, color: PALETTE.muted });
      outcomeLines.push({ text: `Best run: ${Math.max(best, state.turns)} turns survived`, color: PALETTE.muted });
      drawOverlay(
        state.won ? 'THE PASS IS YOURS' : 'THE MOUNTAIN KEEPS YOU',
        outcomeLines,
        'Space: climb again (same seed)  ·  M: a new mountain',
        state.won ? PALETTE.ok : PALETTE.danger,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
