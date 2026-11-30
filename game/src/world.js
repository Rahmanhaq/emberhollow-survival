// Emberhollow's world: generation, the day-night clock, gathering, combat,
// hunger and the win condition. Pure logic over plain data — no DOM, no
// audio, no Math.random — so the same file runs in the browser and in a
// headless test, and one seed always grows the same hollow.
import {
  AXE, BEACON_BUILD_SECONDS, BOAR, CAMPFIRE_HEAL_PER_SEC, CYCLE_LEN,
  DAY_LEN, HUNGER_DRAIN_PER_SEC, NIGHT_LEN, PALISADE_HP,
  PLAYER_MAX_HP, PLAYER_MAX_HUNGER, PLAYER_RADIUS, PLAYER_SPEED, RECIPES,
  ROCK_HITS, SPEAR, STARVE_DPS, TREE_HITS, WORLD_H, WORLD_W, WOLF,
} from './config.js';
import { clamp, dist, lerp, makeRng, range, rangeInt } from './random.js';
import { pushOutOfCircle, spawnBoar, spawnWolf, updateBoar, updateWolf } from './creatures.js';
import { recipeText, tryCook, tryCraft, tryEat } from './crafting.js';

export const SHOT_SEED = 1337;

/** A fresh world, grown from one seed. */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    width: WORLD_W,
    height: WORLD_H,
    seed,
    rng,
    time: 0,
    dayIndex: 1,
    phase: 'day',
    phaseT: 0,
    daylight: 1,
    weather: { rain: false, rainStart: 0, rainEnd: 0, willRain: false },
    player: {
      x: WORLD_W / 2, y: WORLD_H / 2 + 260, face: { x: 0, y: -1 },
      hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER, speed: PLAYER_SPEED,
      swingCd: 0, swingAnim: 0, hurtCd: 0, moving: false,
      torch: false, spear: false, channeling: false, channelProgress: 0,
      inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0 },
    },
    trees: [], rocks: [], bushes: [], tufts: [], flowers: [], blades: [], pebbles: [],
    pond: { x: WORLD_W * 0.24, y: WORLD_H * 0.3, r: 130 },
    beacon: { x: WORLD_W / 2, y: 300, built: false, buildDay: 0, flame: 0 },
    campfires: [], palisades: [],
    wolves: [], boars: [],
    particles: [], floaters: [], toasts: [], events: [],
    stats: { wood: 0, stone: 0, berry: 0, fiber: 0, crafted: 0, kills: 0, damageTaken: 0, swings: 0 },
    won: false, lost: false, winTime: 0, loseReason: '',
    shake: 0, hurtFlash: 0, wolvesTonight: 0,
  };

  const farFrom = (x, y, min) => dist(x, y, world.player.x, world.player.y) > min
    && dist(x, y, world.beacon.x, world.beacon.y) > min
    && dist(x, y, world.pond.x, world.pond.y) > world.pond.r + 40;
  const scatter = (count, minPlayer, tries = 40) => {
    const spots = [];
    for (let i = 0; i < count; i += 1) {
      for (let t = 0; t < tries; t += 1) {
        const x = range(rng, 90, WORLD_W - 90);
        const y = range(rng, 90, WORLD_H - 90);
        if (farFrom(x, y, minPlayer) && spots.every((s) => dist(x, y, s.x, s.y) > 110)) { spots.push({ x, y }); break; }
      }
    }
    return spots;
  };

  for (const s of scatter(26, 130)) world.trees.push({ ...s, hp: TREE_HITS, shake: 0, sway: range(rng, 0, 6), size: range(rng, 0.9, 1.25) });
  for (const s of scatter(16, 130)) world.rocks.push({ ...s, hp: ROCK_HITS, shake: 0, size: range(rng, 0.85, 1.2), rot: range(rng, 0, 6.28) });
  for (const s of scatter(14, 110)) world.bushes.push({ ...s, charges: 2, regrow: 0, size: range(rng, 0.9, 1.2) });
  for (const s of scatter(30, 90)) world.tufts.push({ ...s, charges: 1, regrow: 0, sway: range(rng, 0, 6) });
  for (let i = 0; i < 46; i += 1) world.flowers.push({ x: range(rng, 60, WORLD_W - 60), y: range(rng, 60, WORLD_H - 60), kind: rangeInt(rng, 0, 2), sway: range(rng, 0, 6) });
  for (let i = 0; i < 320; i += 1) world.blades.push({ x: range(rng, 40, WORLD_W - 40), y: range(rng, 40, WORLD_H - 40), sway: range(rng, 0, 6), len: range(rng, 5, 11) });
  for (let i = 0; i < 60; i += 1) world.pebbles.push({ x: range(rng, 40, WORLD_W - 40), y: range(rng, 40, WORLD_H - 40), r: range(rng, 2, 5) });
  for (let i = 0; i < 3; i += 1) spawnBoar(world, range(rng, 300, WORLD_W - 300), range(rng, 300, WORLD_H - 300));

  // The creature brains call these as world methods; bind them here so the
  // logic files stay free of a circular import.
  world.hurtPlayer = (damage, source) => hurtPlayer(world, damage, source);
  world.addToast = (text) => addToast(world, text);
  world.addFloater = (x, y, text, color) => addFloater(world, x, y, text, color);
  world.burst = (x, y, kind, count) => burst(world, x, y, kind, count);
  return world;
}

/** Where the sun is: day index, phase, time inside it, light level, name. */
export function cycleInfo(world) {
  const total = world.time;
  const dayIndex = Math.floor(total / CYCLE_LEN) + 1;
  const t = total % CYCLE_LEN;
  const phase = t < DAY_LEN ? 'day' : 'night';
  const phaseT = phase === 'day' ? t : t - DAY_LEN;
  let daylight;
  let phaseName;
  if (phase === 'day') {
    daylight = phaseT < DAY_LEN - 12 ? 1 : lerp(1, 0.28, (phaseT - (DAY_LEN - 12)) / 12);
    phaseName = phaseT < 20 ? 'Morning' : phaseT < DAY_LEN - 14 ? 'Afternoon' : 'Dusk';
  } else {
    const nt = phaseT;
    daylight = nt < 8 ? lerp(0.28, 0.12, nt / 8) : nt > NIGHT_LEN - 10 ? lerp(0.12, 0.4, (nt - (NIGHT_LEN - 10)) / 10) : 0.12;
    phaseName = nt < 18 ? 'Nightfall' : nt < NIGHT_LEN - 12 ? 'Deep Night' : 'Before Dawn';
  }
  return { dayIndex, phase, phaseT, daylight, phaseName };
}

export function addToast(world, text) {
  world.toasts.push({ text, life: 3.2 });
  if (world.toasts.length > 3) world.toasts.shift();
}

export function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color: color ?? '#fff', life: 1.1 });
}

export function burst(world, x, y, kind, count) {
  for (let i = 0; i < count; i += 1) {
    if (world.particles.length > 420) return;
    const a = range(world.rng, 0, Math.PI * 2);
    const speed = range(world.rng, 30, 130);
    world.particles.push({
      kind, x, y,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30,
      life: range(world.rng, 0.4, 0.9), maxLife: 0.9,
      size: range(world.rng, 2, 5),
    });
  }
}

/** Damage the player, with a short invulnerability window after each hit. */
export function hurtPlayer(world, damage, source) {
  const player = world.player;
  if (world.won || world.lost || player.hurtCd > 0) return;
  player.hp -= damage;
  player.hurtCd = 0.5;
  world.stats.damageTaken += damage;
  world.hurtFlash = 1;
  world.shake = Math.max(world.shake, 7);
  world.events.push({ sound: 'hurt' });
  addFloater(world, player.x, player.y - 34, `-${damage}`, '#ff6b6b');
  if (player.hp <= 0) {
    player.hp = 0;
    world.lost = true;
    world.loseReason = `Taken by ${source}.`;
    world.events.push({ sound: 'lose' });
  }
}

function nearestCampfire(world, x, y, maxD) {
  let best = null;
  let bestD = maxD;
  for (const fire of world.campfires) {
    const d = dist(x, y, fire.x, fire.y);
    if (d < bestD) { best = fire; bestD = d; }
  }
  return best;
}

function swingAt(world) {
  const player = world.player;
  const weapon = player.spear ? SPEAR : AXE;
  player.swingCd = weapon.cooldown;
  player.swingAnim = 0.22;
  world.stats.swings += 1;
  world.events.push({ sound: 'chop' });
  const fx = player.face.x;
  const fy = player.face.y;
  let hitSomething = false;
  const inArc = (tx, ty, radius) => {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d > weapon.range + radius || d === 0) return false;
    const dot = (dx * fx + dy * fy) / d;
    return Math.acos(clamp(dot, -1, 1)) <= weapon.arc / 2;
  };

  for (const tree of world.trees) {
    if (tree.hp <= 0 || !inArc(tree.x, tree.y, 24)) continue;
    hitSomething = true;
    tree.hp -= 1;
    tree.shake = 1;
    player.inv.wood += 1;
    world.stats.wood += 1;
    addFloater(world, tree.x, tree.y - 40, '+1 Wood', '#ffb347');
    burst(world, tree.x, tree.y - 10, 'chip', 6);
    if (tree.hp <= 0) { addFloater(world, tree.x, tree.y - 58, 'Tree felled', '#ffd27d'); burst(world, tree.x, tree.y, 'chip', 12); }
  }
  for (const rock of world.rocks) {
    if (rock.hp <= 0 || !inArc(rock.x, rock.y, 24)) continue;
    hitSomething = true;
    rock.hp -= 1;
    rock.shake = 1;
    player.inv.stone += 1;
    world.stats.stone += 1;
    addFloater(world, rock.x, rock.y - 36, '+1 Stone', '#cfd6e4');
    burst(world, rock.x, rock.y - 8, 'stone', 6);
    if (rock.hp <= 0) { addFloater(world, rock.x, rock.y - 54, 'Rock broken', '#e8ecf4'); burst(world, rock.x, rock.y, 'stone', 12); }
  }
  for (const wolf of world.wolves) {
    if (!inArc(wolf.x, wolf.y, WOLF.radius)) continue;
    hitSomething = true;
    wolf.hp -= weapon.damage;
    wolf.flash = 0.18;
    const d = dist(wolf.x, wolf.y, player.x, player.y) || 1;
    wolf.x += ((wolf.x - player.x) / d) * 22;
    wolf.y += ((wolf.y - player.y) / d) * 22;
    addFloater(world, wolf.x, wolf.y - 26, `-${weapon.damage}`, '#ffd166');
    burst(world, wolf.x, wolf.y, 'hit', 7);
    world.events.push({ sound: 'wolfHit' });
  }
  for (const boar of world.boars) {
    if (!inArc(boar.x, boar.y, BOAR.radius)) continue;
    hitSomething = true;
    boar.hp -= weapon.damage;
    boar.flash = 0.18;
    const d = dist(boar.x, boar.y, player.x, player.y) || 1;
    boar.x += ((boar.x - player.x) / d) * 22;
    boar.y += ((boar.y - player.y) / d) * 22;
    addFloater(world, boar.x, boar.y - 30, `-${weapon.damage}`, '#ffd166');
    burst(world, boar.x, boar.y, 'hit', 7);
    world.events.push({ sound: 'wolfHit' });
  }
  if (!hitSomething) world.events.push({ sound: 'chop' });
}

function handleInteract(world, input, dt) {
  const player = world.player;
  const fire = nearestCampfire(world, player.x, player.y, 120);
  if (fire && input.pressed.has('KeyE')) {
    const result = tryCook(player);
    addToast(world, result.message);
    if (result.ok) world.events.push({ sound: 'cook' });
    return;
  }
  const siteD = dist(player.x, player.y, world.beacon.x, world.beacon.y);
  if (siteD < 110 && !world.beacon.built) {
    if (!input.interactHeld) { player.channeling = false; return; }
    const recipe = RECIPES.beacon;
    const afford = player.inv.wood >= recipe.wood && player.inv.stone >= recipe.stone;
    if (!afford) {
      addToast(world, `The beacon needs ${recipeText(recipe)}.`);
      player.channeling = false;
      return;
    }
    player.channeling = true;
    player.channelProgress += dt;
    return;
  }
  player.channeling = false;
}

function finishBeaconChannel(world) {
  const player = world.player;
  player.inv.wood -= RECIPES.beacon.wood;
  player.inv.stone -= RECIPES.beacon.stone;
  player.channeling = false;
  player.channelProgress = 0;
  world.beacon.built = true;
  world.beacon.buildDay = world.dayIndex;
  world.events.push({ sound: 'beaconLit' });
  addToast(world, 'The beacon burns! Survive until dawn.');
  burst(world, world.beacon.x, world.beacon.y - 20, 'ember', 26);
}

function spawnNightWolves(world) {
  const count = 1 + world.dayIndex; // night 1: two wolves, then one more each night
  world.wolvesTonight = count;
  for (let i = 0; i < count; i += 1) {
    const angle = range(world.rng, 0, Math.PI * 2);
    const radius = range(world.rng, 560, 720);
    const x = clamp(world.player.x + Math.cos(angle) * radius, 40, WORLD_W - 40);
    const y = clamp(world.player.y + Math.sin(angle) * radius, 40, WORLD_H - 40);
    spawnWolf(world, x, y);
  }
  addToast(world, 'Night falls — gloomwolves stir in the dark.');
  world.events.push({ sound: 'howl' });
}

/** The objective line the HUD shows. */
export function getObjective(world) {
  if (world.won) return 'The beacon burns — dawn breaks over Emberhollow.';
  if (!world.beacon.built) {
    return `Build the Beacon at the stone circle — Wood ${world.player.inv.wood}/10 · Stone ${world.player.inv.stone}/6`;
  }
  return 'Beacon lit! Survive until dawn.';
}

/**
 * Advance the world one step. `input` is the frame's control state:
 * moveX/moveY (-1..1), swingHeld, pressed (edge-triggered codes),
 * interactHeld, aimX/aimY in world coordinates, mouseActive.
 */
export function stepWorld(world, input, dt) {
  if (world.won || world.lost) return;
  const player = world.player;
  const prev = cycleInfo(world);
  world.time += dt;
  const info = cycleInfo(world);
  world.dayIndex = info.dayIndex;
  world.phase = info.phase;
  world.phaseT = info.phaseT;
  world.daylight = info.daylight;

  // Day/night transitions.
  if (prev.phase !== info.phase) {
    if (info.phase === 'night') {
      spawnNightWolves(world);
    } else {
      addToast(world, 'Dawn breaks — you survived the night.');
      for (const wolf of world.wolves) { wolf.state = 'flee'; wolf.stateT = 8; }
      if (world.beacon.built && info.dayIndex > world.beacon.buildDay) {
        world.won = true;
        world.winTime = world.time;
        world.events.push({ sound: 'win' });
      }
    }
  }
  // Rain is decided at each dawn: some days it pours.
  if (info.phase === 'day' && info.phaseT < dt && info.dayIndex >= 2) {
    world.weather.willRain = world.rng() < 0.35;
    world.weather.rainStart = range(world.rng, 5, 30);
    world.weather.rainEnd = world.weather.rainStart + range(world.rng, 20, 40);
  }
  const cycleT = world.time % CYCLE_LEN;
  world.weather.rain = world.weather.willRain
    && cycleT >= world.weather.rainStart && cycleT < world.weather.rainEnd;

  // Aim and movement.
  if (input.mouseActive) {
    const dx = input.aimX - player.x;
    const dy = input.aimY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) { player.face.x = dx / d; player.face.y = dy / d; }
  }
  const moveLen = Math.hypot(input.moveX, input.moveY);
  player.moving = moveLen > 0.1;
  if (player.moving) {
    const speed = world.weather.rain ? player.speed * 0.92 : player.speed;
    const nx = input.moveX / (moveLen || 1);
    const ny = input.moveY / (moveLen || 1);
    player.x += nx * speed * dt;
    player.y += ny * speed * dt;
    if (!input.mouseActive) { player.face.x = nx; player.face.y = ny; }
  }
  player.x = clamp(player.x, 24, WORLD_W - 24);
  player.y = clamp(player.y, 24, WORLD_H - 24);

  // Solid things: trees, rocks, campfires, palisades, the pond, the beacon ring.
  for (const tree of world.trees) if (tree.hp > 0) pushOutOfCircle(player, PLAYER_RADIUS, tree.x, tree.y, 22);
  for (const rock of world.rocks) if (rock.hp > 0) pushOutOfCircle(player, PLAYER_RADIUS, rock.x, rock.y, 22);
  for (const fire of world.campfires) pushOutOfCircle(player, PLAYER_RADIUS, fire.x, fire.y, 20);
  for (const wall of world.palisades) pushOutOfCircle(player, PLAYER_RADIUS, wall.x, wall.y, 24);
  pushOutOfCircle(player, PLAYER_RADIUS, world.pond.x, world.pond.y, world.pond.r);
  pushOutOfCircle(player, PLAYER_RADIUS, world.beacon.x, world.beacon.y, 30);

  // Swinging the tool.
  player.swingCd = Math.max(0, player.swingCd - dt);
  player.swingAnim = Math.max(0, player.swingAnim - dt);
  player.hurtCd = Math.max(0, player.hurtCd - dt);
  if ((input.swingHeld || input.swingPressed) && player.swingCd <= 0) swingAt(world);

  // Crafting keys.
  if (input.pressed.has('Digit1')) { const r = tryCraft(player, 'torch'); addToast(world, r.message); if (r.ok) { world.stats.crafted += 1; world.events.push({ sound: 'craft' }); } }
  if (input.pressed.has('Digit2')) {
    const r = tryCraft(player, 'campfire', () => {
      const x = clamp(player.x + player.face.x * 48, 40, WORLD_W - 40);
      const y = clamp(player.y + player.face.y * 48, 40, WORLD_H - 40);
      world.campfires.push({ x, y, flame: range(world.rng, 0, 6) });
    });
    addToast(world, r.message); if (r.ok) { world.stats.crafted += 1; world.events.push({ sound: 'craft' }); }
  }
  if (input.pressed.has('Digit3')) { const r = tryCraft(player, 'spear'); addToast(world, r.message); if (r.ok) { world.stats.crafted += 1; world.events.push({ sound: 'craft' }); } }
  if (input.pressed.has('Digit4')) {
    const r = tryCraft(player, 'palisade', () => {
      const x = clamp(player.x + player.face.x * 50, 40, WORLD_W - 40);
      const y = clamp(player.y + player.face.y * 50, 40, WORLD_H - 40);
      world.palisades.push({ x, y, hp: PALISADE_HP });
    });
    addToast(world, r.message); if (r.ok) { world.stats.crafted += 1; world.events.push({ sound: 'craft' }); }
  }
  if (input.pressed.has('KeyF')) { const r = tryEat(player); addToast(world, r.message); if (r.ok) world.events.push({ sound: 'eat' }); }

  // Hold E at the beacon site to raise the beacon.
  handleInteract(world, input, dt);
  if (player.channeling && player.channelProgress >= BEACON_BUILD_SECONDS) finishBeaconChannel(world);

  // Walk-over gathering: berries and fibre.
  for (const bush of world.bushes) {
    if (bush.charges <= 0) { bush.regrow -= dt; if (bush.regrow <= 0) { bush.charges = 2; } continue; }
    if (dist(player.x, player.y, bush.x, bush.y) < 34) {
      bush.charges -= 1;
      if (bush.charges === 0) bush.regrow = 45;
      player.inv.berry += 2;
      world.stats.berry += 2;
      addFloater(world, bush.x, bush.y - 30, '+2 Berries', '#ff8fa3');
      burst(world, bush.x, bush.y, 'spark', 6);
      world.events.push({ sound: 'pickup' });
    }
  }
  for (const tuft of world.tufts) {
    if (tuft.charges <= 0) { tuft.regrow -= dt; if (tuft.regrow <= 0) { tuft.charges = 1; } continue; }
    if (dist(player.x, player.y, tuft.x, tuft.y) < 30) {
      tuft.charges -= 1;
      if (tuft.charges === 0) tuft.regrow = 30;
      player.inv.fiber += 1;
      world.stats.fiber += 1;
      addFloater(world, tuft.x, tuft.y - 24, '+1 Fibre', '#d8f7a0');
      burst(world, tuft.x, tuft.y, 'spark', 4);
      world.events.push({ sound: 'pickup' });
    }
  }

  // Hunger, starvation, and the campfire's warmth.
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN_PER_SEC * dt);
  if (player.hunger <= 0) {
    player.hp -= STARVE_DPS * dt;
    if (player.hp <= 0) {
      player.hp = 0;
      world.lost = true;
      world.loseReason = 'Starved in the hollow.';
      world.events.push({ sound: 'lose' });
    }
  }
  const nearFire = nearestCampfire(world, player.x, player.y, 110);
  if (nearFire && player.hp > 0 && player.hp < PLAYER_MAX_HP) {
    player.hp = Math.min(PLAYER_MAX_HP, player.hp + CAMPFIRE_HEAL_PER_SEC * dt);
    if (world.rng() < dt * 2) burst(world, player.x, player.y - 20, 'heal', 1);
  }

  // Creatures.
  for (const wolf of [...world.wolves]) updateWolf(world, wolf, dt);
  for (const boar of [...world.boars]) updateBoar(world, boar, dt);
  for (const wolf of [...world.wolves]) {
    if (wolf.hp <= 0) {
      world.wolves.splice(world.wolves.indexOf(wolf), 1);
      world.stats.kills += 1;
      addFloater(world, wolf.x, wolf.y - 26, 'Gloomwolf down!', '#ffd166');
      burst(world, wolf.x, wolf.y, 'hit', 12);
    } else if (world.phase === 'day' && dist(wolf.x, wolf.y, player.x, player.y) > 820) {
      world.wolves.splice(world.wolves.indexOf(wolf), 1);
    }
  }
  for (const boar of [...world.boars]) {
    if (boar.hp <= 0) {
      world.boars.splice(world.boars.indexOf(boar), 1);
      world.stats.kills += 1;
      addFloater(world, boar.x, boar.y - 30, 'Thornboar down!', '#ffd166');
      burst(world, boar.x, boar.y, 'hit', 12);
    }
  }
  if (world.boars.length < 3 && world.phase === 'day' && world.rng() < dt * 0.02) {
    const angle = range(world.rng, 0, Math.PI * 2);
    spawnBoar(world, clamp(player.x + Math.cos(angle) * 700, 60, WORLD_W - 60), clamp(player.y + Math.sin(angle) * 700, 60, WORLD_H - 60));
  }

  // Regrowing nodes and shaking trees settle.
  for (const tree of world.trees) tree.shake = Math.max(0, tree.shake - dt * 3);
  for (const rock of world.rocks) rock.shake = Math.max(0, rock.shake - dt * 3);

  // Fire embers, fireflies, rain and drifting leaves.
  for (const fire of world.campfires) if (world.rng() < dt * 7) burst(world, fire.x, fire.y - 6, 'ember', 1);
  if (world.beacon.built && world.rng() < dt * 12) burst(world, world.beacon.x, world.beacon.y - 16, 'ember', 1);
  if (world.phase === 'night' && world.rng() < dt * 6) {
    const bush = world.bushes[Math.floor(world.rng() * world.bushes.length)];
    world.particles.push({ kind: 'firefly', x: bush.x + range(world.rng, -40, 40), y: bush.y + range(world.rng, -40, 40), vx: range(world.rng, -12, 12), vy: range(world.rng, -12, 12), life: range(world.rng, 1.5, 3), maxLife: 3, size: 3 });
  }
  if (world.weather.rain) {
    for (let i = 0; i < 3; i += 1) {
      world.particles.push({ kind: 'rain', x: player.x + range(world.rng, -680, 680), y: player.y + range(world.rng, -420, 420), vx: -60, vy: 820, life: 0.55, maxLife: 0.55, size: 2 });
    }
  }
  if (world.phase === 'day' && world.rng() < dt * 1.5) {
    const tree = world.trees[Math.floor(world.rng() * world.trees.length)];
    if (tree.hp > 0) world.particles.push({ kind: 'leaf', x: tree.x, y: tree.y - 20, vx: range(world.rng, -20, 20), vy: range(world.rng, 14, 30), life: range(world.rng, 2, 4), maxLife: 4, size: 4 });
  }

  // Particles, floaters, toasts and screen shake settle.
  for (const p of [...world.particles]) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'ember') p.vy -= 26 * dt;
    if (p.kind === 'leaf') p.vx += Math.sin(world.time * 3 + p.x * 0.05) * 12 * dt;
    if (p.life <= 0) world.particles.splice(world.particles.indexOf(p), 1);
  }
  for (const f of [...world.floaters]) { f.life -= dt; f.y -= 26 * dt; if (f.life <= 0) world.floaters.splice(world.floaters.indexOf(f), 1); }
  for (const t of [...world.toasts]) { t.life -= dt; if (t.life <= 0) world.toasts.splice(world.toasts.indexOf(t), 1); }
  world.shake = Math.max(0, world.shake - dt * 22);
  world.hurtFlash = Math.max(0, world.hurtFlash - dt * 2.2);
}
