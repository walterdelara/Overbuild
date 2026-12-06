import test from 'node:test';import assert from 'node:assert/strict';import {filterBlocks,findBlock,readChecklist,saveChecklist} from '../src/tools.js';
const b=[{x:-2,y:5,z:3,name:'minecraft:oak_log[axis=y]'},{x:0,y:5,z:3,name:'minecraft:stone'}];
test('material isolate and hide ignore block state',()=>{assert.deepEqual(filterBlocks(b,'oak_log','isolate'),[b[0]]);assert.deepEqual(filterBlocks(b,'oak_log','hide'),[b[1]]);});
test('highlight and no selection preserve blocks',()=>{assert.equal(filterBlocks(b,'oak_log','highlight'),b);assert.equal(filterBlocks(b,'','isolate'),b)});
test('coordinate lookup supports negative coordinates',()=>{const l=new Map([[5,b]]);assert.equal(findBlock(l,-2,5,3),b[0]);assert.equal(findBlock(l,0,4,3),undefined)});
test('checklist persistence and project isolation',()=>{const m=new Map(),s={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};saveChecklist(s,'a',new Set(['stone']));assert.deepEqual([...readChecklist(s,'a')],['stone']);assert.equal(readChecklist(s,'b').size,0);m.set('a:materials','bad');assert.equal(readChecklist(s,'a').size,0)});
