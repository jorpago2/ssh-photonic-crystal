// All external wavelengths are in nm. The coefficients of the optical laws
// use µm. Models contain only plain data so a saved project is self-contained.
export {builtins} from './material-catalog.js?v=56';

const positive=x=>Number.isFinite(x)&&x>0;
const label=m=>m.name||'Material';
const splines=new WeakMap();

function checkPoints(points,signed=false){
  if(!Array.isArray(points)||points.length<2)throw Error('Provide at least two wavelength and index pairs.');
  for(let i=0;i<points.length;i++){
    const row=points[i];
    if(!Array.isArray(row)||row.length!==2||!positive(row[0])||!(signed?Number.isFinite(row[1]):positive(row[1])))
      throw Error('Each row needs a positive wavelength and '+(signed?'a finite signed extinction coefficient.':'a positive real refractive index.'));
    if(i&&row[0]<=points[i-1][0])throw Error('Wavelengths must be distinct and in ascending order.');
  }
}

// Second derivatives of the interpolating spline, in nm⁻². At the two
// outermost interior knots, adjacent intervals share one cubic polynomial
// (not-a-knot). This avoids forcing material dispersion to zero at the ends.
// Two samples give a line, three a single parabola. Endpoint derivatives are
// one-sided estimates and all derivatives can be sensitive to measurement noise.
function curvature(h,slope){
  const last=h.length,M=new Float64Array(last+1);
  if(last===1)return M;
  if(last===2)return M.fill(2*(slope[1]-slope[0])/(h[0]+h[1]));
  const upper=new Float64Array(last);
  const left=h[0]/h[1],right=h[last-1]/h[last-2];
  // Eliminate M[0] and M[last] using continuity of the third derivative.
  for(let i=1;i<last;i++){
    let a=h[i-1],b=2*(a+h[i]),c=h[i];
    if(i===1){b+=a*(1+left);c-=a*left;a=0;}
    if(i===last-1){b+=c*(1+right);a-=c*right;c=0;}
    const pivot=b-a*upper[i-1];
    upper[i]=c/pivot;
    M[i]=(6*(slope[i]-slope[i-1])-a*M[i-1])/pivot;
  }
  for(let i=last-2;i>0;i--)M[i]-=upper[i]*M[i+1];
  M[0]=M[1]+left*(M[1]-M[2]);
  M[last]=M[last-1]+right*(M[last-1]-M[last-2]);
  return M;
}

// The library replaces the points array on edit. Cache only the derived
// coefficients, keeping the data passed to workers and projects unchanged.
function spline(points){
  if(splines.has(points))return splines.get(points);
  checkPoints(points);
  const h=points.slice(1).map(([x],i)=>x-points[i][0]);
  const slope=h.map((d,i)=>(points[i+1][1]-points[i][1])/d);
  const M=curvature(h,slope);
  const segments=h.map((d,i)=>[
    points[i][1],slope[i]-d*(2*M[i]+M[i+1])/6,M[i]/2,(M[i+1]-M[i])/(6*d)
  ]);
  splines.set(points,segments);
  return segments;
}

function segmentIndex(points,lambda){
  let lo=0,hi=points.length-1;
  while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2);
    if(points[mid][0]<=lambda)lo=mid;
    else hi=mid;
  }
  return lo;
}

function tabulated(points,lambda){
  const segments=spline(points),lo=segmentIndex(points,lambda),hi=lo+1;
  const [a,b,c,d]=segments[lo],t=lambda-points[lo][0];
  const n=lambda===points[hi][0]?points[hi][1]:a+t*(b+t*(c+t*d));
  return [n,1e3*(b+t*(2*c+3*t*d)),1e6*(2*c+6*t*d)];
}

function interval(m){
  if(m.kind!=='table')return [m.min,m.max];
  const first=m.points?.[0]?.[0],last=m.points?.at(-1)?.[0];
  return [Math.max(first,m.min??first),Math.min(last,m.max??last)];
}

export function rangeOf(materials,linked=false){
  let min=0,max=Infinity;
  for(const key of linked?['nh','nl']:['nh','nl','nc']){
    const m=materials?.[key];
    if(!m)continue;
    const [lo,hi]=interval(m);
    min=Math.max(min,lo);
    max=Math.min(max,hi);
  }
  return [min,max];
}

function boundedWavelength(m,lambda){
  if(!positive(lambda))throw Error('Use a positive vacuum wavelength in nm.');
  const [lo,hi]=interval(m);
  // Converting f = Λ/λ back to λ can move a boundary sample by a few ulps.
  const eps=16*Number.EPSILON*lambda;
  if(!(lambda>=lo-eps&&lambda<=hi+eps))throw Error(label(m)+' requires wavelengths from '+lo+' to '+hi+' nm.');
  return Math.max(lo,Math.min(hi,lambda));
}

// Return n, dn/dλ and d²n/dλ² with derivatives in µm⁻¹ and µm⁻².
function evaluate(m,lambda){
  lambda=boundedWavelength(m,lambda);
  const x=lambda/1000,X=x*x;
  let n,d=0,dd=0;
  switch(m.kind){
    case 'constant':
      n=m.n;
      break;
    case 'cauchy':
      n=m.A+m.B/X+m.C/(X*X);
      d=-(2*m.B+4*m.C/X)/(X*x);
      dd=(6*m.B+20*m.C/X)/(X*X);
      break;
    case 'sellmeier':{
      let S=1,S1=0,S2=0;
      for(const [B,C] of m.terms){
        if(B===0)continue;
        const den=X-C;
        S+=B*X/den;
        S1-=2*x*B*C/(den*den);
        S2+=2*B*C*(3*X+C)/(den*den*den);
      }
      n=Math.sqrt(S);
      d=S1/(2*n);
      dd=(S2-2*d*d)/(2*n);
      break;
    }
    case 'table':
      [n,d,dd]=tabulated(m.points,lambda);
      break;
    default:throw Error('Unknown material model.');
  }
  if(!positive(n)||!Number.isFinite(d)||!Number.isFinite(dd))
    throw Error(label(m)+' has no finite positive real index and derivatives at '+lambda+' nm.');
  return [n,d,dd];
}

export function materialIndex(model,lambdaNm){
  return evaluate(model,lambdaNm)[0];
}

export function materialProperties(model,lambdaNm){
  const [n,d,dd]=evaluate(model,lambdaNm),x=lambdaNm/1000;
  // D = −λ n″/c. In SI, 1 s/m² = 10⁴ fs/(nm cm).
  return {n,ng:n-x*d,D:dd===0?0:-x*dd*1e10/299792458};
}

export function indicesAt(p,lambdaNm){
  const q={...p};
  for(const k of ['nh','nl','nc']){
    if(k==='nc'&&p.linked)q.nc=q.nl;
    else if(p.materials?.[k])q[k]=materialIndex(p.materials[k],lambdaNm);
  }
  return q;
}

// With exp(iβy − iωt), power scales as exp(−αy). Both α (cm⁻¹)
// and κ are positive for absorption and negative for small-signal gain.
export const alphaFromKappa=(kappa,lambdaNm)=>4*Math.PI*1e7*kappa/lambdaNm;
export const kappaFromAlpha=(alpha,lambdaNm)=>alpha*lambdaNm/(4*Math.PI*1e7);

export function materialKappa(m,lambdaNm){
  const law=m?.extinction;
  if(!law)return 0;
  const wavelength=boundedWavelength(m,lambdaNm);
  if(law.kind==='constant')return law.kappa;
  if(law.kind==='alpha')return kappaFromAlpha(law.alpha,wavelength);
  if(law.kind!=='table')throw Error('Unknown extinction model.');
  const points=law.points;
  if(wavelength<points[0][0]||wavelength>points.at(-1)[0])throw Error('Wavelength outside the extinction table.');
  // Linear interpolation preserves the sign of a passive spectrum and
  // allows an intentional crossing through transparency in pumped data.
  const i=segmentIndex(points,wavelength),[a,ka]=points[i],[b,kb]=points[i+1];
  if(wavelength===b)return kb;
  return ka+(kb-ka)*((wavelength-a)/(b-a));
}

export function extinctionAt(p,lambdaNm){
  const m=p.materials,nh=materialKappa(m?.nh,lambdaNm),nl=materialKappa(m?.nl,lambdaNm);
  return {nh,nl,nc:p.linked?nl:materialKappa(m?.nc,lambdaNm)};
}

export function hasExtinction(p){
  // Select the complex solver even at a local transparency wavelength.
  return (p.linked?['nh','nl']:['nh','nl','nc']).some(key=>{
    const law=p.materials?.[key]?.extinction;
    if(!law)return false;
    if(law.kind==='constant')return law.kappa!==0;
    if(law.kind==='alpha')return law.alpha!==0;
    return law.points.some(([,k])=>k!==0);
  });
}

export function validateMaterial(m){
  if(!m||typeof m!=='object')throw Error('Supply a material model.');
  if(m.kind==='table')checkPoints(m.points);
  const [lo,hi]=interval(m);
  if(!positive(lo)||!positive(hi)||hi<=lo)throw Error('Use a positive wavelength range with an increasing upper limit.');
  if(m.kind==='table'&&(m.min<lo||m.max>hi))
    throw Error('Keep the material range within the measured wavelengths.');
  const loss=m.extinction;
  if(loss!=null){
    if(loss.kind==='table'){
      checkPoints(loss.points,true);
      if(loss.points[0][0]>lo||loss.points.at(-1)[0]<hi)
        throw Error('The extinction table must cover the entire material wavelength range.');
    }else if(loss.kind==='constant'){
      if(!Number.isFinite(loss.kappa))throw Error('Enter a finite signed extinction coefficient.');
    }else if(loss.kind==='alpha'){
      if(!Number.isFinite(loss.alpha)||!Number.isFinite(kappaFromAlpha(loss.alpha,hi)))
        throw Error('Enter a finite signed power coefficient in cm⁻¹.');
    }else throw Error('Unknown extinction model.');
  }
  if(m.kind==='cauchy'&&![m.A,m.B,m.C].every(Number.isFinite))
    throw Error('Enter finite Cauchy coefficients A, B and C.');
  if(m.kind==='sellmeier'){
    if(!Array.isArray(m.terms)||!m.terms.length)throw Error('Provide at least one Sellmeier term.');
    for(const term of m.terms){
      if(!Array.isArray(term)||term.length!==2||!term.every(Number.isFinite))
        throw Error('Each Sellmeier term needs finite B and C coefficients.');
      const [B,C]=term;
      if(B!==0&&C>0&&Math.sqrt(C)*1000>=lo&&Math.sqrt(C)*1000<=hi)
        throw Error('A Sellmeier pole falls inside the specified wavelength range.');
    }
  }
  // Screen the proposed interval before saving. Every subsequent evaluation
  // still checks the local result, including between these sample points.
  for(let i=0;i<=64;i++)evaluate(m,lo+(hi-lo)*i/64);
  return m;
}

function parseIndexRows(text,unit,allowKappa){
  const scale={nm:1,um:1000,'µm':1000,'μm':1000}[unit];
  if(!Number.isFinite(scale))throw Error('Select nm or µm as the wavelength unit.');
  const points=[];
  let first=true,width,nativeExport=false;
  for(const [i,raw] of String(text).split(/\r\n?|\n/).entries()){
    const line=raw.trim();
    if(!line||/^(#|%|\/\/)/.test(line))continue;
    // Semicolon and tab delimiters also permit decimal commas.
    const decimalComma=/[;\t]/.test(line);
    const parts=line.split(decimalComma?/[;\t]/:line.includes(',')?',':/\s+/)
      .map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim());
    if(first&&/^(lambda|wavelength|wave[\s_-]*length|λ|wl\b)/i.test(parts[0])){
      nativeExport=allowKappa&&parts.join(',')==='wavelength_nm,n,kappa,alpha_cm_inv,group_index,D_fs_per_nm_cm';
      if(nativeExport&&scale!==1)throw Error('Choose nm to import a spectrum exported by Materials.');
      if(allowKappa&&parts.length===3&&/alpha|gain|loss|absorp|atten|dB|cm|α/i.test(parts[2]))
        throw Error('Column 3 must give dimensionless signed κ. Convert power attenuation or gain to κ before importing.');
      width=parts.length;
      first=false;
      continue;
    }
    first=false;
    // The exported spectrum carries three derived columns. Recompute these
    // from n and κ on import rather than treating them as independent inputs.
    const values=(nativeExport?parts.slice(0,3):parts).map(s=>{
      const value=decimalComma?s.replace(',','.'):s;
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)?Number(value):NaN;
    });
    width??=values.length;
    if(parts.length!==width||!(width===2||allowKappa&&width===3||nativeExport)
      ||!positive(values[0])||!positive(values[1])||!values.every(Number.isFinite))
      throw Error('CSV line '+(i+1)+' needs the same columns as the other rows. Supply a positive wavelength, a positive real index'+(allowKappa?' and optionally a signed κ.':'.'));
    points.push([values[0]*scale,...values.slice(1)]);
  }
  points.sort((a,b)=>a[0]-b[0]);
  checkPoints(points.map(([w,n])=>[w,n]));
  return points;
}

export function parseMaterialCSV(text,unit='nm'){
  return parseIndexRows(text,unit,false);
}

export function parseComplexMaterialCSV(text,unit='nm'){
  const rows=parseIndexRows(text,unit,true);
  if(rows[0].length===2)return {points:rows};
  return {
    points:rows.map(([w,n])=>[w,n]),
    extinction:{kind:'table',points:rows.map(([w,,k])=>[w,k])}
  };
}
