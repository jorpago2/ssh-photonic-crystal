import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {chapters,chapterHTML} from './docs/documentation.js';
import {topics,info} from './context-help.js';
import {isolatedEdges} from './design-reference.js';

// Use the browser bundle shipped with the site, including its supported macros.
const context={};
runInNewContext(readFileSync(new URL('./vendor/katex/katex.min.js',import.meta.url),'utf8'),context);

test('contextual explanations have accessible controls, valid formulas and a documentation chapter',()=>{
  for(const [key,[title,body,formula,note,chapter]] of Object.entries(topics)){
    assert.ok(title&&body&&note,key);
    assert.match(info(key),/aria-label="About /);
    assert.ok(chapters.some(c=>c.id===chapter),key);
    if(formula)context.katex.renderToString(formula,{throwOnError:true,displayMode:true});
  }
});

test('all derivations typeset and link to existing chapters',()=>{
  const ids=new Set(chapters.map(c=>c.id));
  assert.equal(ids.size,chapters.length);
  for(const c of chapters){
    const html=chapterHTML(c,context.katex);
    assert.ok(html.includes('class="katex-display"'),c.id);
    assert.ok(!html.includes('katex-error')&&!html.includes('$'),c.id);
    for(const [,target] of html.matchAll(/href="#view=docs&chapter=([^"]+)"/g)){
      assert.ok(ids.has(target),`${c.id} links to missing chapter ${target}`);
    }
  }
});

test('the matched and mismatched dimer examples reproduce the first-gap TM solution',()=>{
  const {body}=chapters.find(c=>c.id==='dimer');
  const rows=[...body.matchAll(/<tr>(<td>.*?<\/td>)<\/tr>/g)];
  assert.equal(rows.length,4);
  for(const [,row] of rows){
    const [nc,d1,index,factor]=[...row.matchAll(/<td>([^<]+)<\/td>/g)].map(m=>m[1].replace('−','-'));
    const p={pol:'TM',nh:3.5,nl:1.6,nc:+nc,d1:+d1,d2:100,d3:200};
    const mode=isolatedEdges(p,1000).find(e=>e.order===1);
    assert.equal(mode.neff.toFixed(3),index);
    assert.equal(mode.factor.toFixed(3),factor);
  }
});
