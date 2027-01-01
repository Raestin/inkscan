const test=require('node:test'),assert=require('node:assert/strict');
const {parse,result,catalog}=require('./supabase/functions/inkscan-donut/core.mjs');
const route=s=>parse(new URL('https://example.invalid/functions/v1/inkscan-donut/v1/'+s));
test('read API rejects other scopes, bad pages and other routes',()=>{
 for(const x of ['decks?user_id=a','decks?owner=a','decks?game=x','decks?game=mtg&game=pokemon','decks/xx%2Fxx','collection/id','collection?limit=101','decks?offset=-1','wishlist']) assert.equal(route(x),null);
});
test('available copies exclude family and other builds and include own commitments',()=>{
 const cat=catalog('mtg',[['a','Fire',''],['b','Fire','']]);
 const prints=[{card_id:'a',q:2,f:1,r:1,held_q:3,held_f:1},{card_id:'b',q:2,f:0,r:0}];
 const decks=['first','second'].map(id=>({id,name:id,built:true,cards:{'fire|':3},todo:{'fire|':1},commanders:['fire|']}));
 const api=s=>result(route(s),{decks,prints},cat);
 assert.deepEqual(api('decks/first').deck.cards[0],{name:'Fire',id:'fire|',owned:3,available:1,qty:3,missing:2,commander:true});
 assert.equal(api('collection').collection[0].available,0);
 assert.equal(api('decks/unknown'),null);
 assert.equal(api('decks?limit=1').next_offset,1);
 assert.equal(api('decks?q=Second').total,1);
 assert.equal(api('collection?q=Fire').total,1);
});
