import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {visualFaceAliases,expandedOccupancy,expandedFaceMask} from '../src/greedy-optimization.js';
import {planPreview,greedyFaces} from '../src/mesh-plan.js';
import {faceBuffers,combineFaceBuffers} from '../src/face-buffer.js';
import {exactCompactAttribute} from '../src/model-array.js';
const cell=(name,x,y=0,z=0,extra={})=>({name,x,y,z,sx:1,sy:1,sz:1,...extra});
const a='minecraft:example_a',b='minecraft:example_b',c='minecraft:example_c';
const area=r=>r.reduce((n,v)=>n+v.w*v.h,0);
test('visual aliases preserve distinct source names and merge only equal texture, tint and orientation',()=>{
 const page={alpha:0,material:{uuid:'page1'}},entry={page,layer:3,color:{r:1,g:1,b:1}};
 const m=Array(6).fill(entry),different=Array(6).fill({...entry,layer:4}),mirrored=Array(6).fill(entry);mirrored.tileTransforms=Array(6).fill([-1,0,0,1,1,0]);
 const tints=Array(6).fill({...entry,color:{r:.9,g:1,b:1}}),alpha=Array(6).fill({...entry,page:{...page,alpha:.1}}),otherPage=Array(6).fill({...entry,page:{alpha:0,material:{uuid:'page2'}}});
 const input=new Map([[a,m],[b,m],[c,different],['mirror',mirrored],['tint',tints],['alpha',alpha],['page',otherPage]]),result=visualFaceAliases(input,x=>x);assert.equal(result.merged,6);const aliases=new Map(result.aliases);assert.deepEqual(aliases.get(b),Array(6).fill(a));for(const name of [c,'mirror','tint','alpha','page'])assert.deepEqual(aliases.get(name),Array(6).fill(name));
 const cells=Array.from({length:80},(_,i)=>cell((i%10+Math.floor(i/10))%2?a:b,i%10,0,Math.floor(i/10),{previewMask:4}));const names=cells.map(v=>v.name);const old=greedyFaces(cells,new Set([a,b]),true),next=greedyFaces(cells,new Set([a,b]),true,aliases);assert.equal(old.length,80);assert.equal(next.length,1);assert.equal(area(next),80);assert.deepEqual(cells.map(v=>v.name),names);console.log('checkerboard identical-texture benchmark:',{before:old.length*2,after:next.length*2});
});
test('verified opaque neighboring cubes eliminate hidden faces even across spatial boundaries; existing source masks retained',()=>{
 const verified=new Set([a,b]);const cells=[cell(a,63,0,0,{sourceMask:63&~4}),cell(b,64,0,0,{sourceMask:63}),cell(c,65,0,0,{sourceMask:63})];const out=planPreview(cells,true,false,null,'dense',true,verified).flatMap(x=>x.items);assert.equal(out[0].previewMask,63&~(1|4));assert.equal(out[1].previewMask,63&~2);assert.equal(out[2].previewMask,63);assert.equal(planPreview(cells,false,false,null,'dense',true,verified).flatMap(x=>x.items)[0].previewMask,63);
});
test('additional occupancy rejects coarse, duplicate, and fractional cells; unverified blocks never occlude',()=>{
 const verified=new Set([a]);for(const list of [[cell(a,0),cell(a,0)],[cell(a,0,0,0,{sx:2})],[cell(a,.5)]])assert.equal(expandedOccupancy(list,verified),null);const list=[cell(a,0),cell('minecraft:stone',1),cell(c,-1)],occ=expandedOccupancy(list,verified);assert.equal(occ.size,1);assert.equal(expandedFaceMask(list[0],occ,verified),63);assert.equal(expandedFaceMask(list[1],occ,verified),63);
});
test('larger exact all-opaque batches remove former 8192-block split while staying bounded',()=>{
 const list=Array.from({length:16385},(_,i)=>cell(a,i%64,Math.floor(i/4096),Math.floor(i/64)%64));const old=planPreview(list,false,false,null,'large'),next=planPreview(list,false,false,null,'dense');assert.deepEqual(old.map(x=>x.items.length),[8192,8192,1]);assert.deepEqual(next.map(x=>x.items.length),[16384,1]);assert.deepEqual(next.flatMap(x=>x.items),old.flatMap(x=>x.items));
});
test('alternative exact partitions cover each irregular cell once and never use more rectangles than the legacy partition',()=>{
 const cells=[];for(let z=0;z<10;z++)for(let x=0;x<11;x++)if((x*7+z*13)%17<12)cells.push(cell(a,x,0,z,{previewMask:4}));cells.reverse();const eligible=new Set([a]),old=greedyFaces(cells,eligible,true),next=greedyFaces(cells,eligible,true,new Map());assert.ok(next.length<=old.length);assert.equal(area(next),cells.length);const seen=new Set();for(const r of next)for(let u=0;u<r.w;u++)for(let v=0;v<r.h;v++){const k=`${r.v+.5+v},${r.u+.5+u}`;assert.ok(!seen.has(k));seen.add(k);}assert.deepEqual(seen,new Set(cells.map(v=>`${v.x},${v.z}`)));
});
test('compact greedy GPU attributes exactly reproduce original values and retain triangle indices',()=>{
 const r=greedyFaces([cell('stone',0,0,0,{previewMask:63}),cell('stone',1,0,0,{previewMask:63})]),groups=faceBuffers(r,[0,0,0]).groups.map(g=>({...g,entry:{layer:2,color:{r:1,g:1,b:1}}}));const data=combineFaceBuffers(groups),attrs=[['position',data.positions,3],['normal',data.normals,3],['uv',data.uvs,2],['color',data.colors,3],['textureLayer',data.layers,1]];let original=data.indices.byteLength,compact=data.indices.byteLength;for(const [name,values,size] of attrs){const a=exactCompactAttribute(name,values,size);original+=values.byteLength;compact+=a.array.byteLength;for(let i=0;i<values.length;i++)assert.equal(Math.fround(a[['getX','getY','getZ'][i%size]](Math.floor(i/size))),values[i]);}assert.ok(compact<original);const geom=new THREE.BufferGeometry();geom.setAttribute('position',exactCompactAttribute('position',data.positions,3));geom.setIndex(new THREE.BufferAttribute(data.indices,1));geom.computeBoundingSphere();assert.ok(Number.isFinite(geom.boundingSphere.radius));console.log('greedy compact buffer benchmark:',{original,compact});
});
