import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {analyzeDrawCandidates,frameCategory} from '../src/draw-analysis.js';
import {BenchmarkRecorder} from '../src/benchmark-recorder.js';
import {stageModelInstances,consolidateStagedModels,ModelMergeBudget} from '../src/model-array.js';
test('draw candidates distinguish paths, visible groups, material identities and draw ranges',()=>{
 const root=new THREE.Group(),a=new THREE.MeshBasicMaterial(),b=new THREE.MeshBasicMaterial();b.visible=false;
 const g=new THREE.BoxGeometry(),model=new THREE.Mesh(g,[a,b,a,b,a,b]);model.userData.modelArray=true;model.userData.triangleEnds=new Uint32Array([12]);root.add(model);
 const greedy=new THREE.Mesh(new THREE.BoxGeometry(),a);greedy.userData.ownedGeometry=true;root.add(greedy);
 const hidden=new THREE.Group();hidden.visible=false;hidden.add(new THREE.Mesh(g,a));root.add(hidden);
 const result=analyzeDrawCandidates(root);assert.equal(result.candidates,4);assert.equal(result.paths['model-consolidated'].candidates,3);assert.equal(result.paths['greedy-indexed'].candidates,1);assert.equal(result.materialCount,1);assert.equal(result.topMaterials[0].candidates,4);
 g.setDrawRange(0,6);assert.equal(analyzeDrawCandidates(root).candidates,2);
});
test('merge diagnostics distinguish singletons, vertex exclusions and budget rejections',()=>{
 const mat=new THREE.MeshBasicMaterial();function staged(material=mat){const g=new THREE.BoxGeometry(),n=g.attributes.position.count;g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(n*3).fill(1),3));g.setAttribute('textureLayer',new THREE.BufferAttribute(new Float32Array(n),1));const b={x:0,y:0,z:0,name:'stone'};return stageModelInstances(g,material,[{b,part:{x:0,y:0,z:0,w:1,h:1,d:1}}],[b],false,true);}
 let analysis={};consolidateStagedModels([staged(),staged()],new ModelMergeBudget(0),{analysis});assert.equal(analysis.minimumBudgetRejectedGroups,1);assert.equal(analysis.budgetRejectedMeshes,2);assert.equal(analysis.eligible,2);
 analysis={};consolidateStagedModels([staged(),staged(new THREE.MeshBasicMaterial())],new ModelMergeBudget(),{analysis});assert.equal(analysis.materialBuckets,2);assert.equal(analysis.singletonGroups,2);
 analysis={};consolidateStagedModels([staged()],new ModelMergeBudget(),{analysis,maxMeshVertices:1});assert.equal(analysis.vertexLimit,1);
 analysis={};assert.equal(consolidateStagedModels([staged(),staged()],new ModelMergeBudget(),{analysis}).length,1);assert.equal(analysis.mergedGroups,1);assert.equal(analysis.mergedInputMeshes,2);
});
test('frame categories preserve aggregate statistics and separate sampled navigation conditions',()=>{
 const r=new BenchmarkRecorder();r.begin('test');r.commit({});for(const [ms,flags] of [[16,{calibrationStatus:'complete'}],[100,{calibrating:true}],[50,{layerWork:true}],[80,{importWork:true}],[33,{calibrationStatus:'waiting'}]])r.sample(ms,frameCategory(flags));r.update({});const row=r.data().records[0];assert.equal(row.frames.samples,5);assert.equal(row.frameCategories.navigation.fps,62.5);assert.equal(row.frameCategories.calibration.samples,1);assert.equal(row.frameCategories.layer.max,50);assert.equal(row.frameCategories.import.max,80);assert.equal(row.frameCategories.uncalibrated.max,33);assert.equal(r.report()[0].navSamples,1);
});
