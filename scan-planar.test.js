import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period,spectrum,edges,finiteModes,classifyFiniteMode} from './physics.js';
import {runPlanar} from './scan-planar.js';

const close=(a,b,tol=1e-10)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,a+' vs '+b);
const n=5,spec=spectrum(p,p.f),surface=edges(p,p.f)[0];
const modes=finiteModes(p,p.f,n).map(m=>classifyFiniteMode(p,p.f,n,m,spec));
const edge={view:'edge',p,n,mode:surface,hold:'lambda',key:'d1'};
const finite={...edge,view:'finite',mode:modes.find(m=>m.kind==='edge-localized'&&m.parity==='even')};

test('matched spacers preserve the surface spectrum only at fixed physical wavelength',()=>{
  const values=[80,100,120],progress=[];
  const rows=runPlanar({...edge,values},i=>progress.push(i));
  assert.deepEqual(progress,[1,2,3]);
  for(const r of rows){
    close(r.neff,surface.x/p.f);
    close(r.beta,2*Math.PI*r.neff);
    close(r.ng,rows[0].ng);
    close(r.D,rows[0].D,1e-6);
    close(r.depth,-(r.d1+400)/1000/Math.log(Math.abs(r.factor)));
  }
  assert.ok(rows[0].depth<rows[2].depth);
  const fixed=runPlanar({...edge,hold:'f',values});
  assert.deepEqual(fixed.map(r=>r.lambda),[960,1000,1040]);
  assert.ok(fixed[0].neff>fixed[2].neff);
});

test('local derivatives include material dispersion and use physical wavelength in nm',()=>{
  const film={kind:'cauchy',A:3.47,B:.03,C:0,min:900,max:1100};
  const source={...edge,p:{...p,materials:{nh:film}},key:'lambda'};
  const [a,b,c]=runPlanar({...source,values:[999.9,1000,1000.1]});
  close(b.ng,b.neff-1000*(c.neff-a.neff)/.2,1e-6);
  close(b.D,-1000*(a.neff-2*b.neff+c.neff)/.01*1e13/299792458,.001);
  assert.notEqual(a.nh,c.nh);
  const [limit]=runPlanar({...source,values:[900]});
  assert.ok(limit.neff>0);
  assert.equal(limit.D,null);
  assert.match(limit.note,/derivatives unavailable/);
});

test('a closing gap stops the semi-infinite branch without suppressing the opposite direction',()=>{
  const [a,b,c,d]=runPlanar({...edge,values:[90,199,200,210]});
  assert.ok(a.neff&&b.neff&&b.depth>a.depth);
  assert.equal(c.neff,null);
  assert.match(c.reason,/No guided surface/);
  assert.equal(d.neff,null);
  assert.match(d.reason,/stopped/);
});

test('a crystal band edge keeps its half-cell symmetry through a gap closure',()=>{
  const mode=spec.bands[0].l;
  const rows=runPlanar({...edge,view:'bulk',mode,key:'delta',values:[-.05,0,.05]});
  assert.deepEqual(rows.map(r=>r.band),[2,null,1]);
  assert.deepEqual(rows.map(r=>r.zak),['0','degenerate','π']);
  assert.ok(rows.every(r=>r.parity===mode.parity&&r.cut===mode.cut&&r.k===mode.k));
  close(rows[2].neff,mode.x/p.f);
});

test('changing N follows parity even when the pair reverses order or its splitting is unresolved',()=>{
  const [evenN,seed,long]=runPlanar({...finite,key:'n',values:[4,n,40]});
  const direct=finiteModes(p,p.f,4).find(m=>m.parity==='even'&&classifyFiniteMode(p,p.f,4,m,spec).kind==='edge-localized');
  close(evenN.neff,direct.x/p.f);
  close(seed.neff,finite.mode.x/p.f);
  close(seed.fraction,finite.mode.outer/(finite.mode.outer+finite.mode.middle));
  close(long.neff,surface.x/p.f);
  assert.ok(evenN.neff<long.neff&&seed.neff>long.neff);
  assert.equal(long.parity,'even');
  assert.ok(long.fraction>.99&&Number.isFinite(long.D));
});

test('fixed-N scans retain modal order across a change in localization and allow a bulk reference',()=>{
  const [a,b]=runPlanar({...finite,values:[100,240]});
  assert.equal(a.kind,'edge-localized');
  assert.equal(b.kind,'bulk-like');
  assert.equal(a.level,b.level);
  const source={...finite,mode:modes[0]};
  const [bulk]=runPlanar({...source,key:'lambda',values:[period(p)/p.f]});
  close(bulk.neff,modes[0].x/p.f);
  assert.ok(bulk.fraction>0&&bulk.fraction<1);
  assert.throws(()=>runPlanar({...source,key:'n',values:[4,5]}),/internal bandgap/);
});
