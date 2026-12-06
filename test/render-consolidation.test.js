import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {MaterialBatcher,batchable} from '../src/material-batch.js';
import {CubeMaskCache} from '../src/cube-mask.js';
import {ModelArrayCache,ModelMergeBudget,mergeModelInstances,modelBlockAt} from '../src/model-array.js';
const renderer={getContext:()=>({MAX_ARRAY_TEXTURE_LAYERS:1,getParameter:()=>64}),capabilities:{getMaxAnisotropy:()=>4}};
function material(value=0x77,alphaTest=.1,opts={}){const t=new THREE.DataTexture(new Uint8Array(16*16*4).fill(value),16,16);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestMipmapLinearFilter;t.generateMipmaps=true;return new THREE.MeshLambertMaterial({map:t,alphaTest,...opts});}
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
function triangleSignature(g,groups,materials,entries=null){const {position:p,normal:n,uv}=g.attributes;const list=[];for(const group of groups){const m=materials[group.materialIndex],entry=entries?.get(m);for(let i=group.start;i<group.start+group.count;i+=3){const vertices=[];for(let j=0;j<3;j++){const k=g.index.getX(i+j);vertices.push([p.getX(k),p.getY(k),p.getZ(k),n.getX(k),n.getY(k),n.getZ(k),uv.getX(k),uv.getY(k),entry?entry.layer:g.attributes.textureLayer.getX(k),...(entry?entry.color.toArray():[g.attributes.color.getX(k),g.attributes.color.getY(k),g.attributes.color.getZ(k)])].map(v=>Math.round(v*1e6)/1e6).join(','));}list.push(vertices.join('|'));}}return list.sort();}
test('rotated UVs and rotated unit-cube models retain exact faces when culled',()=>{
 const g=new THREE.BoxGeometry();g.rotateY(Math.PI/2);const uv=g.attributes.uv;uv.setXY(0,.75,.25);uv.setXY(1,.25,.75);
 const c=new CubeMaskCache(),maps=Array(6).fill(null);assert.ok(c.canMask(g,maps));const cut=c.geometry(g,maps,4|16);assert.equal(cut.index.count,12);assert.deepEqual([...cut.attributes.uv.array],[...uv.array]);for(const i of cut.index.array){const n=g.attributes.normal;assert.ok(n.getY(i)>.99||n.getZ(i)>.99);}assert.equal(c.geometry(g,maps,4|16),cut);c.clear();
});
test('noncubes, missing faces and malformed faces cannot enter exact cube masking',()=>{
 const c=new CubeMaskCache(),maps=Array(6).fill(null),slab=new THREE.BoxGeometry(1,.5,1);assert.equal(c.canMask(slab,maps),false);const missing=new THREE.BoxGeometry();missing.groups.pop();assert.equal(c.canMask(missing,maps),false);const duplicate=new THREE.BoxGeometry();duplicate.index.setXYZ?.(0,0,0,0);duplicate.index.setX(1,duplicate.index.getX(0));assert.equal(c.canMask(duplicate,maps),false);const absent=new THREE.BoxGeometry();assert.equal(c.canMask(absent,[null,null,null,null,null,undefined]),false);
});
test('multi-textured model packing preserves every triangle, UV, normal, tint and texture layer',()=>{
 const b=new MaterialBatcher(renderer,null,{modelMode:true}),cache=new ModelArrayCache(b),g=new THREE.BoxGeometry(.5,1,.75);g.rotateZ(.25);const m=[material(11,.1,{color:0xccaa11}),material(42,.1,{color:0x44aabb}),material(63),material(11),material(42),material(63)];const parts=cache.parts(g,m);assert.equal(parts.length,1);assert.equal(parts[0].geometry.index.count,g.index.count);const entries=new Map(m.map(mat=>[mat,b.register(mat)]));assert.deepEqual(triangleSignature(g,g.groups,m,entries),triangleSignature(parts[0].geometry,[{start:0,count:36,materialIndex:0}],[parts[0].material]));assert.equal(parts[0].material.isMeshLambertMaterial,true);assert.equal(cache.parts(g,m),parts);cache.clear();b.dispose();
});
test('cutout and ordinary texture arrays remain separate, clamp sampling preserved',()=>{
 const b=new MaterialBatcher(renderer,null,{modelMode:true}),a=material(20),c=material(20,.5);assert.notEqual(b.register(a).page,b.register(c).page);assert.equal(b.register(c).page.material.alphaTest,.5);assert.equal(b.register(c).page.texture.wrapS,THREE.ClampToEdgeWrapping);assert.equal(batchable(c),false);assert.equal(batchable(c,true),true);const transparent=material(20,.1,{transparent:true});assert.equal(b.register(transparent),null);const custom=material(20);custom.map.repeat.set(2,1);assert.equal(b.register(custom),null);const cache=new ModelArrayCache(b),g=new THREE.BoxGeometry();assert.equal(cache.parts(g,[a,a,a,transparent,a,a]),null);cache.clear();b.dispose();
});
function instances(piece,count,base=0){const m=new THREE.InstancedMesh(piece.geometry,piece.material,count);m.userData.modelArray=true;m.userData.blocks=[];const matrix=new THREE.Matrix4();for(let i=0;i<count;i++){const block={x:base+i,y:-5,z:4,name:'test:'+base};m.userData.blocks.push(block);matrix.makeScale(.5,1,2).setPosition(block.x,block.y,block.z);m.setMatrixAt(i,matrix);}return m;}
test('cross-model merging preserves world-space triangles, normals and picking with negative coordinates',()=>{
 const b=new MaterialBatcher(renderer,null,{modelMode:true}),cache=new ModelArrayCache(b);const a=cache.parts(new THREE.BoxGeometry(),material(10))[0],c=cache.parts(new THREE.BoxGeometry(.5,.5,.5),material(99))[0];assert.equal(a.material,c.material);
 const m1=instances(a,2,-10),m2=instances(c,3,5),budget=new ModelMergeBudget();const [mesh]=mergeModelInstances([m1,m2],budget);assert.ok(mesh.isMesh&&!mesh.isInstancedMesh);assert.equal(mesh.geometry.index.count,36*5);assert.ok(budget.used>0);assert.equal(modelBlockAt(mesh,0),m1.userData.blocks[0]);assert.equal(modelBlockAt(mesh,23),m1.userData.blocks[1]);assert.equal(modelBlockAt(mesh,24),m2.userData.blocks[0]);assert.equal(modelBlockAt(mesh,59),m2.userData.blocks[2]);assert.equal(modelBlockAt(mesh,60),undefined);
 const v=new THREE.Vector3(),matrix=new THREE.Matrix4(),expected=[];for(const m of [m1,m2])for(let i=0;i<m.count;i++){m.getMatrixAt(i,matrix);for(let j=0;j<m.geometry.index.count;j++){v.fromBufferAttribute(m.geometry.attributes.position,m.geometry.index.getX(j)).applyMatrix4(matrix);expected.push(v.toArray());}}
 for(let i=0;i<mesh.geometry.index.count;i++){v.fromBufferAttribute(mesh.geometry.attributes.position,mesh.geometry.index.getX(i)).add(mesh.position);v.toArray().forEach((a,j)=>approx(a,expected[i][j]));}
 budget.release(mesh.userData.consolidatedBytes);assert.equal(budget.used,0);mesh.geometry.dispose();cache.clear();b.dispose();
});
test('geometry expansion budget and high-count instancing retain safe fallbacks',()=>{
 const b=new MaterialBatcher(renderer,null,{modelMode:true}),cache=new ModelArrayCache(b),piece=cache.parts(new THREE.BoxGeometry(),material(5))[0],a=instances(piece,2),c=instances(piece,2,10),d=instances(piece,1000,30);const budget=new ModelMergeBudget(1);assert.deepEqual(mergeModelInstances([a,c,d],budget),[a,c,d]);assert.equal(budget.used,0);const larger=new ModelMergeBudget(),result=mergeModelInstances([a,c,d],larger);assert.equal(result.length,2);assert.ok(result.includes(d));for(const m of result){if(m.userData.ownedGeometry)m.geometry.dispose();else m.dispose();}cache.clear();b.dispose();
});
test('representative mixed-model spatial batch reduces separate draws without dropping triangles',()=>{
 const b=new MaterialBatcher(renderer,null,{modelMode:true}),cache=new ModelArrayCache(b),meshes=[];let oldDraws=0,triangles=0;
 for(let i=0;i<24;i++){const g=new THREE.BoxGeometry(.5+(i%3)*.1,1,.5);const m=Array.from({length:6},(_,j)=>material(10+(i+j)%48));const parts=cache.parts(g,m);assert.equal(parts.length,1);oldDraws+=g.groups.length;triangles+=g.index.count/3*8;meshes.push(instances(parts[0],8,i*10));g.dispose();}
 const result=mergeModelInstances(meshes,new ModelMergeBudget());assert.equal(oldDraws,144);assert.equal(result.length,1);assert.equal(result[0].geometry.index.count/3,triangles);assert.equal(triangles,2304);result[0].geometry.dispose();cache.clear();b.dispose();
});
