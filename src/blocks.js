// Original procedural pixel textures and approximate block shapes.
export function state(name){const [id,props='']=name.split('[');return {id:id.replace(/^minecraft:/,''),p:Object.fromEntries(props.replace(/\]$/,'').split(',').filter(x=>x.includes('=')).map(x=>x.split('=')))}}
const box=(x=0,y=0,z=0,w=1,h=1,d=1)=>({x,y,z,w,h,d});
function originalShape(name){const {id,p}=state(name);if(id.endsWith('_slab')&&p.type!=='double')return [box(0,p.type==='top'?.25:-.25,0,1,.5,1)];if(id.endsWith('_stairs')){const top=p.half==='top', y=top?.25:-.25, a=box(0,y,0,1,.5,1), f=p.facing;return [a,box(f==='east'?.25:f==='west'?-.25:0,-y,f==='south'?.25:f==='north'?-.25:0,['east','west'].includes(f)?.5:1,.5,['north','south'].includes(f)?.5:1)]}if(id.endsWith('_carpet'))return [box(0,-.46875,0,1,.0625,1)];if(id.endsWith('_pane')||id==='iron_bars'){const a=[box(0,0,0,.125,1,.125)];for(const [k,x,z] of [['east',.25,0],['west',-.25,0],['north',0,-.25],['south',0,.25]])if(p[k]==='true')a.push(box(x,0,z,x?.5:.125,1,z?.5:.125));return a}if(id.endsWith('_fence')){const a=[box(0,0,0,.25,1,.25)];for(const [k,x,z] of [['east',.3,0],['west',-.3,0],['north',0,-.3],['south',0,.3]])if(p[k]==='true')for(const y of [-.18,.2])a.push(box(x,y,z,x?.4:.125,.15,z?.4:.125));return a}if(id.endsWith('torch'))return [box(0,-.18,0,.12,.64,.12)];if(id.endsWith('_door')||id.endsWith('_trapdoor')){if(id.endsWith('_trapdoor')&&p.open!=='true')return [box(0,p.half==='top'?.40625:-.40625,0,1,.1875,1)];let f=p.facing||'north';if(p.open==='true'&&!id.endsWith('_trapdoor'))f=({north:'east',east:'south',south:'west',west:'north'})[f];return [box(f==='east'?-.40625:f==='west'?.40625:0,0,f==='south'?-.40625:f==='north'?.40625:0,['east','west'].includes(f)?.1875:1,1,['north','south'].includes(f)?.1875:1)]}return [box()]}
export function pixels(id,hex,face='side'){let seed=2166136261;for(const c of id)seed=Math.imul(seed^c.charCodeAt(0),16777619);const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const rgb=[hex>>16&255,hex>>8&255,hex&255];const data=new Uint8ClampedArray(16*16*4);for(let y=0;y<16;y++)for(let x=0;x<16;x++){let v=(rand()-.5)*24;let alpha=255;if(/planks/.test(id)){if(y%4===0||((x+(Math.floor(y/4)%2)*8)%16===0))v-=35;else v+=Math.sin(x*2+y)*7}if(/bricks/.test(id)){if(y%4===0||(x+(Math.floor(y/4)%2)*4)%8===0)v-=45}if(/log|wood/.test(id)){v+=face==='top'?Math.sin(Math.max(Math.abs(x-7.5),Math.abs(y-7.5))*2.5)*24:Math.sin(x*2)*22}if(/glass|pane/.test(id)){alpha=x===0||y===0||x===15||y===15?230:(x+y===10?110:45)}const i=(y*16+x)*4;for(let k=0;k<3;k++)data[i+k]=rgb[k]+v;data[i+3]=alpha}return data}

// Additional vanilla-style fallback geometry for texture-only packs.
export function shape(name){
 const {id,p}=state(name);
 if(id==='water'||id==='lava'){const level=Number(p.level||0);const h=level>=8?1:Math.max(1/8,(8-level)/9);return [box(0,(h-1)/2,0,1,h,1)];}
 if(id.endsWith('_stairs')){
  const top=p.half==='top',y=top?.25:-.25;
  const dirs={north:[0,-1],south:[0,1],east:[1,0],west:[-1,0]};const [x,z]=dirs[p.facing]||dirs.north;
  const [lx,lz]=[z,-x];const sign=p.shape?.endsWith('left')?1:-1;
  const result=[box(0,y,0,1,.5,1)];
  if(p.shape?.startsWith('outer'))result.push(box((x+lx*sign)*.25,-y,(z+lz*sign)*.25,.5,.5,.5));
  else {result.push(box(x*.25,-y,z*.25,x?.5:1,.5,z?.5:1));if(p.shape?.startsWith('inner'))result.push(box((-x+lx*sign)*.25,-y,(-z+lz*sign)*.25,.5,.5,.5));}return result;
 }
 if(id.endsWith('_wall')){const a=[];if(p.up!=='false')a.push(box(0,0,0,.5,1,.5));for(const [k,x,z] of [['east',.25,0],['west',-.25,0],['north',0,-.25],['south',0,.25]])if(['low','tall','true'].includes(p[k])){const h=p[k]==='tall'?1:.875;a.push(box(x,(h-1)/2,z,x?.5:.375,h,z?.5:.375));}return a.length?a:[box(0,0,0,.5,1,.5)];}
 if(id.endsWith('_pressure_plate'))return [box(0,-.46875,0,.875,.0625,.875)];
 if(id.endsWith('_door')&&p.open==='true'&&p.hinge==='left'){const f=({north:'west',west:'south',south:'east',east:'north'})[p.facing]||'west';return originalShape(id+'[facing='+f+',open=false]');}
 if(id.endsWith('_trapdoor')&&p.open==='true'){const f=p.facing||'north';return [box(f==='east'?.40625:f==='west'?-.40625:0,0,f==='south'?.40625:f==='north'?-.40625:0,['east','west'].includes(f)?.1875:1,1,['north','south'].includes(f)?.1875:1)];}
 if(id==='lantern'||id==='soul_lantern')return [box(0,-.1875,0,.375,.625,.375),box(0,.1875,0,.125,.125,.125)];
 if(id==='chest'||id==='trapped_chest'||id==='ender_chest')return [box(0,-.0625,0,.875,.875,.875)];
 if(id==='snow'){const h=Math.min(8,Math.max(1,Number(p.layers)||1))/8;return [box(0,(h-1)/2,0,1,h,1)];}
 return originalShape(name);
}
export function surfaceStyle(name){const {id}=state(name);if(id==='water')return {opacity:.65,tint:0x729bdf,blend:true};if(id==='lava')return {opacity:1,tint:0xffffff,emissive:0xff7800};if(/glass|ice/.test(id))return {opacity:.75,tint:0xffffff,blend:true};if(id.endsWith('_leaves'))return {opacity:1,tint:0x91bc67,cutout:true};if(id==='grass_block')return {opacity:1,tint:0xffffff};return {opacity:1,tint:0xffffff};}
