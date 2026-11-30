// Drawing: the hollow itself, its creatures, the day-night light, weather
// and the HUD. Everything is drawn with canvas paths from the world data —
// no images, no fonts from the network — so the screenshots are renders of
// the game's own code and nothing else.
import { LIGHT_RADIUS } from './config.js';
import { clamp, lerp } from './random.js';
import { getObjective } from './world.js';

/** Camera top-left for the player, clamped to the world, plus shake. */
export function cameraFor(world, viewW, viewH) {
  const shakeX = world.shake > 0 ? Math.sin(world.time * 61) * world.shake * 0.4 : 0;
  const shakeY = world.shake > 0 ? Math.cos(world.time * 57) * world.shake * 0.4 : 0;
  return {
    x: clamp(world.player.x - viewW / 2 + shakeX, 0, world.width - viewW),
    y: clamp(world.player.y - viewH / 2 + shakeY, 0, world.height - viewH),
  };
}

function inView(camera, viewW, viewH, x, y, margin) {
  return x > camera.x - margin && x < camera.x + viewW + margin && y > camera.y - margin && y < camera.y + viewH + margin;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 12, 24, 0.58)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 210, 125, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) { rr(ctx, x + 1, y + 1, Math.max(4, (w - 2) * clamp(frac, 0, 1)), h - 2, 4); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = '600 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
}

function flame(ctx, x, y, size, t, seed) {
  const flick = 1 + Math.sin(t * 13 + seed) * 0.12 + Math.sin(t * 29 + seed * 2) * 0.06;
  ctx.fillStyle = '#e85d1f';
  ctx.beginPath();
  ctx.ellipse(x, y - size * 0.45 * flick, size * 0.62, size * 0.72 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.ellipse(x, y - size * 0.38 * flick, size * 0.42, size * 0.5 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.ellipse(x, y - size * 0.3 * flick, size * 0.22, size * 0.3 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
}

// The lighting canvas is kept between frames: darkness is painted on it,
// then radial holes are punched out where the lights are.
let lightCanvas = null;
let lightCtx = null;

function drawLighting(ctx, world, camera, viewW, viewH) {
  if (!lightCanvas) { lightCanvas = document.createElement('canvas'); lightCtx = lightCanvas.getContext('2d'); }
  if (lightCanvas.width !== viewW || lightCanvas.height !== viewH) { lightCanvas.width = viewW; lightCanvas.height = viewH; }
  const lc = lightCtx;
  lc.clearRect(0, 0, viewW, viewH);
  lc.globalCompositeOperation = 'source-over';
  const darkness = (1 - world.daylight) * 0.88;
  if (darkness <= 0.01) return;
  lc.fillStyle = `rgba(7, 10, 32, ${darkness.toFixed(3)})`;
  lc.fillRect(0, 0, viewW, viewH);
  lc.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, radius) => {
    const sx = wx - camera.x;
    const sy = wy - camera.y;
    if (sx < -radius || sx > viewW + radius || sy < -radius || sy > viewH + radius) return;
    const g = lc.createRadialGradient(sx, sy, radius * 0.12, sx, sy, radius);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(sx, sy, radius, 0, Math.PI * 2);
    lc.fill();
  };
  const rainDim = world.weather.rain ? 0.8 : 1;
  punch(world.player.x, world.player.y, LIGHT_RADIUS.lantern * rainDim);
  if (world.player.torch) punch(world.player.x, world.player.y, LIGHT_RADIUS.torch * rainDim);
  for (const fire of world.campfires) punch(fire.x, fire.y, LIGHT_RADIUS.campfire);
  if (world.beacon.built) punch(world.beacon.x, world.beacon.y, LIGHT_RADIUS.beacon);
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawTree(ctx, tree, t) {
  const sway = Math.sin(t * 1.1 + tree.sway) * 2;
  const shakeX = tree.shake > 0 ? Math.sin(t * 40) * tree.shake * 3 : 0;
  const x = tree.x + shakeX;
  const y = tree.y;
  const s = tree.size;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 10 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(x - 5 * s, y - 26 * s, 10 * s, 30 * s);
  ctx.fillStyle = '#d96f1e';
  ctx.beginPath(); ctx.arc(x - 12 * s + sway, y - 34 * s, 17 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 13 * s + sway, y - 32 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8862e';
  ctx.beginPath(); ctx.arc(x + sway, y - 46 * s, 19 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2a541';
  ctx.beginPath(); ctx.arc(x - 4 * s + sway, y - 50 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7c873';
  ctx.beginPath(); ctx.arc(x - 8 * s + sway, y - 52 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
}

function drawRock(ctx, rock, t) {
  const shakeX = rock.shake > 0 ? Math.sin(t * 40) * rock.shake * 2 : 0;
  const x = rock.x + shakeX;
  const y = rock.y;
  const s = rock.size;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rock.rot);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath(); ctx.ellipse(0, 8 * s, 22 * s, 7 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7c8593';
  ctx.beginPath();
  ctx.moveTo(-20 * s, 6 * s); ctx.lineTo(-14 * s, -14 * s); ctx.lineTo(2 * s, -20 * s); ctx.lineTo(18 * s, -8 * s); ctx.lineTo(20 * s, 6 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9aa3b0';
  ctx.beginPath();
  ctx.moveTo(-14 * s, -12 * s); ctx.lineTo(2 * s, -18 * s); ctx.lineTo(14 * s, -8 * s); ctx.lineTo(2 * s, -2 * s); ctx.lineTo(-10 * s, -2 * s);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawBush(ctx, bush, t) {
  const sway = Math.sin(t * 1.4 + bush.x * 0.05) * 1.5;
  const s = bush.size;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath(); ctx.ellipse(bush.x, bush.y + 8 * s, 20 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f6b2e';
  ctx.beginPath(); ctx.arc(bush.x - 10 * s, bush.y - 4 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(bush.x + 10 * s, bush.y - 4 * s, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3f7a37';
  ctx.beginPath(); ctx.arc(bush.x + sway, bush.y - 12 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
  if (bush.charges > 0) {
    ctx.fillStyle = '#ff5d73';
    const dots = [[-8, -14], [2, -18], [10, -10], [-2, -6]];
    for (let i = 0; i < bush.charges * 2 && i < dots.length; i += 1) {
      ctx.beginPath(); ctx.arc(bush.x + dots[i][0] * s, bush.y + dots[i][1] * s, 3 * s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWolf(ctx, wolf, t) {
  const x = wolf.x;
  const y = wolf.y;
  const legSwing = Math.sin(wolf.walkPhase) * 4;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 10, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2c3040';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x - 8, y + 6); ctx.lineTo(x - 8 + legSwing, y + 12); ctx.moveTo(x + 8, y + 6); ctx.lineTo(x + 8 - legSwing, y + 12); ctx.stroke();
  ctx.fillStyle = wolf.flash > 0 ? '#e8ecf4' : '#3a3f52';
  ctx.beginPath(); ctx.ellipse(x, y, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 18, y - 6, 10, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 12, y - 12); ctx.lineTo(x + 14, y - 20); ctx.lineTo(x + 18, y - 12); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 20, y - 12); ctx.lineTo(x + 23, y - 19); ctx.lineTo(x + 26, y - 11); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3a3f52';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 19, y - 2); ctx.quadraticCurveTo(x - 30, y - 8, x - 28, y - 16); ctx.stroke();
  const eyeGlow = wolf.state === 'attack' ? '#ff5347' : '#ffb347';
  // The eyes glow so a wolf reads in the dark before it reaches you.
  ctx.fillStyle = 'rgba(255, 179, 71, 0.28)';
  ctx.beginPath(); ctx.arc(x + 21, y - 8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 25, y - 5, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = eyeGlow;
  ctx.beginPath(); ctx.arc(x + 21, y - 8, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 25, y - 5, 2, 0, Math.PI * 2); ctx.fill();
  if (wolf.hp < 30) {
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(x - 14, y - 26, 28 * (wolf.hp / 30), 3);
  }
  if (wolf.state === 'attack') {
    ctx.fillStyle = '#ff5347';
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 28);
  }
}

function drawBoar(ctx, boar, t) {
  const x = boar.x;
  const y = boar.y;
  const legSwing = Math.sin(boar.walkPhase) * 4;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 11, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d3d22';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 10, y + 6); ctx.lineTo(x - 10 + legSwing, y + 13); ctx.moveTo(x + 10, y + 6); ctx.lineTo(x + 10 - legSwing, y + 13); ctx.stroke();
  ctx.fillStyle = boar.flash > 0 ? '#f4e3c8' : '#7a5230';
  ctx.beginPath(); ctx.ellipse(x, y, 22, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 20, y - 2, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d3d22';
  ctx.beginPath(); ctx.moveTo(x + 12, y - 10); ctx.lineTo(x + 14, y - 19); ctx.lineTo(x + 19, y - 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4e3c8';
  ctx.beginPath(); ctx.arc(x + 29, y + 1, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1a10';
  ctx.beginPath(); ctx.arc(x + 24, y - 5, 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath(); ctx.moveTo(x + i * 8 - 4, y - 12); ctx.lineTo(x + i * 8 - 4, y - 18); ctx.stroke();
  }
  if (boar.hp < 40) {
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(x - 15, y - 28, 30 * (boar.hp / 40), 3);
  }
  if (boar.state === 'telegraph') {
    const pulse = 0.6 + Math.sin(t * 22) * 0.4;
    ctx.fillStyle = `rgba(255, 83, 71, ${pulse.toFixed(2)})`;
    ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', x, y - 32);
  }
}

function drawPlayer(ctx, player, t) {
  const x = player.x;
  const y = player.y;
  const bob = player.moving ? Math.sin(t * 11) * 2 : Math.sin(t * 2.2) * 0.8;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 13, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
  const fx = player.face.x;
  const fy = player.face.y;
  // Cloak: a hooded figure in ember-keeper teal.
  ctx.fillStyle = player.hurtCd > 0 && Math.floor(t * 14) % 2 === 0 ? '#ff8a7a' : '#2e6f6a';
  ctx.beginPath();
  ctx.moveTo(x, y - 26 + bob);
  ctx.quadraticCurveTo(x + 13, y - 12 + bob, x + 11, y + 10);
  ctx.lineTo(x - 11, y + 10);
  ctx.quadraticCurveTo(x - 13, y - 12 + bob, x, y - 26 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#245954';
  ctx.beginPath(); ctx.arc(x, y - 20 + bob, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12261f';
  ctx.beginPath(); ctx.arc(x + fx * 3, y - 20 + bob + fy * 2, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x + fx * 3.5, y - 19 + bob + fy * 2.5, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + fx * 3.5 + 3.4, y - 19 + bob + fy * 2.5, 1.6, 0, Math.PI * 2); ctx.fill();
  // Lantern, swinging at the keeper's side.
  const swing = Math.sin(t * 2.4) * 3;
  const lx = x - fx * 10 + swing;
  const ly = y - 2 + bob;
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - fx * 6, y - 8 + bob); ctx.lineTo(lx, ly - 4); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
  ctx.beginPath(); ctx.arc(lx, ly, 10, 0, Math.PI * 2); ctx.fill();
  // The tool: an axe, or a spear when crafted, mid-swing when attacking.
  const toolAngle = player.swingAnim > 0
    ? Math.atan2(fy, fx) + (1 - player.swingAnim / 0.22) * 1.9 - 0.9
    : Math.atan2(fy, fx) + 0.5;
  const toolLen = player.spear ? 34 : 24;
  const hx = x + Math.cos(toolAngle) * toolLen;
  const hy = y - 6 + bob + Math.sin(toolAngle) * toolLen;
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + fx * 8, y - 6 + bob); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.fillStyle = player.spear ? '#cfd6e4' : '#9aa3b0';
  ctx.beginPath(); ctx.arc(hx, hy, player.spear ? 3 : 5, 0, Math.PI * 2); ctx.fill();
  if (player.torch) {
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.arc(x + fx * 14, y - 14 + bob, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath(); ctx.arc(x + fx * 14, y - 15 + bob, 2, 0, Math.PI * 2); ctx.fill();
  }
  if (player.channeling) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    rr(ctx, x - 26, y - 44, 52, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    rr(ctx, x - 25, y - 43, 50 * clamp(player.channelProgress / 2.5, 0, 1), 5, 2);
    ctx.fill();
  }
}

/** Draw the world: ground, water, nodes, buildings, creatures, light, weather. */
export function renderWorld(ctx, world, camera, viewW, viewH) {
  const t = world.time;
  // Ground: warm grass that cools as the light fades.
  const ground = ctx.createLinearGradient(0, 0, 0, viewH);
  const day = world.daylight;
  ground.addColorStop(0, `rgb(${Math.round(lerp(52, 109, day))}, ${Math.round(lerp(38, 163, day))}, ${Math.round(lerp(52, 79, day))})`);
  ground.addColorStop(1, `rgb(${Math.round(lerp(40, 93, day))}, ${Math.round(lerp(30, 143, day))}, ${Math.round(lerp(44, 69, day))})`);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  for (const p of world.pebbles) {
    if (!inView(camera, viewW, viewH, p.x, p.y, 10)) continue;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  for (const b of world.blades) {
    if (!inView(camera, viewW, viewH, b.x, b.y, 10)) continue;
    const sway = Math.sin(t * 1.6 + b.sway) * 2;
    ctx.strokeStyle = 'rgba(140, 200, 90, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + sway, b.y - b.len); ctx.stroke();
  }
  for (const f of world.flowers) {
    if (!inView(camera, viewW, viewH, f.x, f.y, 10)) continue;
    const colors = ['#ff8fa3', '#ffd166', '#c9a7ff'];
    ctx.fillStyle = colors[f.kind];
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e0';
    ctx.beginPath(); ctx.arc(f.x, f.y, 1.4, 0, Math.PI * 2); ctx.fill();
  }

  // The pond, north-west of the hollow.
  const pond = world.pond;
  if (inView(camera, viewW, viewH, pond.x, pond.y, pond.r + 20)) {
    ctx.fillStyle = '#2f6b8f';
    ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f7fa8';
    ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.r * 0.86, pond.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    const shimmer = Math.sin(t * 1.8) * 8;
    ctx.beginPath(); ctx.ellipse(pond.x + shimmer, pond.y - 6, pond.r * 0.5, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#4a7a3a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const rx = pond.x - pond.r + 18 + i * 14;
      ctx.beginPath(); ctx.moveTo(rx, pond.y + pond.r * 0.5); ctx.lineTo(rx + Math.sin(t + i) * 3, pond.y + pond.r * 0.5 - 22); ctx.stroke();
    }
  }

  // The beacon's stone circle.
  const beacon = world.beacon;
  if (inView(camera, viewW, viewH, beacon.x, beacon.y, 80)) {
    ctx.fillStyle = '#7c8593';
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(beacon.x + Math.cos(a) * 34, beacon.y + Math.sin(a) * 34, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(beacon.x - 16, beacon.y - 4, 32, 8);
    ctx.fillRect(beacon.x - 12, beacon.y - 10, 24, 7);
    if (beacon.built) {
      flame(ctx, beacon.x, beacon.y - 8, 26, t, 3);
      ctx.fillStyle = 'rgba(255, 154, 60, 0.18)';
      ctx.beginPath(); ctx.arc(beacon.x, beacon.y - 10, 60 + Math.sin(t * 5) * 6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.font = '600 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STONE CIRCLE', beacon.x, beacon.y - 48);
    }
  }

  const drawables = [];
  for (const tree of world.trees) if (tree.hp > 0) drawables.push({ y: tree.y, fn: () => drawTree(ctx, tree, t) });
  for (const rock of world.rocks) if (rock.hp > 0) drawables.push({ y: rock.y, fn: () => drawRock(ctx, rock, t) });
  for (const bush of world.bushes) drawables.push({ y: bush.y, fn: () => drawBush(ctx, bush, t) });
  for (const tuft of world.tufts) {
    if (tuft.charges <= 0) continue;
    drawables.push({ y: tuft.y, fn: () => {
      const sway = Math.sin(t * 1.8 + tuft.sway) * 2;
      ctx.strokeStyle = '#b8e986';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath(); ctx.moveTo(tuft.x + i * 5, tuft.y); ctx.lineTo(tuft.x + i * 5 + sway, tuft.y - 13); ctx.stroke();
      }
    } });
  }
  for (const fire of world.campfires) drawables.push({ y: fire.y, fn: () => {
    ctx.fillStyle = '#7c8593';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(fire.x + Math.cos(a) * 16, fire.y + Math.sin(a) * 16, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(fire.x - 10, fire.y - 3, 20, 5);
    flame(ctx, fire.x, fire.y - 4, 13, t, fire.flame);
    ctx.fillStyle = 'rgba(255, 154, 60, 0.16)';
    ctx.beginPath(); ctx.arc(fire.x, fire.y - 6, 34 + Math.sin(t * 5 + fire.flame) * 3, 0, Math.PI * 2); ctx.fill();
  } });
  for (const wall of world.palisades) drawables.push({ y: wall.y, fn: () => {
    ctx.fillStyle = '#8a6a45';
    for (let i = -1; i <= 1; i += 1) {
      const lx = wall.x + i * 11;
      ctx.fillRect(lx - 4, wall.y - 26, 8, 30);
      ctx.beginPath(); ctx.moveTo(lx - 4, wall.y - 26); ctx.lineTo(lx + 4, wall.y - 26); ctx.lineTo(lx, wall.y - 34); ctx.closePath(); ctx.fill();
    }
    if (wall.hp < 40) {
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(wall.x - 14, wall.y - 40, 28 * (wall.hp / 40), 3);
    }
  } });
  for (const wolf of world.wolves) drawables.push({ y: wolf.y, fn: () => drawWolf(ctx, wolf, t) });
  for (const boar of world.boars) drawables.push({ y: boar.y, fn: () => drawBoar(ctx, boar, t) });
  drawables.push({ y: world.player.y, fn: () => drawPlayer(ctx, world.player, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    // Cheap culling: most drawables sit near their y; the canvas clips the rest.
    d.fn();
  }

  // Particles: embers rise, rain falls, fireflies drift, leaves tumble.
  for (const p of world.particles) {
    if (!inView(camera, viewW, viewH, p.x, p.y, 20)) continue;
    const lifeFrac = p.life / p.maxLife;
    if (p.kind === 'ember') {
      ctx.fillStyle = `rgba(255, ${Math.round(140 + 60 * lifeFrac)}, 60, ${lifeFrac.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * lifeFrac + 1, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'firefly') {
      ctx.fillStyle = `rgba(190, 255, 120, ${(0.4 + 0.6 * Math.abs(Math.sin(t * 4 + p.x))).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'rain') {
      ctx.strokeStyle = 'rgba(180, 210, 255, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 4, p.y - 14); ctx.stroke();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = `rgba(232, 134, 46, ${lifeFrac.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'heal') {
      ctx.fillStyle = `rgba(120, 255, 150, ${lifeFrac.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'hit') {
      ctx.fillStyle = `rgba(255, 220, 120, ${lifeFrac.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'chip') {
      ctx.fillStyle = `rgba(160, 110, 60, ${lifeFrac.toFixed(2)})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'stone') {
      ctx.fillStyle = `rgba(160, 170, 185, ${lifeFrac.toFixed(2)})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 240, 160, ${lifeFrac.toFixed(2)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Floating pickup and damage numbers.
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
  for (const f of world.floaters) {
    ctx.fillStyle = f.color;
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Night falls over everything; the lights punch holes in it.
  drawLighting(ctx, world, camera, viewW, viewH);

  // Stars, moon and fog belong above the dark.
  if (world.daylight < 0.6) {
    const starAlpha = (0.6 - world.daylight) * 1.2;
    ctx.fillStyle = `rgba(255, 255, 255, ${clamp(starAlpha, 0, 0.8).toFixed(2)})`;
    for (let i = 0; i < 40; i += 1) {
      const sx = ((i * 173 + 41) % viewW);
      const sy = ((i * 97 + 13) % Math.floor(viewH * 0.5));
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = clamp(starAlpha * tw, 0, 0.9);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    const moonX = 860;
    const moonY = 66;
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.arc(moonX, moonY, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(7, 10, 32, 0.35)';
    ctx.beginPath(); ctx.arc(moonX - 6, moonY - 4, 16, 0, Math.PI * 2); ctx.fill();
  }
  if (world.phase === 'night' || world.weather.rain) {
    ctx.fillStyle = 'rgba(160, 180, 220, 0.05)';
    for (let i = 0; i < 5; i += 1) {
      const fx = ((i * 317 + t * 12) % (viewW + 300)) - 150;
      const fy = 90 + i * 120;
      ctx.beginPath(); ctx.ellipse(fx, fy, 190, 42, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // A red flash when the keeper is hurt.
  if (world.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200, 30, 30, ${(world.hurtFlash * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
  // Low health or hunger: the edges of the world close in.
  const player = world.player;
  const danger = Math.max(player.hp < 30 ? (30 - player.hp) / 30 : 0, player.hunger < 25 ? (25 - player.hunger) / 25 : 0);
  if (danger > 0) {
    const g = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.35, viewW / 2, viewH / 2, viewH * 0.75);
    g.addColorStop(0, 'rgba(180, 20, 20, 0)');
    g.addColorStop(1, `rgba(180, 20, 20, ${(danger * 0.4).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}

/** The HUD: health and hunger, the day clock, the objective, the hotbar. */
export function renderHUD(ctx, world, viewW, viewH) {
  const player = world.player;
  const inv = player.inv;
  ctx.textBaseline = 'alphabetic';

  // Top-left: health and hunger.
  panel(ctx, 14, 12, 250, 64);
  bar(ctx, 24, 20, 230, 18, player.hp / 100, '#e5484d', 'HEALTH', `${Math.ceil(player.hp)}`);
  bar(ctx, 24, 46, 230, 18, player.hunger / 100, '#f5a524', 'HUNGER', `${Math.ceil(player.hunger)}`);

  // Top-centre: the day clock — a sun or moon travelling its arc.
  panel(ctx, viewW / 2 - 130, 12, 260, 72);
  ctx.fillStyle = '#fff';
  ctx.font = '600 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.dayIndex} · ${cycleName(world)}`, viewW / 2, 30);
  const cx = viewW / 2;
  const cy = 80;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 34, Math.PI, 0); ctx.stroke();
  const frac = world.phase === 'day' ? world.phaseT / 75 : world.phaseT / 60;
  const angle = Math.PI + frac * Math.PI;
  const dotX = cx + Math.cos(angle) * 34;
  const dotY = cy + Math.sin(angle) * 34;
  if (world.phase === 'day') {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(dotX, dotY, 8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.arc(dotX, dotY, 7, 0, Math.PI * 2); ctx.fill();
  }

  // Top-right: the objective.
  const objective = getObjective(world);
  panel(ctx, viewW - 344, 12, 330, 64);
  ctx.fillStyle = '#ffd166';
  ctx.font = '600 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('OBJECTIVE', viewW - 332, 30);
  ctx.fillStyle = '#fff';
  ctx.font = '600 12.5px "Trebuchet MS", Verdana, sans-serif';
  wrapText(ctx, objective, viewW - 332, 48, 306, 15);

  // Night warning: how many wolves are out there.
  if (world.phase === 'night' && world.wolves.length > 0) {
    ctx.fillStyle = '#ff5347';
    ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${world.wolves.length} gloomwol${world.wolves.length === 1 ? 'f' : 'ves'} hunting — stay near the light`, viewW / 2, 96);
  }

  // Bottom: the hotbar — what the keeper carries, and what each key crafts.
  const slots = [
    { key: '', label: 'Wood', count: inv.wood },
    { key: '', label: 'Stone', count: inv.stone },
    { key: '', label: 'Berry', count: inv.berry },
    { key: '', label: 'Fibre', count: inv.fiber },
    { key: '1', label: 'Torch', count: player.torch ? '✓' : '—' },
    { key: '', label: 'Meal', count: inv.meal },
    { key: '3', label: 'Spear', count: player.spear ? '✓' : '—' },
  ];
  const slotW = 62;
  const totalW = slots.length * slotW + (slots.length - 1) * 6;
  let sx = (viewW - totalW) / 2;
  const sy = viewH - 58;
  slots.forEach((slot) => {
    panel(ctx, sx, sy, slotW, 44);
    ctx.fillStyle = '#ffd166';
    ctx.font = '600 10px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(slot.label.toUpperCase(), sx + 7, sy + 14);
    ctx.fillStyle = '#fff';
    ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(String(slot.count), sx + 7, sy + 34);
    if (slot.key) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
      ctx.font = '700 11px "Trebuchet MS", Verdana, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(slot.key, sx + slotW - 6, sy + 14);
    }
    sx += slotW + 6;
  });
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · Click / Space swing · E use · F eat · 1 torch · 2 campfire · 3 spear · 4 palisade · P pause · M mute', viewW / 2, viewH - 8);

  // Toasts above the hotbar.
  let ty = viewH - 76;
  for (let i = world.toasts.length - 1; i >= 0; i -= 1) {
    const toast = world.toasts[i];
    ctx.globalAlpha = clamp(toast.life, 0, 1);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.7)';
    const w = ctx.measureText(toast.text).width + 24;
    rr(ctx, viewW / 2 - w / 2, ty - 18, w, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.font = '600 12.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, viewW / 2, ty - 1);
    ty -= 28;
  }
  ctx.globalAlpha = 1;
}

function cycleName(world) {
  if (world.phase === 'day') return world.phaseT < 20 ? 'Morning' : world.phaseT < 61 ? 'Afternoon' : 'Dusk';
  return world.phaseT < 18 ? 'Nightfall' : world.phaseT < 48 ? 'Deep Night' : 'Before Dawn';
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

/** Red edge arrows pointing at wolves the camera cannot see yet. */
export function renderDangerArrows(ctx, world, camera, viewW, viewH) {
  for (const wolf of world.wolves) {
    const sx = wolf.x - camera.x;
    const sy = wolf.y - camera.y;
    if (sx > -20 && sx < viewW + 20 && sy > -20 && sy < viewH + 20) continue;
    const cx = clamp(sx, 30, viewW - 30);
    const cy = clamp(sy, 90, viewH - 90);
    const angle = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#ff5347';
    ctx.beginPath();
    ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff8a7a';
    ctx.font = '700 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(Math.hypot(wolf.x - world.player.x, wolf.y - world.player.y))}m`, cx, cy + 22);
  }
}

function overlay(ctx, viewW, viewH, title, lines, accent) {
  ctx.fillStyle = 'rgba(6, 10, 24, 0.72)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = accent;
  ctx.font = '700 52px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, viewW / 2, viewH / 2 - 90);
  ctx.fillStyle = '#fff';
  ctx.font = '600 17px "Trebuchet MS", Verdana, sans-serif';
  let y = viewH / 2 - 48;
  for (const line of lines) {
    ctx.fillText(line, viewW / 2, y);
    y += 28;
  }
}

export function renderTitle(ctx, viewW, viewH) {
  overlay(ctx, viewW, viewH, 'EMBERHOLLOW', [
    'Survive the nights. Light the beacon.',
    '',
    'Gather wood, stone, berries and fibre by day.',
    'Craft a torch, a campfire, a spear — then raise the beacon',
    'at the stone circle and live to see the dawn.',
    '',
    'WASD move · Click / Space swing · E use · F eat',
    '1 torch · 2 campfire · 3 spear · 4 palisade',
    '',
    'Click or press Enter to begin',
  ], '#ffb347');
}

export function renderPause(ctx, viewW, viewH) {
  overlay(ctx, viewW, viewH, 'PAUSED', [
    'The hollow waits.',
    '',
    'Press P to keep playing.',
  ], '#cfd6e4');
}

export function renderWin(ctx, world, viewW, viewH) {
  const days = world.dayIndex;
  const minutes = Math.floor(world.winTime / 60);
  const seconds = Math.floor(world.winTime % 60);
  overlay(ctx, viewW, viewH, 'DAWN BREAKS', [
    'The beacon burns bright over Emberhollow.',
    'You survived — the hollow is yours.',
    '',
    `Days: ${days} · Time: ${minutes}:${String(seconds).padStart(2, '0')} · Gathered: ${world.stats.wood + world.stats.stone + world.stats.berry + world.stats.fiber} · Kills: ${world.stats.kills}`,
    '',
    'Press R to play again.',
  ], '#ffd166');
}

export function renderLose(ctx, world, viewW, viewH) {
  overlay(ctx, viewW, viewH, 'THE HOLLOW CLAIMS YOU', [
    world.loseReason || 'Your light goes out.',
    `You lasted ${world.dayIndex} day${world.dayIndex === 1 ? '' : 's'} — gathered ${world.stats.wood + world.stats.stone + world.stats.berry + world.stats.fiber}, felled ${world.stats.kills} creatures.`,
    '',
    'Press R to try again.',
  ], '#ff6b6b');
}
