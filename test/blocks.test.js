import {test} from 'node:test';import assert from 'node:assert/strict';import {shape,pixels,state} from '../src/blocks.js';
test('top slab and double slab',()=>{assert.equal(shape('minecraft:oak_slab[type=top]')[0].y,.25);assert.equal(shape('minecraft:oak_slab[type=double]')[0].h,1)});
test('stair facing',()=>{assert.equal(shape('minecraft:oak_stairs[facing=east,half=bottom]')[1].x,.25)});
test('fence connection',()=>{assert.equal(shape('minecraft:oak_fence[north=true]').length,3)});
test('pixel textures deterministic and glass alpha',()=>{assert.deepEqual(pixels('oak_planks',0x997744),pixels('oak_planks',0x997744));assert.equal(pixels('glass',0xffffff)[(5*16+5)*4+3],110)});
