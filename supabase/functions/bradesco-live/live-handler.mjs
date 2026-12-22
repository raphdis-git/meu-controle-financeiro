import {previewHandler} from './handler.mjs';
const response=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date=/^\d{4}-\d{2}-\d{2}$/;
export function liveHandler(config,rpc){
 const preview=previewHandler(config);
 return async(req)=>{
  if(config.enabled!==true||!uuid.test(config.owner??'')||!date.test(config.startDate??''))return response(503,{error:'live_not_enabled'});
  const check=await preview(req);
  if(check.status!==200)return check;
  const {purchase:p,eventId}=await check.json();
  if(p.installmentCount>48)return response(422,{error:'unsupported_installment_count'});
  const day=p.purchaseLocalDateTime.slice(0,10);
  if(day<config.startDate)return response(422,{error:'purchase_before_activation'});
  try {
   const state=await rpc('ingest_bradesco_sms',{p_user:config.owner,p_event:eventId,p_last4:p.cardLast4,p_at:p.purchaseLocalDateTime,p_title:p.description,p_total:p.totalCents,p_parts:p.installmentCount});
   if(state==='event_conflict')return response(409,{error:state});
   if(!['received','already_received'].includes(state))return response(502,{error:'ingest_failed'});
   if(!config.row||config.autoApply!==true)return response(200,{eventId,recorded:true,state,applied:false,reason:'awaiting_invoice_or_activation'});
   const applied=await rpc('apply_bradesco_sms_by_close',{p_user:config.owner,p_event:eventId,p_row:config.row});
   return response(200,{eventId,recorded:true,state,applied:['applied','already_applied'].includes(applied),result:applied});
  }catch{return response(502,{error:'database_unavailable',retryWithSameEventId:true});}
 };
}
