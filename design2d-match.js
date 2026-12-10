import {minOverlap,minMargin,maxResidual} from './dispersion2d-physics.js?v=48';

// Each field sample represents its physical pixel. Integrating on the common
// subdivision accounts for changing cell widths and different computational
// windows. The cross term vanishes outside their intersection, but each norm
// includes the entire original window.
function intersections(a,b){
  const spans=[];
  let i=0,j=0;
  while(i+1<a.length&&j+1<b.length){
    const right=Math.min(a[i+1],b[j+1]),length=right-Math.max(a[i],b[j]);
    if(length>0)spans.push({i,j,length});
    if(a[i+1]===right)i++;
    if(b[j+1]===right)j++;
  }
  return spans;
}

const axesValid=a=>a?.length>1&&a.every((x,i)=>Number.isFinite(x)&&(!i||x>a[i-1]));
const vectorKeys=['Ex','Ey','Ez'];
const isEIM=m=>!!(m.field&&m.vertical);
const reliable=m=>Number.isFinite(m.residual)&&m.residual>=0&&m.residual<=maxResidual;
const failed=(reason,overlap=null,runnerUp=null)=>({index:-1,overlap,runnerUp,reason});

function norm1(f,x){
  if(f.length!==x.length-1)return NaN;
  let sum=0;
  for(let i=0;i<f.length;i++)sum+=f[i]**2*(x[i+1]-x[i]);
  return sum;
}

function norm(m,x,y){
  if(isEIM(m))return norm1(m.field,x)*norm1(m.vertical,y);
  let sum=0;
  for(const key of vectorKeys){
    const f=m.fields?.[key];
    if(f?.real?.length!==y.length-1||f?.imaginary?.length!==y.length-1)return NaN;
    for(let j=0;j+1<y.length;j++){
      if(!f.real[j]||!f.imaginary[j])return NaN;
      sum+=(norm1(f.real[j],x)+norm1(f.imaginary[j],x))*(y[j+1]-y[j]);
    }
  }
  return sum;
}

function crossSquared(a,b,x,y){
  if(isEIM(b)){
    if(!isEIM(a)||a.polarization!==b.polarization||a.parity!==b.parity)return null;
    const dot=(p,q,spans)=>spans.reduce((s,t)=>s+p[t.i]*q[t.j]*t.length,0);
    return (dot(a.field,b.field,x)*dot(a.vertical,b.vertical,y))**2;
  }
  // The EIM reconstruction has just one electric component. In the solver
  // frame, website E_z (quasi-TE) is Ex and website E_x (quasi-TM) is Ey.
  // Normalizing by the entire vector norm penalizes orthogonal components.
  const scalar=isEIM(a);
  const keys=scalar?[a.polarization==='quasi-TE'?'Ex':'Ey']:vectorKeys;
  let re=0,im=0;
  for(const key of keys){
    const p=a.fields?.[key],q=b.fields[key];
    for(const t of y){
      const br=q.real[t.j],bi=q.imaginary[t.j];
      for(const s of x){
        const ar=scalar?a.vertical[t.i]*a.field[s.i]:p.real[t.i][s.i];
        const ai=scalar?0:p.imaginary[t.i][s.i],area=s.length*t.length;
        re+=area*(ar*br[s.j]+ai*bi[s.j]);
        im+=area*(ar*bi[s.j]-ai*br[s.j]);
      }
    }
  }
  return re*re+im*im;
}

export function matchGeometry(prevResult,prevIndex,nextResult){
  const a=prevResult?.modes?.[prevIndex],candidates=nextResult?.modes;
  if(!a||!Number.isFinite(a.neff))return failed('The reference mode is unresolved.');
  if(!candidates?.length)return failed('No candidate modes were found at this geometry.');
  if(!isEIM(a)&&!reliable(a))return failed('The reference vector mode has a missing or excessive residual.');
  const x=prevResult.xEdgesUm,y=prevResult.yEdgesUm,X=nextResult.xEdgesUm,Y=nextResult.yEdgesUm;
  if(![x,y,X,Y].every(axesValid))return failed('The field sampling coordinates are invalid.');
  const xx=intersections(x,X),yy=intersections(y,Y),aa=norm(a,x,y);
  if(!(aa>0&&Number.isFinite(aa)))return failed('The reference electric field is unresolved.');
  const scores=[];
  candidates.forEach((b,index)=>{
    if(!Number.isFinite(b?.neff))return;
    const bb=norm(b,X,Y);
    if(!(bb>0&&Number.isFinite(bb)))return;
    const cross=crossSquared(a,b,xx,yy);
    if(Number.isFinite(cross))scores.push({index,overlap:Math.min(1,cross/(aa*bb))});
  });
  scores.sort((a,b)=>b.overlap-a.overlap);
  if(!scores.length)return failed('No compatible electric field was found at this geometry.');
  const {index,overlap}=scores[0],runnerUp=scores[1]?.overlap??null,b=candidates[index];
  if(!isEIM(b)&&!reliable(b))return failed('The best vector match has a missing or excessive residual.',overlap,runnerUp);
  if(overlap<minOverlap)return failed('The squared field overlap is below '+minOverlap+'. Try a smaller geometry step or more candidate modes.',overlap,runnerUp);
  if(runnerUp!==null&&overlap-runnerUp<minMargin)return failed('Two candidates have similar overlaps. The mode assignment is ambiguous.',overlap,runnerUp);
  return {index,overlap,runnerUp,reason:''};
}
