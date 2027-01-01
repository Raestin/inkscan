// Deployment supplies binding.ts (pinned account, token digest, expiry) and public catalog.ts.
// No raw credential, user identifier or private card list belongs in the repository.
import postgres from "npm:postgres@3.4.7";
import { binding } from "./binding.ts";
import { packed } from "./catalog.ts";
import { parse, catalog, result } from "./core.mjs";
import { timingSafeEqual } from "node:crypto";
let db: ReturnType<typeof postgres> | undefined;
let cards: Promise<any> | undefined;
const indexes=new Map();
async function getCatalog(game:string) {
  if(!indexes.has(game)){
    cards??=new Response(new Blob([Uint8Array.from(atob(packed),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    const [names,rows]=(await cards)[game];
    indexes.set(game,catalog(game,rows.map(([id,i,v]: [string,number,string])=>[id,names[i],v])));
  }
  return indexes.get(game);
}
async function read(game:string, needPrints:boolean) {
  const sql=db??=postgres(Deno.env.get("SUPABASE_DB_URL")!,{max:1,prepare:false,idle_timeout:10,connect_timeout:8,fetch_types:false});
  return await sql.begin('isolation level repeatable read read only',async tx=>{
    await tx`set local statement_timeout='6000ms'`;
    const [account]=await tx`select u.id from auth.users u
      join public.households h on h.owner_id=u.id
      join public.household_members m on m.user_id=u.id and m.household_id=h.id and m.role='owner'
      where u.id=${binding.uid}::uuid and u.deleted_at is null and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until<now())`;
    if(!account)return null;
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claims',${JSON.stringify({sub:account.id,role:'authenticated'})},true)`;
    const [scope]=await tx`select auth.uid()=${binding.uid}::uuid and public.inkscan_data_owner()=auth.uid() and
      current_setting('transaction_read_only')='on' and row_security_active('public.decks') and row_security_active('public.collection') as ok`;
    if(!scope?.ok)return null;
    const decks=await tx`select id,name,cards,coalesce(to_jsonb(commanders),'[]'::jsonb) as commanders,
       meta->>'format' as format,coalesce(meta->>'built'='true',false) as built,meta->'todo' as todo
       from public.decks where user_id=auth.uid() and game=${game} and deleted is not true
       and coalesce(nullif(meta->>'owner',''),auth.uid()::text)=auth.uid()::text order by lower(name),id`;
    const prints=needPrints?await tx`with shares as (
       select x->>'c' card_id,sum((x->>'q')::int)::int held_q,sum((x->>'f')::int)::int held_f,sum((x->>'r')::int)::int held_r
       from jsonb_array_elements(public.inkscan_ownership(${game})->'holdings') x
       where x->>'p'<>auth.uid()::text group by 1)
       select c.card_id,c.q,c.f,c.rainbow_foil as r,s.held_q,s.held_f,s.held_r from public.collection c
       left join shares s using(card_id) where c.user_id=auth.uid() and c.game=${game} and c.q+c.f+c.rainbow_foil>0`:[];
    return {decks,prints};
  });
}
Deno.serve(async req=>{
  const requestId=crypto.randomUUID();
  const reply=(status:number,fields:object,headers:Record<string,string>={})=>Response.json(
    {requestId,fictional:false,scope:'personal_read_only',...fields},
    {status,headers:{'Cache-Control':'private, no-store','X-Request-Id':requestId,...headers}});
  const token=/^Bearer ([a-f0-9]{64})$/i.exec(req.headers.get('authorization')||'')?.[1];
  if(!token||!(Date.now()<Date.parse(binding.expires))||!timingSafeEqual(
    new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),
    Uint8Array.from(binding.hash.match(/../g)!,s=>parseInt(s,16))))
    return reply(401,{error:'unauthorized'},{'WWW-Authenticate':'Bearer'});
  if(req.method!=='GET')return reply(405,{error:'read_only'},{Allow:'GET'});
  const route=parse(new URL(req.url));
  if(!route)return reply(400,{error:'invalid_route_or_parameters'});
  try {
    const data=await read(route.game,route.route==='collection'||!!route.id);
    if(!data)return reply(403,{error:'scope_unavailable'});
    const body=result(route,data,await getCatalog(route.game));
    return body?reply(200,body):reply(404,{error:'deck_not_found'});
  }catch(e){
    console.error('read failed',requestId,e instanceof Error?e.name:'unknown',String((e as any)?.code||'').slice(0,8));
    return reply(503,{error:'read_unavailable'});
  }
});
