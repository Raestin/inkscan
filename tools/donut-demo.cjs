'use strict';
// Self-contained fictional data only. Never import the app or its cloud configuration.
const http = require('node:http');
const {randomBytes, randomUUID, timingSafeEqual} = require('node:crypto');
const fs = require('node:fs');

const cards = [
  {id:'ferry',name:'Moonlit Ferry',qty:4},
  {id:'heron',name:'Glass Heron',qty:3},
  {id:'bell',name:'Fog Bell',qty:2}
];
const summary = {id:'harbor',name:'Lantern Harbor',total:cards.reduce((n,c)=>n+c.qty,0)};
const routes = new Map([
  ['/v1/decks',{decks:[summary]}],
  ['/v1/decks/harbor',{deck:{...summary,cards}}],
  ['/v1/collection',{collection:cards.map(({id,name},i)=>({id,name,owned:[5,2,2][i]}))}]
]);

function makeServer(token,expiresAt) {
  if (!/^[a-f0-9]{64}$/.test(token) || !Number.isSafeInteger(expiresAt)) throw Error('Invalid demo configuration');
  const expected=Buffer.from('Bearer '+token);
  return http.createServer({requestTimeout:10000,headersTimeout:5000},(req,res)=>{
    const requestId=randomUUID();
    function reply(status,body,headers={}) {
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',
        'X-Request-Id':requestId,'Connection':'close',...headers});
      res.end(JSON.stringify({fictional:true,requestId,...body}));
    }
    const auth=req.headersDistinct.authorization || [];
    const actual=Buffer.from(auth[0] || '');
    if (Date.now()>=expiresAt || auth.length!==1 || actual.length!==expected.length ||
        !timingSafeEqual(actual,expected)) {
      return reply(401,{error:'unauthorized'},{'WWW-Authenticate':'Bearer realm="inkscan-demo"'});
    }
    if (req.method!=='GET') return reply(405,{error:'read_only'},{Allow:'GET'});
    const data=routes.get(req.url);
    if (!data) return reply(404,{error:'not_found'});
    reply(200,data);
  });
}
module.exports={makeServer};

if (require.main===module) {
  const file=process.argv[2];
  if (!file) throw Error('Supply a new private token file path outside the repository');
  const token=randomBytes(32).toString('hex');
  const expiresAt=Date.now()+7200000;
  const server=makeServer(token,expiresAt);
  server.listen(0,'127.0.0.1',()=>{
    fs.writeFileSync(file,token+'\n',{mode:0o600,flag:'wx'});
    process.on('exit',()=>{if(fs.existsSync(file)&&fs.readFileSync(file,'utf8')===token+'\n') fs.unlinkSync(file);});
    for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.once(signal,()=>process.exit(0));
    setTimeout(()=>process.exit(0),Math.max(0,expiresAt-Date.now()));
    console.log(JSON.stringify({port:server.address().port,expires:new Date(expiresAt).toISOString()}));
  });
}
