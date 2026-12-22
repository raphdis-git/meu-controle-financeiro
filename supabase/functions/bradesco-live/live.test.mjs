import test from 'node:test';
import assert from 'node:assert/strict';
import {liveHandler} from './live-handler.mjs';
const config={enabled:true,autoApply:true,owner:'a1111111-1111-4111-8111-111111111111',row:'42',startDate:'2026-12-15',token:'fake-test-token-not-a-real-secret-123456',sender:'BANCO TESTE',cardLast4:'1234'};
const event={eventId:'b1111111-1111-4111-8111-111111111111',sender:'BANCO TESTE',message:'BRADESCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 1234 EM 17/12/2026 17:45 NO VALOR DE R$ 150,00 EM 3 X LOJA TESTE.'};
const req=(payload=event,token=config.token)=>new Request('https://example.invalid',{method:'POST',headers:{'content-type':'application/json','x-integration-token':token},body:JSON.stringify(payload)});
test('disabled does not write',async()=>assert.equal((await liveHandler({...config,enabled:false},()=>{throw Error('unexpected')})(req())).status,503));
test('valid event applies with correct month and owner',async()=>{const calls=[];const handle=liveHandler(config,async(n,a)=>{calls.push([n,a]);return n.startsWith('ingest')?'received':'applied'});const out=await (await handle(req())).json();assert.equal(out.applied,true);assert.equal(calls[1][0],'apply_bradesco_sms_by_close');assert.equal(calls[1][1].p_row,'42');assert.equal(calls[1][1].p_first,undefined);assert.equal(calls[0][1].p_total,15000);assert.equal(calls[0][1].p_user,config.owner)});
test('no auto apply: receives only',async()=>{let calls=0;const handle=liveHandler({...config,autoApply:false},async()=>{calls++;return 'received'});const out=await (await handle(req())).json();assert.equal(out.applied,false);assert.equal(calls,1)});
test('same id conflicting data blocked',async()=>assert.equal((await liveHandler(config,async()=> 'event_conflict')(req())).status,409));
test('requires token and activation date',async()=>{const handle=liveHandler(config,()=>{throw Error('unexpected')});assert.equal((await handle(req(event,'bad'))).status,401);assert.equal((await handle(req({...event,message:event.message.replace('17/12','14/12')}))).status,422)});

test('missing closing dates leave event pending',async()=>{const handle=liveHandler(config,async(n)=>n.startsWith('ingest')?'received':'review_invoice_calendar');const out=await (await handle(req())).json();assert.equal(out.recorded,true);assert.equal(out.applied,false);assert.equal(out.result,'review_invoice_calendar')});
