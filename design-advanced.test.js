import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,edges,period} from './physics.js';
import {periodicStack,solveStack,fieldStack} from './design-physics.js';
import {modes} from './design-engine.js';
import {referenceFor,sameGap} from './design-reference.js';
import {family,compareFamily} from './design-family.js';
import {tools} from './design-tolerance-tools.js';

const lambda=1000;
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
function guide(n=5,level=n){
  const stack=periodicStack(p,n);
  const selected=modes(p,stack,lambda).find(m=>m.level===level);
  const reference=referenceFor({p,n,stack,lambda});
  return {p,n,lambda,stack,selected,reference,estimate:sameGap(reference,selected)};
}
const base=guide();
const profiles=[
  {kind:'edge',shape:'exponential',center:0,width:1},
  {kind:'inside',shape:'exponential',center:1.25,width:1},
  {kind:'gaussian',shape:'gaussian',center:1.25,width:2}
];
const shared={...base,profiles,referenceType:'isolated',band:0,min:10,max:800,tolN:.05,tolD:20,tolA:.6,radius:8};
const isolation={...base,range:[.65,1.9],floor:.6,keepGap:true};
const robust={...base,fitD:true,draws:4,seed:23,dt:.25,di:.08,floor:.55,tolN:.003,tolD:.3,radius:5};

// Independently solve the full mode list at each wavelength, rather than
// using the single-level shortcut in the design search.
function finiteIndex(q,stack,level,l){
  return solveStack(q,stack,l).find(m=>m.level===level).neff;
}
function dispersion(index,l){
  const h=l*.001;
  const [a,b,c,d,e]=[-2,-1,0,1,2].map(j=>index(l+j*h));
  return -l*1e13/299792458*(-a+16*b-30*c+16*d-e)/(12*h*h);
}
const maxDifference=(a,b,key)=>Math.max(...a.map((v,i)=>Math.abs(v[key]-b[i][key])));

test('all family members use the same nine-wavelength finite target and every pair is checked',()=>{
  const o={...shared,referenceType:'finite',band:40};
  const r=family(o);
  assert.equal(r.met,true);
  assert.equal(r.variants.length,3);
  assert.equal(r.reference.length,9);
  const index=l=>finiteIndex(p,o.stack,o.selected.level,l);
  for(const [i,row] of r.reference.entries()){
    assert.equal(row.lambda,980+5*i);
    close(row.neff,index(row.lambda));
    close(row.D,dispersion(index,row.lambda),1e-6);
  }
  for(const v of r.variants){
    const branch=l=>finiteIndex(v.p,v.stack,v.selected.level,l);
    for(const row of v.rows){
      close(row.neff,branch(row.lambda));
      close(row.D,dispersion(branch,row.lambda),1e-6);
    }
    close(v.dn,maxDifference(v.rows,r.reference,'neff'));
    close(v.dD,maxDifference(v.rows,r.reference,'D'));
    // Sample the original physical target again at the actual dimer centres.
    let z=0;
    const x=[],peaks=[];
    const points=fieldStack(v.p,v.stack,lambda,branch(lambda),{samples:64}).points;
    for(const a of v.stack){
      if(a.kind==='dimer gap'){
        x.push((z+a.thickness/2)/1000);
        const left=z-v.p.d2,right=z+a.thickness+v.p.d2;
        peaks.push(Math.max(...points.filter(([u])=>u>=left-1e-6&&u<=right+1e-6).map(([,y])=>Math.abs(y))));
      }
      z+=a.thickness;
    }
    const exponent=v.profile.kind==='gaussian'?2:1;
    const target=x.map(u=>2**(-((2*Math.abs(u-v.profile.center)/v.profile.width)**exponent)));
    let sum=0;
    x.forEach((u,i)=>{
      close(v.x[i],u);
      close(v.target[i],target[i]/Math.max(...target));
      close(v.actual[i],peaks[i]/Math.max(...peaks),1e-8);
      sum+=(v.actual[i]-v.target[i])**2;
    });
    close(v.amplitude,Math.sqrt(sum/x.length));
    assert.ok(v.loss<=Math.hypot(v.before.dn/o.tolN,v.before.dD/o.tolD,v.before.amplitude/o.tolA)+1e-12);
  }
  assert.equal(r.pairs.length,3);
  for(const [i,j] of [[0,1],[0,2],[1,2]]){
    const a=r.variants[i],b=r.variants[j],pair=r.pairs.find(x=>x.a===a.name&&x.b===b.name);
    close(pair.dn,maxDifference(a.rows,b.rows,'neff'));
    close(pair.dD,maxDifference(a.rows,b.rows,'D'));
  }
});

test('two profiles may each meet the specified target and still miss their pairwise dispersion tolerance',()=>{
  const o={...shared,profiles:profiles.slice(0,2),referenceType:'specified',goalN:2.619,goalD:-17.8,
    min:150,max:150,radius:0,tolN:.01,tolD:4,tolA:.65};
  const r=family(o);
  assert.deepEqual(r.reference,[{lambda,neff:o.goalN,D:o.goalD}]);
  assert.ok(r.variants.every(v=>v.dn<=o.tolN&&v.dD<=o.tolD&&v.amplitude<=o.tolA));
  // The optimizer can now select the same branch for both requests.
  // Exercise the pairwise limit independently of which optimum it finds.
  const opposite=[-1,1].map((sign,i)=>({...r.variants[i],dn:0,dD:3,
    actual:[1,i,0,0,0],rows:[{lambda,neff:o.goalN,D:o.goalD+sign*3}]}));
  const checked=compareFamily(o,opposite);
  assert.ok(checked.pairs[0].dD>o.tolD);
  assert.equal(checked.met,false);
  assert.equal(compareFamily({...o,tolD:7},opposite).met,true);
  assert.equal(compareFamily({...o,tolD:7},[opposite[0],opposite[0]]).met,false);
});

test('isolated targets use the decaying edge and a missed amplitude tolerance prevents success',()=>{
  const r=family({...shared,profiles:profiles.slice(0,2),tolA:1e-5,radius:0,min:180,max:180});
  const index=l=>{
    const f=period(p)/l;
    return edges(p,f).find(m=>m.order===base.estimate.order).x/f;
  };
  close(r.reference[0].neff,index(lambda));
  close(r.reference[0].D,dispersion(index,lambda),1e-6);
  assert.ok(r.variants.some(v=>v.amplitude>1e-5));
  assert.equal(r.met,false);
  assert.throws(()=>family({...shared,estimate:null}),/gap|edge/i);
  const crossing={...shared,lambda:1800,band:1200};
  crossing.selected=modes(p,crossing.stack,1800).find(m=>m.level===5);
  crossing.reference=referenceFor(crossing);
  crossing.estimate=sameGap(crossing.reference,crossing.selected);
  assert.throws(()=>family(crossing),/band|reference/i);
});

test('isolation uses the closest guided neighbour and preserves the dimer and reference gap',()=>{
  const r=tools.isolation.run(isolation);
  const list=solveStack(r.p,r.stack,lambda);
  const distance=m=>Math.abs(m.neff-r.selected.neff);
  const nearest=list.filter(m=>m.level!==r.selected.level).sort((a,b)=>distance(a)-distance(b))[0];
  assert.equal(r.final.level,nearest.level);
  close(r.final.separation,distance(nearest));
  assert.ok(r.final.separation>r.initial.separation);
  assert.ok(r.final.overlap>=isolation.floor);
  assert.ok(r.rows.every(x=>x.separation<=r.final.separation));
  r.stack.forEach((a,i)=>close(a.thickness,base.stack[i].thickness*(a.kind==='spacer'?r.final.factor:1)));
  const f=period(r.p)/lambda,gap=edges(r.p,f).find(e=>e.order===base.estimate.order).gap;
  assert.ok(r.selected.neff*f>gap.l.x&&r.selected.neff*f<gap.h.x);
});

test('an unresolved doublet cannot be skipped to report a spurious larger isolation',()=>{
  const o={...isolation,...guide(23),range:[1,1]};
  assert.ok(!solveStack(p,o.stack,lambda).some(m=>m.level===24));
  assert.equal(tools.isolation.run(o).noDesign,true);
  const unreliable=tools.robust.run({...robust,...o,fitD:false,radius:.1,dt:.1,di:0});
  assert.equal(unreliable.noDesign,true);
  assert.match(unreliable.reason,/unresolved/i);
  assert.throws(()=>tools.isolation.run({...isolation,estimate:null}),/gap|reference/i);
});

test('a requested peak outside the final waveguide cannot be satisfied by normalizing its tail',()=>{
  const o={...shared,profiles:[profiles[0],{...profiles[1],center:100}],
    min:150,max:150,radius:0,tolA:1,tolN:.5,tolD:100};
  const r=family(o);
  assert.equal(r.variants[0].inside,true);
  assert.equal(r.variants[1].inside,false);
  assert.equal(r.met,false);
});

// Recreate each specified uniform error stream independently of the search,
// then recover both optical observables with the full transfer-matrix solver.
function checkTrials(o,r,design,stats,seed){
  let state=seed>>>0;
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**31)-1;
  let pass=0;
  for(const row of stats.rows){
    const stack=design.stack.map(a=>({...a,thickness:a.thickness*(1+draw()*o.dt/100),index:a.index*(1+draw()*o.di/100)}));
    if(!row)continue;
    const index=l=>finiteIndex(design.p,stack,design.selected.level,l);
    close(row.neff,index(lambda));
    close(row.D,dispersion(index,lambda),1e-6);
    const loss=Math.max(Math.abs(row.neff-r.targetN)/o.tolN,Math.abs(row.D-r.targetD)/o.tolD);
    close(row.loss,loss);
    if(loss<=1)pass++;
  }
  assert.equal(stats.pass,pass);
  assert.equal(stats.lost,stats.rows.filter(x=>!x).length);
}

test('fabrication design trains on one stream and compares both geometries on a separate paired stream',()=>{
  const o=robust,r=tools.robust.run(o);
  assert.equal(r.score.rows.length,o.draws);
  assert.equal(r.before.rows.length,2*o.draws);
  assert.equal(r.after.rows.length,2*o.draws);
  assert.ok(r.after.nominal.loss<=1);
  close(r.targetN,o.selected.neff);
  close(r.targetD,dispersion(l=>finiteIndex(p,o.stack,o.selected.level,l),lambda),1e-6);
  checkTrials(o,r,r,r.score,o.seed);
  checkTrials(o,r,o,r.before,o.seed^0x9e3779b9);
  checkTrials(o,r,r,r.after,o.seed^0x9e3779b9);
  assert.ok(r.after.rows.some(x=>x&&Math.abs(x.neff-r.targetN)<=o.tolN&&Math.abs(x.D-r.targetD)>o.tolD));
  const again=tools.robust.run(o);
  assert.deepEqual(again.after.rows,r.after.rows);
  assert.deepEqual(again.stack,r.stack);
});

test('untracked trials count as failures and an infeasible nominal target yields no design',()=>{
  const lost=tools.robust.run({...robust,fitD:false,dt:5,di:1,floor:.9999});
  assert.ok(!lost.noDesign,'The unchanged nominal field must pass its own overlap threshold.');
  assert.ok(lost.after.lost>0);
  assert.ok(lost.after.pass<=lost.after.rows.length-lost.after.lost);
  assert.equal(lost.after.nominal.D,null);
  const impossible=tools.robust.run({...robust,goalN:3.49,tolN:1e-6});
  assert.equal(impossible.noDesign,true);
});
