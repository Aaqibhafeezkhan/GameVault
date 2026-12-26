import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("Snake handles direction keys only during active gameplay", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Snake } = await server.ssrLoadModule("/src/games/Snake/index.jsx");

  const document = new EventTarget();
  let drawFrame;
  const window = Object.assign(new EventTarget(), {
    document,
    requestAnimationFrame: callback => { drawFrame = callback; return 1; },
    cancelAnimationFrame() {},
  });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  let tree;
  t.after(() => {
    try { if (tree) act(() => tree.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });

  // Inspect the drawn head position so the assertions cover the actual
  // queued direction as well as whether the key event was cancelled.
  let head;
  const canvas = {
    fillRect(x, y) {
      if (this.fillStyle === "#a07cff") head = [(x - 1) / 24, (y - 1) / 24];
    },
    strokeRect() {}, beginPath() {}, arc() {}, fill() {},
  };
  act(() => {
    tree = create(React.createElement(MemoryRouter, {
      future: { v7_startTransition: true, v7_relativeSplatPath: true },
    }, React.createElement(GameShell, { title: "Snake" }, React.createElement(Snake))), {
      createNodeMock: node => node.type === "canvas" ? { getContext: () => canvas } : null,
    });
  });
  const press = (key, target) => {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { key });
    if (target) Object.defineProperty(event, "target", { value: target });
    act(() => window.dispatchEvent(event));
    return event.defaultPrevented;
  };
  const button = label => tree.root.findAllByType("button").find(node =>
    node.props["aria-label"] === label || node.children.includes(label));
  const click = label => act(() => button(label).props.onClick());
  let timestamp = 0;
  const step = () => {
    for (let i = 0; i < 2; i++) act(() => drawFrame(timestamp += 50));
    return head;
  };

  assert.equal(press("ArrowUp"), false, "difficulty selector is not gameplay");
  click("Medium");
  assert.deepEqual(step(), [11, 10]);

  click("Pause game");
  assert.equal(press("ArrowUp"), false, "paused arrow keys remain available to the page");
  assert.equal(press("w"), false, "paused WASD cannot queue a turn");
  assert.deepEqual(step(), [11, 10]);
  click("Resume Game");
  assert.deepEqual(step(), [12, 10], "no turn was queued while paused");

  // Focused text and interactive controls own their keyboard events.
  for (const target of [
    { tagName: "INPUT", closest: () => ({}) },
    { tagName: "SPAN", isContentEditable: true, closest: () => null },
    { tagName: "SPAN", closest: () => ({}) }, // child of a button or link
  ]) assert.equal(press("ArrowUp", target), false);
  assert.deepEqual(step(), [13, 10], "interactive keys did not queue a direction");

  assert.equal(press("ArrowLeft"), false, "reverse direction is rejected");
  assert.equal(press("x"), false, "unrelated key is untouched");
  assert.deepEqual(step(), [14, 10]);
  assert.equal(press("ArrowUp"), true, "accepted gameplay arrow prevents scrolling");
  assert.deepEqual(step(), [14, 9]);
  assert.equal(press("d"), false, "WASD is not a scrolling key");
  assert.deepEqual(step(), [15, 9], "WASD still turns");

  for (let i = 0; i < 6; i++) step(); // collide with the right wall
  assert.ok(tree.root.findAllByProps({ role: "dialog" }).length, "game over dialog opens");
  assert.equal(press("ArrowUp"), false, "game-over keys remain untouched");
  assert.deepEqual(step(), [19, 9]);

  act(() => tree.unmount());
  tree = null;
  assert.equal(press("ArrowRight"), false, "listener is removed on unmount");
});
