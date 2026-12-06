import test from 'node:test';
import assert from 'node:assert/strict';
import {planPreview} from '../src/mesh-plan.js';
import {occupancy,faceMask,boundaryMask} from '../src/meshing.js';
import {expandedOccupancy,expandedFaceMask} from '../src/greedy-optimization.js';
import {packPreview,unpackPreview} from '../src/preview-buffer.js';
const stone='minecraft:stone',glass='minecraft:glass',verified=new Set([stone]);
const cell=(x,y,z,name=stone,extra={})=>({x,y,z,name,sx:1,sy:1,sz:1,...extra});
function reference(list,cull,model){const neighbors=cull&&!list.every(b=>b.sourceMask!==undefined)?occupancy(list):null,expanded=cull?expandedOccupancy(list,verified):null;return list.map(b=>b.sx===1&&b.sy===1&&b.sz===1?{...b,previewMask:(model?boundaryMask(b,neighbors):faceMask(b,neighbors))&(cull?(b.sourceMask??63):63)&expandedFaceMask(b,expanded,verified)}:b);}
function compare(list){for(const cull of [true,false])for(const model of [true,false]){const actual=planPreview(list,cull,false,null,'dense',model,verified).flatMap(c=>c.items);const sort=a=>a.map(b=>JSON.stringify(b)).sort();assert.deepEqual(sort(actual),sort(reference(list,cull,model)));}}
test('dense preview matches conservative masks with source masks, mixed types and negative coordinates',()=>{let seed=10;const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;for(let trial=0;trial<30;trial++){const list=[];for(let x=-4;x<4;x++)for(let y=-3;y<4;y++)for(let z=-2;z<3;z++)if(random()<.6)list.push(cell(x,y,z,random()<.8?stone:glass,trial%2?{sourceMask:Math.floor(random()*64)}:{}));compare(list);}});
test('duplicate, coarse, fractional and distant cells preserve conservative behavior',()=>{for(const list of [[cell(0,0,0),cell(0,0,0,glass)],[cell(0,0,0),cell(1,0,0,stone,{sx:2})],[cell(.5,0,0),cell(1.5,0,0)],[cell(0,0,0),cell(1e8,0,0)]])compare(list);});
test('packed transport preserves coordinate and mask precision across fallback boundaries',()=>{for(const list of [[cell(-1073741824,0,.5,stone,{sourceMask:0,previewMask:63})],[cell(1073741824,0,.25,glass,{sourceMask:63,previewMask:0})]]){assert.deepEqual(unpackPreview(packPreview(list)),list);}});
