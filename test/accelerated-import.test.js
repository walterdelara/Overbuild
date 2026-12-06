import test from 'node:test';
import assert from 'node:assert/strict';
import {readNBT} from '../src/parser.js';
import {rowRuns,indexLarge} from '../src/large.js';
function compactWords(words){
 const bytes=new Uint8Array(12+words.length*8),v=new DataView(bytes.buffer);
 bytes.set([10,0,0,12,0,1,65]);v.setInt32(7,words.length);
 for(let i=0;i<words.length;i++)v.setBigUint64(11+i*8,BigInt.asUintN(64,words[i]));
 return readNBT(bytes,true).A;
}
function packed(ids,bits){const words=Array(Math.ceil(ids.length*bits/64)).fill(0n);for(let j=0;j<ids.length;j++){const b=j*bits,i=Math.floor(b/64),s=b%64,n=BigInt(ids[j]);words[i]=BigInt.asUintN(64,words[i]|(n<<BigInt(s)));if(s+bits>64)words[i+1]|=n>>BigInt(64-s);}return words;}
test('compact NBT limbs preserve unsigned low/high order',()=>{const a=compactWords([0xFEDCBA9876543210n,0x8000000000000001n]);assert.deepEqual([0,1,2,3].map(a.getLimb),[0x76543210,0xFEDCBA98,1,0x80000000]);});
for(const bits of [2,3,4,5,7,8,9,12,16])test(`fast packed row decoding matches source IDs at ${bits} bits`,()=>{const width=79,h=3,d=4,n=width*h*d,palette=Array.from({length:2**(bits-1)+1},(_,i)=>`block_${i}`);const ids=Array.from({length:n},(_,i)=>i<300?0:i<500?palette.length-1:(i*7919+31)%palette.length);const words=packed(ids,bits);const r={size:[width,h,d],min:[-3,4,7],palette,bits,words:compactWords(words)};for(let y=0;y<h;y++)for(let z=0;z<d;z++){const actual=[],baseline=[];rowRuns(r,y+4,z+7,(name,x,len)=>{assert.equal(x,actual.length-3);for(let i=0;i<len;i++)actual.push(name);});rowRuns({...r,words},y+4,z+7,(name,x,len)=>{for(let i=0;i<len;i++)baseline.push(name);});assert.deepEqual(actual,baseline);assert.deepEqual(actual,ids.slice((y*d+z)*width,(y*d+z+1)*width).map(i=>palette[i]));}});
