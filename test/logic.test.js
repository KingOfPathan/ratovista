import test from "node:test";
import assert from "node:assert/strict";
import {normalizeRate, checkBoard} from '../shared/checks.js';
import {splitPages} from '../shared/pages.js';

test("typed rates", () => {
  for (const [text, d, expected] of [
    [" 007.5\n",4,"7.5000"], [".5",2,"0.50"], ["5.",0,"5"],
    ["000000001",2,"1.00"], ["999999999.123456789123456789",18,"999999999.123456789123456789"]
  ]) assert.equal(normalizeRate(text,d),expected);
  for (const text of [undefined,null,5,""," ",".","0","000.00",".0","1.000","1.2.3",
    "0000000001","1234567890","+1","-1","1,2","1e2","1 2","1a","1\u0661"])
    assert.equal(normalizeRate(text,2),null,String(text));
});

const board = (...rows) => ({id:1, rows, columns:[
  {key:"s",role:"sell",decimals:3}, {key:"b",role:"buy",decimals:1},
  {key:"p",role:"plain",decimals:18}
]});
const row = (id,b,s,p="1") => ({id,name:"Euro",values:{b,s,p}});
function codes(items) {
  return items.map(({rowId,key,code,message}) => {
    assert.match(message,/^Euro /);
    return [rowId,key,code];
  });
}

test("empty, duplicate and missing or invalid cells", () => {
  const empty = checkBoard(board(),[]);
  assert.deepEqual(empty.errors.map(e=>[e.rowId,e.key,e.code]),[[null,null,"empty"]]);
  assert.deepEqual(empty.rows,[]);
  const result = checkBoard(board(row(1,"1","1"),row(1,"0",undefined,"bad")));
  assert.deepEqual(codes(result.errors),[[1,null,"duplicate"],[1,"s","invalid"],[1,"b","invalid"],[1,"p","invalid"]]);
  assert.deepEqual(result.rows[1].values,{s:null,b:null,p:null});
  assert.deepEqual(result.warnings,[]);
});

test("copies and compares across precisions, skipping invalid history", () => {
  const input = board(row(1,"002","1.999"),row(2,"2","2"));
  const last = [{id:1,values:{s:"bad",b:"0"}}];
  const snapshot = JSON.stringify([input,last]);
  const result = checkBoard(input,last);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(codes(result.warnings),[[1,"s","sell_below_buy"]]);
  assert.deepEqual(result.rows[0],row(1,"2.0","1.999","1.000000000000000000"));
  assert.notEqual(result.rows[0],input.rows[0]);
  assert.notEqual(result.rows[0].values,input.rows[0].values);
  assert.equal(JSON.stringify([input,last]),snapshot);
});

test("strict percent boundary in both directions by ID and key", () => {
  const last = [2,1].map(id=>row(id,"10.0000","20","1"));
  const input = board(row(1,"9","22","1.100000000000000001"),
    row(2,"11","18",".899999999999999999"),row(3,"1","2"));
  assert.deepEqual(codes(checkBoard(input,last).warnings),[[1,"p","big_change"],[2,"p","big_change"]]);
  assert.deepEqual(codes(checkBoard(board(row(1,"9.4","21")),last,5.5).warnings),[[1,"b","big_change"]]);
});

test("ordered pages including remainder", () => {
  const rows = [1,2,3,4,5];
  assert.deepEqual(splitPages(rows,2),[[1,2],[3,4],[5]]);
  assert.deepEqual(splitPages(rows,5),[[1,2,3,4,5]]);
  assert.deepEqual(splitPages([],1),[]);
  for (const size of [0,-1,1.5,NaN,Infinity,"2",undefined])
    assert.throws(()=>splitPages([],size),RangeError);
});
