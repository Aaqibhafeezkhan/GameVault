const SYMBOLS = [
  "★",
  "♠",
  "♥",
  "♦",
  "♣",
  "☀",
  "☽",
  "⚡",
  "♫",
  "❤",
  "✿",
  "◆",
  "▲",
  "●",
  "■",
  "◀",
  "▶",
  "☎",
  "✈",
  "♘",
  "✨",
  "⚽",
  "⚓",
  "⚑",
  "☕",
  "♟",
  "☂",
  "♜",
  "♛",
  "❄",
  "☘",
  "♨",
];

export function buildDeck(gridSize, random = Math.random) {
  const total = (gridSize * gridSize) / 2;
  const deck = [];
  for (let i = 0; i < total; i++) {
    const sym = SYMBOLS[i % SYMBOLS.length];
    deck.push({ id: i * 2, sym, matched: false, flipped: false });
    deck.push({ id: i * 2 + 1, sym, matched: false, flipped: false });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
