import {periodicStack} from './design-physics.js';
import {targetAt} from './design-profile-physics.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults as p,period} from './physics.js';
import {dimerRoot,amplitudeRatio} from './design-dimer.js';
import {preliminaryChoices,preliminaryResult,preliminaryReport} from './design-preliminary.js';

const base={p,lambda:1000};
const close=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,`${a} vs ${b}`);
function solve(o){
  const choices=preliminaryChoices(o);
  assert.ok(choices.length,o.task);
  const result=structuredClone(preliminaryResult(o,choices[0]));
  const plot=(title,x,y,series)=>{
    for(const s of series)for(const [a,b] of s.data){
      assert.ok(Number.isFinite(a),title);
      assert.ok(b===null||Number.isFinite(b),title);
    }
    return '<figure></figure>';
  };
  const html=preliminaryReport(o,result,choices[0],plot);
  assert.doesNotMatch(html,/undefined|NaN|Infinity/);
  assert.ok(result.rows.length);
  return result;
}

test('one-edge dispersion, cutoff and the minimum-size reference agree without a second boundary',()=>{
  const options={...base,start:990,end:1010,points:21};
  const {rows}=solve({...options,task:'dispersion'});
  const cutoff=solve({...options,task:'cutoff'}).rows;
  assert.deepEqual(rows,cutoff);
  const ref=solve({...base,task:'minimum',tolN:.001}).rows[0];
  const root=dimerRoot(p,1000,1);
  close(rows[10].neff,root.neff);
  close(rows[10].amplitude_ratio,amplitudeRatio(root,p.d1));
  close(rows[10].decay_um,-period(p)/1000/Math.log(rows[10].amplitude_ratio));
  close(rows[10].D_fs_per_nm_cm,ref.D_fs_per_nm_cm);
  assert.ok(rows[10].above_cladding);
  assert.equal(rows[1].D_fs_per_nm_cm,null);
  assert.throws(()=>solve({...options,task:'cutoff',start:1002}),/operating wavelength/);
});

test('systematic sensitivity distinguishes spacer invariance from an unmatched exterior',()=>{
  const estimate=q=>solve({...base,p:q,task:'disorder',disorderKind:'thickness'}).rows
    .find(r=>r.parameter==='d1').shift_for_one_percent;
  assert.equal(estimate(p),0);
  assert.ok(Math.abs(estimate({...p,nc:1.45}))>1e-7);
});

test('the isolated solution predicts penetration before selecting a pair or cell count',()=>{
  const o={...base,widths:[40,185]};
  const {data,rows}=solve({...o,task:'penetration',units:'cells',depth:1});
  const selected=rows.filter(r=>r.selected);
  assert.equal(selected.length,1);
  assert.equal(selected[0].d1_nm,data.ideal.d);
  close(selected[0].decay_periods,1,1e-5);
  const single=solve({...o,task:'coupling'}).rows;
  assert.equal(new Set(single.map(r=>r.neff)).size,1);
  assert.ok(single.at(-1).decay_um>single[0].decay_um);
  const band=solve({...o,task:'couplingBand',width:80}).rows;
  for(const [key,lambda] of [['short',960],['long',1040]]){
    const root=dimerRoot(p,lambda,1),row=band[0],d1=row.d1_nm;
    assert.equal(row[key+'_wavelength_nm'],lambda);
    close(row[key+'_decay_um'],-period({...p,d1})/1000/Math.log(amplitudeRatio(root,d1)));
  }
});

test('the penetration gap is identified at the threshold wavelength even outside the operating branch',()=>{
  const r=solve({...base,lambda:4000,task:'cutoffDesign',limit:'localization',
    d1min:10,d1max:400,localLambda:1400,ratioTarget:.6});
  assert.equal(r.data.operating,null);
  close(r.data.localization.ratio,.6);
});

test('coatings retain the requested gap without a second branch selector',()=>{
  const o={...base,p:{...p,nc:1.8},order:1,tMin:1,tMax:1000,delta:10};
  for(const settings of [{task:'coating',index:3.5,solution:1},
    {task:'broadCoating',width:40,indexMin:1,indexMax:3.5}]){
    const r=solve({...o,...settings});
    assert.equal(r.data.order,1);
    close(r.rows[8].coated_n_eff,r.data.edge.neff);
  }
});

test('joined semi-infinite domains do not depend on the outer cladding or junction position',()=>{
  const o={...base,task:'interface',interfaceKind:'domain'};
  const r=solve(o);
  assert.deepEqual(solve({...o,p:{...p,nc:3},cell:6}).rows,r.rows);
  assert.ok(r.rows.every(row=>row.left_ratio<1&&row.right_ratio<1));
  const design=solve({...base,task:'topoInterface',lo:80,hi:130});
  assert.ok(design.data.depth>0);
});

test('the super-Gaussian exponent is independent of the dimer gap order',()=>{
  const o={...base,task:'profile',shape:'super',order:4,center:2,width:3,
    n:9,stack:periodicStack(p,9),min:10,max:800};
  const choice=preliminaryChoices(o)[0];
  assert.equal(choice.order,1);
  const v=preliminaryResult(o,choice).data.variants[0];
  targetAt(o,v.x).forEach((a,i)=>close(a,v.target[i]));
});
