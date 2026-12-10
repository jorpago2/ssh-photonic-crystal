import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,period,edges,finiteModes} from './physics.js';
import {solveComplexMode as solve,complexProfile as profile} from './complex-modes.js';
import {builtins,indicesAt,extinctionAt,alphaFromKappa} from './material-laws.js';

const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<=tol,x+' vs '+y);
const noLoss={nh:0,nl:0,nc:0};

test('the 550 nm perovskite example distinguishes material absorption from modal loss and gain',()=>{
  const nh=builtins.find(m=>m.id==='cspbbr3'),nl=builtins.find(m=>m.id==='silica');
  const p=indicesAt({...defaults,d1:60,d2:85,d3:150,materials:{nh,nl}},550);
  const f=period(p)/550,k=extinctionAt(p,550),[seed]=edges(p,f);
  const power=m=>alphaFromKappa(m.neff[1],550);
  const loss=power(solve(p,f,0,seed,k));
  near(alphaFromKappa(k.nh,550),17.821,.001);
  near(loss,12.981,.001);
  const pair=finiteModes(p,f,9).filter(m=>Math.abs(m.x-seed.x)<.001);
  assert.equal(pair.length,2);
  const losses=pair.map(m=>power(solve(p,f,9,m,k)));
  assert.ok(Math.min(...losses)<loss&&Math.max(...losses)>loss);
  const pumped={...p,materials:{nh:{...nh,extinction:{kind:'alpha',alpha:-20}},nl}};
  near(power(solve(p,f,0,seed,extinctionAt(pumped,550))),-14.567,.001);
});

test('both polarizations recover real guided modes and the decaying Bloch multiplier',()=>{
  for(const pol of ['TE','TM']){
    const p={...defaults,pol};
    for(const N of [0,4,5]){
      const seeds=N?finiteModes(p,p.f,N):edges(p,p.f);
      assert.ok(seeds.length);
      for(const seed of seeds){
        const mode=solve(p,p.f,N,seed,noLoss);
        near(mode.neff[0],seed.x/p.f);
        near(mode.neff[1],0);
        assert.ok(mode.residual<1e-9);
        if(!N){near(mode.factor[0],seed.factor);near(mode.factor[1],0);}
        else assert.equal(mode.factor,null);
      }
      const m=solve(p,p.f,N,seeds[0],noLoss);
      assert.ok(profile(p,p.f,N,m,noLoss).every(([,u,v,q])=>Number.isFinite(u)&&v===0&&q===0));
    }
  }
});

test('direct complex slab dispersion agrees with the finite solver for both field conventions',()=>{
  // Zero spacer thickness leaves one 200 nm slab at lambda=1000 nm.
  // Independent roots from h tan(k0 d h / 2) = g times 1 (Ex) or
  // epsilon_h/epsilon_c (Hx), h²=epsilon_h-n_eff², g²=n_eff²-epsilon_c.
  for(const [pol,re,im] of [['TM',2.014194901035688,.017390108782021883],
                           ['TE',1.7556943893983439,.00865240430562729]]){
    const p={...defaults,pol,d1:0,d3:0,nh:2.4,nl:1.45,nc:1.45,f:.2};
    const m=solve(p,p.f,1,finiteModes(p,p.f,1)[0],{nh:.02,nl:-.003,nc:-.003});
    near(m.neff[0],re,1e-12);near(m.neff[1],im,1e-12);
  }
});

test('changing loss to gain conjugates the guided index, Bloch factor and fields',()=>{
  for(const pol of ['TE','TM']){
    const p={...defaults,pol,nc:1.55,linked:false};
    for(const N of [0,5]){
      const seed=N?finiteModes(p,p.f,N).find(m=>m.parity==='odd'):edges(p,p.f)[0];
      const k={nh:.01,nl:.002,nc:.003},g={nh:-.01,nl:-.002,nc:-.003};
      const a=solve(p,p.f,N,seed,k),b=solve(p,p.f,N,seed,g);
      assert.ok(a.neff[1]>0&&b.neff[1]<0);
      near(a.neff[0],b.neff[0]);near(a.neff[1],-b.neff[1]);
      if(!N){
        assert.ok(Math.hypot(...a.factor)<1);
        near(a.factor[0],b.factor[0]);near(a.factor[1],-b.factor[1]);
      }
      const A=profile(p,p.f,N,a,k),B=profile(p,p.f,N,b,g);
      assert.ok(A.some(([,u,v,q])=>Math.abs(v)>1e-5&&q>0));
      for(let i=0;i<A.length;i++){
        const [z,u,v,q]=A[i];
        near(z,B[i][0]);near(u,B[i][1]);near(v,-B[i][2]);near(q,-B[i][3]);
        assert.ok(q>=0);
        if(N){
          const mirror=A[A.length-1-i];
          near(z,-mirror[0]);near(u,-mirror[1]);near(v,-mirror[2]);near(q,mirror[3]);
        }
      }
    }
  }
});

test('Hx power density includes both electric components at a dielectric interface',()=>{
  const p={...defaults,pol:'TE',d1:0,d3:0,nh:2.4,nl:1.45,nc:1.45,f:.2};
  const k={nh:.02,nl:-.003,nc:-.003};
  const m=solve(p,p.f,1,finiteModes(p,p.f,1)[0],k);
  const [inside,outside]=profile(p,p.f,1,m,k).filter(([z])=>Math.abs(z-.5)<1e-12);
  near(inside[1],outside[1]);near(inside[2],outside[2]);
  // At the cut |Ey|² is continuous and proportional to |n_eff²-eps_c|/|eps_c|².
  // The normal component contributes |n_eff|²/|eps_j|² on either side.
  const [a,b]=m.neff,ec2=(p.nc**2+k.nc**2)**2,eh2=(p.nh**2+k.nh**2)**2;
  const tangent=Math.hypot(a*a-b*b-p.nc**2+k.nc**2,2*(a*b-p.nc*k.nc))/ec2;
  const ratio=p.nh*k.nh*(tangent+(a*a+b*b)/eh2)/(p.nc*k.nc*(tangent+(a*a+b*b)/ec2));
  near(inside[3]/outside[3],ratio);
});

test('matched complex spacer preserves the semi-infinite index as d1 changes at fixed wavelength',()=>{
  for(const pol of ['TE','TM']){
    const k={nh:.007,nl:-.002,nc:-.002};
    const modes=[100,175].map(d1=>{
      const p={...defaults,pol,d1},f=period(p)/1000;
      return solve(p,f,0,edges(p,f)[0],k);
    });
    near(modes[0].neff[0],modes[1].neff[0]);
    near(modes[0].neff[1],modes[1].neff[1]);
    assert.ok(Math.abs(Math.hypot(...modes[0].factor)-Math.hypot(...modes[1].factor))>.03);
  }
});

test('mixed absorption and gain satisfy the integral Ex power balance including cladding tails',()=>{
  const p={...defaults,pol:'TM'},k={nh:.01,nl:-.008,nc:-.008};
  for(const N of [0,3]){
    const seed=N?finiteModes(p,p.f,N)[0]:edges(p,p.f)[0];
    const m=solve(p,p.f,N,seed,k),points=profile(p,p.f,N,m,k,16);
    const [a,b]=m.neff;
    // Integrate Im(epsilon)|Ex|² / |Ex|² over z. At the sampled tail
    // endpoints the field is exponentially small for these modes.
    let numerator=0,denominator=0;
    for(let i=0;i<points.length-1;i++){
      const [x,u,v,q]=points[i],[mid,h,j]=points[i+1];
      if(mid-x<1e-12)continue;
      const [y,r,s]=points[i+2];
      near(y-mid,mid-x);
      const weight=(y-x)*(u*u+v*v+4*(h*h+j*j)+r*r+s*s)/6;
      denominator+=weight;
      numerator+=weight*2*(q>0?p.nh*k.nh:p.nl*k.nl);
      i++;
    }
    near(2*a*b,numerator/denominator,2e-8);
    assert.ok(points.some(([,u,v,q])=>q<0));
    assert.ok(points.some(([,u,v,q])=>q>0));
  }
});

test('long stacks keep both parity partners and resolve very weak signed extinction',()=>{
  const p={...defaults,pol:'TM'},k={nh:1e-10,nl:0,nc:0},N=40;
  const seed=edges(p,p.f)[0],isolated=solve(p,p.f,0,seed,k);
  const pair=finiteModes(p,p.f,N).filter(m=>Math.abs(m.x-seed.x)<.001);
  assert.deepEqual(pair.map(m=>m.parity).sort(),['even','odd']);
  for(const real of pair){
    const m=solve(p,p.f,N,real,k);
    near(m.neff[0],isolated.neff[0]);
    near(m.neff[1],isolated.neff[1],1e-17);
    const field=profile(p,p.f,N,m,k);
    assert.ok(field.every(row=>row.every(Number.isFinite)));
    assert.ok(Math.abs(field[(field.length-1)/2][1])<1e-8);
  }
});

test('a non-mode seed is rejected instead of jumping to an unrelated guided mode',()=>{
  assert.throws(()=>solve(defaults,.5,0,{x:.9},noLoss),/reference mode/);
});
