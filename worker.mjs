const headers={
 'Access-Control-Allow-Origin':'https://zunranmeng-byte.github.io',
 'Access-Control-Allow-Headers':'Authorization, Content-Type',
 'Access-Control-Allow-Methods':'GET, PUT, OPTIONS',
 'Cache-Control':'no-store'
};
const reply=(data,status=200)=>Response.json(data,{status,headers});
export default {
 async fetch(req,env){
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!env.SYNC_KEY || !/^[A-Za-z0-9_-]{24,128}$/.test(env.SYNC_KEY))return reply('Configure SYNC_KEY',503);
  if(req.headers.get('Authorization')!=='Bearer '+env.SYNC_KEY)return reply('Forbidden',403);
  return env.LEDGER.get(env.LEDGER.idFromName('home')).fetch(req);
 }
};
export class Ledger {
 constructor(ctx){this.ctx=ctx}
 async fetch(req){
  if(!['PUT','GET'].includes(req.method))return reply(null,405);
  const input=req.method==='PUT'?await req.json().catch(()=>null):null;
  if(req.method==='PUT'&&(!Array.isArray(input?.items)||new TextEncoder().encode(JSON.stringify(input)).length>110000))return reply(null,400);
  return this.ctx.blockConcurrencyWhile(async()=>{
   const db=this.ctx.storage;
   const current=await db.get('data')||{rev:0,items:null};
   if(!input)return reply(current);
   if(input.rev!==current.rev)return reply(current,409);
   const next={rev:current.rev+1,items:input.items};
   await db.put('data',next);
   return reply(next);
  });
 }
}
