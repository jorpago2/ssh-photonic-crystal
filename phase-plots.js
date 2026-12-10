import {period, profile} from './physics.js?v=9';
import {formatResult as fmt} from './parameter-input.js?v=2';
import {bandCurve, parityFields} from './phase-model.js?v=67';

const blue='#08629c', orange='#b84b00', purple='#6c3395', ink='#192632';
const colors={'0':'#a7d6ef','π':'#f6c875',closed:ink,partial:'#dfe4ea',degenerate:'#dfe4ea',invalid:'#fff'};
const W=456,H=292,L=78,R=433,T=19,B=230;
const sub=s=>`<tspan baseline-shift="sub" font-size="12">${s}</tspan>`;
const tick=(a,b,n=4)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n);
function wavelengthTicks(a,b) {
  const raw=(b-a)/4, unit=10**Math.floor(Math.log10(raw));
  const step=unit*[1,2,2.5,5,10].find(f=>unit*f>=raw);
  const values=[];
  for(let i=Math.ceil(a/step);i<=Math.floor(b/step);i++)values.push(i*step);
  return values;
}
const scale=(a,b,c,d)=>v=>c+(v-a)*(d-c)/(b-a);
const line=(x,y,u,v,color,dash='')=>`<path d="M${x} ${y}L${u} ${v}" stroke="${color}" stroke-width="1.6" stroke-dasharray="${dash||'none'}"/>`;
const text=(x,y,s,anchor='middle')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
function path(points,X,Y,color,dash='') {
  const d=points.map(([x,y],i)=>`${i?'L':'M'}${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join('');
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash||'none'}" stroke-linejoin="round"/>`;
}
function frame(title,X,Y,xt,yt,xLabel,yLabel,content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}" fill="${ink}" font-family="Arial, sans-serif" font-size="17">
    <rect width="100%" height="100%" fill="white"/>
    ${content}
    <rect x="${L}" y="${T}" width="${R-L}" height="${B-T}" fill="none" stroke="${ink}" stroke-width="1.4"/>
    ${xt.map(x=>line(X(x),B,X(x),B-5,ink)+text(X(x),B+22,fmt(x))).join('')}
    ${yt.map(y=>line(L,Y(y),L+5,Y(y),ink)+text(L-8,Y(y)+6,fmt(y),'end')).join('')}
    ${text((L+R)/2,H-10,xLabel)}
    <text transform="translate(18 ${(T+B)/2}) rotate(-90)" text-anchor="middle">${yLabel}</text></svg>`;
}
function mapScales({delta,lambda}) {
  return [scale(delta[0],delta.at(-1),L,R),scale(lambda[0],lambda.at(-1),B,T)];
}
export function mapSelection(svg,grid,i,j) {
  const [X,Y]=mapScales(grid), x=X(grid.delta[i]), y=Y(grid.lambda[j]);
  const marker=svg.querySelector('[data-marker]');
  marker.setAttribute('transform',`translate(${x},${y})`);
}
export function mapIndex(svg,grid,event) {
  const pt=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  if(pt.x<L-4 || pt.x>R+4 || pt.y<T-4 || pt.y>B+4)return null;
  const [X,Y]=mapScales(grid);
  const nearest=(values,F,v)=>values.reduce((best,n,i)=>Math.abs(F(n)-v)<Math.abs(F(values[best])-v)?i:best,0);
  return [nearest(grid.delta,X,pt.x),nearest(grid.lambda,Y,pt.y)];
}
export function phaseMap(grid,rows) {
  const [X,Y]=mapScales(grid), {delta,lambda}=grid;
  const bounds=(arr,F)=>[F(arr[0]),...arr.slice(1).map((v,i)=>F((v+arr[i])/2)),F(arr.at(-1))];
  const xs=bounds(delta,X), ys=bounds(lambda,Y);
  let fill='', marks='';
  rows.forEach((row,j)=>{
    // Compress adjacent samples. A closure is drawn only at the calculated point,
    // never as a strip with an apparent finite width in dimerization.
    const left=i=>row[i]?.phase==='closed'?X(delta[i]):row[i-1]?.phase==='closed'?X(delta[i-1]):xs[i];
    for(let i=0;i<row.length;){
      const start=i,phase=row[i].phase;
      if(phase==='closed'){
        marks+=line(X(delta[i]),ys[j],X(delta[i]),ys[j+1],ink);
        i++;
        continue;
      }
      while(i<row.length && row[i].phase===phase){
        if(row[i].mode)marks+=`<circle cx="${X(delta[i])}" cy="${Y(lambda[j])}" r="1.35" fill="${purple}"/>`;
        i++;
      }
      fill+=`<rect x="${left(start)}" y="${ys[j+1]}" width="${left(i)-left(start)}" height="${ys[j]-ys[j+1]}" fill="${colors[phase]}"/>`;
    }
  });
  const point=`<g data-marker=""><circle r="7" fill="none" stroke="white" stroke-width="5"/><circle r="7" fill="none" stroke="${ink}" stroke-width="2.5"/></g>`;
  return frame('Zak phase of band 1 and bound edge modes in the first gap',X,Y,
    tick(delta[0],delta.at(-1)),wavelengthTicks(lambda[0],lambda.at(-1)),
    'Dimerization Δ/Λ','Wavelength λ (nm)',`<g shape-rendering="crispEdges">${fill}</g>${marks}${point}`);
}

export function transverseBands(point,row) {
  const {q,bands,mode}=point;
  if(!bands?.length)return '';
  const ns=row.flatMap(r=>{
    const values=(r.bands||[]).flatMap(b=>[b.l.x/r.q.f,b.h.x/r.q.f]);
    if(r.gap)values.push(r.gap.l.x/r.q.f);
    return values;
  });
  const bottom=Math.min(...ns),top=Math.max(...ns),pad=Math.max(.001,(top-bottom)*.07);
  const X=scale(-1,1,L,R),Y=scale(bottom-pad,top+pad,B,T);
  let svg=line(X(0),T,X(0),B,'#b1bcc6','3 5');
  if(point.gap){
    const y=Y(point.gap.h.x/q.f),y2=Math.min(B,Y(point.gap.l.x/q.f));
    svg+=`<rect x="${L}" y="${y}" width="${R-L}" height="${y2-y}" fill="#f2edf7"/>`;
  }
  bands.forEach((b,i)=>{
    for(const points of bandCurve(q,b))svg+=path(points,X,Y,i?orange:blue,i?'7 3':'');
  });
  if(mode)svg+=line(L,Y(mode.x/q.f),R,Y(mode.x/q.f),purple,'10 4 2 4');
  return frame('First two transverse Bloch bands at the selected wavelength',X,Y,tick(-1,1),
    tick(bottom,top),`Transverse wave number k${sub('z')}Λ/π`,`Effective index n${sub('eff')}`,svg);
}
const styles=[ [blue,''], [orange,'8 4'], [purple,'2 4'] ];
export function fieldPlot(point,edge) {
  const {q,mode}=point;
  const fields=edge?(mode?[{points:profile(q,q.f,mode,5)}]:[]):parityFields(point);
  if(!fields.length)return {svg:'',labels:[]};
  const start=edge?0:-1.5, end=edge?5:1.5, X=scale(-1.5,end,L,R),Y=scale(-1.1,1.1,B,T);
  const a=q.d1/(2*period(q)),b=q.d2/period(q);
  let svg='';
  for(let m=start;m<end;m++)for(const offset of [a,1-a-b]){
    svg+=`<rect x="${X(m+offset)}" y="${T}" width="${X(b)-X(0)}" height="${B-T}" fill="#dae4ed"/>`;
  }
  svg+=line(L,Y(0),R,Y(0),'#9caab5')+line(X(0),T,X(0),B,ink,'3 4');
  if(edge)svg+=text(X(-.76),T+22,'Clad.');
  fields.forEach(({points},i)=>{svg+=path(points,X,Y,edge?purple:styles[i][0],styles[i][1]);});
  const name=q.pol==='TE'?'H':'E';
  return {
    svg:frame(edge?'Signed edge field, starting in the cladding':'Bloch fields about the inversion centre',X,Y,
      edge?[-1,0,1,2,3,4,5]:[-1.5,-1,-.5,0,.5,1,1.5],[-1,-.5,0,.5,1],
      'Transverse position z/Λ',`Normalized ${name}${sub('x')}`,svg),
    labels:edge?[]:fields.map(e=>`${e.k?'Zone edge':'Centre'}, ${e.parity}`)
  };
}
