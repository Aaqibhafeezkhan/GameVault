const MINUTE_MS = 60_000;
const MAX_CATCH_UP_MINUTES = 24 * 60;
// All three decay rates are points per minute.
const HUNGER_DECAY = 2;
const HAPPY_DECAY = 1;
const ENERGY_DECAY = 1.5;

export function decayPet(pet, now) {
  const lastSaved = Number.isFinite(pet.lastSaved) ? pet.lastSaved : now;
  const elapsedMinutes = Math.max(0, (now - lastSaved) / MINUTE_MS);
  const minutes = Math.min(elapsedMinutes, MAX_CATCH_UP_MINUTES);
  return {
    ...pet,
    hunger: Math.max(0, pet.hunger - HUNGER_DECAY * minutes),
    happiness: Math.max(0, pet.happiness - HAPPY_DECAY * minutes),
    energy: Math.max(0, pet.energy - ENERGY_DECAY * minutes),
    lastSaved: Math.max(lastSaved, now),
  };
}
