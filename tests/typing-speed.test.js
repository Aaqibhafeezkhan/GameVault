import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("Typing Speed only awards WPM after a correct character", async (t) => {
  const fixtures = {
    shell: `
      export const scores = [], completions = [];
      const context = {
        setScore: (value) => scores.push(value),
        setGameOver: (value) => completions.push(value),
      };
      export const useGameShell = () => context;
    `,
    timer: `
      const timer = { elapsed: 31, start() {}, stop() {} };
      export const useTimer = () => timer;
    `,
    words: 'export const SENTENCES = ["One two"];',
  };
  const imports = {
    "../../components/GameShell/GameShell": "shell",
    "../../hooks/useTimer": "timer",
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
  const { scores, completions } = await server.ssrLoadModule("virtual:typing-speed-shell");
  let tree;
  act(() => { tree = create(createElement(TypingSpeed)); });
  t.after(() => act(() => tree.unmount()));
  act(() => tree.root.findByType("button").props.onClick());

  const stat = (label) => {
    const text = tree.root.findAllByType("div")
      .filter((node) => node.children.every((child) => typeof child === "string"))
      .map((node) => node.children.join(""));
    const index = text.indexOf(label);
    assert.ok(index > 0);
    return text[index - 1];
  };
  assert.equal(stat("WPM"), "0");
  for (const [value, wpm, accuracy] of [
    ["X", 0, "0%"],
    ["One", 2, "100%"],
    ["", 0, "100%"],
    ["One two", 4, "100%"],
  ]) {
    act(() => tree.root.findByType("input").props.onChange({ target: { value } }));
    assert.equal(stat("WPM"), String(wpm), JSON.stringify(value));
    assert.equal(stat("ACCURACY"), accuracy, JSON.stringify(value));
    assert.equal(scores.at(-1), wpm, JSON.stringify(value));
  }
  assert.deepEqual(completions, [true]);
});
