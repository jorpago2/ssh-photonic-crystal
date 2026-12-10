import {$,value,fmt,escapeText as esc} from './design-toolkit.js?v=34';
import {readParameterList} from './parameter-input.js?v=2';
import {targetAt,logTail,centers} from './design-profile-physics.js?v=34';
import {beam,parseProfile} from './design-profile-overlap.js?v=34';

// Only the requested functions and identities are drawn here. No mode is
// assumed, and changing a target never launches a waveguide calculation.
const blue='#006da8',orange='#ad4a00',ink='#213447',grey='#607285',pale='#dbeef9';
const styles=[[blue,''],[orange,'8 4'],['#75418e','2 4'],['#12635f','11 4 2 4'],[ink,'5 3 2 3']];
const wave='Wavelength λ (nm)',position='Transverse position z (µm)',disp='D [fs/(nm cm)]';
const grid=(a,b,n)=>Array.from({length:n},(_,i)=>a+(b-a)*i/(n-1));
const finite=Number.isFinite;
const checked=id=>!!$(id)?.checked;
const get=id=>$(id)?.value;
const number=id=>$(id)?value(id):NaN;
const valid=(...xs)=>xs.every(finite);
const positive=(...xs)=>xs.every(x=>finite(x)&&x>0);
const paragraph=s=>`<p style="font-size:0.93rem;line-height:1.45;margin:0.65rem 0 0">${s}</p>`;
const result=(title,figure,caption)=>({title,html:figure+paragraph(caption)});
const point=(x,y,color=blue,r=4)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="white" stroke-width="1"/>`;
const line=(x,y,u,v,color=grey,dash='',width=1.5)=>`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash||'none'}"/>`;
const label=(x,y,s,anchor='middle',color=ink)=>`<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${color}">${esc(s)}</text>`;
const rect=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
function svg(name,height,body){
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(name)}" viewBox="0 0 370 ${height}" style="display:block;width:100%;height:auto;max-width:520px;margin:0 auto;background:white;color-scheme:light;font:15px system-ui,sans-serif"><title>${esc(name)}</title>${body}</svg>`;
}
function legend(names){
  return `<div style="display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:8px;font-size:0.9rem">${names.map((s,i)=>{
    const [color,dash]=styles[i];
    return `<span><svg aria-hidden="true" viewBox="0 0 29 10" style="display:inline-block;width:29px;height:10px;vertical-align:middle;background:white">${line(1,5,28,5,color,dash,2.8)}</svg> ${esc(s)}</span>`;
  }).join('')}</div>`;
}
const xy=(xs,ys)=>xs.map((x,i)=>[x,ys[i]]);
const samples=(lo,hi,f)=>grid(lo,hi,121).map(x=>[x,f(x)]);
const endpoints=([a,b])=>[a,(a+b)/2,b];

// Keep labels outside the data box. Limiting the tick count keeps the
// same figure legible in the narrow side panel and on a phone.
function chart(name,xlabel,ylabel,xrange,yrange,series,options={}){
  const [a,b]=xrange,[c,d]=yrange;
  if(!valid(a,b,c,d,b-a,d-c)||!(b>a&&d>c))return '';
  const L=74,R=345,T=31,B=164;
  const X=x=>L+(R-L)*(x-a)/(b-a),Y=y=>B-(B-T)*(y-c)/(d-c);
  let body=label(12,20,ylabel,'start')+label((L+R)/2,208,xlabel);
  body+=options.under?.(X,Y)||'';
  const ticks=options.xticks??endpoints(xrange);
  for(const [i,t] of ticks.entries()){
    const x=X(t);
    const text=fmt(t),width=text.length*4.5;
    body+=line(x,B,x,B+5,ink)+label(Math.min(x,366-width),187,text);
  }
  for(const t of options.yticks??endpoints(yrange)){
    const y=Y(t);
    body+=line(L-5,y,L,y,ink)+label(L-9,y+5,options.yfmt?.(t)??fmt(t),'end');
  }
  body+=`<rect x="${L}" y="${T}" width="${R-L}" height="${B-T}" fill="none" stroke="${ink}" stroke-width="1.25"/>`;
  for(const [i,data] of series.entries()){
    const [color,dash]=styles[i];
    const points=data.map(([x,y])=>X(x).toFixed(2)+','+Y(y).toFixed(2)).join(' ');
    body+=`<polyline points="${points}" stroke="${color}" stroke-width="2.6" stroke-dasharray="${dash||'none'}" stroke-linejoin="round" fill="none"/>`;
  }
  body+=options.over?.(X,Y)||'';
  return svg(name,218,body);
}

function indexTarget(g,group){
  const t=number('specAim'),l=g.lambda;
  if(!positive(t,l))return null;
  if(group){
    const delay=t/.299792458;
    const plot=chart('Target group delay along the waveguide','Propagation length (mm)','Group delay (ps)',[0,1],[0,delay*1.08],[[[0,0],[1,delay]]],
      {yticks:[0,delay/2,delay],over:(X,Y)=>point(X(1),Y(delay))});
    return result('Target group delay',plot,`A group index of <strong>${fmt(t)}</strong> at ${fmt(l)} nm corresponds to ${fmt(delay)} ps of delay per millimetre of propagation.`);
  }
  const {nc,nh}=g.p;
  if(!(nc<t&&t<nh))return result('Target effective index','','A guided mode needs an effective index between the cladding and film indices.');
  const x=35+300*(t-nc)/(nh-nc);
  const plot=svg('Target effective index within the guiding interval',135,
    rect(35,51,300,17,pale)+line(35,68,335,68,ink)+line(35,49,35,76,ink)+line(335,49,335,76,ink)+
    line(x,36,x,71,blue,'',2)+point(x,60,blue,5.5)+label(Math.max(66,Math.min(304,x)),24,'Target '+fmt(t),'middle',blue)+
    label(35,97,fmt(nc))+label(335,97,fmt(nh))+label(35,121,'Cladding','start')+label(335,121,'Film','end'));
  return result('Target effective index',plot,`At ${fmt(l)} nm this index gives a propagation constant of <strong>${fmt(2000*Math.PI*t/l)} rad/µm</strong> and a guided wavelength of ${fmt(l/t)} nm.`);
}

function dispersionTarget(g,wide){
  const l=g.lambda,t=number(wide?'specD':'labTargetD');
  const band=wide||get('labObjective')==='band';
  const width=band?number(wide?'specWindow':'labBand'):0;
  const tol=wide?number('specTol'):0;
  if(!positive(l)||!finite(t)||(band&&(!positive(width)||width>=2*l))||(wide&&!positive(tol)))return null;
  const xs=band?[l-width/2,l+width/2]:[.95*l,1.05*l];
  const pad=wide?tol*1.6:Math.max(1,Math.abs(t)*.4);
  const ys=[t-pad,t+pad];
  const plot=chart('Requested dispersion',wave,disp,xs,ys,band?[[[xs[0],t],[xs[1],t]]]:[],{
    yticks:wide?[t-tol,t,t+tol]:[t-pad,t,t+pad],
    under:(X,Y)=>{
      const shade=wide?rect(X(xs[0]),Y(t+tol),X(xs[1])-X(xs[0]),Y(t-tol)-Y(t+tol),pale):'';
      return shade+line(X(l),Y(ys[0]),X(l),Y(ys[1]),grey,'4 4')+
        (band?'':line(X(xs[0]),Y(t),X(l),Y(t),grey,'4 4'));
    },over:(X,Y)=>point(X(l),Y(t),blue,6)
  });
  const extra=!wide&&checked('labFitIndex')&&finite(number('labTargetIndex'))?
    ` The target effective index at ${fmt(l)} nm is ${fmt(number('labTargetIndex'))}.`:'';
  const text=wide?`The shaded range allows <strong>${fmt(t)} ± ${fmt(tol)} fs/(nm cm)</strong>. The usable interval must include ${fmt(l)} nm.`:
    `The target is <strong>${fmt(t)} fs/(nm cm)</strong> ${band?'from '+fmt(xs[0])+' to '+fmt(xs[1]):'at '+fmt(l)} nm.${extra}`;
  return result(wide?'Allowed dispersion range':'Requested dispersion',plot,text);
}

function zeros(){
  const n=Number(get('specZeroCount')),r=number('specRadius');
  if(![1,2,3].includes(n)||!positive(r))return null;
  const ls=Array.from({length:n},(_,i)=>number('specZero'+(i+1)));
  if(!positive(...ls)||ls[0]<=r||ls.some((x,i)=>i&&x<=ls[i-1]))return null;
  const lo=ls[0]-r,hi=ls.at(-1)+r,X=x=>32+306*(x-lo)/(hi-lo);
  let body='';
  ls.forEach((l,i)=>{
    const a=Math.max(l-r,i?(l+ls[i-1])/2:lo),b=Math.min(l+r,i<n-1?(l+ls[i+1])/2:hi),y=41+i*55;
    body+=label(Math.max(66,Math.min(304,X(l))),y-14,fmt(l)+' nm')+
      line(X(a),y,X(b),y,blue,'',3)+line(X(a),y-6,X(a),y+6,blue)+line(X(b),y-6,X(b),y+6,blue)+point(X(l),y,orange,6);
  });
  const bottom=14+n*55;
  body+=line(32,bottom,338,bottom,ink)+label(32,bottom+21,fmt(lo),'start')+
    label(338,bottom+21,fmt(hi),'end')+label(185,bottom+44,wave);
  return result('Requested zero crossings',svg('Target wavelengths and search intervals',bottom+54,body),
    `Each dot marks a target where D should change sign. The bars extend up to ±${fmt(r)} nm. Where two search intervals overlap, a crossing counts only for the nearer target.`);
}

function cutoff(g){
  const type=get('specLimit'),local=type!=='guidance',guide=type!=='localization';
  const l=number('specLocal'),t=number('specRatio'),c=number('specGuide');
  if(!type||(guide&&!positive(c,g.p.nc))||(local&&(!positive(l,t)||t>=1)))return null;
  let body='',caption='';
  if(guide){
    body+=svg('Requested finite guidance cutoff',98,
      label(185,19,'Finite guidance cutoff')+rect(28,38,195,14,pale)+line(28,52,342,52,ink)+
      line(223,32,223,60,orange,'',2)+label(28,79,'Guided','start')+label(223,79,fmt(c)+' nm')+
      label(342,79,'λ →','end'));
    caption=`At the requested cutoff of ${fmt(c)} nm, the finite mode reaches the cladding index ${fmt(g.p.nc)}.`;
  }
  if(local){
    body+=chart('Requested single-edge amplitude ratios','Periods from the edge','Relative field amplitude',[0,5],[0,1.05],
      [grid(0,5,6).map(i=>[i,t**i])],{xticks:[0,1,2,3,4,5],yticks:[0,.5,1],
        over:(X,Y)=>grid(0,5,6).map(i=>point(X(i),Y(t**i))).join('')});
    caption+=` At ${fmt(l)} nm the single-edge target retains ${fmt(100*t)}% of the field amplitude per period. Its 1/e length is ${fmt(-1/Math.log(t))} periods.`;
  }
  return result('Requested confinement limits',body,caption);
}

function inverse(g){
  const el=$('labTarget');
  if(!el)return null;
  const a=readParameterList(el).split(/[\s,;]+/).filter(Boolean).map(Number);
  if(a.length!==g.n||!positive(...a))
    return result('Requested dimer amplitudes','',`The preview needs ${fmt(g.n)} positive amplitudes, one per dimer.`);
  const max=Math.max(...a),data=a.map((v,i)=>[i+1,v/max]);
  const ticks=g.n<=6?data.map(([i])=>i):[1,Math.ceil(g.n/2),g.n];
  const plot=chart('Target amplitude at each dimer','Dimer number','Normalized amplitude',[.5,g.n+.5],[0,1.08],[],{
    xticks:ticks,yticks:[0,.5,1],
    over:(X,Y)=>data.map(([i,v])=>line(X(i),Y(0),X(i),Y(v),blue)+point(X(i),Y(v))).join('')
  });
  return result('Requested dimer amplitudes',plot,'Each dot specifies the relative peak field in one dimer. The largest requested amplitude is scaled to one.');
}

function familyTarget(g){
  const ref=get('familyRef'),width=number('familyBand'),l=g.lambda;
  if(!ref||!positive(l)||!finite(width)||width<0||width>=2*l)return null;
  const n=number('familyN'),d=number('familyD');
  if(ref==='specified'&&!valid(n,d))return null;
  const source=ref==='specified'?'Specified index and dispersion':ref==='finite'?'Starting finite mode':'Isolated edge mode';
  const target=ref==='specified'?`The common targets are an effective index of ${fmt(n)} and D = ${fmt(d)} fs/(nm cm).`:
    'Each guide should reproduce the effective index and dispersion of the reference mode.';
  const count=width?9:1;
  const body=label(185,25,source)+line(35,63,335,63,ink)+
    (width?grid(35,335,count):[185]).map(x=>point(x,63)).join('')+
    label(185,91,fmt(l))+(width?label(35,91,fmt(l-width/2),'start')+label(335,91,fmt(l+width/2),'end'):'')+
    label(185,118,wave);
  return result('Shared spectral target',svg(source+' at the comparison wavelengths',130,body),
    target+(width?' The nine dots mark the wavelengths used to compare every pair.':' We compare every pair at the operating wavelength.'));
}

function shapes(g,family){
  if(family&&$('familyList')?.closest?.('[hidden]'))return familyTarget(g);
  let profiles;
  if(family){
    profiles=(get('familyList')||'').trim().split(/\n+/).map(row=>{
      const [kind,c,w,...extra]=row.trim().toLowerCase().split(/[ ,]+/);
      if(extra.length||!['edge','inside','gaussian','super'].includes(kind))return null;
      return {kind,shape:['edge','inside'].includes(kind)?'exponential':kind,center:Number(c),width:Number(w),order:4};
    });
    if(profiles.length<2||profiles.length>5||profiles.some(v=>!v))return null;
  }else{
    profiles=[{shape:get('pfShape'),center:number('pfCentre'),width:number('pfWidth'),order:number('pfOrder'),
      exponent:number('pfExponent'),second:number('pfSecond'),ratio:number('pfRatio')}];
  }
  if(profiles.some(v=>!v.shape||!finite(v.center)||v.center<0||!positive(v.width)||
    (v.shape==='super'&&!positive(v.order))||(v.shape==='algebraic'&&!positive(v.exponent))||
    (v.shape==='double'&&(!finite(v.second)||v.second<0||!positive(v.ratio)))))return null;
  const {p}=g,period=p.d1+2*p.d2+p.d3;
  const extent=(g.stack?.length?g.stack.reduce((sum,a)=>sum+a.thickness,0):g.n*period)/1000;
  if(!positive(extent))return null;
  const peaks=profiles.flatMap(v=>v.shape==='double'?[v.center,v.second]:[v.center]);
  const end=Math.max(extent,...peaks.map(x=>1.1*x));
  const marks=g.stack?.length?centers(g.stack):Array.from({length:g.n},(_,i)=>(i+.5)*period/1000);
  // Including exact centres and nearby points keeps narrow lobes visible.
  const xs=new Set([...grid(0,end,181),...peaks,extent]);
  for(const [i,v] of profiles.entries()){
    for(const c of v.shape==='double'?peaks:[peaks[i]])
      for(const x of grid(c-v.width,c+v.width,61))if(x>0&&x<end)xs.add(x);
  }
  const zs=[...xs].sort((a,b)=>a-b);
  const curves=profiles.map(v=>xy(zs,targetAt(v,zs)));
  const plot=chart('Requested field amplitude versus transverse position',position,'Normalized amplitude',[0,end],[0,1.05],curves,{
    yticks:[0,.5,1],
    under:(X,Y)=>line(X(0),Y(.5),X(end),Y(.5),grey,'3 4',1),
    over:(X,Y)=>marks.map(x=>line(X(x),Y(0),X(x),Y(0)-7,grey)).join('')
  });
  const marked='Short ticks mark the starting dimer centres. Those positions can move as the spacers change.';
  if(!family){
    const v=profiles[0];
    const width=v.shape==='double'?'Each Gaussian lobe has':'The requested profile has';
    return result('Target field envelope',plot,`${width} a full width of ${fmt(v.width)} µm at half amplitude. ${marked}`);
  }
  const titles={edge:'Edge',inside:'Interior',gaussian:'Gaussian',super:'Super-Gaussian'};
  const names=profiles.map((v,i)=>`${i+1}. ${titles[v.kind]}`);
  const fixed=get('familyRef')==='specified',n=number('familyN'),d=number('familyD');
  if(fixed&&!valid(n,d))return null;
  const shared=fixed?`The shared targets are an effective index of ${fmt(n)} and D = ${fmt(d)} fs/(nm cm).`:
    get('familyRef')==='finite'?'Each guide targets the same starting finite mode spectrum.':'Each guide targets the same isolated-edge spectrum.';
  return result('Requested field envelopes',plot+legend(names),shared+' '+marked);
}

function tail(g){
  const p=number('tailPower'),q=number('tailLog'),offset=number('tailOffset');
  if(!positive(p,offset,g.n)||!finite(q)||q<0)return null;
  const last=Math.max(12,2*g.n);
  const data=Array.from({length:last+1},(_,m)=>[m,Math.exp(logTail(m,p,q,offset))]);
  const plot=chart('Requested amplitude and its continuation','Dimer index m','Amplitude relative to the first dimer',
    [0,last],[0,1.06],[data.slice(0,g.n),data.slice(g.n-1)],{yticks:[0,.5,1],
      over:(X,Y)=>data.slice(0,g.n).map(([m,a])=>point(X(m),Y(a),blue,3.3)).join('')});
  const summable=p>.5||(p===.5&&q>.5);
  return result('Requested algebraic decay',plot,
    `The dots mark the first ${fmt(g.n)} dimers. The dashed curve continues the requested sequence. Its squared amplitudes have ${summable?'a finite':'a divergent'} sum before spacer limits are applied.`);
}

function overlap(){
  let data;
  if(get('ovSource')==='samples')data=parseProfile(get('ovSamples')||'');
  else{
    const center=number('ovCentre'),width=number('ovWidth'),slope=number('ovSlope');
    if(!valid(center,slope)||!positive(width))return null;
    data=beam({center,width,slope});
  }
  const complex=data.some(([,a,b])=>Math.abs(b)>1e-12);
  const curves=[data.map(([z,a])=>[z,a])];
  if(complex)curves.push(data.map(([z,a,b])=>[z,b]));
  const x=[data[0][0],data.at(-1)[0]];
  const plot=chart('Signed comparison field before alignment',position,'Relative field',x,[-1.08,1.08],curves,{
    yticks:[-1,0,1],under:(X,Y)=>line(X(x[0]),Y(0),X(x[1]),Y(0),grey,'3 4',1)
  });
  const span=number('ovSpan');
  const shift=checked('ovAlign')&&positive(span)?` The alignment search allows shifts up to ±${fmt(span)} µm.`:'';
  return result('Comparison field before alignment',plot+(complex?legend(['Real part','Imaginary part']):''),
    'The field is scaled to its peak magnitude. Its sign and phase enter the overlap.'+shift);
}

function coupling(g,band){
  const l=g.lambda;
  if(!positive(l))return null;
  if(band){
    const span=number('couplingWidth'),relative=get('pairRef')==='centre',length=number('lengthAim');
    if(!positive(span)||span>=2*l||(!relative&&!positive(length)))return null;
    const low=l-span/2,high=l+span/2;
    const target=x=>relative?x/l:x/(2*length);
    const mid=target(l),pad=(target(high)-target(low))*.65;
    const plot=chart('Index splitting needed for a constant coupling length',wave,
      relative?'Splitting relative to band centre':'Required index splitting (10⁻³)',
      [low,high],[mid-pad,mid+pad],[[[low,target(low)],[high,target(high)]]],{
        yticks:[target(low),mid,target(high)],over:(X,Y)=>point(X(l),Y(mid))
      });
    const text=relative?'A constant coupling length requires the splitting to grow in proportion to wavelength. Each candidate sets its own centre value.':
      `To keep the coupling length at ${fmt(length)} µm, the required index splitting increases from ${fmt(target(low))} × 10⁻³ to ${fmt(target(high))} × 10⁻³.`;
    return result('Target splitting across the band',plot,text);
  }
  const split=get('pairMetric')==='split'?number('splitAim'):l/(2000*number('lengthAim'));
  const length=l/(2000*split);
  if(!positive(split,length))return null;
  const plot=chart('Relative phase implied by the target splitting','Propagation distance (µm)','Relative phase magnitude',
    [0,2*length],[0,2.1],[[[0,0],[2*length,2]]],{
      yticks:[0,1,2],yfmt:t=>['0','π','2π'][t],
      under:(X,Y)=>line(X(length),Y(0),X(length),Y(1),grey,'4 4')+line(X(0),Y(1),X(length),Y(1),grey,'4 4'),
      over:(X,Y)=>point(X(length),Y(1),orange,5.5)
    });
  return result('Target coupling length',plot,`At ${fmt(l)} nm an index splitting of ${fmt(split)} gives a relative phase of π between the symmetric and antisymmetric modes after <strong>${fmt(length)} µm</strong>.`);
}

function penetration(){
  const d=number('depthAim'),cells=get('depthUnit')==='cells';
  if(!positive(d))return null;
  const unit=cells?'periods':'µm',y=1/Math.E;
  const plot=chart('Exponential envelope with the requested decay length','Distance from the first peak ('+unit+')','Relative amplitude',
    [0,3*d],[0,1.05],[samples(0,3*d,x=>Math.exp(-x/d))],{
      xticks:[0,d,2*d,3*d],yticks:[0,y,1],yfmt:t=>t===y?'1/e':fmt(t),
      under:(X,Y)=>line(X(d),Y(0),X(d),Y(y),grey,'4 4')+line(X(0),Y(y),X(d),Y(y),grey,'4 4'),
      over:(X,Y)=>point(X(d),Y(y),orange,5)
    });
  const ratio=cells?` The corresponding cell amplitude ratio is ${fmt(Math.exp(-1/d))}.`:'';
  return result('Target decay length',plot,`The target envelope falls to 1/e of its peak after ${fmt(d)} ${cells&&d===1?'period':unit}.${ratio} The opposite edge can change the finite profile.`);
}

function minimum(){
  const a=number('minCells'),b=number('maxCells'),n=number('tolN'),d=number('tolD'),check=checked('checkD');
  if(!positive(a,b,n)||a>b||(check&&!positive(d)))return null;
  const bars=[['Index difference',n],...(check?[['Dispersion difference [fs/(nm cm)]',d]]:[])];
  const body=bars.map(([name,t],i)=>{
    const y=45+i*94;
    return label(185,y-25,name)+rect(55,y-8,260,16,pale)+line(20,y,350,y,ink)+
      [55,185,315].map((x,j)=>line(x,y-10,x,y+10,j===1?ink:blue,'',2)+label(x,y+30,fmt((j-1)*t))).join('');
  }).join('');
  const range=a===b?`N = ${fmt(a)}`:`N from ${fmt(a)} to ${fmt(b)}`;
  return result('Allowed shifts from one isolated edge',svg('Accepted differences from the isolated edge',94*bars.length,body),
    `Both the symmetric and antisymmetric modes must lie within ${check?'both shaded intervals':'the shaded interval'}. The search tests ${range} and keeps the shortest qualifying waveguide.`);
}

export function intentPreview(task,guide){
  // The form is updated on every keystroke. A temporarily incomplete
  // number, profile row or wavelength range has no meaningful preview.
  if(typeof document==='undefined'||!guide?.p)return null;
  if(['profile','inverse','algebraic','family'].includes(task)&&
    (!Number.isInteger(guide.n)||guide.n<1||guide.n>40))return null;
  try{
    let preview;
    switch(task){
      case 'indexDesign': case 'groupIndex': preview=indexTarget(guide,task==='groupIndex');break;
      case 'optimize': case 'bandwidth': preview=dispersionTarget(guide,task==='bandwidth');break;
      case 'zeros': preview=zeros();break;
      case 'cutoffDesign': preview=cutoff(guide);break;
      case 'profile': case 'family': preview=shapes(guide,task==='family');break;
      case 'inverse': preview=inverse(guide);break;
      case 'algebraic': preview=tail(guide);break;
      case 'overlap': preview=overlap();break;
      case 'coupling': case 'couplingBand': preview=coupling(guide,task==='couplingBand');break;
      case 'penetration': preview=penetration();break;
      case 'minimum': preview=minimum();break;
      default:return null;
    }
    return preview&&!/NaN|Infinity|undefined/.test(preview.html)?preview:null;
  }catch{
    return null;
  }
}
