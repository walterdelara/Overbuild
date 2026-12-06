import {test} from 'node:test';import assert from 'node:assert/strict';import {convert,readNBT} from '../src/parser.js';
test('Sponge v2 coordinates and air',()=>assert.deepEqual(convert({Width:2,Height:1,Length:2,Palette:{'minecraft:air':0,'minecraft:stone':1},BlockData:Uint8Array.of(1,0,0,1)}),[{x:0,y:0,z:0,name:'minecraft:stone'},{x:1,y:0,z:1,name:'minecraft:stone'}]));
test('Sponge v3 wrapper',()=>assert.equal(convert({Schematic:{Width:1,Height:1,Length:1,Blocks:{Palette:{'minecraft:stone':0},Data:Uint8Array.of(0)}}})[0].name,'minecraft:stone'));
test('Litematic negative dimensions and packed palette',()=>assert.deepEqual(convert({Regions:{R:{Size:{x:-2,y:1,z:1},Position:{x:4,y:0,z:0},BlockStatePalette:[{Name:'minecraft:air'},{Name:'minecraft:stone'}],BlockStates:[4n]}}}),[{x:4,y:0,z:0,name:'minecraft:stone'}]));
test('legacy numeric IDs',()=>assert.equal(convert({Width:1,Height:1,Length:1,Blocks:Uint8Array.of(1)})[0].name,'minecraft:stone'));
test('NBT integer',()=>assert.equal(readNBT(Uint8Array.of(10,0,0,3,0,1,65,0,0,0,5,0)).A,5));
