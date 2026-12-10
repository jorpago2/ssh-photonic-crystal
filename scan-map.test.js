import test from 'node:test';
import assert from 'node:assert/strict';
import {zeroSegments,contourLines,contourPath} from './scan-map.js';

test('zero dispersion is interpolated in physical coordinates on a nonuniform grid',()=>{
  const lines=zeroSegments([80,90,120],[160,200],[-4,-1,2,-4,-1,2]);
  assert.deepEqual(lines,[[[100,160],[100,200]]]);
});

test('a missing corner prevents extrapolation across an unresolved region',()=>{
  const lines=zeroSegments([0,1,2],[0,1],[-1,-1,-1,1,1,null]);
  assert.deepEqual(lines,[[[1,.5],[0,.5]]]);
  assert.deepEqual(zeroSegments([0,1],[0,1],[0,0,0,0]),[]);
});

test('a bilinear saddle joins the correct edges, including an exact crossing',()=>{
  const saddle=z=>zeroSegments([0,1],[0,1],z);
  assert.deepEqual(saddle([1,-1,-1,1]),[[[.5,0],[.5,1]],[[1,.5],[0,.5]]]);
  assert.deepEqual(saddle([3,-1,-1,3]),[[[.25,1],[0,.75]],[[.75,0],[1,.25]]]);
  assert.deepEqual(saddle([1,-3,-3,1]),[[[1,.75],[.75,1]],[[0,.25],[.25,0]]]);
});

test('exact zeros do not create a diagonal across a same-sign cell',()=>{
  const contour=z=>zeroSegments([0,1],[0,1],z);
  assert.deepEqual(contour([0,1,1,0]),[]);
  assert.deepEqual(contour([0,0,-1,1]),[[[0,0],[1,0]],[[.5,0],[.5,1]]]);
});

test('one map can show multiple independent levels in displayed units',()=>{
  const rows=[1,3,1,3].map((neff,i)=>({neff,D:neff-2,fraction:i<2?20:80}));
  const lines=contourLines([20,60],[5,15],rows,rows.map(r=>r.neff),[
    {key:'D',value:0},{key:'neff',value:1.5},{key:'fraction',value:50}
  ]);
  assert.deepEqual(lines.map(l=>l.segments),[
    [[[40,5],[40,15]]],[[[30,5],[30,15]]],[[[60,10],[20,10]]]
  ]);
  assert.equal(new Set(lines.map(l=>l.dash)).size,3);
});

test('contours respect holes in either quantity and report unresolved levels',()=>{
  const rows=[1,2,3,1,2,3].map((neff,i)=>({neff,depth:i===2?null:neff,D:0}));
  const reports=[];
  const levels=[['depth',1.5],['depth',2.5],['depth',1.5],['D',0],['neff',null]]
    .map(([key,value])=>({key,value,report:reason=>reports.push(reason)}));
  const draw=z=>contourLines([0,1,2],[0,1],rows,z,levels);
  assert.equal(draw(rows.map(r=>r.neff)).length,1);
  assert.deepEqual(reports.map(Boolean),[false,true,true,true,true]);
  assert.equal(draw([null,2,3,1,2,3]).length,0);
});

test('dashed paths join at shared cell edges, including closed loops, without duplicates',()=>{
  const a=[0,0],b=[1,0],c=[1,1],d=[0,1],id=x=>x;
  const path=contourPath([[a,b],[d,c],[b,c],[b,a],[a,d]],id,id);
  assert.equal(path.match(/M/g).length,1);
  assert.equal(path.match(/L/g).length,4);
});
