import {edges,period,spectrum} from './physics.js?v=9';
import {amplitudeRatio,dimerRoot} from './design-dimer.js?v=54';
import {bandSample} from './design-topology-bulk.js?v=39';

// q = rho + exp(i theta) is the off-diagonal symbol of the reduced
// transfer recurrence, divided by exp(gamma d3). Its orientation is fixed
// by X_m proportional to exp(+i m theta). The Zak phase is computed
// independently from the physical Bloch fields in bandSample().
function indicators(row,rho){
  const parity=s=>s==='even'?1:s==='odd'?-1:null;
  const a=parity(row.centre_parity),b=parity(row.boundary_parity);
  const parity_product=a&&b?a*b:null;
  const winding=Number.isFinite(rho)&&rho!==1?(rho<1?1:0):null;
  // At the zone boundary a half-period shift from centre to cut flips
  // parity. The scalar probe has r=+1 at an even field about the cut.
  const reflection_high=row.gap_width_neff>0&&b?-b:null;
  const polarization_mod_1=row.zak==='π'?0.5:row.zak==='0'?0:null;
  return {parity_product,winding,polarization_mod_1,reflection_high,reflection_low:reflection_high?-reflection_high:null};
}

const near=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<1e-8;

// For this symmetric cut the two surface slopes can match at most once
// in the first open gap. A missing root never counts as a trivial mode.
function boundary(p,row,spec){
  if(!(row.gap_width_neff>0&&row.gap_high_neff>p.nc))return null;
  const f=row.normalized_frequency;
  const mode=edges(p,f,spec).find(e=>e.order===1);
  if(!mode)return null;
  const neff=mode.x/f,ratio=Math.abs(mode.factor);
  if(!(neff>Math.max(p.nc,row.gap_low_neff)&&neff<row.gap_high_neff&&
       ratio>0&&ratio<1&&Number.isFinite(mode.left)))return null;
  return {neff,ratio,factor:mode.factor,left:mode.left};
}

function sample(p,lambda){
  const row=bandSample(p,lambda,1);
  const spec=row.gap_width_neff>0?spectrum(p,row.normalized_frequency):null;
  const actual=boundary(p,row,spec);
  const matched=p.nc===p.nl?actual:boundary({...p,nc:p.nl},row,spec);
  const root=dimerRoot(p,lambda,1);
  const edge_status=row.gap_width_neff==null?'First gap unresolved':
    row.gap_width_neff===0?'First gap closed':
    row.gap_high_neff<=p.nc?'Entire gap at or below the cladding index':
    actual?'Guided edge mode':'No guided edge mode resolved';
  const ratio=root?amplitudeRatio(root,p.d1):null;
  return {...row,...indicators(row,ratio),n_cladding:p.nc,edge_status,
    neff:actual?.neff??null,ratio:actual?.ratio??null,
    factor:actual?.factor??null,left:actual?.left??null,
    matched_neff:matched?.neff??null,matched_ratio:matched?.ratio??null,
    dimer_neff:root?.neff??null,dimer_ratio:ratio};
}

function traceCladding(p,row,steps){
  const n=p.nl===p.nc?1:steps;
  const spec=row.gap_width_neff>0?spectrum(p,row.normalized_frequency):null;
  return Array.from({length:n},(_,i)=>{
    const nc=i===n-1?p.nc:p.nl+(p.nc-p.nl)*i/(n-1);
    const mode=boundary({...p,nc},row,spec);
    return {nc,neff:mode?.neff??null,ratio:mode?.ratio??null};
  });
}

export function runOrigin({p,lambda,steps=61}){
  if(!Number.isInteger(steps)||steps<5||steps>201||steps%2!==1)
    throw Error('Use an odd sample count from 5 to 201 to include the gap closure.');
  if(![lambda,p.d1,p.d2,p.d3,p.nl,p.nh,p.nc].every(x=>Number.isFinite(x)&&x>0)||
     !(p.nh>Math.max(p.nl,p.nc))||!['TE','TM'].includes(p.pol))
    throw Error('Use positive thicknesses and wavelength, TE or TM, and a film index above both surrounding indices.');

  const a=Math.min(p.d1,p.d3),b=Math.max(p.d1,p.d3),mean=(a+b)/2;
  const mid=a===b?0:(steps-1)/2;
  const rows=Array.from({length:2*mid+1},(_,i)=>{
    if(i===mid)return sample({...p,d1:mean,d3:mean},lambda);
    // Keep both input dimensions exact at the endpoints, even for decimal inputs.
    const d1=i===0?b:i===2*mid?a:mean+(b-a)*(mid-i)/(2*mid);
    const d3=i===0?a:i===2*mid?b:a+b-d1;
    return sample({...p,d1,d3},lambda);
  });
  const selected=p.d1>p.d3?0:2*mid,design=rows[selected],centre=rows[mid];
  const negative=rows.slice(0,mid),positive=rows.slice(mid+1);
  const closure=centre.status==='degenerate'&&centre.gap_width_neff===0;
  const inversion=mid>0&&negative.every(r=>r.gap_width_neff>0&&r.zak==='0'&&r.boundary_parity==='even')&&
    positive.every(r=>r.gap_width_neff>0&&r.zak==='π'&&r.boundary_parity==='odd');

  // The matched branch must agree with the dimer solution in both index
  // and multiplier. At equal spacing the same root must reach the folded
  // crossing at |ζ|=1. The limiting field there is extended.
  const reference=closure&&inversion&&near(centre.dimer_neff,centre.gap_high_neff)&&
    near(centre.dimer_ratio,1)&&negative.every(r=>r.matched_neff===null)&&
    positive.every(r=>near(r.dimer_neff,r.matched_neff)&&near(r.dimer_ratio,r.matched_ratio));
  const continuation=traceCladding(p,design,steps);
  const connected=reference&&design.zak==='π'&&continuation.every(r=>r.neff!=null);
  const verdict=closure&&mid===0?'closed':
    !(design.gap_width_neff>0)?'inconclusive':
    design.neff==null?'none':
    !connected?'inconclusive':p.nc===p.nl?'ssh':'connected';
  return {p:{...p,f:period(p)/lambda},lambda,rows,selected,verdict,closure,inversion,
    reference,connected,continuation};
}
