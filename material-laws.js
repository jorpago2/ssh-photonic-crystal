// All external wavelengths are in nm. The coefficients of the optical laws
// use µm. Models contain only plain data so a saved project is self-contained.
export const builtins=[
  {id:'air',name:'Air (n = 1)',kind:'constant',n:1,min:1,max:1e6},
  {id:'silica',name:'SiO₂ (fused silica)',kind:'sellmeier',min:310,max:3700,
    terms:[[.6961663,.0684043**2],[.4079426,.1162414**2],[.8974794,9.896161**2]]},
  {id:'nitride',name:'Si₃N₄',kind:'sellmeier',min:310,max:3700,
    terms:[[3.0249,.1353406**2],[40314,1239.842**2]]}
];

const positive=x=>Number.isFinite(x)&&x>0;
const label=m=>m.name||'Material';
const splines=new WeakMap();

function checkPoints(points){
  if(!Array.isArray(points)||points.length<2)throw Error('Provide at least two wavelength and index pairs.');
  for(let i=0;i<points.length;i++){
    const row=points[i];
    if(!Array.isArray(row)||row.length!==2||!row.every(positive))
      throw Error('Each row needs a positive wavelength and a positive real refractive index.');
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

function tabulated(points,lambda){
  const segments=spline(points);
  let lo=0,hi=points.length-1;
  while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2);
    if(points[mid][0]<=lambda)lo=mid;
    else hi=mid;
  }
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

// Return n, dn/dλ and d²n/dλ² with derivatives in µm⁻¹ and µm⁻².
function evaluate(m,lambda){
  if(!positive(lambda))throw Error('Use a positive vacuum wavelength in nm.');
  const [lo,hi]=interval(m);
  // Converting f = Λ/λ back to λ can move a boundary sample by a few ulps.
  const eps=16*Number.EPSILON*lambda;
  if(!(lambda>=lo-eps&&lambda<=hi+eps))throw Error(label(m)+' requires wavelengths from '+lo+' to '+hi+' nm.');
  lambda=Math.max(lo,Math.min(hi,lambda));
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

export function validateMaterial(m){
  if(!m||typeof m!=='object')throw Error('Supply a material model.');
  if(m.kind==='table')checkPoints(m.points);
  const [lo,hi]=interval(m);
  if(!positive(lo)||!positive(hi)||hi<=lo)throw Error('Use a positive wavelength range with an increasing upper limit.');
  if(m.kind==='table'&&(m.min<lo||m.max>hi))
    throw Error('Keep the material range within the measured wavelengths.');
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

export function parseMaterialCSV(text,unit='nm'){
  const scale={nm:1,um:1000,'µm':1000,'μm':1000}[unit];
  if(!Number.isFinite(scale))throw Error('Select nm or µm as the wavelength unit.');
  const points=[];
  let first=true;
  for(const [i,raw] of String(text).split(/\r\n?|\n/).entries()){
    const line=raw.trim();
    if(!line||/^(#|%|\/\/)/.test(line))continue;
    // Semicolon and tab delimiters also permit decimal commas.
    const decimalComma=/[;\t]/.test(line);
    const parts=line.split(decimalComma?/[;\t]/:line.includes(',')?',':/\s+/)
      .map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim());
    if(first&&/^(lambda|wavelength|wave[\s_-]*length|λ|wl\b)/i.test(parts[0])){
      first=false;
      continue;
    }
    first=false;
    const values=parts.map(s=>{
      const value=decimalComma?s.replace(',','.'):s;
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)?Number(value):NaN;
    });
    if(values.length!==2||!values.every(positive))
      throw Error('CSV line '+(i+1)+' must contain a positive wavelength and a positive real index.');
    points.push([values[0]*scale,values[1]]);
  }
  points.sort((a,b)=>a[0]-b[0]);
  checkPoints(points);
  return points;
}
