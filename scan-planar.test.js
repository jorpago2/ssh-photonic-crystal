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

test('the d2/d3 dispersion map reproduces single sweeps, including both signs and the missing row at gap closure',()=>{
  const values=[60,70,100],valuesY=[100,140,200],progress=[];
  const rows=runPlanar({...edge,key:'d2',keyY:'d3',values,valuesY},i=>progress.push(i));
  assert.deepEqual(progress,[1,2,3,4,5,6,7,8,9]);
  assert.deepEqual(rows.map(r=>[r.value,r.valueY]),valuesY.flatMap(y=>values.map(x=>[x,y])));
  for(const row of rows.slice(0,3)){
    assert.equal(row.neff,null);
    assert.equal(row.D,null);
    assert.ok(row.reason);
  }
  assert.ok(rows[3].D>0&&rows[4].D<0);
  close(rows.at(-1).D,-17.777195,1e-5);
  for(const d3 of valuesY.slice(1)){
    const q={...p,d3,f:period({...p,d3})/1000};
    const line=runPlanar({...edge,p:q,mode:edges(q,q.f)[0],key:'d2',values});
    for(const [i,row] of rows.filter(r=>r.valueY===d3).entries()){
      close(row.lambda,1000);
      close(row.neff,line[i].neff);
      close(row.D,line[i].D,1e-6);
    }
  }
});

test('swapping the two map axes transposes results, also at fixed normalized frequency',()=>{
  const options={...edge,hold:'f'},a=[75,100,115],b=[155,215];
  const xy=runPlanar({...options,key:'d2',keyY:'d3',values:a,valuesY:b});
  const yx=runPlanar({...options,key:'d3',keyY:'d2',values:b,valuesY:a});
  for(const r of xy){
    const s=yx.find(t=>t.value===r.valueY&&t.valueY===r.value);
    close(r.f,p.f);
    close(r.lambda,(p.d1+2*r.value+r.valueY)/p.f);
    close(r.neff,s.neff);
    close(r.D,s.D,1e-6);
  }
});

test('a joint cell-count and thickness map moves the gap with the geometry',()=>{
  const values=[70,140],valuesY=[4,5];
  const rows=runPlanar({...finite,key:'d2',keyY:'n',values,valuesY});
  const transposed=runPlanar({...finite,key:'n',keyY:'d2',values:valuesY,valuesY:values});
  for(const r of rows){
    const q={...p,d2:r.value,f:period({...p,d2:r.value})/1000},s=spectrum(q,q.f);
    const expected=finiteModes(q,q.f,r.valueY).find(m=>m.parity==='even'&&
      classifyFiniteMode(q,q.f,r.valueY,m,s).kind==='edge-localized');
    close(r.neff,expected.x/q.f);
    assert.equal(r.parity,'even');
    assert.equal(r.gap,1);
    assert.ok(Number.isFinite(r.D));
    close(r.D,transposed.find(t=>t.value===r.valueY&&t.valueY===r.value).D,1e-6);
  }
  const closed=runPlanar({...finite,key:'n',keyY:'d3',values:[4],valuesY:[100]})[0];
  assert.equal(closed.neff,null);
  assert.match(closed.reason,/reference gap/);
});

test('invalid samples and unavailable derivatives remain local to the individual map quantity',()=>{
  const film={kind:'cauchy',A:3.47,B:.03,C:0,min:900,max:1100};
  const rows=runPlanar({...edge,p:{...p,materials:{nh:film}},key:'lambda',keyY:'d2',
    values:[890,900,1000],valuesY:[100,110]});
  for(const [i,row] of rows.entries()){
    if(i%3===0){assert.equal(row.neff,null);assert.ok(row.reason);}
    else if(i%3===1){assert.ok(row.neff>0);assert.equal(row.D,null);assert.ok(row.note);}
    else assert.ok(Number.isFinite(row.D));
  }
});
