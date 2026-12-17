import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {parseBradesco} from './bradesco.mjs';
import {previewHandler} from './handler.mjs';

const prefix='BRADESCO CARTOES: COMPRA APROVADA NO CARTAO FINAL 1234 EM 07/12/2026 08:09';
const installment=prefix+' NO VALOR DE R$ 117,95 EM 2 X LOJA TESTE.';
const single=prefix+'. VALOR DE R$ 18,00 MERCADO TESTE.';
const config={token:'test-token-not-a-real-secret-123456789',sender:'BANCO TESTE',cardLast4:'1234'};
const handle=previewHandler(config);
const event={message:installment,sender:config.sender,eventId:randomUUID()};
const request=(body=event, token=config.token, method='POST')=>new Request('https://test.invalid/',{
  method,headers:{'Content-Type':'application/json','x-integration-token':token},
  ...(method==='POST'?{body:JSON.stringify(body)}:{})
});
test('parcelas em centavos, sem perder centavos',()=>{
 const p=parseBradesco(installment);
 assert.equal(p.totalCents,11795); assert.equal(p.installmentCount,2);
 assert.deepEqual(p.installments.map(x=>x.amountCents),[5898,5897]);
});
test('compra sem parcelamento explícito fica provisória',()=>{
 const p=parseBradesco(single);
 assert.equal(p.totalCents,1800); assert.equal(p.installmentBasis,'single_payment_assumed');
 assert.equal(p.status,'pending_reconciliation');
});
test('milhares e espaços',()=>assert.equal(parseBradesco(prefix+' NO VALOR DE R$ 1.234,56 EM 3 X LOJA').totalCents,123456));
test('recusadas, datas inválidas, parcelas inválidas, valores zero',()=>{
 for(const t of [installment.replace('APROVADA','RECUSADA'),installment.replace('07/12','31/02'),installment.replace('2 X','0 X'),single.replace('18,00','0,00')])
  assert.throws(()=>parseBradesco(t));
});
test('preview autenticado e nenhuma persistência',async()=>{
 const res=await handle(request()); assert.equal(res.status,200);
 const json=await res.json(); assert.equal(json.persisted,false); assert.equal(json.eventId,event.eventId);
});
test('mesmo ID no reenvio, IDs distintos para SMS de texto idêntico',async()=>{
 const a=await (await handle(request())).json();
 const b=await (await handle(request())).json();
 const c=await (await handle(request({...event,eventId:randomUUID()}))).json();
 assert.equal(a.eventId,b.eventId); assert.notEqual(a.eventId,c.eventId);
 assert.deepEqual(a.purchase,c.purchase);
});
test('rejeita token errado, remetente e cartão não autorizados',async()=>{
 assert.equal((await handle(request(event,'wrong'))).status,401);
 assert.equal((await handle(request({...event,sender:'OUTRO'}))).status,403);
 assert.equal((await handle(request({...event,message:installment.replace('1234','9999')}))).status,403);
});
test('falha fechada sem segredo e valida ID/método',async()=>{
 assert.equal((await previewHandler({})(request())).status,503);
 assert.equal((await handle(request({...event,eventId:'invalid'}))).status,400);
 assert.equal((await handle(request(event,config.token,'GET'))).status,405);
});
