import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: "custom",
  ssr: { noExternal: ["styled-components"] },
  plugins: [
    {
      name: "test-game-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx"))
          return `
            const shell = { paused: false, setScore() {}, setGameOver() {} };
            export const useGameShell = () => shell;
          `;
      },
    },
  ],
});
test.after(() => server.close());

// The same numbers for every run, so that two runs of a game can be compared.
function seededRandom() {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Records each drawing call together with the styles it was made with.
function recordingContext() {
  let calls = [];
  const styles = {};
  return {
    context: new Proxy(styles, {
      get: (target, key) =>
        key in target
          ? target[key]
          : (...args) => calls.push({ name: key, args, ...styles }),
    }),
    take() {
      const taken = calls;
      calls = [];
      return taken;
    },
  };
}

async function mountGame(t, name, reduced) {
  const path = `/src/games/${name}/index.jsx`;
  // Load the game afresh: some games keep an id counter in the module.
  const loaded = await server.moduleGraph.getModuleByUrl(path);
  if (loaded) server.moduleGraph.invalidateModule(loaded);
  const { default: Game } = await server.ssrLoadModule(path);
  const document = new EventTarget();
  const motion = { reduced };
  let drawFrame;
  const window = Object.assign(new EventTarget(), {
    document,
    matchMedia: (query) => ({
      matches: query === "(prefers-reduced-motion: reduce)" && motion.reduced,
    }),
    requestAnimationFrame: (callback) => {
      drawFrame = callback;
      return 1;
    },
    cancelAnimationFrame() {},
  });
  const names = ["window", "document", "requestAnimationFrame", "cancelAnimationFrame"];
  const previous = names.map((key) => [key, globalThis[key]]);
  const { random } = Math;
  const { now } = Date;
  const clock = { now: 1_000_000 };
  Object.assign(globalThis, {
    window,
    document,
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
  });
  Math.random = seededRandom();
  Date.now = () => clock.now;

  let tree;
  const unmount = () => {
    if (!tree) return;
    act(() => tree.unmount());
    tree = null;
    Object.assign(globalThis, Object.fromEntries(previous));
    Math.random = random;
    Date.now = now;
  };
  t.after(unmount);

  const { context, take } = recordingContext();
  const canvas = Object.assign(new EventTarget(), { getContext: () => context });
  act(() => {
    tree = create(createElement(Game), {
      createNodeMock: (node) => (node.type === "canvas" ? canvas : null),
    });
  });
  return {
    motion,
    unmount,
    root: tree.root,
    click: (type, label) =>
      act(() => {
        tree.root
          .findAllByType(type)
          .find((node) => !label || node.children.includes(label))
          .props.onClick({});
      }),
    // Moves the clock on by one frame and returns what the game drew.
    frame(ms = 16) {
      clock.now += ms;
      act(() => drawFrame(clock.now));
      return take();
    },
  };
}

const canvasGames = {
  InfiniteRunner: {
    start: (game) => game.click("canvas"),
    // The buildings behind the runner, and the runner's legs.
    isDecoration: (call) =>
      call.name === "fillRect" && ["#1a1a2e", "#5a3dcc"].includes(call.fillStyle),
  },
  RacingGame: {
    // The dashed lane markings.
    isDecoration: (call) => call.name === "stroke",
    decorationState: (call) => call.lineDashOffset + 0,
  },
  CatchButterfly: {
    start: (game) => game.click("button", "Start"),
    // The shimmering tiles.
    isDecoration: (call) => call.name === "fillRect" && call.args[2] === 38,
  },
};

const FRAMES = 40;

for (const [name, { start, isDecoration, decorationState }] of Object.entries(canvasGames)) {
  test(`${name}: reduced motion stills the decoration and nothing else`, async (t) => {
    const play = async (reduced) => {
      const game = await mountGame(t, name, reduced);
      start?.(game);
      const frames = Array.from({ length: FRAMES }, () => game.frame());
      return { game, frames };
    };
    const decoration = (calls) =>
      JSON.stringify(
        calls.filter(isDecoration).map(decorationState ?? (({ args, fillStyle }) => [args, fillStyle])),
      );
    // Dash offset only affects the lane markings, which count as decoration.
    const gameplay = (calls) =>
      calls
        .filter((call) => !isDecoration(call))
        .map(({ name: method, args, fillStyle }) => [method, args, fillStyle]);

    const full = await play(false);
    full.game.unmount();
    const { game, frames } = await play(true);

    assert.notEqual(decoration(frames[0]), "[]", "the decoration is still drawn");
    assert.equal(new Set(full.frames.map(decoration)).size > 1, true, "it moves by default");
    assert.equal(new Set(frames.map(decoration)).size, 1, "it stands still with reduced motion");
    assert.deepEqual(frames.map(gameplay), full.frames.map(gameplay), "the game itself is the same");

    game.motion.reduced = false;
    assert.notEqual(decoration(game.frame()), decoration(frames[0]), "a changed preference applies");
  });
}

test("Asteroids: a protected ship is dimmed instead of blinking", async (t) => {
  const game = await mountGame(t, "Asteroids", false);
  // Only the ship is rotated, so a rotate call means that it was drawn.
  const ship = () => game.frame().find((call) => call.name === "rotate");
  const ships = (count) => Array.from({ length: count }, ship);

  const blinking = ships(8);
  assert.equal(blinking.filter(Boolean).length, 4, "it blinks by default");
  assert.ok(blinking.every((call) => call?.globalAlpha === undefined));

  game.motion.reduced = true;
  assert.ok(ships(8).every((call) => call?.globalAlpha === 0.5), "it stays visible and dimmed");
});

test("Wheel of Fortune: reduced motion skips the visible spin, not the wait or the result", async (t) => {
  const spin = async (reduced, switchTo) => {
    const game = await mountGame(t, "WheelOfFortune", reduced);
    const turn = () =>
      game.root.findAll(
        (node) => node.type === "div" && /^rotate/.test(node.props.style?.transform),
      )[0].props.style.transform;
    const text = () => JSON.stringify(game.root.findAllByType("button").at(-1).children);
    game.click("button", "Start Game");
    game.click("button", "Spin Wheel");
    const turns = [];
    let elapsed = 0;
    while (text().includes("Spinning...")) {
      assert.ok(elapsed < 5000, "the spin ends");
      if (switchTo !== undefined && elapsed === 1000) game.motion.reduced = switchTo;
      game.frame(100);
      elapsed += 100;
      turns.push(turn());
    }
    const result = game.root
      .findAllByType("div")
      .map((node) => node.children.join(""))
      .find((content) => /pick a consonant|BANKRUPT!/.test(content));
    game.unmount();
    return { turns, elapsed, result };
  };

  const full = await spin(false);
  const reduced = await spin(true);
  assert.equal(new Set(full.turns).size, full.turns.length, "the wheel turns by default");
  assert.deepEqual(new Set(reduced.turns.slice(0, -1)), new Set(["rotate(0deg)"]));
  assert.equal(reduced.turns.at(-1), full.turns.at(-1), "it stops at the same place");
  assert.equal(reduced.elapsed, full.elapsed, "it takes the same time");
  assert.ok(full.result);
  assert.equal(reduced.result, full.result);

  // Turning the preference on during a spin holds the wheel until the end.
  const changed = await spin(false, true);
  assert.equal(new Set(changed.turns.slice(9, -1)).size, 1);
  assert.equal(changed.turns.at(-1), full.turns.at(-1));
});

test("no game moves an element on hover with reduced motion", async () => {
  const games = new URL("../src/games/", import.meta.url);
  let moving = 0;
  for (const name of await readdir(games)) {
    const source = (await readFile(new URL(`${name}/index.jsx`, games), "utf8")).replace(/\r\n/g, "\n");
    for (const [, body] of source.matchAll(/&:hover[^{]*\{\n(.*?)\n  \}/gs)) {
      if (!/^    transform:/m.test(body)) continue;
      moving++;
      assert.match(
        body,
        /@media \(prefers-reduced-motion: reduce\) \{\s*transform: none;/,
        `${name} hover style`,
      );
    }
  }
  assert.ok(moving > 0, "the pattern still finds hover styles that move");
});
