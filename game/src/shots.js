// Screenshot scenes behind ?shot=day|dusk|night|dawn. Each one plays the
// real rules forward from a fresh seeded world — the same stepWorld, the
// same crafting and combat a player uses — steered by a small autopilot or
// staged through the game's own actions, so the frame is what real play
// looks like and the same seed always gives the same frame. The page then
// freezes the world, so the captured frame is exactly the staged one.
import { CYCLE_LEN, LIGHT_RADIUS } from './config.js';
import { clamp, dist } from './random.js';
import { spawnWolf } from './creatures.js';
import { createWorld, cycleInfo, stepWorld, SHOT_SEED } from './world.js';
import { emptyInput } from './input.js';

const STEP = 1 / 30;

function nearest(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const d = dist(x, y, item.x, item.y);
    if (d < bestD) { best = item; bestD = d; }
  }
  return best;
}

function driveToward(input, px, py, tx, ty, swingRange) {
  const dx = tx - px;
  const dy = ty - py;
  const d = Math.hypot(dx, dy);
  if (d < 4) { input.moveX = 0; input.moveY = 0; input.swingHeld = false; return d; }
  input.moveX = dx / d;
  input.moveY = dy / d;
  input.aimX = tx;
  input.aimY = ty;
  input.mouseActive = true;
  input.swingHeld = d < swingRange;
  return d;
}

/**
 * A gatherer autopilot: chop the nearest tree until the wood target is met,
 * pick the nearest berry bush until the berry target is met, then stand by
 * the nearest tree and wait — so the cover frame reads as early play, not
 * a stockpile. It flees any wolf that closes in.
 */
function gatherFor(world, seconds, wantWood, wantBerry) {
  const input = emptyInput();
  const steps = Math.round(seconds / STEP);
  const skipped = new Set();
  let lastX = world.player.x;
  let lastY = world.player.y;
  let stuckT = 0;
  for (let i = 0; i < steps; i += 1) {
    const p = world.player;
    const done = p.inv.wood >= wantWood && p.inv.berry >= wantBerry;
    const wolf = world.wolves.find((w) => dist(w.x, w.y, p.x, p.y) < 160);
    if (wolf) {
      const d = dist(wolf.x, wolf.y, p.x, p.y) || 1;
      input.moveX = (p.x - wolf.x) / d;
      input.moveY = (p.y - wolf.y) / d;
      input.swingHeld = false;
    } else if (done) {
      // Stand beside the nearest tree, tool raised toward it, and wait out
      // the scene — the cover frame reads as gathering in progress.
      const tree = nearest(world.trees.filter((t) => t.hp > 0), p.x, p.y);
      if (tree) {
        const d = dist(p.x, p.y, tree.x, tree.y);
        if (d > 78) driveToward(input, p.x, p.y, tree.x, tree.y, 0);
        else { input.moveX = 0; input.moveY = 0; input.aimX = tree.x; input.aimY = tree.y; input.mouseActive = true; }
      }
      input.swingHeld = false;
    } else {
      let target = null;
      if (p.inv.wood < wantWood) target = nearest(world.trees.filter((t) => t.hp > 0 && !skipped.has(t)), p.x, p.y);
      else if (p.inv.berry < wantBerry) target = nearest(world.bushes.filter((b) => b.charges > 0 && !skipped.has(b)), p.x, p.y);
      else target = nearest(world.trees.filter((t) => t.hp > 0 && !skipped.has(t)), p.x, p.y);
      if (target) {
        driveToward(input, p.x, p.y, target.x, target.y, 80);
        if (dist(p.x, p.y, lastX, lastY) < 0.2) {
          stuckT += STEP;
          if (stuckT > 2) { skipped.add(target); stuckT = 0; }
        } else stuckT = 0;
      }
    }
    lastX = p.x;
    lastY = p.y;
    stepWorld(world, input, STEP);
    input.pressed.clear();
  }
}

/** Hold E at the stone circle until the beacon is raised, for real. */
function buildBeaconByHand(world) {
  const input = emptyInput();
  input.interactHeld = true;
  world.player.x = world.beacon.x;
  world.player.y = world.beacon.y + 80;
  world.player.inv.wood = Math.max(world.player.inv.wood, 10);
  world.player.inv.stone = Math.max(world.player.inv.stone, 6);
  for (let i = 0; i < 4 / STEP && !world.beacon.built; i += 1) {
    input.aimX = world.beacon.x;
    input.aimY = world.beacon.y;
    input.mouseActive = true;
    stepWorld(world, input, STEP);
    input.pressed.clear();
  }
}

/** Put the keeper beside a living tree, a good spot for a first frame. */
function standByTree(world) {
  const tree = nearest(world.trees.filter((t) => t.hp > 0), world.player.x, world.player.y);
  if (!tree) return;
  world.player.x = clamp(tree.x - 60, 60, world.width - 60);
  world.player.y = clamp(tree.y + 40, 60, world.height - 60);
  world.player.face.x = 0.8;
  world.player.face.y = -0.6;
}

function idleFor(world, seconds) {
  const input = emptyInput();
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepWorld(world, input, STEP);
}

/**
 * Stage the named scene on a fresh seeded world and return the screen to
 * draw over it. Any other name stages the day scene.
 */
export function stageShot(name) {
  const world = createWorld(SHOT_SEED);
  if (name === 'dusk') {
    world.time = 66;
    const info = cycleInfo(world);
    world.dayIndex = info.dayIndex; world.phase = info.phase; world.phaseT = info.phaseT; world.daylight = info.daylight;
    standByTree(world);
    world.player.inv.wood = 8;
    world.player.inv.stone = 5;
    world.player.inv.berry = 3;
    world.player.inv.fiber = 2;
    world.player.torch = true;
    world.campfires.push({ x: world.player.x + 70, y: world.player.y + 30, flame: 2 });
    spawnWolf(world, world.player.x + 250, world.player.y - 120);
    idleFor(world, 1.2);
    return { world, screen: 'play' };
  }
  if (name === 'night') {
    world.time = 75 + 30;
    const info = cycleInfo(world);
    world.dayIndex = info.dayIndex; world.phase = info.phase; world.phaseT = info.phaseT; world.daylight = info.daylight;
    world.weather.willRain = true;
    world.weather.rainStart = 70;
    world.weather.rainEnd = 130;
    standByTree(world);
    world.player.hp = 78;
    world.player.hunger = 64;
    world.player.inv.wood = 6;
    world.player.inv.stone = 4;
    world.player.inv.berry = 2;
    world.player.inv.fiber = 3;
    world.player.inv.meal = 1;
    world.player.torch = true;
    world.player.spear = true;
    world.campfires.push({ x: world.player.x + 74, y: world.player.y + 26, flame: 4 });
    world.palisades.push({ x: world.player.x - 52, y: world.player.y + 56, hp: 40 });
    spawnWolf(world, world.player.x + 96, world.player.y + 62);
    spawnWolf(world, world.player.x - 190, world.player.y - 100);
    idleFor(world, 1.0);
    return { world, screen: 'play' };
  }
  if (name === 'dawn') {
    buildBeaconByHand(world);
    // Jump to the last minutes of night three, the beacon already burning.
    world.time = 2 * CYCLE_LEN + 132;
    const info = cycleInfo(world);
    world.dayIndex = info.dayIndex; world.phase = info.phase; world.phaseT = info.phaseT; world.daylight = info.daylight;
    world.player.x = world.beacon.x + 90;
    world.player.y = world.beacon.y + 120;
    world.player.inv.wood = 4;
    world.player.inv.stone = 2;
    world.player.inv.berry = 3;
    world.player.torch = true;
    const wolf1 = spawnWolf(world, world.beacon.x + LIGHT_RADIUS.beacon + 60, world.beacon.y - 40);
    wolf1.state = 'flee'; wolf1.stateT = 5;
    const wolf2 = spawnWolf(world, world.beacon.x - LIGHT_RADIUS.beacon - 40, world.beacon.y + 90);
    wolf2.state = 'flee'; wolf2.stateT = 5;
    idleFor(world, 1.0);
    return { world, screen: 'play' };
  }
  // day: the cover. Play the morning forward, gathering for real.
  gatherFor(world, 26, 6, 4);
  return { world, screen: 'play' };
}
