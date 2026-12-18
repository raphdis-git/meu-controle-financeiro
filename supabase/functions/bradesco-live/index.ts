import {liveHandler} from './live-handler.mjs';
const env=(key:string)=>Deno.env.get(key);
let cycles=[];
try{ cycles=JSON.parse(env('BRADESCO_LIVE_CYCLES')??'[]'); }catch{/* no automatic posting */}
const config={
 enabled:env('BRADESCO_LIVE_ENABLED')==='true',
 autoApply:env('BRADESCO_LIVE_AUTO_APPLY')==='true',
 owner:env('BRADESCO_LIVE_OWNER_ID'),row:env('BRADESCO_LIVE_ROW_ID'),
 startDate:env('BRADESCO_LIVE_START_DATE'),cycles,
 token:env('BRADESCO_LIVE_TOKEN'),sender:env('BRADESCO_LIVE_SENDER'),
 cardLast4:env('BRADESCO_LIVE_CARD_LAST4'),
};
const url=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
async function rpc(name:string,args:object){
 if(!url||!key)throw new Error('backend_not_configured');
 const r=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error'});
 if(!r.ok)throw new Error('rpc_failed');
 return await r.json();
}
Deno.serve(liveHandler(config,rpc));
