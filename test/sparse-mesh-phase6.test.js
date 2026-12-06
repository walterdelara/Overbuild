import test from 'node:test';
import assert from 'node:assert/strict';
import {faceBuffers,combineFaceBuffers,combineIndexedFaceBuffers} from '../src/face-buffer.js';
import {exactCompactAttribute} from '../src/model-array.js';
function compare(groups){const a=combineFaceBuffers(groups),b=combineIndexedFaceBuffers(groups);for(const k of ['positions','uvs','indices'])assert.deepEqual(b[k],a[k]);for(const [key,name,size,flag] of [['normals','normal',3,'normalCompact'],['colors','color',3,'colorCompact'],['layers','textureLayer',1,null]]){if(!a[key]){assert.equal(b[key],null);continue;}const attr=exactCompactAttribute(name,a[key],size);assert.deepEqual(b[key],attr.array);if(flag)assert.equal(b[flag],attr.normalized);}}
function groups(){return faceBuffers(Array.from({length:6},(_,face)=>({name:'stone',face,depth:.5,u:-2,v:0,w:3,h:2})),[0,0,0]).groups;}
test('direct indexed attributes match legacy buffers for all six faces',()=>{const g=groups();g.forEach((x,i)=>x.entry={color:{r:1,g:0,b:Math.fround(i/255)},layer:i});compare(g);});
test('arbitrary tint and large or fractional layer preserve float fallback',()=>{for(const layer of [256,65536,1.2]){const g=groups();g.forEach(x=>x.entry={color:{r:.1234567,g:.8,b:1},layer});compare(g);}});
test('single group and untextured normals retain exact indices',()=>{compare(groups().slice(0,1));});
test('32-bit indices and multiple texture groups remain exact',()=>{const g=faceBuffers(Array.from({length:17000},(_,i)=>({name:'stone',face:i%2,depth:.5,u:i%100,v:0,w:1,h:1})),[0,0,0]).groups;g.forEach(x=>x.entry={color:{r:1,g:1,b:1},layer:300});compare(g);});
