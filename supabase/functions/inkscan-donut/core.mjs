export const games = ['mtg','lorcana','onepiece','pokemon'];
export const norm = s => String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'');
export function catalog(game,rows){
  const byId=new Map(),names=new Map();
  for(const [id,n,v] of rows){
    const k=game==='onepiece'?'op|'+norm(v):norm(n)+'|'+norm(v);
    byId.set(id,k);
    if(!names.has(k)) names.set(k,v?n+' — '+v:n);
  }
  return {byId,names};
}
export function parse(url){
  const path=url.pathname.replace(/^\/(?:functions\/v1\/)?inkscan-donut(?=\/)/,'');
  const m=/^\/v1\/(decks|collection)(?:\/([a-zA-Z0-9_-]{1,128}))?$/.exec(path);
  if(!m || (m[2]&&m[1]!=='decks'))return null;
  const p=url.searchParams;
  for(const key of p.keys())if(!['game','q','offset','limit'].includes(key)||p.getAll(key).length!==1)return null;
  const game=p.get('game')??'mtg',q=p.get('q')??'';
  const offset=p.get('offset')??'0',limit=p.get('limit')??'50';
  if(!games.includes(game)||q.length>100||!/^\d{1,6}$/.test(offset)||!/^\d{1,3}$/.test(limit)||+limit<1||+limit>100)return null;
  if(m[2]&&[...p.keys()].some(k=>k!=='game'))return null;
  return {route:m[1],id:m[2],game,q:norm(q),offset:+offset,limit:+limit};
}
export function result(req,{decks,prints},cat){
  const {game,route,id,q,limit,offset}=req;
  const page=(field,rows)=>{
    const filtered=q?rows.filter(r=>norm(r.name).includes(q)):rows;
    return {game,total:filtered.length,next_offset:offset+limit<filtered.length?offset+limit:null,[field]:filtered.slice(offset,offset+limit)};
  };
  const summary=d=>({id:d.id,name:d.name,built:d.built,format:d.format,commanders:d.commanders.map(k=>cat.names.get(k)||k),total:Object.values(d.cards).reduce((a,b)=>a+b,0)});
  if(route==='decks'&&!id)return page('decks',decks.map(summary));
  const owned=new Map(),committed=new Map(),unknown=new Map();
  for(const r of prints){
    const k=cat.byId.get(game==='mtg' && r.card_id.startsWith('sf_') ? r.card_id.slice(3).replaceAll('-','').slice(0,20) : r.card_id);
    const n=['q','f','r'].reduce((a,f)=>a+Math.max(0,Number(r[f])-Number(r['held_'+f]||0)),0);
    if(!n)continue;
    if(!k){unknown.set(r.card_id,n);continue;}
    owned.set(k,(owned.get(k)||0)+n);
  }
  for(const d of decks)if(d.built&&d.id!==id)for(const [k,n] of Object.entries(d.cards)){
    const todo=Math.max(0,Number(d.todo?.[k])||0);
    committed.set(k,(committed.get(k)||0)+Math.max(0,n-todo));
  }
  function counts(k){
    const n=owned.get(k)||0;
    return {id:k,name:cat.names.get(k)||k,owned:n,available:Math.max(0,n-(committed.get(k)||0))};
  }
  const warnings={unmatched_printings:unknown.size};
  if(id){
    const d=decks.find(x=>x.id===id);
    if(!d)return null;
    const cards=Object.entries(d.cards).map(([k,qty])=>{
      const row=counts(k);
      return {...row,qty,missing:Math.max(0,qty-row.available),commander:d.commanders.includes(k)};
    });
    return {game,...warnings,deck:{...summary(d),cards,missing:cards.reduce((a,c)=>a+c.missing,0)}};
  }
  const rows=Array.from(owned.keys(),counts);
  for(const [k,n] of unknown)rows.push({id:k,name:k,owned:n,available:null,unmatched:true});
  rows.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return {...warnings,...page('collection',rows)};
}
