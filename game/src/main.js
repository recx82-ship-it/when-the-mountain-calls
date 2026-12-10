// Boot and the one loop: the game is turn-based, so each frame takes at most one queued
// action and the world advances exactly one turn for it. The game moves between four
// screens: title, play, help and game over.
//
// ?seed=N fixes the pass. ?shot=start|play|return|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY } from './config.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_HELP, ACTION_NEW_SEED, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_HELP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let newSeed = seed;

  // A handle for automated play-testing: the state is plain data, so a test can
  // read the whole run without touching the renderer.
  window.__mtc = {
    world,
    get screen() { return screen; },
    get seed() { return newSeed; },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    input.clearQueue();
    world = createWorld(newSeed);
    window.__mtc.world = world;
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.type}. ${world.state.quest.goal}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.turns > best) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.won ? `Victory. ${world.state.outcome}` : `The run ends. ${world.state.outcome}`);
  }

  function frame() {
    requestAnimationFrame(frame);
    const flags = input.takeFlags();
    if (flags & ACTION_HELP && (screen === SCREEN_PLAY || screen === SCREEN_HELP)) {
      screen = screen === SCREEN_HELP ? SCREEN_PLAY : SCREEN_HELP;
      announce(screen === SCREEN_HELP ? 'Help.' : 'Playing.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (flags & ACTION_CONFIRM) startGame();
      else if (flags & ACTION_NEW_SEED && screen === SCREEN_OVER) {
        newSeed = Math.floor(Math.random() * 4294967296);
        startGame();
      } else if (flags & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    } else if (screen === SCREEN_PLAY) {
      const action = input.takeAction();
      if (action) {
        world.act(action);
        if (world.state.over) endGame();
      }
    }
    renderer.draw(world.state, screen, best, input.isFiring());
  }

  // Leaving the tab clears a half-aimed bow shot rather than leaving it armed.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) input.cancelFire();
  });

  announce('When the Mountain Calls. Press Space or click to begin the climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
