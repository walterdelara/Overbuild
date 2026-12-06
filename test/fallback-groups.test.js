import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {InstanceGroupCache} from '../src/instance-groups.js';
function fixture(){const g=new THREE.BoxGeometry(),a=new THREE.MeshLambertMaterial({transparent:true,opacity:.75,depthWrite:false}),b=new THREE.MeshLambertMaterial({transparent:true,opacity:.65,depthWrite:false});return {g,materials:[a,a,b,a,a,b]};}
test('single-instance transparent consecutive identical materials preserve ordered index data',()=>{const {g,materials}=fixture(),c=new InstanceGroupCache(),stats={},out=c.geometry(g,materials,1,stats);assert.notEqual(out,g);assert.deepEqual([...out.index.array],[...g.index.array]);assert.deepEqual(out.groups.map(x=>[x.start,x.count,x.materialIndex]),[[0,12,0],[12,6,2],[18,12,3],[30,6,5]]);assert.equal(stats.blendedGroupsSaved,2);assert.equal(c.geometry(g,materials,1),out);assert.equal(g.groups.length,6);c.clear();});
test('transparent multi-instance, disjoint and partial draw ranges are not reordered',()=>{const {g,materials}=fixture(),c=new InstanceGroupCache();assert.equal(c.geometry(g,materials,2),g);g.setDrawRange(0,12);assert.equal(c.geometry(g,materials,1),g);g.setDrawRange(0,Infinity);assert.equal(c.geometry(g,[materials[0],materials[2],materials[0],materials[2],materials[0],materials[2]],1),g);});
test('double-sided blended two-pass materials retain separate submissions',()=>{const {g,materials}=fixture(),c=new InstanceGroupCache();materials[0].side=THREE.DoubleSide;assert.equal(c.geometry(g,materials,1),g);});
