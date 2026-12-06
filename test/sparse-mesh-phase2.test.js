import test from 'node:test';
import assert from 'node:assert/strict';
import {greedyFaces} from '../src/mesh-plan.js';
import {faceBuffers} from '../src/face-buffer.js';
const cell=(x,y,z,name='stone',previewMask=63)=>({x,y,z,name,previewMask,sx:1,sy:1,sz:1});
test('numeric face keys preserve all six faces across negative and large coordinate offsets',()=>{
 for(const shift of [-1000000000,0,1000000000]){
  const cells=[cell(shift,shift,shift),cell(shift+1,shift,shift)];
  const rects=greedyFaces(cells);assert.equal(rects.reduce((sum,r)=>sum+r.w*r.h,0),12);
  for(let face=0;face<6;face++)assert.equal(rects.filter(r=>r.face===face).reduce((sum,r)=>sum+r.w*r.h,0),2);
 }
});
test('wide and fractional coordinates retain general face processing',()=>{
 for(const cells of [[cell(-100000,0,0),cell(100000,0,0)],[cell(.5,0,0),cell(1.5,0,0)]]){
  const rects=greedyFaces(cells);assert.equal(rects.reduce((sum,r)=>sum+r.w*r.h,0),12);
 }
});
test('numeric keys do not wrap across plane boundaries and aliases retain coverage',()=>{
 const cells=[];for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)if((x+z)%3!==0)cells.push(cell(x,0,z,x%2?'stone':'other',4));
 const rects=greedyFaces(cells,new Set(['stone','other']),true,new Map([['other',Array(6).fill('stone')]]));const seen=new Set();for(const r of rects){assert.equal(r.name,'stone');for(let u=0;u<r.w;u++)for(let v=0;v<r.h;v++){const k=`${r.v+.5+v},${r.u+.5+u}`;assert.ok(!seen.has(k));seen.add(k);}}assert.deepEqual(seen,new Set(cells.map(b=>`${b.x},${b.z}`)));
});
test('direct vertex writes preserve projected UVs, normals and local coordinates for every face',()=>{
 const origin=[-2,4,1];for(let face=0;face<6;face++){
  const r={name:'stone',face,depth:-2.5,u:3.5,v:-4.5,w:3,h:2},axis=face>>1,u=(axis+1)%3,v=(axis+2)%3;
  const project=([x,y,z])=>[[-z,y],[z,y],[x,-z],[x,z],[x,y],[-x,y]][face];
  const points=[[r.u,r.v],[r.u+r.w,r.v],[r.u+r.w,r.v+r.h],[r.u,r.v+r.h]].map(([a,b])=>{const p=[0,0,0];p[axis]=r.depth;p[u]=a;p[v]=b;return p;});const start=project(points[0]).map(t=>Math.floor(t+.5));
  const g=faceBuffers([r],origin).groups[0];assert.deepEqual([...g.positions],points.flatMap(p=>p.map((x,i)=>x-origin[i])));assert.deepEqual([...g.uvs],points.flatMap(p=>project(p).map((x,i)=>x+.5-start[i])));assert.deepEqual([...g.normals],points.flatMap(()=>Array.from({length:3},(_,i)=>i===axis?(face%2?-1:1):0)));
 }
});
