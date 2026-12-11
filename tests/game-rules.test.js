import test from 'node:test';import assert from 'node:assert/strict';import{checkTicTacToeWinner,isTicTacToeDraw,placeTicTacToeMove,canFlipMemoryCard,isReverseDirection,slide2048Row,createMinesweeperBoard}from'../src/utils/gameRules.js';
test('Tic-Tac-Toe detects rows columns and diagonals',()=>{for(const line of[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]){const b=Array(9).fill(null);for(const i of line)b[i]='X';assert.deepEqual(checkTicTacToeWinner(b),{winner:'X',line});}});
test('Tic-Tac-Toe identifies a draw',()=>{assert.equal(isTicTacToeDraw(['X','O','X','X','O','O','O','X','X']),true);assert.equal(isTicTacToeDraw(['X','O','X','X','O','O','O','X',null]),false);});
test('Memory rejects flipping matched, flipped or locked cards',()=>{assert.equal(canFlipMemoryCard({flipped:false,matched:false}),true);assert.equal(canFlipMemoryCard({flipped:true,matched:false}),false);assert.equal(canFlipMemoryCard({flipped:false,matched:true}),false);assert.equal(canFlipMemoryCard({flipped:false,matched:false},true),false);});
test('Snake prevents queued opposite directions',()=>{assert.equal(isReverseDirection({x:1,y:0},{x:-1,y:0}),true);assert.equal(isReverseDirection({x:0,y:-1},{x:-1,y:0}),false);});
test('2048 merges each tile at most once per move',()=>{assert.deepEqual(slide2048Row([2,2,2,0]),{row:[4,2,0,0],gained:4});assert.deepEqual(slide2048Row([2,2,2,2]),{row:[4,4,0,0],gained:8});assert.deepEqual(slide2048Row([4,4,8,8]),{row:[8,16,0,0],gained:24});});
test('Minesweeper first reveal is safe in corners and center with exact mine count',()=>{for(const[r,c]of[[0,0],[0,8],[8,0],[8,8],[4,4]]){const b=createMinesweeperBoard(9,9,10,r,c,()=>.37);assert.equal(b[r][c].mine,false);assert.equal(b.flat().filter(x=>x.mine).length,10);for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const nr=r+dr,nc=c+dc;if(nr>=0&&nr<9&&nc>=0&&nc<9)assert.equal(b[nr][nc].mine,false);}}});
test('Minesweeper rejects impossible mine counts rather than looping',()=>assert.throws(()=>createMinesweeperBoard(3,3,1,1,1),RangeError));

test('Tic-Tac-Toe move helper never overwrites an occupied cell',()=>{
 const board=['X',null,null,null,null,null,null,null,null];
 const unchanged=placeTicTacToeMove(board,0,'O');
 assert.strictEqual(unchanged,board);
 assert.equal(unchanged[0],'X');
 const next=placeTicTacToeMove(board,1,'O');
 assert.notStrictEqual(next,board);
 assert.equal(next[1],'O');
 assert.equal(board[1],null);
 assert.strictEqual(placeTicTacToeMove(board,9,'O'),board);
});
