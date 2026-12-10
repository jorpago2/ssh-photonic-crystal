import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period,layer,act,cell,weight} from './physics.js';
import {periodicStack} from './design-physics.js';
import {envelopeStage} from './design-envelope-stage.js';
import {bicTools} from './design-topology-bic.js';

const tool=bicTools.bic;
const base={p:defaults,n:9,lambda:1000,order:1,power:1,logPower:0,min:10,max:800,ratio:.25};
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);

test('inverse BIC design reaches the requested amplitude and unfolds a closed gap for either polarization',()=>{
  for(const pol of ['TE','TM']){
    const o={...base,p:{...defaults,pol}};
    const r=tool.run(o);
    assert.ok(r.met&&r.theory.bic&&r.theory.summable);
    near(r.inputs.tailOffset,8/3);
    near(r.rows.at(-1).amplitude_ratio,.25);
    near(r.theory.trace,0);
    const q={...r.p,d1:r.p.d3},f=period(q)/o.lambda;
    const doubled=cell(q,f,f*r.edge.neff);
    doubled.forEach((v,i)=>near(v,[-1,0,0,-1][i]));
    for(let i=1;i<r.rows.length;i++){
      const a=r.rows[i-1],b=r.rows[i];
      near(b.amplitude_ratio/a.amplitude_ratio,Math.exp(r.edge.gamma*(a.next_nm-r.p.d3)));
      assert.ok(a.next_nm<b.next_nm&&b.next_nm<r.p.d3);
    }
  }
});

test('finite power and membership in the extended band are independent requirements',()=>{
  const slow=tool.run({...base,power:.5});
  assert.equal(slow.theory.band,'interior');
  assert.ok(!slow.theory.summable&&!slow.theory.bic);
  assert.equal(tool.run({...base,power:.5,logPower:.5}).theory.bic,false);
  assert.equal(tool.run({...base,power:.5,logPower:.7}).theory.bic,true);
  const gap=tool.run({...base,max:190});
  assert.ok(gap.theory.summable&&!gap.theory.bic);
  assert.equal(gap.theory.band,'gap');
  const uniform=tool.run({...base,min:200});
  assert.ok(!uniform.met&&!uniform.theory.summable&&!uniform.theory.bic);
  near(uniform.rows.at(-1).amplitude_ratio,1);
});

test('clipping a finite prefix can still meet the target and the truncation handoff preserves every spacing',()=>{
  const o={...base,min:178},r=tool.run(o);
  assert.ok(r.theory.clipped>0&&r.met&&r.theory.bic);
  near(r.rows.at(-1).amplitude_ratio,o.ratio);
  const i=r.inputs;
  const resumed=envelopeStage({task:'algebraic',p:r.p,n:r.n,lambda:o.lambda,estimate:{order:r.order},
    power:i.tailPower,logPower:i.tailLog,offset:i.tailOffset,min:i.tailMin,max:i.tailMax,stack:periodicStack(r.p,r.n)});
  assert.deepEqual(resumed.data.theory.stack,r.theory.stack);
  assert.equal(resumed.data.theory.bic,true);
  resumed.data.variants[0].predicted.forEach((a,j)=>near(a,r.rows[j].amplitude_ratio));
  const limited=tool.run({...base,min:199});
  assert.ok(!limited.met&&limited.theory.bic);
});

test('the signed plotted field follows the tangential transfer equations from the matched exterior',()=>{
  for(const [pol,lambda,order] of [['TM',1000,1],['TE',1000,1],['TM',425,3]]){
    const o={...base,p:{...defaults,pol},n:3,lambda,order,ratio:.65};
    const r=tool.run(o),p=r.p,L=period(p),f=L/lambda,x=f*r.edge.neff;
    let field,band;
    const html=tool.report(r,o,(title,_x,_y,series,stack)=>{
      if(stack)field={points:series[0].data,stack};
      if(title.startsWith('Extended waves'))band=series;
      return '';
    });
    assert.match(html,/limiting Bloch band/);
    assert.deepEqual(band[1].data,[[.5,r.edge.neff]]);
    const [a,b]=[band[0].data[0],band[0].data.at(-1)];
    near(Math.abs(b[0]-a[0]),1,1e-6);
    assert.ok(a[1]<r.edge.neff&&r.edge.neff<b[1]);
    const {points,stack}=field;
    const first=points.find(([z])=>Math.abs(z-p.d1/2)<1e-9)?.[1];
    const initial=first*Math.exp(-r.edge.gamma*p.d1/2);
    assert.ok(initial>0);
    let state=[initial,initial*L*r.edge.gamma*weight(p,p.nc)],start=0,j=0;
    // Compare the entire first dimer with direct propagation. Reinitializing
    // in the following dimer avoids amplification of transfer roundoff.
    for(const a of stack){
      if(j%4===0&&j>0){
        const row=r.rows[j/4],v=(-1)**(j/4)*row.amplitude_ratio*initial*Math.exp(r.edge.gamma*(p.d1/2-a.thickness));
        state=[v,v*L*r.edge.gamma*weight(p,p.nc)];
      }
      for(const [z,y] of points){
        if(z<start-1e-10||z>start+a.thickness+1e-10)continue;
        const direct=act(layer(p,a.index,(z-start)/L,f,x),state);
        near(y,direct[0],1e-6);
      }
      state=act(layer(p,a.index,a.thickness/L,f,x),state);
      start+=a.thickness;
      j++;
    }
  }
});

test('the BIC construction rejects unmatched cladding, unavailable orders and invalid targets',()=>{
  assert.throws(()=>tool.run({...base,p:{...defaults,nc:1.7}}),/Match/);
  assert.throws(()=>tool.run({...base,order:3}),/no guided resonance/);
  assert.throws(()=>tool.run({...base,ratio:0}),/ratio/);
  assert.throws(()=>tool.run({...base,n:1}),/dimers/);
  assert.throws(()=>tool.run({...base,min:70,max:60}),/limits/);
});
