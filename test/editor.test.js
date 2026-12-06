import test from 'node:test';import assert from 'node:assert/strict';import {editBlock,replaceMaterial,transformBlocks,schematicBytes,exportFile} from '../src/editor.js';import {readNBT,convert,decodeFile} from '../src/parser.js';
const a={x:0,y:0,z:0,name:'minecraft:stone'},b={x:1,y:1,z:2,name:'minecraft:oak_stairs[facing=north,half=bottom]'};
test('place paint remove without mutating input',()=>{const original=[a];assert.equal(editBlock(original,b,b.name).length,2);assert.equal(editBlock(original,a,'minecraft:glass')[0].name,'minecraft:glass');assert.equal(editBlock(original,a,null).length,0);assert.equal(original[0].name,'minecraft:stone')});
test('material replace',()=>assert.equal(replaceMaterial([a,b],'minecraft:stone','minecraft:dirt')[0].name,'minecraft:dirt'));
test('rotate facing and coordinates',()=>assert.deepEqual(transformBlocks([b],'rotate')[0],{...b,x:-2,z:1,name:'minecraft:oak_stairs[facing=east,half=bottom]'}));
test('mirror coordinates',()=>assert.equal(transformBlocks([b],'mirror')[0].x,-1));
test('NBT export roundtrip',()=>assert.deepEqual(convert(readNBT(schematicBytes([a,b]))),[a,b]));
test('compressed export roundtrip',async()=>assert.deepEqual(await decodeFile(await exportFile([a,b])),[a,b]));
