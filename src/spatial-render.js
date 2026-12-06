import * as THREE from 'three';
// Conservative bounds: never hide a mesh merely because its center is outside.
export function batchBounds(meshes){const result=new THREE.Sphere();result.makeEmpty();for(const mesh of meshes){if(mesh.isInstancedMesh){if(!mesh.boundingSphere)mesh.computeBoundingSphere();}else if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();const sphere=mesh.isInstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere;if(!sphere||sphere.isEmpty())continue;result.union(sphere.clone().applyMatrix4(mesh.matrix));}return result;}
export function batchBox(meshes){const box=new THREE.Box3().makeEmpty();for(const mesh of meshes){if(mesh.isInstancedMesh){if(!mesh.boundingBox)mesh.computeBoundingBox();}else if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();const b=mesh.isInstancedMesh?mesh.boundingBox:mesh.geometry.boundingBox;if(b&&!b.isEmpty())box.union(b.clone().applyMatrix4(mesh.matrix));}return box;}
export function batchVisible(root,frustum,clipPlane=null){const bound=root.userData.bounds;return root.userData.active!==false&&(!bound||bound.isEmpty()||(frustum.intersectsSphere(bound)&&(!root.userData.box||root.userData.box.isEmpty()||frustum.intersectsBox(root.userData.box))&&(!clipPlane||clipPlane.distanceToPoint(bound.center)>=-bound.radius)));}
export class BatchVisibility{
 constructor(){this.frustum=new THREE.Frustum();this.matrix=new THREE.Matrix4();this.visible=0;this.total=0;}
 update(root,camera,clipPlane=null){camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));this.visible=0;this.total=0;for(const child of root.children){if(!child.userData.bounds)continue;child.visible=batchVisible(child,this.frustum,clipPlane);if(child.userData.active!==false){this.total++;if(child.visible)this.visible++;}}}
}
// Detach inactive roots from the scene graph while retaining their children and
// GPU buffers. Three.js otherwise traverses even invisible descendants during
// world-matrix updates. Reattach the exact same object when needed.
export function setBatchActive(root,sceneGroup,active){root.userData.active=active;root.visible=active;if(active){if(root.parent!==sceneGroup)sceneGroup.add(root);}else if(root.parent===sceneGroup)sceneGroup.remove(root);}
