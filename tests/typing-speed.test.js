import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountGame(t) {
  const fixtures = {
    shell: `
      export const scores = [], completions = [];
      export const context = {
        paused: false,
        gameOver: false,
        setScore: (value) => scores.push(value),
        setGameOver: (value) => { context.gameOver = value; completions.push(value); },
      };
      export const useGameShell = () => context;
    `,
    words: 'export const SENTENCES = ["One two"];',
  };
  const imports = {
    "../../components/GameShell/GameShell": "shell",
    "../../utils/wordBank": "words",
  };
  const prefix = "\0typing-speed-test:";
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "typing-speed-test-fixtures",
      enforce: "pre",
      resolveId(id, importer) {
        if (id === "virtual:typing-speed-shell") return prefix + "shell";
        if (importer?.endsWith("/games/TypingSpeed/index.jsx") && Object.hasOwn(imports, id)) {
          return prefix + imports[id];
        }
      },
      load(id) { return id.startsWith(prefix) ? fixtures[id.slice(prefix.length)] : null; },
    }],
  });
  t.after(() => server.close());
  const { default: TypingSpeed } = await server.ssrLoadModule("/src/games/TypingSpeed/index.jsx");
  const { context, scores, completions } = await server.ssrLoadModule("virtual:typing-speed-shell");
  t.mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: 0 });
  t.mock.method(performance, "now", () => Date.now());
  let tree;
  act(() => { tree = create(createElement(TypingSpeed)); });
  t.after(() => act(() => tree.unmount()));

  const stat = (label) => {
    const text = tree.root.findAllByType("div")
      .filter((node) => node.children.every((child) => typeof child === "string"))
      .map((node) => node.children.join(""));
    const index = text.indexOf(label);
    assert.ok(index > 0);
    return text[index - 1];
  };
  return {
    scores, completions, stat,
    start: () => act(() => tree.root.findByType("button").props.onClick()),
    type: (value) => act(() => tree.root.findByType("input").props.onChange({ target: { value } })),
    value: () => tree.root.findByType("input").props.value,
    advance: (ms) => act(() => t.mock.timers.tick(ms)),
    pause(paused) {
      context.paused = paused;
      act(() => tree.update(createElement(TypingSpeed)));
    },
  };
}

test("Typing Speed only awards WPM after a correct character", async (t) => {
  const { start, advance, stat, type, scores, completions } = await mountGame(t);
  start();
  advance(29_000);
  assert.equal(stat("WPM"), "0");
  for (const [value, wpm, accuracy] of [
    ["X", 0, "0%"],
    ["One", 2, "100%"],
    ["", 0, "100%"],
    ["One two", 4, "100%"],
  ]) {
    type(value);
    assert.equal(stat("WPM"), String(wpm), JSON.stringify(value));
    assert.equal(stat("ACCURACY"), accuracy, JSON.stringify(value));
    assert.equal(scores.at(-1), wpm, JSON.stringify(value));
  }
  advance(60_000);
  assert.equal(stat("SECONDS"), "31");
  assert.deepEqual(completions, [true]);
});

test("pausing freezes the countdown, text and stats until the remaining time is played", async (t) => {
  const game = await mountGame(t);
  game.start();
  game.advance(10_000);
  game.type("Onx");
  assert.equal(game.stat("WPM"), "5");
  assert.equal(game.stat("ACCURACY"), "67%");

  game.pause(true);
  game.advance(70_000);
  assert.equal(game.stat("SECONDS"), "50");
  assert.deepEqual(game.completions, []);
  game.type("One two");
  assert.equal(game.value(), "Onx");
  assert.equal(game.stat("WPM"), "5");
  assert.equal(game.stat("ACCURACY"), "67%");
  assert.deepEqual(game.completions, []);

  game.pause(false);
  assert.equal(game.value(), "Onx");
  game.type("One ");
  assert.equal(game.stat("WPM"), "11");
  assert.equal(game.stat("ACCURACY"), "100%");
  game.advance(49_000);
  assert.equal(game.stat("SECONDS"), "1");
  assert.deepEqual(game.completions, []);
  game.advance(1000);
  assert.equal(game.stat("SECONDS"), "0");
  assert.equal(game.scores.at(-1), 11);
  assert.deepEqual(game.completions, [true]);
});

test("pausing before start is idle and short play periods add up across pauses", async (t) => {
  const game = await mountGame(t);
  game.pause(true);
  game.advance(70_000);
  game.pause(false);
  game.advance(70_000);
  assert.deepEqual(game.completions, []);
  game.start();
  assert.equal(game.stat("SECONDS"), "60");

  for (const ms of [350, 450]) {
    game.advance(ms);
    game.pause(true);
    game.advance(10_000);
    assert.equal(game.stat("SECONDS"), "60");
    game.pause(false);
  }
  game.advance(199);
  assert.equal(game.stat("SECONDS"), "60");
  game.advance(1);
  assert.equal(game.stat("SECONDS"), "59");
});
