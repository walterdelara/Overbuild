import test from 'node:test';import assert from 'node:assert/strict';import {variants,resolveModel,textureRef,matches} from '../src/pack.js';
test('variant selection',()=>assert.equal(variants({variants:{'axis=x':{model:'x'},'axis=y':{model:'y'}}},{axis:'y'})[0].model,'y'));
test('multipart OR',()=>assert.equal(matches({OR:[{north:'true'},{south:'true'}]},{south:'true'}),true));
test('parent elements and overrides',()=>{const m=resolveModel('block/child',new Map([['minecraft:block/base',{elements:[{}],textures:{all:'block/stone'}}],['minecraft:block/child',{parent:'block/base',textures:{all:'block/dirt'}}]]));assert.equal(m.elements.length,1);assert.equal(textureRef('#all',m.textures),'minecraft:block/dirt')});
test('cycle handling',()=>assert.equal(textureRef('#a',{a:'#b',b:'#a'}),null));

import {fallbackFaces} from '../src/pack.js';
test('texture-only pack aliases',()=>{assert.equal(fallbackFaces('oak_slab')[0],'minecraft:block/oak_planks');assert.equal(fallbackFaces('oak_log',{axis:'x'})[0],'minecraft:block/oak_log_top');assert.equal(fallbackFaces('grass_block')[3],'minecraft:block/dirt');});
