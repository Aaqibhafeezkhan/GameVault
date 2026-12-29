import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import styledModule from "styled-components";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

const DRAW_MOVES = [
  6, 3, 2, 4, 1, 6, 6, 1, 6, 2, 0, 6, 0, 3,
  3, 3, 4, 6, 2, 1, 1, 0, 2, 5, 3, 5, 3, 4,
  0, 5, 5, 0, 4, 5, 5, 1, 0, 4, 1, 4, 2, 2,
];
const WIN_MOVES = [
  2, 1, 2, 0, 3, 3, 2, 4, 3, 2, 6, 1, 2, 5,
  4, 6, 5, 4, 2, 3, 0, 3, 5, 0, 6, 5, 4, 6,
  4, 4, 6, 5, 5, 6, 3, 0, 1, 0, 1, 1, 1, 0,
];

// Node loads the CommonJS build here, where the default export is one level down.
const styled = styledModule.default ?? styledModule;

// A styled component and the element it renders can both have the same role.
function hasRole(role) {
  return (node) => typeof node.type === "string" && node.props.role === role;
}

const RoleBearingStatus = styled.div`color: inherit;`;

function installBrowserGlobals(t) {
  const names = ["window", "document", "HTMLElement", "HTMLAnchorElement"];
  const previous = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  const storage = new Map();
  const eventTarget = () => ({
    addEventListener() {},
    removeEventListener() {},
  });

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      ...eventTarget(),
      location: { hash: "#/game/connect4" },
      history: {
        state: { idx: 0 },
        go() {},
        replaceState(state, _title, url) {
          this.state = state;
          if (typeof url === "string" && url.includes("#")) {
            globalThis.window.location.hash = url.slice(url.indexOf("#"));
          }
        },
      },
      localStorage: {
        getItem(key) {
          return storage.has(key) ? storage.get(key) : null;
        },
        setItem(key, value) {
          storage.set(key, String(value));
        },
        removeItem(key) {
          storage.delete(key);
        },
        clear() {
          storage.clear();
        },
      },
    },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: {
      ...eventTarget(),
      hidden: false,
      activeElement: null,
    },
  });
  Object.defineProperty(globalThis, "HTMLElement", {
    configurable: true,
    writable: true,
    value: class HTMLElement {},
  });
  Object.defineProperty(globalThis, "HTMLAnchorElement", {
    configurable: true,
    writable: true,
    value: class HTMLAnchorElement extends globalThis.HTMLElement {},
  });

  t.after(() => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
}

test("Connect Four announces turns and results through the real GameShell", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());

  const { default: Connect4 } = await server.ssrLoadModule("/src/games/Connect4/index.jsx");
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  installBrowserGlobals(t);

  for (const [name, vsAi, moves, expected] of [
    ["a player's last drop draws", false, DRAW_MOVES, "Draw"],
    ["the delayed AI drop draws", true, DRAW_MOVES, "Draw"],
    ["a player's last drop can still win", false, WIN_MOVES, "P2 wins!"],
    ["the delayed AI drop can still win", true, WIN_MOVES, "P2 wins!"],
  ]) {
    await t.test(name, (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      let sample = 0;
      t.mock.method(Math, "random", () => sample);
      let tree;
      act(() => {
        tree = create(
          createElement(
            MemoryRouter,
            { initialEntries: ["/game/connect4"] },
            createElement(GameShell, { title: "Connect Four" }, createElement(Connect4)),
          ),
        );
      });
      t.after(() => act(() => tree.unmount()));

      const buttons = (label) => tree.root.findAllByType("button")
        .filter((node) => node.props.children === label);
      const click = (label, index = 0) => act(() => buttons(label)[index].props.onClick());
      const discs = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$win"));
      const filled = () => discs().filter((disc) => disc.props.$player !== null).length;
      const isHidden = (node) => {
        for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
          if (ancestor.props["aria-hidden"] === true) return true;
        }
        return false;
      };
      const status = () => {
        const regions = tree.root.findAll(hasRole("status")).filter((node) => !isHidden(node));
        assert.equal(regions.length, 1, "exactly one status region should be exposed");
        assert.equal(regions[0].props["aria-atomic"], "true");
        return regions[0].props.children;
      };
      const tick = (ms) => act(() => t.mock.timers.tick(ms));

      assert.equal(status(), "P1's turn");
      click(vsAi ? "Easy" : "vs Human");

      moves.forEach((column, index) => {
        if (vsAi && index % 2 === 1) {
          const openColumns = discs().slice(0, 7)
            .flatMap((disc, col) => disc.props.$player === null ? [col] : []);
          assert.ok(openColumns.includes(column));
          sample = (openColumns.indexOf(column) + 0.5) / openColumns.length;
          tick(399);
          assert.equal(filled(), index);
          assert.equal(status(), "P2's turn");
          assert.equal(tree.root.findAll(hasRole("dialog")).length, 0);
          tick(1);
        } else {
          click("▼", column);
        }

        assert.equal(filled(), index + 1);
        if (index < moves.length - 1) {
          assert.equal(status(), index % 2 === 0 ? "P2's turn" : "P1's turn");
        }
      });

      assert.equal(status(), expected);
      const dialog = tree.root.find(hasRole("dialog"));
      assert.equal(dialog.find(hasRole("status")).props.id, "game-shell-result-announcement");
      assert.equal(discs().filter((disc) => disc.props.$win).length, expected === "Draw" ? 0 : 4);

      click("Play Again");
      assert.equal(status(), "P1's turn");
      assert.equal(filled(), 0);
    });
  }

  await t.test("an invalid move in a full column does not change the announcement", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let tree;
    act(() => {
      tree = create(
        createElement(
          MemoryRouter,
          { initialEntries: ["/game/connect4"] },
          createElement(GameShell, { title: "Connect Four" }, createElement(Connect4)),
        ),
      );
    });
    t.after(() => act(() => tree.unmount()));

    const buttons = (label) => tree.root.findAllByType("button")
      .filter((node) => node.props.children === label);
    const click = (label, index = 0) => act(() => buttons(label)[index].props.onClick());
    const discs = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$win"));
    const filled = () => discs().filter((disc) => disc.props.$player !== null).length;
    const status = () => {
      const regions = tree.root.findAll(hasRole("status"));
      assert.equal(regions.length, 1);
      assert.equal(regions[0].props["aria-atomic"], "true");
      return regions[0].props.children;
    };

    click("vs Human");
    for (let move = 0; move < 6; move += 1) click("▼", 0);

    assert.equal(filled(), 6);
    assert.equal(status(), "P1's turn");
    click("▼", 0);
    assert.equal(filled(), 6);
    assert.equal(status(), "P1's turn");
  });
});


test("hasRole counts the rendered host for a styled status component once", (t) => {
  let tree;
  act(() => {
    tree = create(createElement(RoleBearingStatus, { role: "status", "aria-atomic": "true" }));
  });
  t.after(() => act(() => tree.unmount()));

  const propMatches = tree.root.findAll((node) => node.props.role === "status");
  const hostMatches = tree.root.findAll(hasRole("status"));
  assert.equal(propMatches.length, 2, "the styled wrapper and rendered host both carry the role");
  assert.equal(hostMatches.length, 1, "the matcher counts only the rendered host element");
  assert.equal(hostMatches[0].type, "div");
});
