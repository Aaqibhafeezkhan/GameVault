import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import {
  attemptKeyboardHit,
  moveSelection,
} from "../src/games/ShapeShooter/keyboard.js";

const shape = (id, x, y, born = 0) => ({ id, x, y, born, type: "circle" });

test("arrow keys move the selection spatially and wrap at the edge", () => {
  const shapes = [
    shape(1, 100, 100),
    shape(2, 300, 110),
    shape(3, 110, 320),
    shape(4, 480, 480),
  ];
  // No selection yet: the oldest shape (closest to expiring) is chosen.
  assert.equal(moveSelection(shapes, null, "ArrowRight").id, 1);
  // A stale selection id behaves like no selection.
  assert.equal(moveSelection(shapes, 99, "ArrowDown").id, 1);
  // Right picks the aligned neighbour, not the far corner shape.
  assert.equal(moveSelection(shapes, 1, "ArrowRight").id, 2);
  assert.equal(moveSelection(shapes, 1, "ArrowDown").id, 3);
  assert.equal(moveSelection(shapes, 2, "ArrowLeft").id, 1);
  assert.equal(moveSelection(shapes, 3, "ArrowUp").id, 1);
  // Nothing further right than shape 4: wrap to the leftmost shape.
  assert.equal(moveSelection(shapes, 4, "ArrowRight").id, 1);
  // A single shape stays selected; no shapes means no selection.
  assert.equal(moveSelection([shapes[0]], 1, "ArrowRight").id, 1);
  assert.equal(moveSelection([], null, "ArrowRight"), null);
});

test("keyboard activation hits only a live selected shape", () => {
  const shapes = [shape(1, 100, 100, 1000), shape(2, 300, 300, 1000)];
  const hit = attemptKeyboardHit(shapes, 1, 2000, 3000);
  assert.equal(hit.hit, true);
  assert.equal(hit.shape.id, 1);
  assert.deepEqual(
    hit.remaining.map((s) => s.id),
    [2],
  );
  // No selection is a miss and changes nothing.
  const noSelection = attemptKeyboardHit(shapes, null, 2000, 3000);
  assert.equal(noSelection.hit, false);
  assert.equal(noSelection.remaining, shapes);
  // A shape that has shrunk away can no longer be shot.
  const expired = attemptKeyboardHit(shapes, 1, 4000, 3000);
  assert.equal(expired.hit, false);
  assert.equal(expired.remaining, shapes);
});

test("canvas is keyboard-operable: select, shoot, score, and miss", async (t) => {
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
              export const shell = { score: null };
              shell.setScore = (value) => { shell.score = value; };
              shell.setGameOver = () => {};
              export const useGameShell = () => shell;
            `;
        },
      },
    ],
  });
  t.after(() => server.close());
  const { default: ShapeShooter } = await server.ssrLoadModule(
    "/src/games/ShapeShooter/index.jsx",
  );
  const { shell } = await server.ssrLoadModule(
    "/src/components/GameShell/GameShell.jsx",
  );

  const document = new EventTarget();
  let drawFrame;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
  };
  globalThis.window = Object.assign(new EventTarget(), {
    document,
    requestAnimationFrame: (callback) => {
      drawFrame = callback;
      return 1;
    },
    cancelAnimationFrame: () => {},
  });
  globalThis.document = document;

  const strokes = [];
  const ctx = {
    fillRect() {},
    beginPath() {},
    arc() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    setLineDash() {},
    stroke() {
      strokes.push(this.strokeStyle);
    },
  };
  const canvasNode = {
    getContext: () => ctx,
    addEventListener() {},
    removeEventListener() {},
    focus() {
      this.focused = true;
    },
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
  };

  let tree;
  t.after(() => {
    if (tree) act(() => tree.unmount());
    if (previous.window === undefined) delete globalThis.window;
    else globalThis.window = previous.window;
    if (previous.document === undefined) delete globalThis.document;
    else globalThis.document = previous.document;
  });
  act(() => {
    tree = create(createElement(ShapeShooter), {
      createNodeMock: (node) => (node.type === "canvas" ? canvasNode : null),
    });
  });

  const start = tree.root
    .findAll((node) => typeof node.type === "string")
    .find((node) => node.props.children === "Start");
  act(() => start.props.onClick());
  assert.equal(canvasNode.focused, true, "game area takes focus on start");

  const canvas = tree.root.findByType("canvas");
  assert.equal(canvas.props.tabIndex, 0);
  assert.equal(canvas.props["aria-label"], "Shape Shooter game area");
  assert.equal(
    canvas.props["aria-describedby"],
    "shape-shooter-instructions",
  );
  const status = () => tree.root.findByProps({ "aria-live": "polite" });
  assert.equal(status().props.role, "status");

  const press = (key) => {
    let prevented = false;
    act(() =>
      canvas.props.onKeyDown({
        key,
        preventDefault() {
          prevented = true;
        },
      }),
    );
    return prevented;
  };
  const runFrames = (count) => {
    for (let i = 0; i < count; i++) act(() => drawFrame(i * 16));
  };

  // Shooting before selecting anything is a miss and scores nothing.
  assert.equal(press("Enter"), true);
  assert.match(status().props.children, /^Miss\./);
  assert.equal(shell.score, 0);

  // The first shape spawns on frame 80; arrow keys then select it and
  // the next drawn frame shows the white selection ring.
  runFrames(80);
  assert.equal(press("ArrowRight"), true);
  const selected = status().props.children.match(
    /^Selected (\w+), worth (\d+) points\./,
  );
  assert.ok(selected, status().props.children);
  strokes.length = 0;
  runFrames(1);
  assert.ok(strokes.includes("#ffffff"), "selection ring is drawn");

  // Enter shoots the selected shape and adds exactly its points.
  assert.equal(press("Enter"), true);
  assert.match(
    status().props.children,
    new RegExp(`^Hit ${selected[1]} for ${selected[2]} points\\.`),
  );
  assert.equal(shell.score, Number(selected[2]));

  // Unrelated keys are left alone.
  assert.equal(press("x"), false);
});
