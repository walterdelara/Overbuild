import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {exactCubeTiles,transformTileUV,isUnitBoxShape,fallbackBoxMask} from '../src/exact-cube.js';
import {greedyFaces} from '../src/mesh-plan.js';
import {faceBuffers,combineFaceBuffers} from '../src/face-buffer.js';
import {FrameHistory} from '../src/frame-budget.js';
import {StableOcclusion} from '../src/occlusion.js';
import {shape} from '../src/blocks.js';
const maps=Array.from({length:6},(_,i)=>'face-'+i);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const faceUV=(f,x,y,z)=>[[-z,y],[z,y],[x,-z],[x,z],[x,y],[-x,y]][f].map(v=>v+.5);
const transformations=[[1,0,0,1,0,0],[0,-1,1,0,1,0],[-1,0,0,-1,1,1],[0,1,-1,0,0,1],[-1,0,0,1,1,0],[1,0,0,-1,0,1],[0,1,1,0,0,0],[0,-1,-1,0,1,1]];
test('verified complete cubes preserve all eight full-tile rotations and reflections, including rotated geometry',()=>{
 for(const t of transformations){const g=new THREE.BoxGeometry(),uv=g.attributes.uv;for(let i=0;i<uv.count;i++){const u=uv.getX(i),v=uv.getY(i);uv.setXY(i,t[0]*u+t[1]*v+t[4],t[2]*u+t[3]*v+t[5]);}g.rotateY(Math.PI/2);const tiles=exactCubeTiles(g,maps);assert.ok(tiles);for(const group of g.groups)for(let i=group.start;i<group.start+group.count;i++){const k=g.index.getX(i),p=g.attributes.position,n=g.attributes.normal,ns=[n.getX(k),n.getY(k),n.getZ(k)],axis=ns.findIndex(x=>Math.abs(x)>.99),f=axis*2+(ns[axis]<0?1:0);assert.equal(tiles[f].map,maps[group.materialIndex]);const q=faceUV(f,p.getX(k),p.getY(k),p.getZ(k)),actual=transformTileUV(Float32Array.from(q),tiles[f].transform);close(actual[0],uv.getX(k));close(actual[1],uv.getY(k));}g.dispose();}
});
test('cropped, non-affine, missing, partial and mixed-material faces cannot be merged',()=>{const cropped=new THREE.BoxGeometry();cropped.attributes.uv.setXY(0,.25,.25);assert.equal(exactCubeTiles(cropped,maps),null);const partial=new THREE.BoxGeometry(1,.5,1);assert.equal(exactCubeTiles(partial,maps),null);const missing=new THREE.BoxGeometry();missing.groups.pop();assert.equal(exactCubeTiles(missing,maps),null);const split=new THREE.BoxGeometry();split.groups[0].count=3;split.addGroup(3,3,1);assert.equal(exactCubeTiles(split,maps),null);const broken=new THREE.BoxGeometry();broken.attributes.uv.setXY(0,1,0);assert.equal(exactCubeTiles(broken,maps),null);});
test('verified non-allowlisted models can merge into one repeated tile quad without changing visible face area',()=>{const name='minecraft:example_verified_full_cube',list=[];for(let z=-5;z<3;z++)for(let x=-7;x<3;x++)list.push({name,x,y:4,z,sx:1,sy:1,sz:1,previewMask:4});const eligible=new Set([name]);assert.equal(greedyFaces(list,eligible).length,0);const rects=greedyFaces(list,eligible,true);assert.equal(rects.length,1);assert.equal(rects[0].w*rects[0].h,80);const g=faceBuffers(rects,[-7,4,-5]).groups[0],uvs=transformTileUV(g.uvs,transformations[1]);const combined=combineFaceBuffers([{...g,uvs}]);assert.equal(combined.indices.length/3,2);assert.equal(list.length*2,160);assert.ok(Math.max(...uvs)-Math.min(...uvs)>=8);assert.equal(greedyFaces(list,new Set(),true).length,0);});
test('navigation history excludes idle transitions, retains actual long active stalls, and computes average throughput',()=>{const f=new FrameHistory(4);assert.equal(f.observe(10,false,2),null);assert.equal(f.observe(5000,true,2),null);assert.equal(f.observe(5010,true,2),10);assert.equal(f.observe(5510,true,1.5),500);assert.equal(f.observe(5520,false,2),null);assert.equal(f.observe(12000,true,2),null);assert.equal(f.observe(12020,true,2),20);assert.equal(f.meanFPS(),6);assert.equal(f.stats().frameP95Ms,500);assert.deepEqual(f.resolutionStats(),{samplePixelRatioMin:1.5,samplePixelRatioMax:2});f.reset();assert.equal(f.meanFPS(),null);assert.equal(f.stats().frameSamples,0);});
test('disabled occlusion performs no GPU query work even on repeated stable views',()=>{const gl={createQuery(){throw Error('unexpected query');},ANY_SAMPLES_PASSED_CONSERVATIVE:1};const q=new StableOcclusion(gl,{enabled:false});q.prepare('same',[]);q.prepare('same',[]);q.finish();assert.equal(q.stats().occlusionEnabled,false);assert.equal(q.stats().occlusionSupported,true);assert.equal(q.pending.length,0);});

test('texture-only fallback cubes qualify while slabs, stairs, carpets and fences retain their original shapes',()=>{
 assert.equal(isUnitBoxShape(shape('minecraft:smooth_quartz')),true);
 assert.equal(isUnitBoxShape(shape('minecraft:example_fallback_cube')),true);
 assert.equal(isUnitBoxShape(shape('minecraft:stone_slab[type=double]')),true);
 for(const name of ['stone_slab[type=top]','oak_stairs[facing=east,half=bottom]','white_carpet','oak_fence'])assert.equal(isUnitBoxShape(shape(name)),false,name);
});
test('fallback boxes remove only fully covered faces; retain partial and inset surfaces',()=>{
 const slab=shape('stone_slab[type=bottom]');assert.equal(fallbackBoxMask(slab,0,63&~(1|4|8)),63&~(1|8));assert.equal(fallbackBoxMask(slab,0,0),0);
 const stairs=shape('oak_stairs[facing=east,half=bottom]');assert.equal(stairs.length,2);assert.equal(fallbackBoxMask(stairs,0,63),63);assert.equal(fallbackBoxMask(stairs,1,63),63&~8);
 const overhang=[{x:0,y:0,z:0,w:1.01,h:1,d:1}];assert.equal(fallbackBoxMask(overhang,0,0),63);
});
