const initialItems = [
  ["熟铁炒锅（带盖）","锅具及电器",100],["不锈钢汤锅 3～4L","锅具及电器",60],["不粘平底锅 24cm","锅具及电器",60],["电饭煲 2～3L","锅具及电器",130],
  ["中式菜刀","刀具及工具",60],["生熟分用砧板 × 2","刀具及工具",50],["厨房剪刀","刀具及工具",15],["削皮器","刀具及工具",5],["锅铲 × 2","刀具及工具",20],["汤勺","刀具及工具",10],["食品夹","刀具及工具",10],["洗菜沥水篮","刀具及工具",15],["不锈钢料理盆 × 2","刀具及工具",20],["厨房电子秤","刀具及工具",15],
  ["米饭碗 × 4","餐具",20],["大面碗 × 2","餐具",20],["菜盘 × 4","餐具",30],["筷子 × 6双","餐具",10],["勺子 × 4","餐具",10],["玻璃杯 × 2","餐具",10],
  ["食用油","调味品",20],["食盐","调味品",3],["白糖","调味品",5],["生抽","调味品",10],["老抽","调味品",8],["陈醋／香醋","调味品",8],["蚝油","调味品",8],["料酒","调味品",6],["花椒、干辣椒、八角","调味品",15],["胡椒粉","调味品",6],["豆瓣酱","调味品",6],["玉米淀粉","调味品",5],["普通面粉","调味品",10],["鸡精／味精","调味品",5],["番茄酱／黄豆酱","调味品",5],
  ["玻璃保鲜盒 × 3","收纳清洁及安全",30],["碗碟沥水架","收纳清洁及安全",20],["垃圾桶及垃圾袋","收纳清洁及安全",20],["洗洁精","收纳清洁及安全",10],["洗碗海绵、清洁刷","收纳清洁及安全",10],["厨房抹布 × 3","收纳清洁及安全",10],["厨房纸巾","收纳清洁及安全",10],["隔热手套","收纳清洁及安全",10],["灭火毯","收纳清洁及安全",30],["保鲜膜","收纳清洁及安全",10]
].map((x,i)=>({id:"seed-"+i,name:x[0],category:x[1],budget:x[2],actual:"",done:false}));

const origin='https://zunranmeng-byte.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Cache-Control':'no-store'};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const id=x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x);
const text=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;
const amount=x=>Number.isFinite(x)&&x>=0&&x<=99999999;
const fields=['name','budget','actual','done','category'];
function row(x){
 if(!x||!id(x.id)||!text(x.name,80)||!text(x.category,100)||!amount(x.budget)||!(x.actual===''||amount(x.actual))||typeof x.done!=='boolean')throw Error('invalid');
 return {id:x.id,name:x.name,category:x.category,budget:x.budget,actual:x.actual,done:x.done};
}
function clean(xs){
 if(!Array.isArray(xs)||xs.length>400)throw Error('size');
 const list=xs.map(row);
 if(new Set(list.map(i=>i.id)).size!==list.length||bytes(list)>96000)throw Error('size');
 return list;
}
export default {
 async fetch(req,env){
  const path=new URL(req.url).pathname;
  if(path==='/health')return reply({version:3});
  if(path!=='/shared')return reply({error:'Use /shared'},404);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(!['GET','POST'].includes(req.method))return reply(null,405);
  if(req.method==='POST' && (![origin,'https://yf-kitchen-mobile-8a92.zunranmeng.chatgpt.site'].includes(req.headers.get('Origin'))||!req.headers.get('content-type')?.startsWith('application/json')))return reply(null,403);
  return env.LEDGER.get(env.LEDGER.idFromName('shared-v3')).fetch(req);
 }
};
export class Ledger {
 constructor(ctx){this.ctx=ctx}
 async fetch(req){
  const qs=new URL(req.url).searchParams;
  const db=this.ctx.storage;
  if(req.method==='POST'&&Number(req.headers.get('content-length'))>120000)return reply(null,413);
  const p=req.method==='POST'?await req.json().catch(()=>null):null;
  if(req.method==='POST'&&(!p||!id(p.key)||!id(p.actor)||bytes(p)>120000))return reply(null,400);
  return this.ctx.blockConcurrencyWhile(async()=>{
   const state=await db.get('public')||{rev:0,epoch:0,items:initialItems};
   if(!p){
    if(qs.has('history'))return reply(await db.get('history')||[]);
    if(qs.has('snapshot')){
     const rev=Number(qs.get('snapshot')),snap=await db.get('snap'+rev%30);
     return snap&&snap.rev===rev?reply(snap):reply(null,404);
    }
    if(qs.get('since')===String(state.rev))return reply({rev:state.rev});
    return reply(state);
   }
   const seen=await db.get('seen')||[];
   if(seen.includes(p.key))return reply(state);
   if(p.epoch!==state.epoch||((p.replace||p.replaceRev!==undefined)&&p.rev!==state.rev)||p.rev<state.rev-250||!Number.isSafeInteger(p.rev)||p.rev>state.rev)return reply(state,409);
   const items=new Map(state.items.map(x=>[x.id,x]));
   let next,changes=[],epoch=state.epoch;
   try{
    if(p.replace){
     next=clean(p.replace);epoch++;
     changes.push({kind:'import',count:next.length});
    }else{
     if(!Array.isArray(p.ops)||!p.ops.length||p.ops.length>800)throw Error();
     for(const op of p.ops){
      if(!id(op.id))throw Error();
      const before=items.get(op.id);
      if(op.kind==='add'){
       const x=row(op.item);
       if(x.id!==op.id)throw Error();
       if(before)return reply(state,409);
       items.set(x.id,x);changes.push({kind:'add',name:x.name});
      }else if(op.kind==='del'){
       if(before){items.delete(op.id);changes.push({kind:'del',name:before.name})}
      }else if(op.kind==='set'&&fields.includes(op.field)){
       if(!before)return reply(state,409);
       if(before[op.field]===op.value)continue;
       const x=row({...before,[op.field]:op.value});
       items.set(x.id,x);
       changes.push({kind:'set',name:before.name,field:op.field,from:before[op.field],to:op.value});
      }else throw Error();
     }
     next=clean([...items.values()]);
    }
   }catch{return reply({error:'invalid input'},400)}
   if(!changes.length)return reply(state);
   const rev=state.rev+1;
   const history=await db.get('history')||[];
   history.unshift({rev,actor:p.actor.slice(-6),time:Date.now(),changes:changes.slice(0,60),total:changes.length});
   history.length=Math.min(history.length,150);
   while(bytes(history)>96000&&history.length>1)history.pop();
   const result={rev,epoch,items:next};
   await db.put({public:result,history,seen:[p.key,...seen.slice(0,255)],['snap'+(state.rev%30)]:state});
   return reply(result);
  });
 }
}
