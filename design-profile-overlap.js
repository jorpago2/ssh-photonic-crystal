import {exactMode,gaps,tuneGaps} from './design-profile-physics.js?v=54';

export function parseProfile(text) {
  const rows=text.trim().split(/[;\n]+/).map(s=>s.trim()).filter(Boolean).map(s=>s.split(/[\s,]+/).map(Number));
  if(rows.length<2||rows.length>5000||rows.some((r,i)=>r.length<2||r.length>3||r.some(v=>!Number.isFinite(v))||(i&&r[0]<=rows[i-1][0])))
    throw Error('Enter 2 to 5000 rows in increasing z order. Each row needs z in µm, the real field and optionally the imaginary field.');
  const peak=Math.max(...rows.map(([,a,b=0])=>Math.hypot(a,b)));
  if(!(peak>0&&Number.isFinite(peak)))throw Error('The input field must have a finite, nonzero amplitude.');
  return rows.map(([z,a,b=0])=>[z,a/peak,b/peak]);
}

export function beam(o) {
  if(o.source==='samples')return o.samples;
  // Sample the signed complex amplitude, including the phase ramp. The
  // Gaussian is below 2e-11 of its peak at either end of this window.
  const count=Math.max(300,Math.ceil(6*o.width*Math.abs(o.slope)*16/(2*Math.PI)));
  if(count>5000)throw Error('Reduce the phase gradient or beam width so the oscillations can be resolved.');
  return Array.from({length:count+1},(_,i)=>{
    const u=6*i/count-3,a=Math.exp(-4*Math.LN2*u*u),phase=o.slope*o.width*u;
    return [o.center+u*o.width,a*Math.cos(phase),a*Math.sin(phase)];
  });
}

// Piecewise-linear fields, zero outside their supplied intervals.
// Integrate the quadratic product exactly on each shared segment.
function norm2(f) {
  let total=0;
  for(let i=1;i<f.length;i++) {
    const [x,a,b=0]=f[i-1],[y,c,d=0]=f[i];
    total+=(y-x)*(a*a+a*c+c*c+b*b+b*d+d*d)/3;
  }
  return total;
}
const product=(a,b,c,d)=>(2*a*c+a*d+b*c+2*b*d)/6;
export function coherentOverlap(field,target,shift=0) {
  let re=0,im=0,i=0,j=0;
  while(i+1<field.length&&j+1<target.length){
    const [x,a]=field[i],[y,b]=field[i+1];
    const [u,c,d=0]=target[j],[v,e,f=0]=target[j+1];
    const lo=Math.max(x,u+shift),hi=Math.min(y,v+shift);
    if(hi>lo){
      const h=hi-lo,t=(lo-x)/(y-x),s=(hi-x)/(y-x);
      const r=(lo-u-shift)/(v-u),q=(hi-u-shift)/(v-u);
      const l=a+t*(b-a),m=a+s*(b-a);
      re+=h*product(l,m,c+r*(e-c),c+q*(e-c));
      im+=h*product(l,m,d+r*(f-d),d+q*(f-d));
    }
    if(y<=v+shift)i++;
    else j++;
  }
  const scale=Math.sqrt(norm2(field)*norm2(target));
  if(!(scale>0&&Number.isFinite(scale)))throw Error('Both profiles need finite, nonzero integrated intensity.');
  return {eta:Math.min(1,(re*re+im*im)/(scale*scale)),re:re/scale,im:im/scale,shift};
}
export function align(field,target,span,initial=0) {
  let best=coherentOverlap(field,target,initial);
  let lo=-span,hi=span;
  for(let pass=0;pass<4&&span>0;pass++){
    const count=pass?12:64,step=(hi-lo)/count;
    for(let i=0;i<=count;i++){
      const sample=coherentOverlap(field,target,lo+i*step);
      if(sample.eta>best.eta)best=sample;
    }
    lo=Math.max(-span,best.shift-step);
    hi=Math.min(span,best.shift+step);
  }
  return best;
}
const inMicrons=mode=>mode.field.map(([z,a])=>[z/1000,a]);

export function canTune(guide) {
  const {stack,n,feature}=guide;
  if(feature||!stack||n<2||stack.length!==4*n+1)return false;
  return stack.every((a,i)=>i%4===0?a.kind==='spacer':
    a.kind===(i%2?'film':'dimer gap')&&a.thickness===stack[i%2?1:2].thickness&&a.index===stack[i%2?1:2].index);
}

export function runOverlap(o) {
  const target=beam(o),selected=exactMode(o.p,o.stack,o.lambda,o.selected);
  if(!selected)throw Error('The selected finite field could not be reconstructed accurately.');
  const span=o.align?o.span:0;
  const initial=coherentOverlap(inMicrons(selected),target);
  const aligned=align(inMicrons(selected),target,span);
  let best={stack:o.stack,selected,loss:1-aligned.eta,overlap:aligned};
  if(o.adjust) {
    if(!canTune(o))throw Error('Spacer adjustment is available for identical dimers without a coating or defect.');
    const widths=gaps(o.stack);
    if(!(o.min>0&&o.max>=o.min&&Number.isFinite(o.max))||widths.some(d=>d<o.min||d>o.max))
      throw Error('Include every current internal spacer in the allowed thickness range.');
    const step=Math.min((o.max-o.min)/5,.3*widths.reduce((s,d)=>s+d,0)/widths.length);
    // Alternate position and spacer searches. Never replace a signed
    // mode by its absolute envelope when evaluating the overlap.
    for(let k=0;k<2;k++){
      const score=(stack,mode)=>{
        const overlap=coherentOverlap(inMicrons(mode),target,best.overlap.shift);
        return {stack,selected:mode,loss:1-overlap.eta,overlap};
      };
      const trial=tuneGaps(o,best,score,step/2**k,3);
      if(trial.loss>=best.loss)break;
      const overlap=align(inMicrons(trial.selected),target,span,trial.overlap.shift);
      best={...trial,overlap,loss:1-overlap.eta};
    }
  }
  return {...best,p:o.p,n:o.n,target,initial,aligned};
}
