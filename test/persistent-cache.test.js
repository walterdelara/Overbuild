import test from 'node:test';
import assert from 'node:assert/strict';
import {evictionKeys,persistentCache} from '../src/persistent-cache.js';
test('multiple small records remain under budget',()=>{assert.deepEqual(evictionKeys([{key:'a',bytes:10,used:1},{key:'b',bytes:20,used:2}],'c',30,60),[]);});
test('evict least recently used records until byte budget fits',()=>{assert.deepEqual(evictionKeys([{key:'a',bytes:20,used:9},{key:'b',bytes:20,used:1},{key:'c',bytes:20,used:4}],'d',30,60),['b','c']);});
test('replacement does not count old record twice; oversize cannot evict',()=>{const entries=[{key:'a',bytes:40,used:1},{key:'b',bytes:20,used:2}];assert.deepEqual(evictionKeys(entries,'a',30,60),[]);assert.equal(evictionKeys(entries,'a',61,60),null);});
test('count cap and no storage fallback',async()=>{assert.deepEqual(evictionKeys([{key:'a',bytes:1,used:1},{key:'b',bytes:1,used:2}],'c',1,10,2),['a']);const disk=persistentCache('none','records',10,r=>r.bytes);assert.equal(await disk.read('a'),null);assert.equal(await disk.write({key:'a',bytes:1}),null);assert.equal(await disk.clear(),null);});
