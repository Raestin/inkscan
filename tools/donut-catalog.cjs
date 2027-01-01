// Public data only. Usage: node tools/donut-catalog.cjs default-cards.jsonl.gz packed.b64
const fs=require('node:fs'),zlib=require('node:zlib'),readline=require('node:readline');
(async()=>{
 const out={};
 function pack(game,rows){
   const names=new Map(), ids=new Set();
   const data=rows.map(([id,name,version])=>{
     if(!names.has(name))names.set(name,names.size);
     // Compact public printing keys. Abort on any collision before publishing.
     if(game==='mtg')id=id.replaceAll('-','').slice(0,20);
     if(ids.has(id))throw Error('Duplicate '+game+' printing key');
     ids.add(id);
     return [id,names.get(name),version];
   });
   out[game]=[[...names.keys()],data];
 }
 for(const [game,file] of Object.entries({lorcana:'cards',onepiece:'onepiece-cards',pokemon:'pokemon-cards'})){
   let db=require('../'+file+'.json');
   if(game==='lorcana')db=require('../catalog.js').merge(db,require('../promo-catalog.json')).catalog;
   pack(game,db.cards.map(({id,n,v})=>[id,n,v||'']));
 }
 const mtg=[];
 for await(const line of readline.createInterface({input:fs.createReadStream(process.argv[2]).pipe(zlib.createGunzip())})){
   if(!line.trim())continue;
   const {id,name}=JSON.parse(line);
   mtg.push([id,name,'']);
 }
 if(mtg.length<50000)throw Error('Incomplete catalog');
 pack('mtg',mtg);
 const data=zlib.gzipSync(JSON.stringify(out),{level:9}).toString('base64');
 fs.writeFileSync(process.argv[3],data);
 console.log(data.length);
})()
