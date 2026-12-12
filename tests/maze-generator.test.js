import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMaze } from '../src/utils/mazeGenerator.js';

const WALL = 1;
const OPEN = 0;

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function withSeededRandom(seed, callback) {
  const originalRandom = Math.random;
  Math.random = createSeededRandom(seed);
  try {
    return callback();
  } finally {
    Math.random = originalRandom;
  }
}

function isWithin(maze, x, y) {
  return y >= 0 && y < maze.length && x >= 0 && x < maze[0].length;
}

function reachable(maze, startX, startY, endX, endY) {
  if (!isWithin(maze, startX, startY) || !isWithin(maze, endX, endY)) {
    return false;
  }
  if (maze[startY][startX] !== OPEN || maze[endY][endX] !== OPEN) {
    return false;
  }

  const visited = maze.map(row => row.map(() => false));
  const queue = [[startX, startY]];
  visited[startY][startX] = true;

  for (let head = 0; head < queue.length; head += 1) {
    const [x, y] = queue[head];
    if (x === endX && y === endY) {
      return true;
    }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (isWithin(maze, nx, ny) && !visited[ny][nx] && maze[ny][nx] === OPEN) {
        visited[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}

const DIMENSIONS = [
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [2, 31],
  [31, 2],
  [11, 21],
  [21, 11],
  [11, 11],
  [21, 21],
  [31, 31],
];

test('maze start and exit are in bounds, open, and connected across representative dimensions', () => {
  DIMENSIONS.forEach(([cols, rows], index) => {
    const maze = withSeededRandom(index + 1, () => generateMaze(cols, rows));
    const width = maze[0].length;
    const height = maze.length;
    const start = { x: 1, y: 1 };
    const exit = { x: width - 2, y: height - 2 };
    const exitOpening = { x: width - 1, y: height - 2 };

    assert.ok(isWithin(maze, start.x, start.y), `${cols}x${rows}: start must be in bounds`);
    assert.ok(isWithin(maze, exit.x, exit.y), `${cols}x${rows}: exit must be in bounds`);
    assert.ok(isWithin(maze, exitOpening.x, exitOpening.y), `${cols}x${rows}: exit opening must be in bounds`);
    assert.equal(maze[start.y][start.x], OPEN, `${cols}x${rows}: start must be traversable`);
    assert.equal(maze[exit.y][exit.x], OPEN, `${cols}x${rows}: exit must be traversable`);
    assert.equal(maze[exitOpening.y][exitOpening.x], OPEN, `${cols}x${rows}: exit opening must be traversable`);
    assert.ok(reachable(maze, start.x, start.y, exit.x, exit.y), `${cols}x${rows}: exit must be reachable from start`);
    assert.ok(
      reachable(maze, start.x, start.y, exitOpening.x, exitOpening.y),
      `${cols}x${rows}: exit opening must be reachable from start`,
    );
  });
});

test('repeated generated mazes always keep the exit reachable at each difficulty size', () => {
  const sizes = [11, 21, 31];
  const runsPerSize = 30;

  for (const size of sizes) {
    for (let run = 0; run < runsPerSize; run += 1) {
      const seed = size * 1000 + run;
      const maze = withSeededRandom(seed, () => generateMaze(size, size));
      const width = maze[0].length;
      const height = maze.length;
      const exit = { x: width - 2, y: height - 2 };

      assert.equal(maze[1][1], OPEN, `${size}x${size} run ${run}: start must be traversable`);
      assert.equal(maze[exit.y][exit.x], OPEN, `${size}x${size} run ${run}: exit must be traversable`);
      assert.ok(
        reachable(maze, 1, 1, exit.x, exit.y),
        `${size}x${size} run ${run}: exit must be reachable from start`,
      );
    }
  }
});

test('minimum supported dimension still yields a solvable maze', () => {
  for (let run = 0; run < 10; run += 1) {
    const maze = withSeededRandom(run + 1, () => generateMaze(2, 2));
    assert.equal(maze.length, 3);
    assert.equal(maze[0].length, 3);
    assert.equal(maze[0][0], WALL, 'outer corner remains a wall');
    assert.ok(reachable(maze, 1, 1, 1, 1), '2x2 start and exit coincide at the center cell');
    assert.ok(reachable(maze, 1, 1, 2, 1), '2x2 exit opening must be reachable from start');
  }
});
