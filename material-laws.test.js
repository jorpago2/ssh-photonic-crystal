import test from 'node:test';
import assert from 'node:assert/strict';
import {projectedRows} from './projected.js';
import {
  builtins,indicesAt,materialIndex,materialProperties,parseMaterialCSV,rangeOf,validateMaterial
} from './material-laws.js';

const byId=id=>builtins.find(m=>m.id===id);
const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,'Expected '+y+', got '+x);
const silica=byId('silica'),nitride=byId('nitride');

test('projected bands use the local material indices and stop at the data limits',()=>{
  const spacer={kind:'table',min:1000,max:1500,points:[[1000,1.46],[1500,1.44]]};
  const p={pol:'TM',d1:100,d2:100,d3:200,linked:true,materials:{nh:nitride,nl:spacer}};
  const rows=projectedRows(p,.6,false,.25);
  assert.ok(rows.some(r=>r.b.length));
  assert.ok(rows.some(r=>!r.nh));
  for(const r of rows){
    const lambda=500/r.f;
    if(lambda<1000||lambda>1500){assert.deepEqual(r.b,[]);continue;}
    near(r.nh,materialIndex(nitride,lambda));
    near(r.nl,1.46-.02*(lambda-1000)/500);
    near(r.nc,r.nl);
  }
});

test('built-in fits preserve the original coefficients and analytic material dispersion units',()=>{
  for(const m of builtins)validateMaterial(structuredClone(m));
  assert.deepEqual(materialProperties(byId('air'),1550),{n:1,ng:1,D:0});
  for(const l of [310,980,1550,2500,3700]){
    const x=(l/1000)**2,term=(B,b)=>B*x/(x-b*b);
    near(materialIndex(silica,l),Math.sqrt(1+term(.6961663,.0684043)+term(.4079426,.1162414)+term(.8974794,9.896161)));
    near(materialIndex(nitride,l),Math.sqrt(1+term(3.0249,.1353406)+term(40314,1239.842)));
  }
  const {n,ng,D}=materialProperties(silica,1550);
  near(n,1.444023621703261);
  near(ng,1.46259648389415);
  near(D,.21911800219458); // 21.9118 ps/(nm km) = 0.219118 fs/(nm cm).
  near(materialProperties(nitride,1550).D,-.06567691942604);
});

test('Cauchy coefficients use micrometres and give both derivatives in closed form',()=>{
  const m={kind:'cauchy',A:1.55,B:.026,C:.002,min:600,max:2000};
  validateMaterial(m);
  const {n,ng,D}=materialProperties(m,1000);
  near(n,m.A+m.B+m.C);
  near(ng,m.A+3*m.B+5*m.C);
  near(D,-(6*m.B+20*m.C)*1e10/299792458);
});

test('nonuniform table matches independent SciPy CubicSpline values, including knots and endpoints',()=>{
  const m={kind:'table',points:[[480,1.97],[610,1.96],[870,1.928],[915,1.915],[1300,1.897],[1550,1.88]]};
  validateMaterial(m);
  const expected=[
    [480,1.97,2.0289236921826883,-16.316771200335975],
    [790,1.9449404860945032,2.0673552590509625,32.32862256858571],
    [915,1.915,2.165209683782932,-58.97444311110638],
    [1550,1.88,2.2395031140236425,93.14154725515452]
  ];
  for(const [x,a,b,c] of expected){
    const {n,ng,D}=materialProperties(m,x);
    near(n,a);near(ng,b);near(D,c);
  }
  assert.throws(()=>materialIndex(m,479.999),/480.*1550/);
  assert.throws(()=>materialIndex(m,1551));
  assert.equal(materialIndex(m,1550+Number.EPSILON*1550),1.88);
});

test('short tables give the line or parabola fixed by the data',()=>{
  const line={kind:'table',points:[[1000,1.5],[2000,1.4]]};
  const p=materialProperties(line,1500);
  near(p.n,1.45);near(p.ng,1.6);assert.equal(p.D,0);
  const parabola={kind:'table',points:[500,1250,2000].map(l=>[l,1.5+.01*(l/1000)**2])};
  const q=materialProperties(parabola,1000);
  near(q.n,1.51);near(q.ng,1.49);near(q.D,-.02e10/299792458);
});

test('CSV import accepts UTF-8 headers, decimals, units and descending wavelengths',()=>{
  const points=[[1000,1.55],[1550,1.53]];
  assert.deepEqual(parseMaterialCSV('\uFEFFwavelength,n\r\n"1550","1.53"\r\n1e3,1.55'),points);
  assert.deepEqual(parseMaterialCSV('# sample\nλ;n\n1,55;1,53\n1;1,55','µm'),points);
  assert.deepEqual(parseMaterialCSV('1\t1.55\n1.55\t1.53','um'),points);
  assert.deepEqual(parseMaterialCSV('1000 1.55\n1550 1.53'),points);
  for(const bad of ['','1,2','1,1.2\n1,1.4','bad,1\n2,2\n3,2','1,1\n2,NaN','1,1\n2,-1','1,2,3\n4,5,6'])
    assert.throws(()=>parseMaterialCSV(bad));
  assert.throws(()=>parseMaterialCSV('1,2\n2,2','m'));
});

test('assignments keep manual layers, respect the cladding link and intersect usable ranges',()=>{
  const nc={kind:'constant',n:1.2,min:1000,max:2000};
  const p={nh:3,nl:1.6,nc:1.1,f:.55,materials:{nh:nitride,nc}};
  const q=indicesAt(p,1550);
  near(q.nh,1.9962797317138814);assert.equal(q.nl,p.nl);assert.equal(q.nc,1.2);
  assert.equal(q.f,p.f);assert.equal(p.nh,3);
  assert.throws(()=>indicesAt(p,800));
  assert.equal(indicesAt({...p,linked:true},800).nc,1.6);
  assert.deepEqual(rangeOf(p.materials),[1000,2000]);
  assert.deepEqual(rangeOf(p.materials,true),[310,3700]);
  assert.deepEqual(rangeOf(),[0,Infinity]);
});

test('reject invalid models, poles and unsupported extrapolation',()=>{
  for(const bad of [
    {kind:'constant',n:0},{kind:'constant',n:1,min:2000,max:1800},
    {kind:'sellmeier',terms:[]},{kind:'sellmeier',terms:[[1,1.1**2]]},
    {kind:'sellmeier',terms:[[-5,0]]},{kind:'cauchy',A:1,B:NaN,C:0},
    {kind:'table',points:[[1000,1.4],[1800,1.5]]}
  ])assert.throws(()=>validateMaterial({min:900,max:1800,...bad}));
  assert.throws(()=>materialIndex(silica,309.999));
  assert.throws(()=>materialIndex(silica,NaN));
});
