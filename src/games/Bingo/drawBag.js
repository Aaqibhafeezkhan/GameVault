import { shuffleDeck } from "../../utils/deckUtils.js";

const numbers = Array.from({ length: 75 }, (_, i) => i + 1);

export function createDrawBag() {
  return shuffleDeck(numbers);
}