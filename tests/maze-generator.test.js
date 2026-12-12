import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMaze } from '../src/utils/mazeGenerator.js';

function isReachable(maze, startX, startY, endX, endY) {
  const rows = maze.length;
  const cols = maze[0].length;
  if (
    startX < 0 ||
    startX >= cols ||
    startY < 0 ||
    startY >= rows ||
    endX < 0 ||
    endX >= cols ||
    endY < 0 ||
    endY >= rows
  ) {
    return false;
  }
  if (maze[startY][startX] !== 0 || maze[endY][endX] !== 0) {
    return false;
  }

  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  const queue = [[startX, startY]];
  visited[startY][startX] = true;

  for (let head = 0; head < queue.length; head++) {
    const [cx, cy] = queue[head];
    if (cx === endX && cy === endY) {
      return true;
    }
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (
        nx >= 0 &&
        nx < cols &&
        ny >= 0 &&
        ny < rows &&
        !visited[ny][nx] &&
        maze[ny][nx] === 0
      ) {
        visited[ny][nx] = true;
        queue.push([nx, ny]);
      }
    }
  }
  return false;
}

test('generateMaze produces traversable routes from start to exit across dimensions', () => {
  const cases = [
    [3, 3],
    [4, 4],
    [5, 5],
    [10, 10],
    [21, 15],
  ];

  for (const [cols, rows] of cases) {
    const expectedWidth = cols % 2 === 0 ? cols + 1 : cols;
    const expectedHeight = rows % 2 === 0 ? rows + 1 : rows;

    for (let run = 0; run < 3; run++) {
      const maze = generateMaze(cols, rows);
      assert.equal(maze.length, expectedHeight, `height mismatch for ${cols}x${rows}`);
      assert.equal(maze[0].length, expectedWidth, `width mismatch for ${cols}x${rows}`);

      const startX = 0;
      const startY = 1;
      const endX = expectedWidth - 1;
      const endY = expectedHeight - 2;

      assert.equal(maze[startY][startX], 0, `start cell must be open for ${cols}x${rows}`);
      assert.equal(maze[endY][endX], 0, `exit cell must be open for ${cols}x${rows}`);
      assert.equal(
        isReachable(maze, startX, startY, endX, endY),
        true,
        `exit unreachable from start for ${cols}x${rows} (run ${run})`,
      );
    }
  }
});
