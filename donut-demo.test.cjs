'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {makeServer}=require('./tools/donut-demo.cjs');
const token='a'.repeat(64);
const auth='Bearer '+token;
async function setup(t,expiry=Date.now()+60000){
  const s=makeServer(token,expiry);
  s.listen(0,'127.0.0.1');
  await once(s,'listening');
  t.after(()=>s.close());
  return (path,authorization=auth,method='GET')=>fetch('http://127.0.0.1:'+s.address().port+path,
    {method,headers:authorization?{authorization}:{}});
}
test('demo denies missing, malformed, wrong and expired credentials',async t=>{
  const get=await setup(t);
  for(const key of ['',token,'Bearer '+'b'.repeat(64),auth+','+auth]){
    const r=await get('/v1/decks',key);
    assert.equal(r.status,401);
    assert.equal((await r.json()).decks,undefined);
  }
  assert.equal((await get('/v1/decks?token='+token,'')).status,401);
  assert.equal((await (await setup(t,0))('/v1/decks')).status,401);
});
test('demo exposes only three read routes',async t=>{
  const get=await setup(t);
  for(const method of ['POST','PATCH','PUT','DELETE']) assert.equal((await get('/v1/decks',auth,method)).status,405);
  for(const path of ['/','/v1/decks/other','/v1/decks?user=1','/app.js']) assert.equal((await get(path)).status,404);
  const ids=new Set();
  async function read(path){
    const r=await get(path);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('cache-control'),'no-store');
    const data=await r.json();
    assert.equal(data.fictional,true);
    assert.equal(r.headers.get('x-request-id'),data.requestId);
    ids.add(data.requestId);
    return data;
  }
  const {decks}=await read('/v1/decks');
  const {deck}=await read('/v1/decks/'+decks[0].id);
  const {collection}=await read('/v1/collection');
  assert.equal(deck.total,9);
  assert.equal(deck.cards.reduce((n,c)=>n+c.qty,0),9);
  assert.deepEqual(deck.cards.filter(c=>collection.find(x=>x.id===c.id).owned<c.qty).map(c=>c.name),['Glass Heron']);
  assert.equal(ids.size,3);
});
