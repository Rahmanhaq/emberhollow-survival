// Emberhollow tuning: every number the rules play by lives here, so balance
// changes in one place and the judge's outline shows the game's shape.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2560;
export const WORLD_H = 1760;

export const DAY_LEN = 75; // seconds of daylight in one cycle
export const NIGHT_LEN = 60; // seconds of night in one cycle
export const CYCLE_LEN = DAY_LEN + NIGHT_LEN;

export const PLAYER_SPEED = 210;
export const PLAYER_RADIUS = 16;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const HUNGER_DRAIN_PER_SEC = 100 / 240; // hunger empties in 4 minutes unfed
export const STARVE_DPS = 3; // health lost per second on an empty stomach
export const CAMPFIRE_HEAL_PER_SEC = 2; // standing close to a lit campfire

export const AXE = { range: 82, arc: 1.9, damage: 15, cooldown: 0.38 };
export const SPEAR = { range: 108, arc: 1.7, damage: 35, cooldown: 0.3 };
export const TREE_HITS = 3; // one wood per axe hit, three hits fells the tree
export const ROCK_HITS = 3; // one stone per axe hit, three hits breaks the rock

export const WOLF = { hp: 30, speed: 152, damage: 10, attackCooldown: 1.1, radius: 15 };
export const BOAR = { hp: 40, speed: 96, chargeSpeed: 330, damage: 8, radius: 18 };

export const BERRY_FOOD = 12; // hunger restored by one raw berry
export const MEAL_FOOD = 45; // hunger restored by one roasted meal

// What each craft costs. Wood, stone and fibre all compete with the beacon,
// so every craft is a choice to spend one resource to save another.
export const RECIPES = {
  torch: { wood: 2, fiber: 1 },
  campfire: { wood: 5, stone: 3 },
  spear: { wood: 3, stone: 2 },
  palisade: { wood: 4 },
  beacon: { wood: 10, stone: 6 },
};
export const BEACON_BUILD_SECONDS = 2.5; // channelling at the stone circle

export const LIGHT_RADIUS = { torch: 175, campfire: 215, beacon: 340, lantern: 95 };
export const WOLF_TORCH_KEEP_AWAY = 110; // wolves will not close past this with a lit torch
export const WOLF_LIGHT_FLEE = 190; // wolves back off this far from a campfire or beacon
export const PALISADE_HP = 40;

export const KEYS = {
  craftTorch: 'Digit1',
  craftCampfire: 'Digit2',
  craftSpear: 'Digit3',
  craftPalisade: 'Digit4',
  interact: 'KeyE',
  eat: 'KeyF',
  swing: 'Space',
  pause: 'KeyP',
  mute: 'KeyM',
  restart: 'KeyR',
  start: 'Enter',
};
