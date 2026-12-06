import {test} from 'node:test';import assert from 'node:assert/strict';import {shape,surfaceStyle} from '../src/blocks.js';import {fallbackFaces} from '../src/pack.js';
test('fluid level and flowing texture',()=>{assert.ok(shape('water[level=7]')[0].h<shape('water[level=0]')[0].h);assert.equal(shape('lava[level=8]')[0].h,1);assert.equal(fallbackFaces('water')[2],'minecraft:block/water_still');});
test('stair corner geometry',()=>{assert.equal(shape('oak_stairs[facing=north,shape=inner_left]').length,3);assert.equal(shape('oak_stairs[facing=north,shape=outer_right]')[1].w,.5);});
test('wall heights and post',()=>{const a=shape('cobblestone_wall[up=false,north=low,east=tall]');assert.equal(a.length,2);assert.equal(a[0].h,1);assert.equal(a[1].h,.875);});
test('surface styles',()=>{assert.equal(surfaceStyle('glass').blend,true);assert.equal(surfaceStyle('oak_leaves').cutout,true);assert.ok(surfaceStyle('lava').emissive);});
test('snow and doors',()=>{assert.equal(shape('snow[layers=3]')[0].h,3/8);assert.notDeepEqual(shape('oak_door[facing=north,open=true,hinge=left]'),shape('oak_door[facing=north,open=true,hinge=right]'));});
