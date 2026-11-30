// Crafting and eating: the recipes that turn gathered wood, stone, berries
// and fibre into light, shelter, weapons and food. Every function is pure
// over the player's inventory and reports why it refused, so the game can
// tell the player what is missing instead of failing silently.
import { BERRY_FOOD, MEAL_FOOD, RECIPES } from './config.js';

/** Human-readable cost line, e.g. "2 Wood + 1 Fibre". */
export function recipeText(recipe) {
  const parts = [];
  if (recipe.wood) parts.push(`${recipe.wood} Wood`);
  if (recipe.stone) parts.push(`${recipe.stone} Stone`);
  if (recipe.fiber) parts.push(`${recipe.fiber} Fibre`);
  return parts.join(' + ');
}

/** True when the inventory holds every part of the recipe. */
export function canAfford(inventory, recipe) {
  return Object.entries(recipe).every(([item, count]) => (inventory[item] ?? 0) >= count);
}

/** Remove the recipe's parts from the inventory. */
export function payCost(inventory, recipe) {
  for (const [item, count] of Object.entries(recipe)) inventory[item] -= count;
}

/**
 * Try to craft one of torch, campfire, spear or palisade. Returns a result
 * the caller turns into a toast and a sound: { ok, message }.
 */
export function tryCraft(player, kind, placeAt) {
  const recipe = RECIPES[kind];
  if (!recipe) return { ok: false, message: `Nothing to craft called ${kind}.` };
  if (kind === 'torch' && player.torch) return { ok: false, message: 'Your torch is already lit.' };
  if (kind === 'spear' && player.spear) return { ok: false, message: 'You already carry a spear.' };
  if (!canAfford(player.inv, recipe)) {
    return { ok: false, message: `Need ${recipeText(recipe)} for ${kind === 'campfire' ? 'a campfire' : `a ${kind}`}.` };
  }
  payCost(player.inv, recipe);
  if (kind === 'torch') player.torch = true;
  if (kind === 'spear') player.spear = true;
  if (kind === 'campfire' || kind === 'palisade') placeAt(kind);
  const names = { torch: 'Torch lit — the dark keeps its distance.', campfire: 'Campfire built — rest and cook beside it.', spear: 'Spear crafted — longer reach, harder hits.', palisade: 'Palisade raised — wolves must go around.' };
  return { ok: true, message: names[kind] };
}

/** Eat the best food on hand: a roasted meal first, else a raw berry. */
export function tryEat(player) {
  if (player.inv.meal > 0) {
    player.inv.meal -= 1;
    player.hunger = Math.min(100, player.hunger + MEAL_FOOD);
    return { ok: true, message: 'Ate a roasted meal. +45 hunger.' };
  }
  if (player.inv.berry > 0) {
    player.inv.berry -= 1;
    player.hunger = Math.min(100, player.hunger + BERRY_FOOD);
    return { ok: true, message: 'Ate a berry. +12 hunger.' };
  }
  return { ok: false, message: 'Nothing to eat — gather berries, or cook at a campfire.' };
}

/** Cook one berry into a roasted meal beside a lit campfire. */
export function tryCook(player) {
  if (player.inv.berry < 1) return { ok: false, message: 'No berries to cook.' };
  player.inv.berry -= 1;
  player.inv.meal += 1;
  return { ok: true, message: 'Roasted a meal over the fire. +45 hunger when eaten.' };
}
