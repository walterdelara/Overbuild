import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {faceBuffers,combineFaceBuffers} from '../src/face-buffer.js';
import {exactCompactAttribute} from '../src/model-array.js';
test('all fast half-block values use exactly the original binary16 encoding',()=>{const a=Float32Array.from({length:4097},(_,i)=>(i-2048)/2);const b=exactCompactAttribute('position',a,1);assert.ok(b.isFloat16BufferAttribute);for(let i=0;i<a.length;i++)assert.equal(b.array[i],THREE.DataUtils.toHalfFloat(a[i]));});
test('mixed half-block and arbitrary precision preserves fallback',()=>{for(const v of [1024.5,.1234567,Infinity,NaN]){const a=new Float32Array([1,v,2]);assert.equal(exactCompactAttribute('uv',a,2).array,a);} const a=new Float32Array([1,.125,2048]);assert.ok(exactCompactAttribute('position',a,3).isFloat16BufferAttribute);});
test('single group reuses transferred arrays without copying',()=>{const g=faceBuffers([{name:'stone',face:1,depth:.5,u:0,v:0,w:1,h:2}],[0,0,0]).groups[0];const b=combineFaceBuffers([g]);for(const k of ['positions','normals','uvs'])assert.equal(b[k],g[k]);assert.deepEqual([...b.indices],[0,2,1,0,3,2]);});
test('face groups retain first occurrence order and all rectangles',()=>{const rect=(name,face,u)=>({name,face,depth:.5,u,v:0,w:1,h:1});const g=faceBuffers([rect('a',0,0),rect('b',1,1),rect('a',2,2),rect('a',0,3)],[0,0,0]).groups;assert.deepEqual(g.map(x=>[x.name,x.face,x.positions.length]),[['a',0,24],['b',1,12],['a',2,12]]);});
