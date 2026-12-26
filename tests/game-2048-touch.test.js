import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("2048 moves only on a one-finger swipe that starts and ends on the board", async (context) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", ssr: { noExternal: ["styled-components"] } });
  context.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Game2048 } = await server.ssrLoadModule("/src/games/Game2048/index.jsx");

  const document = new EventTarget();
  const window = Object.assign(new EventTarget(), { document });
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window, document });
  // Every new tile is a 2 near the end of the empty cells, so the board starts with 2 2 in its bottom row.
  context.mock.method(Math, "random", () => 0.89);
  let tree;
  context.after(() => {
    try { act(() => tree?.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });
  act(() => {
    tree = create(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
      React.createElement(GameShell, { title: "2048" }, React.createElement(Game2048))));
  });

  const board = () => tree.root.find((node) => node.type === "div" && node.props.onTouchStart);
  const tiles = () => board().children.map((tile) => tile.findByType("div").children[0] ?? ".").join(" ").match(/(?:\S+ ?){4}/g).map((row) => row.trim());
  const finger = ([clientX, clientY]) => ({ clientX, clientY });
  const currentTarget = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 400 }) };
  // `touches` are the fingers still on the screen, `changedTouches` those that the event is about.
  const fire = (name, touches, changedTouches) => act(() => board().props[name]({
    currentTarget, touches: touches.map(finger), changedTouches: changedTouches.map(finger),
  }));
  const start = (...fingers) => fire("onTouchStart", fingers, fingers.slice(-1));
  const end = (at, ...left) => fire("onTouchEnd", left, [at]);
  const swipe = (from, to) => { start(from); end(to); };

  const untouched = [". . . .", ". . . .", ". . . .", ". 2 2 ."];
  assert.deepEqual(tiles(), untouched);

  const ignored = {
    "a tap": () => swipe([200, 200], [200, 200]),
    "a movement just below the minimum": () => swipe([200, 200], [200, 229]),
    "a swipe that ends outside the board": () => swipe([200, 200], [200, 450]),
    "a cancelled touch": () => { start([200, 200]); fire("onTouchCancel", [], [[200, 300]]); end([200, 300]); },
    "a second finger on the board": () => { start([200, 200]); start([200, 200], [100, 100]); end([200, 300], [100, 100]); end([100, 200]); },
    "a second finger elsewhere": () => { start([200, 200]); end([200, 300], [500, 500]); },
    "a second finger elsewhere that is lifted first": () => {
      start([200, 200]);
      fire("onTouchMove", [[200, 250], [500, 500]], [[200, 250]]);
      end([200, 300]);
    },
    "a touch elsewhere on the page": () => {
      for (const [type, y] of [["touchstart", 500], ["touchend", 700]]) {
        const event = Object.assign(new Event(type), { touches: [finger([200, y])], changedTouches: [finger([200, y])] });
        act(() => window.dispatchEvent(event));
      }
    },
  };
  for (const [name, gesture] of Object.entries(ignored)) {
    gesture();
    assert.deepEqual(tiles(), untouched, `${name} must not move the tiles`);
  }

  // The longer axis decides, and a swipe does the same as the arrow key.
  const moves = {
    ArrowRight: [[200, 200], [230, 220]],
    ArrowUp: [[200, 200], [210, 100]],
    ArrowDown: [[200, 200], [180, 230]],
    ArrowLeft: [[200, 200], [100, 190]],
  };
  const press = (key) => act(() => window.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key })));
  const restart = () => act(() => tree.root.findAllByType("button").find((button) => button.children.includes("New Game")).props.onClick());
  const play = (move) => {
    restart();
    return Object.keys(moves).map((key) => { move(key); return tiles(); });
  };
  const swiped = play((key) => swipe(...moves[key]));
  assert.deepEqual(swiped, play(press));
  assert.deepEqual(swiped[0], [". . . .", ". . . .", ". . . .", ". 2 . 4"]);
  assert.equal(new Set([untouched, ...swiped].map(String)).size, 5, "every swipe moves the tiles");
});
