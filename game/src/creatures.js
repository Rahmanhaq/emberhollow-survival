// Gloomwolves and thornboars: the hollow's threats. Wolves hunt at night and
// fear light; boars wander by day and charge anything that crowds them.
// Both files only move numbers around — sounds and flashes go out through
// world.events, so this logic runs unchanged in a headless test.
import { BOAR, LIGHT_RADIUS, PALISADE_HP, WOLF, WOLF_LIGHT_FLEE, WOLF_TORCH_KEEP_AWAY } from './config.js';
import { clamp, dist, range } from './random.js';

/** Push a moving circle out of a solid circle; returns true when they overlapped. */
export function pushOutOfCircle(mover, radius, ox, oy, oradius) {
  const d = dist(mover.x, mover.y, ox, oy);
  const min = radius + oradius;
  if (d >= min || d === 0) return false;
  const push = (min - d) / d;
  mover.x += (mover.x - ox) * push;
  mover.y += (mover.y - oy) * push;
  return true;
}

export function spawnWolf(world, x, y) {
  const wolf = { kind: 'wolf', x, y, hp: WOLF.hp, state: 'stalk', stateT: 0, attackCd: 0, circleDir: world.rng() > 0.5 ? 1 : -1, palisadeT: 0, flash: 0, walkPhase: range(world.rng, 0, 6) };
  world.wolves.push(wolf);
  return wolf;
}

export function spawnBoar(world, x, y) {
  const boar = { kind: 'boar', x, y, hp: BOAR.hp, state: 'wander', stateT: range(world.rng, 1, 3), dirX: range(world.rng, -1, 1), dirY: range(world.rng, -1, 1), chargeX: 0, chargeY: 0, cooldown: 0, flash: 0, walkPhase: range(world.rng, 0, 6) };
  world.boars.push(boar);
  return boar;
}

function nearestLight(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const fire of world.campfires) {
    const d = dist(x, y, fire.x, fire.y);
    if (d < LIGHT_RADIUS.campfire && d < bestD) { best = fire; bestD = d; }
  }
  if (world.beacon.built) {
    const d = dist(x, y, world.beacon.x, world.beacon.y);
    if (d < LIGHT_RADIUS.beacon && d < bestD) { best = world.beacon; bestD = d; }
  }
  return best;
}

function moveToward(creature, tx, ty, speed, dt) {
  const d = dist(creature.x, creature.y, tx, ty);
  if (d === 0) return;
  creature.x += ((tx - creature.x) / d) * speed * dt;
  creature.y += ((ty - creature.y) / d) * speed * dt;
  creature.walkPhase += dt * 9;
}

function moveAway(creature, tx, ty, speed, dt) {
  const d = dist(creature.x, creature.y, tx, ty);
  if (d === 0) { creature.x += speed * dt; return; }
  creature.x += ((creature.x - tx) / d) * speed * dt;
  creature.y += ((creature.y - ty) / d) * speed * dt;
  creature.walkPhase += dt * 9;
}

/** One wolf's brain, run every step. */
export function updateWolf(world, wolf, dt) {
  const player = world.player;
  wolf.attackCd = Math.max(0, wolf.attackCd - dt);
  wolf.flash = Math.max(0, wolf.flash - dt);
  const d = dist(wolf.x, wolf.y, player.x, player.y);

  if (wolf.state === 'flee') {
    wolf.stateT -= dt;
    moveAway(wolf, player.x, player.y, WOLF.speed * 1.15, dt);
    if (wolf.stateT <= 0) wolf.state = 'stalk';
    return;
  }

  // Strong light (a campfire or the beacon) drives wolves back.
  const light = nearestLight(world, wolf.x, wolf.y);
  if (light) {
    wolf.state = 'flee';
    wolf.stateT = 1.2;
    moveAway(wolf, light.x, light.y, WOLF.speed * 1.1, dt);
    return;
  }

  // A lit torch keeps them circling instead of closing in.
  if (player.torch && d < WOLF_TORCH_KEEP_AWAY) {
    wolf.state = 'circle';
    const angle = Math.atan2(wolf.y - player.y, wolf.x - player.x) + wolf.circleDir * dt * 1.4;
    const target = WOLF_TORCH_KEEP_AWAY + 18;
    const tx = player.x + Math.cos(angle) * target;
    const ty = player.y + Math.sin(angle) * target;
    moveToward(wolf, tx, ty, WOLF.speed * 0.7, dt);
    return;
  }

  if (d > 40) {
    wolf.state = 'chase';
    moveToward(wolf, player.x, player.y, WOLF.speed, dt);
  } else if (wolf.attackCd <= 0) {
    wolf.state = 'attack';
    wolf.attackCd = WOLF.attackCooldown;
    world.hurtPlayer(WOLF.damage, 'a gloomwolf');
    const kd = dist(wolf.x, wolf.y, player.x, player.y) || 1;
    player.x += ((player.x - wolf.x) / kd) * 26;
    player.y += ((player.y - wolf.y) / kd) * 26;
    player.x = clamp(player.x, 20, world.width - 20);
    player.y = clamp(player.y, 20, world.height - 20);
  }

  // Palisades are solid: wolves slide around them, and chew through a log
  // when the player hides behind one for too long.
  for (const wall of world.palisades) {
    if (pushOutOfCircle(wolf, WOLF.radius, wall.x, wall.y, 26)) {
      if (d < 110) {
        wolf.palisadeT += dt;
        if (wolf.palisadeT > 1.5) {
          wolf.palisadeT = 0;
          wall.hp -= 6;
          world.events.push({ sound: 'chop' });
          world.addFloater(wall.x, wall.y - 30, 'Crack!', '#ffb347');
          if (wall.hp <= 0) {
            world.palisades.splice(world.palisades.indexOf(wall), 1);
            world.addToast('A palisade was torn down!');
            world.burst(wall.x, wall.y, 'chip', 10);
          }
        }
      }
    }
  }
}

/** One boar's brain, run every step. */
export function updateBoar(world, boar, dt) {
  const player = world.player;
  boar.cooldown = Math.max(0, boar.cooldown - dt);
  boar.flash = Math.max(0, boar.flash - dt);
  boar.stateT -= dt;
  const d = dist(boar.x, boar.y, player.x, player.y);

  if (boar.state === 'wander') {
    if (boar.stateT <= 0) {
      boar.stateT = range(world.rng, 2, 4);
      const a = range(world.rng, 0, Math.PI * 2);
      boar.dirX = Math.cos(a);
      boar.dirY = Math.sin(a);
    }
    boar.x += boar.dirX * BOAR.speed * dt;
    boar.y += boar.dirY * BOAR.speed * dt;
    boar.walkPhase += dt * 6;
    boar.x = clamp(boar.x, 30, world.width - 30);
    boar.y = clamp(boar.y, 30, world.height - 30);
    if (d < 110 && boar.cooldown <= 0) {
      boar.state = 'telegraph';
      boar.stateT = 0.6;
      world.events.push({ sound: 'boarSnort' });
    }
    return;
  }

  if (boar.state === 'telegraph') {
    // Pawing the ground: the warning before the charge.
    if (boar.stateT <= 0) {
      boar.state = 'charge';
      boar.stateT = 0.7;
      const dd = d || 1;
      boar.chargeX = (player.x - boar.x) / dd;
      boar.chargeY = (player.y - boar.y) / dd;
    }
    return;
  }

  if (boar.state === 'charge') {
    boar.x += boar.chargeX * BOAR.chargeSpeed * dt;
    boar.y += boar.chargeY * BOAR.chargeSpeed * dt;
    boar.walkPhase += dt * 14;
    boar.x = clamp(boar.x, 30, world.width - 30);
    boar.y = clamp(boar.y, 30, world.height - 30);
    if (d < BOAR.radius + 18) {
      world.hurtPlayer(BOAR.damage, 'a thornboar');
      const dd = d || 1;
      player.x += ((player.x - boar.x) / dd) * 30;
      player.y += ((player.y - boar.y) / dd) * 30;
      player.x = clamp(player.x, 20, world.width - 20);
      player.y = clamp(player.y, 20, world.height - 20);
      boar.state = 'recover';
      boar.stateT = 1.4;
      boar.cooldown = 4;
    } else if (boar.stateT <= 0) {
      boar.state = 'recover';
      boar.stateT = 1.5;
      boar.cooldown = 4;
    }
    return;
  }

  // recover: standing still, catching its breath.
  if (boar.stateT <= 0) boar.state = 'wander';
}

export { PALISADE_HP };
