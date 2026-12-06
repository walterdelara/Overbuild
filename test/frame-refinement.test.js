import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {LayerMaskCache} from '../src/mask-cache.js';
import {occupancy,faceMask} from '../src/meshing.js';
import {InstanceGroupCache} from '../src/instance-groups.js';
import {preparationBudget,FrameHistory} from '../src/frame-budget.js';
const block=(x,y,z,name='minecraft:stone')=>({x,y,z,name});
test('cached face masks match fresh visibility for all vertical cuts and mixed materials',()=>{
 const cells=[];for(let x=-3;x<=3;x++)for(let y=-4;y<=4;y++)for(let z=-2;z<=2;z++)if((x*13+y*7+z*5)%9!==0)cells.push(block(x,y,z,(x+y+z)%7===0?'minecraft:glass':'minecraft:stone'));
 const cache=new LayerMaskCache(occupancy(cells));for(let low=-4;low<=4;low++)for(let high=low;high<=4;high++){const visible=cells.filter(b=>b.y>=low&&b.y<=high),expected=occupancy(visible);for(const b of visible)assert.equal(cache.mask(b,low,high),faceMask(b,expected));}
});
test('mask cache bounded and independent across source changes',()=>{const b=block(0,0,0),neighbor=block(0,1,0);const cache=new LayerMaskCache(occupancy([b,neighbor]),1);assert.equal(cache.mask(b,-Infinity,Infinity),59);assert.equal(cache.mask(b,-Infinity,0),63);cache.mask(neighbor,-Infinity,Infinity);assert.equal(cache.masks.size,1);assert.equal(new LayerMaskCache(occupancy([b])).mask(b,-Infinity,Infinity),63);});
test('opaque instance groups consolidate identical material indices without changing triangles or UVs',()=>{const g=new THREE.BoxGeometry(),a=new THREE.MeshLambertMaterial(),b=new THREE.MeshLambertMaterial(),m=[a,b,a,b,a,b],cache=new InstanceGroupCache();const result=cache.geometry(g,m);assert.equal(result.groups.length,2);assert.equal(result.index.count,g.index.count);assert.deepEqual([...result.attributes.uv.array],[...g.attributes.uv.array]);const triangles=(geometry)=>{const arr=[];for(const group of geometry.groups)for(let i=group.start;i<group.start+group.count;i+=3)arr.push([m[group.materialIndex].uuid,...geometry.index.array.slice(i,i+3)].join(':'));return arr.sort();};assert.deepEqual(triangles(result),triangles(g));assert.equal(cache.geometry(g,m),result);let disposed=false;result.addEventListener('dispose',()=>disposed=true);cache.clear();assert.ok(disposed);});
test('transparent and invisible material groups retain original ordering',()=>{const g=new THREE.BoxGeometry(),a=new THREE.MeshLambertMaterial({transparent:true}),b=new THREE.MeshLambertMaterial(),cache=new InstanceGroupCache();assert.equal(cache.geometry(g,[a,b,a,b,a,b]),g);a.transparent=false;a.visible=false;assert.equal(cache.geometry(g,[a,b,a,b,a,b]),g);});
test('task budget responds to slow submission without reducing rendering quality',()=>{assert.equal(preparationBudget(0),6);assert.equal(preparationBudget(0,true),2);assert.ok(preparationBudget(9.5)<6);assert.equal(preparationBudget(50),1);});
test('frame history ignores idle gaps and keeps bounded percentile samples',()=>{const f=new FrameHistory(4);for(const ms of [1000,10,20,40,50,15])f.add(ms);assert.deepEqual(f.stats(),{frameSamples:4,frameP95Ms:50,framesOver33Ms:2});});
