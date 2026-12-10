import test from 'node:test';
import assert from 'node:assert/strict';
import {loopState} from './design-topology-loop.js';

test('both paths begin and end on the same closed circles',()=>{
  for(const [step,w] of [[0,1],[100,0]]){
    const closed=loopState(step,false),cut=loopState(step,true);
    assert.deepEqual(cut,closed);
    assert.equal(cut.winding,w);
    assert.equal(cut.y,0);
  }
});

test('only the closed path crosses zero, and an open arc has no loop invariant',()=>{
  for(let step=0;step<=100;step++){
    const closed=loopState(step,false),cut=loopState(step,true);
    assert.equal(closed.centre,cut.centre);
    assert.equal(closed.winding,step===50?null:step<50?1:0);
    assert.equal(closed.distance===0,step===50);
    assert.ok(cut.distance>0);
    if(step>0&&step<100){
      assert.ok(cut.y>0);
      assert.equal(cut.winding,null);
      assert.ok(cut.turns>0&&cut.turns<1);
    }
    assert.ok(Math.abs(Math.hypot(cut.x-cut.centre,cut.y)-1)<1e-12);
  }
  assert.equal(loopState(50,false).turns,null);
  assert.ok(Math.abs(loopState(50,true).turns-.375)<1e-12);
});
