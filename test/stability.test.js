import test from 'node:test';
import assert from 'node:assert/strict';
import {evictionKeys,historyTrim} from '../src/performance.js';
test('cache eviction preserves visible layers and removes oldest inactive entries',()=>{const c=new Map([['a',{weight:60}],['b',{weight:1000}],['c',{weight:60}]]);assert.deepEqual(evictionKeys(c,new Set(['b']),60),['a']);});
test('cache within budget is retained',()=>{assert.deepEqual(evictionKeys(new Map([['a',{weight:10}]]),new Set(),10),[]);});
test('history budget trims older snapshots but keeps last undo',()=>{const a=Array(6),b=Array(6),c=Array(6);assert.deepEqual(historyTrim([a,b,c],12),[b,c]);assert.deepEqual(historyTrim([a],1),[a]);});
test('history count is bounded',()=>{assert.equal(historyTrim(Array.from({length:20},()=>[]),100,12).length,12);});
