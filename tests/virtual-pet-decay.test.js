import test from "node:test";
import assert from "node:assert/strict";
import { decayPet } from "../src/games/VirtualPet/decay.js";

const start = 1_000_000;
const initial = { name: "Blobby", hunger: 70, happiness: 70, energy: 70, lastSaved: start };
const stats = ({ hunger, happiness, energy }) => [hunger, happiness, energy];

test("a three-second tick uses a fraction of a minute", () => {
  const next = decayPet(initial, start + 3_000);
  assert.deepEqual(stats(next), [69.9, 69.95, 69.925]);
  assert.equal(next.lastSaved, start + 3_000);
  assert.equal(next.name, "Blobby");
});

test("one minute applies the configured per-minute decay once", () => {
  assert.deepEqual(stats(decayPet(initial, start + 60_000)), [68, 69, 68.5]);
});

test("offline catch-up stops at 24 hours, not 24 minutes", () => {
  // Elevated synthetic stats keep the result above zero so the cap is observable.
  const probe = { ...initial, hunger: 5000, happiness: 5000, energy: 5000 };
  const hours = 60 * 60_000;
  assert.deepEqual(stats(decayPet(probe, start + 32 * hours)), [2120, 3560, 2840]);
  assert.deepEqual(stats(decayPet(probe, start + 24 * hours)), [2120, 3560, 2840]);
});

test("decay cannot make stats negative or increase them after a clock rollback", () => {
  const low = { ...initial, hunger: 1, happiness: 0.25, energy: 0.5 };
  assert.deepEqual(stats(decayPet(low, start + 60_000)), [0, 0, 0]);
  assert.deepEqual(stats(decayPet(low, start - 60_000)), stats(low));
});
