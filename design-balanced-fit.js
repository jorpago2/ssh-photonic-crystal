// Damped least squares for a small set of bounded, dimensionless coordinates.
// Each residual represents an optical error divided by its design tolerance.
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function solve(rows){
 const n=rows.length;
 for(let i=0;i<n;i++){
  let pivot=i;
  for(let j=i+1;j<n;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j;
  [rows[i],rows[pivot]]=[rows[pivot],rows[i]];
  const v=rows[i][i];
  if(!Number.isFinite(v)||Math.abs(v)<1e-18)return null;
  for(let k=i;k<=n;k++)rows[i][k]/=v;
  for(let j=0;j<n;j++)if(j!==i){
   const f=rows[j][i];
   for(let k=i;k<=n;k++)rows[j][k]-=f*rows[i][k];
  }
 }
 return rows.map(row=>row[n]);
}

export function balance(start,dimensions,evaluate,residuals){
 let best=start,damping=.01;
 for(let iteration=0;iteration<10;iteration++){
  const r=residuals(best),columns=[];
  for(let j=0;j<dimensions;j++){
   let column=r.map(()=>0);
   for(const h of [.001,-.001]){
    const v=evaluate(best,Array.from({length:dimensions},(_,i)=>i===j?h:0));
    if(!v)continue;
    const diff=residuals(v).map((x,i)=>(x-r[i])/h);
    if(dot(diff,diff)>1e-15){column=diff;break;}
   }
   columns.push(column);
  }
  let improved=false;
  for(let attempt=0;attempt<5&&!improved;attempt++){
   const rows=columns.map((a,i)=>[...columns.map((b,j)=>dot(a,b)+(i===j?damping*(1+dot(a,a)):0)),-dot(a,r)]);
   const delta=solve(rows);
   if(!delta)return best;
   const scale=Math.max(1,...delta.map(Math.abs));
   for(const t of [1,.5,.25,.125]){
    const trial=evaluate(best,delta.map(x=>t*x/scale));
    if(trial&&trial.loss<best.loss-1e-7){
     best=trial;improved=true;break;
    }
   }
   damping=improved?Math.max(1e-6,damping/3):damping*10;
  }
  if(!improved)break;
 }
 return best;
}
