import test from 'node:test';
import assert from 'node:assert/strict';
import {act,defaults,edges,spectrum} from './physics.js';
import {bandDiagram,length,solveGap,stack,unit} from './design-asym-physics.js';

const close=(a,b,tol=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,a+' vs '+b);
const equal={...defaults,d1:150,d3:150};
const split={...equal,d2a:110,d2b:90};

test('equal films recover the existing TM and TE semi-infinite solutions at the d1/2 cut',()=>{
  for(const pol of ['TM','TE']){
    const p={...defaults,pol},f=.5,reference=spectrum(p,f);
    const mode=edges(p,f,reference).find(m=>m.order===1),g=solveGap(p,1000);
    assert.equal(g.status,'guided');
    close(g.high,reference.bands[0].l.x/f);
    close(g.top,reference.bands[0].h.x/f);
    close(g.low,reference.bands[1].h.x/f);
    close(g.neff,mode.x/f);
    close(g.left,mode.left);
    close(g.factor,mode.factor);
    close(g.ratio,Math.abs(g.factor));
    const reverse=solveGap({...p,d1:p.d3,d3:p.d1},1000);
    close(reverse.low,g.low);close(reverse.high,g.high);
    assert.equal(reverse.status,'none');
    assert.equal(reverse.neff,null);
  }
});

test('folding closes the gap exactly and a small spacer contrast reopens it',()=>{
  const g=solveGap(equal,1000);
  assert.equal(g.status,'closed');
  assert.equal(g.high,g.low);
  assert.equal(g.neff,null);
  const near=solveGap({...equal,d1:149.999999,d3:150.000001},1000);
  assert.ok(near.low<near.neff&&near.neff<near.high&&near.ratio<1);
});

test('mirroring unequal films preserves the bulk bands but changes the left surface mode',()=>{
  const mirror={...split,d2a:90,d2b:110};
  assert.deepEqual(stack(mirror).map(([,t])=>t*length(mirror)),[75,90,150,110,75]);
  for(const pol of ['TM','TE']){
    const a=solveGap({...split,pol},1000),b=solveGap({...mirror,pol},1000);
    for(const key of ['low','high','top'])close(a[key],b[key]);
    assert.ok(a.high>a.low);
    assert.deepEqual(new Set([a.status,b.status]),new Set(['none','guided']));
    const [p,m]=a.neff?[split,a]:[mirror,b];
    const [u,v]=act(unit({...p,pol},.5,.5*m.neff),[1,m.left]);
    close(u,m.factor);close(v,m.factor*m.left);
    assert.ok(m.neff>p.nc&&m.left>0&&m.factor<0&&m.ratio<1);
  }
});

test('a Dirichlet node on the growing branch does not exclude a regular decaying solution',()=>{
  const p={...defaults,d2a:90,d2b:110,nc:2.014944019548444},g=solveGap(p,1000);
  close(g.neff,2.5514716142214224);
  const [,b,,d]=unit(p,.5,.5*g.neff);
  close(b,0);assert.ok(Math.abs(d)>1);
});

test('the cladding light line removes guidance without changing the bulk spectrum',()=>{
  const g=solveGap(defaults,1000),b=solveGap({...defaults,nc:g.high},1000);
  assert.equal(b.status,'below');
  close(g.high,b.high);close(g.low,b.low);
  assert.equal(b.neff,null);assert.equal(b.factor,null);
  assert.equal(solveGap(defaults,0).status,'unresolved');
});

test('both branches satisfy the Bloch dispersion through open and closed gaps',()=>{
  for(const p of [defaults,equal,split]){
    const g=solveGap(p,1000),curves=bandDiagram(p,1000,g,12);
    close(curves[0][12][1],g.top);
    close(curves[0][0][1],g.high);
    close(curves[1][0][1],g.low);
    for(const points of curves){
      assert.equal(points.length,25);
      for(const [k,n] of points){
        assert.ok(n>0);
        const [a,,,d]=unit(p,.5,.5*n);
        close((a+d)/2,Math.cos(Math.PI*k));
      }
    }
  }
});

test('a partly accessible second band has no artificial points at the zone centre',()=>{
  const g=solveGap(defaults,1600),[,lower]=bandDiagram(defaults,1600,g,4);
  assert.equal(lower[4][1],null);
  close(lower[0][1],g.low);
});

test('the accessible part of band 1 remains visible even when the first gap is unavailable',()=>{
  const g=solveGap(defaults,3000),[upper,lower]=bandDiagram(defaults,3000,g,4);
  assert.equal(g.status,'unresolved');
  assert.equal(upper[0][1],null);
  close(upper[4][1],g.top);
  assert.ok(lower.every(([,n])=>n===null));
});
