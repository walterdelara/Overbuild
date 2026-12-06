import test from 'node:test';
import assert from 'node:assert/strict';
import {gridLayout,fitDistance,viewSpan,gridVisibleAtZoom} from '../src/navigation.js';
const b={minX:-200000,maxX:200000,minY:-64,maxY:320,minZ:-100000,maxZ:100000,cx:0,cz:0};
test('large grid covers whole extent at fit scale with bounded lines',()=>{const g=gridLayout(b,viewSpan(fitDistance(400001,1)));assert.ok(g.half*g.spacing>=200001);assert.ok(g.half<=96);assert.equal(g.y,-64.51);});
test('grid stays centered through panning and zooming',()=>{const g=gridLayout(b,32,-21,-100);assert.deepEqual(g,gridLayout(b,10000,8000,-9000));assert.equal(g.x,0);assert.equal(g.z,0);});
test('small negative-coordinate build retains exact grid center',()=>{const g=gridLayout({minX:-22,maxX:-17,minZ:-100,maxZ:-96,minY:4});assert.equal(g.spacing,1);assert.equal(g.x,-19.5);assert.equal(g.z,-98);assert.equal(g.y,3.49);});
test('fit accounts for narrow aspect ratios',()=>{assert.ok(fitDistance(100,0.5)>fitDistance(100,1));assert.equal(fitDistance(100,2),fitDistance(100,1));});

test('grid disappears at distance and reappears close with hysteresis',()=>{assert.equal(gridVisibleAtZoom(1000,800,true),false);assert.equal(gridVisibleAtZoom(250,800,false),false);assert.equal(gridVisibleAtZoom(200,800,false),true);assert.equal(gridVisibleAtZoom(250,800,true),true);assert.equal(gridVisibleAtZoom(400,800,true),false);assert.equal(gridVisibleAtZoom(0,800,true),false);});
