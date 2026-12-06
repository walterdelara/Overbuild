import test from 'node:test';import assert from 'node:assert/strict';import {formatBytes,exportFormat,regionBlocks,pasteRegion} from '../src/formats.js';import {readNBT,convert,decodeFile} from '../src/parser.js';
const blocks=[{x:0,y:0,z:0,name:'minecraft:stone'},{x:1,y:1,z:2,name:'minecraft:oak_stairs[facing=north,half=bottom]'}];
for(const format of ['schem','litematic','nbt'])test(format+' round trip',async()=>{assert.deepEqual(await decodeFile(await exportFormat(blocks,format,3953)),blocks)});
test('litematic packed cross-word indices',()=>{const a=Array.from({length:45},(_,x)=>({x,y:0,z:0,name:'minecraft:'+['stone','dirt','glass','oak_planks','sand'][x%5]}));assert.deepEqual(convert(readNBT(formatBytes(a,'litematic'))),a)});
test('region inclusive and paste overwrite',()=>{const s=regionBlocks(blocks,{x:0,y:0,z:0},{x:0,y:0,z:0});assert.deepEqual(s,[blocks[0]]);const p=pasteRegion(blocks,s,{x:1,y:1,z:2});assert.equal(p.length,2);assert.equal(p[1].name,'minecraft:stone');});
test('data version and empty selection',()=>{assert.equal(readNBT(formatBytes(blocks,'schem',1234)).DataVersion,1234);assert.throws(()=>formatBytes([],'nbt'));});
