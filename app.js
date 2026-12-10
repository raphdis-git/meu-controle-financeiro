const $=s=>document.querySelector(s),fmt=v=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(v),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];const groups=['Renda familiar','Habitação','Saúde','Automóvel','Outras despesas','Lazer','Investimentos e compromissos','Cartões de crédito'];let selectedMonth=new Date().getMonth(),active=null,draft=null,editingRowId=null;const records={};const archived=new Set();const closedGroups=new Set();
const rows=[['Salário Raphael',0,4200],['Salário Aira',0,2800],['Condomínio Apartamento',1,380],['Equatorial Apartamento',1,165],['Saneago Apartamento',1,85],['Internet',1,100],['Amil Dental Raphael',2,65],['Combustível',3,180],['IPVA Moto',3,55],['Academia / CrossFit',4,150],['Reserva de emergência',4,300],['Lanche',5,120],['Financiamento Apartamento',6,1100],['Nubank Raphael',7,450],['Nubank Aira',7,320],['BMG',7,140],['Renner',7,80],['Mercado Pago',7,180],['Caixa',7,210]].map((r,i)=>({id:i+1,name:r[0],group:r[1],example:r[2]}));
function key(r,m,y=$('#year').value){return `${r.id}-${y}-${m}`}function blank(){return{value:null,description:'',manual:null,paid:false,actual:null,due:'',paiddate:'',purchases:[]}}function baseRec(r,m,y){const saved=records[key(r,m,y)];if(saved)return saved;const period=Number(y??$('#year').value)*12+m,rule=recurrenceAt(r,period);return rule?{...blank(),value:rule.value,manual:r.group===7?rule.value:null,valueFormula:rule.formula,description:rule.description??'',due:recurringDue(period,rule.day)}:blank()}function rec(r,m,y){
 const c=structuredClone(baseRec(r,m,y)),period=Number(y??$('#year').value)*12+m;
 if(c.excluded||c.paid)return c;
 const saved=records[key(r,m,y)];
 if((!saved||!c.due)&&!c.dueOverride&&!c.cardDueOverride&&!archived.has(period)){
  const rule=(r.dueDates??r.cardDueDates??[]).findLast(rule=>rule.start<=period);
  if(rule&&rule.start>=(recurrenceAt(r,period)?.dueDateStart??-Infinity))c.due=rule.day?recurringDue(period+rule.offset,rule.day):'';
 }
 for(const rule of r.cardRecurrences||[]){
  if((c.excludedPurchases||[]).includes(rule.id)||period<rule.start||(rule.end!==null&&period>rule.end)||c.purchases.some(p=>p.group===rule.id))continue;
  c.purchases.push({title:rule.title,cents:rule.cents,group:rule.id,recurring:true});
 }
 if(r.group!==7&&c.value===null&&c.purchases.length)c.value=c.purchases.reduce((sum,p)=>sum+p.cents,0)/100;
 return c;
}
function purchaseCents(purchases){return purchases.reduce((sum,purchase)=>sum+purchase.cents,0)}
function total(r,c){return r.group===7?(c.manual!==null&&!c.usePurchaseSum?c.manual:purchaseCents(c.purchases)/100):c.value??0}function exists(r,c){return r.group===7?c.manual!==null||c.purchases.length>0:c.value!==null}function today(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}let suppressToast=false,lastToast='';function toast(t){if(suppressToast){lastToast=t;return}$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',2400)}
const currentYear=new Date().getFullYear();$('#year').innerHTML=Array.from({length:8},(_,i)=>currentYear-2+i).map(y=>`<option>${y}</option>`).join('');$('#year').value=String(currentYear);
$('#month').innerHTML=months.map((m,i)=>`<option value="${i}">${m}</option>`).join('');$('#month').value=selectedMonth;$('#group').innerHTML=groups.map((g,i)=>`<option value="${i}">${g}</option>`).join('');
function periodLabel(p){return `${months[p%12]} de ${Math.floor(p/12)}`}
function visiblePeriods(){
 const base=Number($('#year').value)*12;
 let end=base+11;
 for(const [k,c] of Object.entries(records)){const [,y,m]=k.split('-').map(Number);if((c.purchases.length||c.installment)&&y*12+m>=base)end=Math.max(end,y*12+m)}
 return Array.from({length:end-base+1},(_,i)=>base+i).filter(p=>$('#show-archived').checked||!archived.has(p));
}
function canArchive(p){const entries=rows.filter(r=>r.group!==0).map(r=>[r,rec(r,p%12,Math.floor(p/12))]).filter(([r,c])=>exists(r,c));return entries.every(([,c])=>c.paid)}
function archiveControl(){
 const p=Number($('#year').value)*12+selectedMonth,isArchived=archived.has(p),ready=canArchive(p);
 $('#archive-month').textContent=isArchived?'Reabrir mês':'Arquivar mês';$('#archive-month').disabled=!isArchived&&!ready;
 $('#archive-message').textContent=isArchived?`${periodLabel(p)} está arquivado.`:ready?`Nenhuma conta ou fatura pendente em ${periodLabel(p)}. Deseja arquivar?`:`${periodLabel(p)}: quite todas as contas e faturas para arquivar.`;
}
function render(){
 const y=Number($('#year').value),periods=visiblePeriods();let income=0,expense=0,paid=0,pending=0;
 for(const r of rows){const c=rec(r,selectedMonth),t=total(r,c);if(r.group===0)income+=t;else{expense+=t;if(c.paid)paid+=c.actual??t;else pending+=t}}
 $('#metrics').innerHTML=[['Receitas previstas',income,`${months[selectedMonth]} ${y}`],['Despesas previstas',expense,`Pago: ${fmt(paid)}`],['Falta pagar',pending,'Contas e faturas pendentes'],['Saldo previsto',income-expense,'Receitas menos despesas']].map(a=>`<article class="metric"><p>${a[0]}</p><strong>${fmt(a[1])}</strong><small>${a[2]}</small></article>`).join('');
 archiveControl();
 let h='<thead><tr><th><div class="row-heading"><span>Conta / cartão</span><button type="button" id="sort-accounts" class="secondary sort-accounts" title="Organizar por nome dentro de cada categoria" aria-label="Organizar contas e cartões de A a Z dentro de cada categoria">A–Z ↓</button></div></th>'+periods.map(p=>`<th class="${p===y*12+selectedMonth?'selected':''}">${months[p%12].slice(0,3)} ${Math.floor(p/12)}${archived.has(p)?'<small class="archived-label">Arquivado</small>':''}</th>`).join('')+'</tr></thead><tbody>';
 const showHidden=$('#show-hidden').checked;
 groups.forEach((g,gi)=>{
 const visibleRows=rows.filter(row=>row.group===gi&&(showHidden||!row.hidden));
 if(!visibleRows.length)return;
 const collapsed=closedGroups.has(gi);h+=`<tr class="group" data-category="${gi}"><th><button type="button" class="group-toggle" data-toggle-group="${gi}" aria-expanded="${!collapsed}"><span aria-hidden="true">${collapsed?'▸':'▾'}</span> ${g}</button></th>${periods.length?`<td colspan="${periods.length}"></td>`:''}</tr>`;if(collapsed)return;visibleRows.forEach(r=>{
 h+=`<tr data-category="${gi}"><th><div class="row-heading"><span>${esc(r.name)}${r.hidden?'<small class="hidden-label">Oculta</small>':''}${recurrenceAt(r,y*12+selectedMonth)?'<small class="fixed-label">Conta fixa</small>':''}</span><button type="button" class="edit-name" data-edit-row="${r.id}" aria-label="Editar ${esc(r.name)}" title="Editar ${esc(r.name)}"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5"/></svg></button></div></th>`;
 for(const p of periods){const m=p%12,yr=Math.floor(p/12),c=rec(r,m,yr),has=exists(r,c),late=has&&!c.paid&&c.due&&c.due<today();h+=`<td class="${p===y*12+selectedMonth?'selected':''}"><button class="cell ${c.paid?'paid':late?'late':''}" data-row="${r.id}" data-month="${m}" data-year="${yr}" aria-label="${esc(r.name)}, ${periodLabel(p)}, ${has?fmt(total(r,c)):'sem lançamento'}, ${c.paid?'pago':late?'atrasado':'pendente'}">${has?`<span class="tick">${c.paid?'✓':late?'!':''}</span>${fmt(total(r,c))}`:'—'}</button></td>`}h+='</tr>'})});
 h+='</tbody><tfoot>';
 for(const [label,filter]of[['Receitas',r=>r.group===0],['Despesas',r=>r.group!==0],['Saldo previsto',()=>true]]){h+=`<tr><th>${label}</th>`;for(const p of periods){const t=rows.filter(filter).reduce((a,r)=>a+total(r,rec(r,p%12,Math.floor(p/12)))*(label==='Saldo previsto'&&r.group!==0?-1:1),0);h+=`<td>${fmt(t)}</td>`}h+='</tr>'}
 $('#budget').innerHTML=h+'</tfoot>';$('#sort-accounts').onclick=()=>sortAccounts();document.querySelectorAll('[data-toggle-group]').forEach(button=>button.onclick=()=>{
  const group=Number(button.dataset.toggleGroup);
  if(!closedGroups.delete(group))closedGroups.add(group);
  render();
  $(`[data-toggle-group="${group}"]`).focus();
 });
 document.querySelectorAll('[data-edit-row]').forEach(b=>b.onclick=()=>openRowEdit(Number(b.dataset.editRow)));document.querySelectorAll('[data-row]').forEach(b=>b.onclick=()=>openEdit(+b.dataset.row,+b.dataset.month,+b.dataset.year));
}
function openEdit(id,m,y=Number($('#year').value)){active={row:rows.find(r=>r.id===id),m,y};draft=structuredClone(rec(active.row,m,y));$('#title').textContent=active.row.name;$('#account-description-text').textContent=active.row.description??'';$('#account-description-panel').hidden=!(active.row.description??'').trim();$('#period').textContent=`${months[m]} de ${active.y}`;const card=active.row.group===7;$('#delete-row').textContent=card?'Excluir cartão':'Excluir conta';$('#ordinary').hidden=card;$('#cardarea').hidden=!card;$('#value').value=draft.valueFormula??draft.value??'';previewExpectedValue();$('#entry-description').value=draft.description??'';$('#manual').value=draft.manual??'';$('#use-purchase-sum').checked=!!draft.usePurchaseSum;checkingBill=false;selectingPurchases=false;selectedPurchases.clear();$('#due').value=draft.due;$('#due-scope').value='current';updateDueHelp();$('#status').value=draft.paid?'paid':'open';$('#actual').value=draft.actual??'';$('#paiddate').value=draft.paiddate;resetPurchaseForm();$('#error').textContent='';$('#account-parts').value='1';$('#account-parts-mode').value='custom';$('#account-parts-fields').innerHTML='';setupRepeatEditor();updateAccountParts();payment();bill();$('#purchases').scrollTop=0;$('#editor').showModal()}
function payment(){$('#payment').hidden=$('#status').value!=='paid'}
let checkingBill=false,selectingPurchases=false;
const selectedPurchases=new Set();
const purchaseList=$('#purchases');
let purchaseDrag=null;
function billSummary(){
 const cents=purchaseCents(draft.purchases),manual=$('#manual').value;
 const useSum=manual===''||$('#use-purchase-sum').checked;
 $('#billstats').innerHTML=`Compras registradas: <strong>${fmt(cents/100)}</strong><br>Total no orçamento: <strong>${fmt(useSum?cents/100:Number(manual))}</strong>${manual!==''?`<br>Diferença a conferir: <strong>${fmt((Math.round(Number(manual)*100)-cents)/100)}</strong>`:''}`;
 const checked=draft.purchases.filter(purchase=>purchase.checked);
 $('#check-bill-status').textContent=checkingBill?`${checked.length} de ${draft.purchases.length} conferidas · ${fmt(purchaseCents(checked)/100)}`:'';
}
function bill(){
 if(!active||active.row.group!==7)return;
 endPurchaseDrag();
 billSummary();
 $('#check-bill').setAttribute('aria-pressed',String(checkingBill));
 updatePurchaseSelection();
 const list=$('#purchases'),scrollTop=list.scrollTop;
 list.innerHTML=draft.purchases.map((p,i)=>{
  const checkbox=selectingPurchases
   ?`<label class="archive-toggle purchase-check"><input type="checkbox" data-purchase-select="${i}" ${selectedPurchases.has(p)?'checked':''}><span class="sr-only">Selecionar ${esc(p.title)}</span></label>`
   :checkingBill?`<label class="archive-toggle purchase-check"><input type="checkbox" data-purchase-check="${i}" ${p.checked?'checked':''}><span class="sr-only">Conferir ${esc(p.title)}</span></label>`:'';
  const edit=selectingPurchases?'':`<div class="purchase-actions"><button type="button" class="secondary" data-purchase-edit="${i}" aria-label="Editar ${esc(p.title)}">Editar</button></div>`;
  return `<div class="purchase">${checkbox}<span>${esc(p.title)} · ${p.recurring?'Fixa mensal':`${p.part} de ${p.parts}`}</span><strong>${fmt(p.cents/100)}</strong>${edit}</div>`;
 }).join('');
 list.scrollTop=scrollTop;
 list.querySelectorAll('[data-purchase-edit]').forEach(b=>b.onclick=()=>openPurchaseEdit(Number(b.dataset.purchaseEdit)));
 list.querySelectorAll('[data-purchase-check]').forEach(input=>input.onchange=()=>{draft.purchases[Number(input.dataset.purchaseCheck)].checked=input.checked;billSummary()});
 list.querySelectorAll('[data-purchase-select]').forEach(input=>input.onchange=()=>{
  setPurchaseSelected(input,input.checked);
  updatePurchaseSelection();
 });
}

function setPurchaseSelected(input,checked){
 const purchase=draft.purchases[Number(input.dataset.purchaseSelect)];
 input.checked=checked;
 if(checked)selectedPurchases.add(purchase);
 else selectedPurchases.delete(purchase);
}

function purchaseCheckboxAt(element){
 return element?.closest('.purchase')?.querySelector('[data-purchase-select]');
}

function endPurchaseDrag(){
 if(!purchaseDrag)return;
 cancelAnimationFrame(purchaseDrag.frame);
 purchaseDrag=null;
}

function updatePurchaseDrag(){
 const drag=purchaseDrag;
 if(!drag)return;
 cancelAnimationFrame(drag.frame);
 const bounds=purchaseList.getBoundingClientRect();
 const editor=$('#editor');
 const editorTop=editor.getBoundingClientRect().top+editor.clientTop;
 const top=Math.max(bounds.top,editorTop),bottom=Math.min(bounds.bottom,editorTop+editor.clientHeight);
 const {clientX:x,clientY:y}=drag;
 if(x<bounds.left||x>bounds.right||y<top||y>=bottom)return;
 const input=purchaseCheckboxAt(document.elementFromPoint(x,y));
 if(input&&purchaseList.contains(input)){
  const index=Number(input.dataset.purchaseSelect);
  if(index!==drag.lastIndex){
   const first=Math.min(drag.startIndex,index),last=Math.max(drag.startIndex,index);
   for(let i=Math.min(first,drag.lastIndex);i<=Math.max(last,drag.lastIndex);i++){
    const checked=i>=first&&i<=last?drag.checked:drag.originalChecked[i];
    setPurchaseSelected(drag.inputs[i],checked);
   }
   drag.lastIndex=index;
   updatePurchaseSelection();
  }
 }
 const edge=24;
 const direction=y<top+edge?-1:y>=bottom-edge?1:0;
 const scrollTop=purchaseList.scrollTop;
 purchaseList.scrollTop+=direction*8;
 if(purchaseList.scrollTop!==scrollTop)drag.frame=requestAnimationFrame(updatePurchaseDrag);
}

purchaseList.onpointerdown=event=>{
 if(!selectingPurchases||event.pointerType!=='mouse'||event.button!==0)return;
 const input=purchaseCheckboxAt(event.target);
 if(!input)return;
 event.preventDefault();
 input.focus({preventScroll:true});
 purchaseList.setPointerCapture(event.pointerId);
 const startIndex=Number(input.dataset.purchaseSelect);
 const inputs=Array.from(purchaseList.querySelectorAll('[data-purchase-select]'));
 purchaseDrag={
  pointerId:event.pointerId,
  checked:!input.checked,
  startIndex,
  lastIndex:startIndex,
  inputs,
  originalChecked:inputs.map(checkbox=>checkbox.checked),
  frame:0,
 };
 setPurchaseSelected(input,purchaseDrag.checked);
 updatePurchaseSelection();
};
purchaseList.onpointermove=event=>{
 if(purchaseDrag?.pointerId!==event.pointerId)return;
 purchaseDrag.clientX=event.clientX;
 purchaseDrag.clientY=event.clientY;
 updatePurchaseDrag();
};
purchaseList.onlostpointercapture=endPurchaseDrag;

function updatePurchaseSelection(){
 const toggle=$('#select-purchases'),remove=$('#delete-selected-purchases');
 toggle.setAttribute('aria-pressed',String(selectingPurchases));
 toggle.textContent=selectingPurchases?'Cancelar seleção':'Selecionar compras';
 toggle.disabled=!draft.purchases.length;
 $('#purchase-drag-hint').hidden=!selectingPurchases;
 remove.hidden=!selectingPurchases;
 remove.disabled=!selectedPurchases.size;
 remove.textContent=`Excluir selecionadas (${selectedPurchases.size})`;
}

$('#check-bill').onclick=()=>{
 checkingBill=!checkingBill;
 selectingPurchases=false;
 selectedPurchases.clear();
 bill();
};
$('#select-purchases').onclick=()=>{
 selectingPurchases=!selectingPurchases;
 checkingBill=false;
 selectedPurchases.clear();
 bill();
};

function hasFuturePurchases(purchase){
 return !!purchase.group&&(purchase.recurring||purchase.parts>purchase.part);
}
$('#delete-selected-purchases').onclick=()=>{
 const count=selectedPurchases.size;
 if(!count)return;
 const hasFuture=[...selectedPurchases].some(hasFuturePurchases);
 $('#purchase-delete-info').textContent=count===1
  ?`Excluir ${[...selectedPurchases][0].title} desta fatura?`
  :`Excluir as ${count} compras selecionadas desta fatura?`;
 $('#purchase-delete-future').hidden=!hasFuture;
 $('#purchase-delete-future-help').hidden=!hasFuture;
 $('#purchase-delete-actions').hidden=false;
 $('#future-purchase-picker').hidden=true;
 $('#purchase-delete-dialog').showModal();
};

function stagePurchaseRemoval(includeFuture){
 const futureGroups=new Set();
 for(const purchase of selectedPurchases){
  excludeRecurringPurchase(draft,purchase);
  if(includeFuture&&hasFuturePurchases(purchase))futureGroups.add(purchase.group);
 }
 draft.purchases=draft.purchases.filter(purchase=>!selectedPurchases.has(purchase));
 for(const group of futureGroups)(draft.purchaseOperations??=[]).push({group,remove:true});
 if(draft.future&&futureGroups.size)draft.future=draft.future.filter(purchase=>!futureGroups.has(purchase.group));
 selectingPurchases=false;
 selectedPurchases.clear();
 $('#purchase-delete-dialog').close();
 bill();
 $(draft.purchases.length?'#select-purchases':'#purchaseTitle').focus();
 toast('Exclusão preparada. Clique em Salvar alterações na fatura para confirmar.');
}
$('#purchase-delete-cancel').onclick=()=>$('#purchase-delete-dialog').close();
$('#purchase-delete-current').onclick=()=>stagePurchaseRemoval(false);
$('#purchase-delete-future').onclick=()=>stagePurchaseRemoval(true);

const futurePurchaseSelection=new Map();

function pendingFutureBill(k,entry){
 const [id,year,month]=k.split('-').map(Number),period=year*12+month;
 return id===active.row.id&&period>active.y*12+active.m&&!entry.paid&&!entry.excluded&&!archived.has(period);
}

function excludeRecurringPurchase(entry,purchase){
 if(!purchase.recurring||!purchase.group)return;
 entry.excludedPurchases??=[];
 if(!entry.excludedPurchases.includes(purchase.group))entry.excludedPurchases.push(purchase.group);
}

$('#choose-future-purchases').onclick=()=>{
 futurePurchaseSelection.clear();
 const bills=Object.entries(records).filter(([k,entry])=>
  pendingFutureBill(k,entry)&&entry.purchases.some((_,i)=>!draft.futurePurchaseRemovals?.[k]?.includes(i))
 ).map(([k])=>{
  const [,year,month]=k.split('-').map(Number);
  return {k,period:year*12+month};
 }).sort((a,b)=>a.period-b.period);
 $('#purchase-delete-actions').hidden=true;
 $('#future-purchase-picker').hidden=false;
 $('#future-purchase-month').innerHTML=bills.map(({k,period})=>`<option value="${esc(k)}">${periodLabel(period)}</option>`).join('');
 $('#future-purchase-month').value=bills[0]?.k??'';
 $('#future-purchase-month-label').hidden=!bills.length;
 renderFuturePurchases();
 $(bills.length?'#future-purchase-month':'#future-purchase-back').focus();
};

function renderFuturePurchases(){
 const k=$('#future-purchase-month').value;
 const list=$('#future-purchase-list'),entry=records[k];
 const selection=futurePurchaseSelection.get(k)??new Set();
 list.hidden=!entry;
 list.innerHTML=(entry?.purchases??[]).map((p,i)=>draft.futurePurchaseRemovals?.[k]?.includes(i)?'':
  `<label class="archive-toggle future-purchase"><input type="checkbox" data-future-purchase="${i}" ${selection.has(i)?'checked':''}><span>${esc(p.title)}</span><strong>${fmt(p.cents/100)}</strong></label>`
 ).join('');
 list.scrollTop=0;
 list.querySelectorAll('[data-future-purchase]').forEach(input=>input.onchange=()=>{
  const index=Number(input.dataset.futurePurchase);
  if(input.checked)selection.add(index);
  else selection.delete(index);
  futurePurchaseSelection.set(k,selection);
  updateFuturePurchaseStatus();
 });
 updateFuturePurchaseStatus();
}

function updateFuturePurchaseStatus(){
 const count=[...futurePurchaseSelection.values()].reduce((total,items)=>total+items.size,0);
 $('#future-purchase-status').textContent=$('#future-purchase-month').value
  ?`${count} ${count===1?'compra marcada':'compras marcadas'} nas próximas faturas.`
  :'Nenhuma compra disponível em faturas futuras pendentes deste cartão.';
 $('#future-purchase-apply').disabled=!count;
}

$('#future-purchase-month').onchange=renderFuturePurchases;
$('#future-purchase-back').onclick=()=>{
 $('#future-purchase-picker').hidden=true;
 $('#purchase-delete-actions').hidden=false;
 $('#choose-future-purchases').focus();
};
$('#future-purchase-apply').onclick=()=>{
 for(const [k,indices] of futurePurchaseSelection){
  if(!indices.size)continue;
  const removals=draft.futurePurchaseRemovals??={};
  (removals[k]??=[]).push(...indices);
 }
 stagePurchaseRemoval(false);
};

function applyFuturePurchaseRemovals(){
 for(const [k,indices] of Object.entries(draft.futurePurchaseRemovals??{})){
  const entry=records[k];
  if(!entry||!pendingFutureBill(k,entry))continue;
  const selected=new Set(indices);
  entry.purchases=entry.purchases.filter((purchase,index)=>{
   if(!selected.has(index))return true;
   excludeRecurringPurchase(entry,purchase);
   return false;
  });
 }
 delete draft.futurePurchaseRemovals;
}

$('#use-purchase-sum').onchange=billSummary;
$('#buy').onclick=()=>{const title=$('#purchaseTitle').value.trim(),v=Number($('#purchaseValue').value),fixed=$('#purchase-fixed').checked,n=fixed?1:Number($('#parts').value);if(!title||!Number.isFinite(v)||v<=0||!Number.isInteger(n)||n<1||n>48){$('#error').textContent='Informe a descrição, o valor e entre 1 e 48 parcelas.';return}const cents=Math.round(v*100);if(cents<n){$('#error').textContent='Cada parcela deve ter pelo menos R$ 0,01.';return}const start=active.y*12+active.m;let end=null;try{if(fixed)end=readEndMonth($('#purchase-end').value,start)}catch(error){$('#error').textContent=error.message;return}const group=crypto.randomUUID();if(fixed){(draft.pendingCardRules??=[]).push({id:group,title,cents,start,end});draft.purchases.push({title,cents,group,recurring:true})}else for(let i=0;i<n;i++){const p={title,cents:Math.floor(cents/n)+(i<cents%n?1:0),part:i+1,parts:n,group,offset:i};if(i===0)draft.purchases.push(p);else(draft.future??=[]).push(p)}resetPurchaseForm();$('#error').textContent='';$('#status').value='open';$('#actual').value='';$('#paiddate').value='';payment();bill();toast(fixed?'Cobrança fixa preparada. Salve para repetir todo mês.':'Compra preparada. Salve para confirmar as parcelas.')};
$('#editform').onsubmit=e=>{e.preventDefault();const card=active.row.group===7;const description=$('#entry-description').value;if(description.length>2000){$('#error').textContent='A descrição deve ter no máximo 2.000 caracteres.';return}draft.description=description;if(!card){let parsed;try{parsed=parseExpectedValue($('#value').value)}catch(error){$('#error').textContent=error.message;previewExpectedValue();return}draft.value=parsed.value;draft.valueFormula=parsed.formula;}draft.manual=$('#manual').value===''?null:Number($('#manual').value);if(card&&$('#use-purchase-sum').checked)draft.usePurchaseSum=true;else if(card)delete draft.usePurchaseSum;const previousDue=rec(active.row,active.m,active.y).due;draft.due=$('#due').value;draft.paid=$('#status').value==='paid';const installments=card?[]:prepareAccountInstallments();if(!installments)return;draft.actual=$('#actual').value===''?total(active.row,draft):Number($('#actual').value);draft.paiddate=$('#paiddate').value||(draft.paid?today():'');if(draft.paid&&!exists(active.row,draft)){$('#error').textContent='Informe um valor antes de marcar como pago.';return}const reopened=[];if(!card&&!applyRepeatEdit())return;if(card)applyFuturePurchaseRemovals();for(const plan of installments){
 records[plan.key]=plan.entry;
 if(active.row.group!==0&&archived.delete(plan.period))reopened.push(plan.period);
 const year=Math.floor(plan.period/12);
 if(!Array.from($('#year').options).some(option=>Number(option.value)===year))$('#year').add(new Option(String(year),String(year)));
}for(const p of draft.future||[]){const absolute=active.m+p.offset,y=active.y+Math.floor(absolute/12),m=absolute%12,k=key(active.row,m,String(y)),c=structuredClone(records[k]||blank());c.purchases.push(p);c.paid=false;c.actual=null;c.paiddate='';records[k]=c;if(archived.delete(y*12+m))reopened.push(y*12+m);if(!Array.from($('#year').options).some(o=>Number(o.value)===y))$('#year').add(new Option(String(y),String(y)))}delete draft.future;for(const rule of draft.pendingCardRules||[]){active.row.cardRecurrences??=[];if(!active.row.cardRecurrences.some(r=>r.id===rule.id))active.row.cardRecurrences.push(structuredClone(rule))}applyPurchaseOperations();applyDueEdit(previousDue);const savedDraft=structuredClone(draft);delete savedDraft.pendingCardRules;delete savedDraft.purchaseOperations;records[key(active.row,active.m,active.y)]=savedDraft;if(!draft.paid&&exists(active.row,draft)&&archived.delete(active.y*12+active.m))reopened.push(active.y*12+active.m);reopenRecurringMonths(active.row,reopened);$('#editor').close();render();toast(reopened.length?'Meses reabertos por novas pendências: '+reopened.map(periodLabel).join(', '):'Orçamento atualizado.')};
$('#status').onchange=payment;$('#manual').oninput=billSummary;$('#close').onclick=()=>$('#editor').close();$('#year').onchange=render;$('#month').onchange=()=>{selectedMonth=Number($('#month').value);render()};$('#add').onclick=()=>{$('#new-error').textContent='';$('#new-period').textContent='O valor inicial será lançado em '+periodLabel(Number($('#year').value)*12+selectedMonth)+'.';$('#new').showModal()};$('#cancelnew').onclick=()=>$('#new').close();$('#newform').onsubmit=e=>{
 e.preventDefault();const name=$('#newname').value.trim();if(!name)return;
 const row={id:Math.max(0,...rows.map(r=>r.id))+1,name,group:Number($('#group').value)};
 let initial;
 try{initial=parseExpectedValue($('#new-value').value)}catch(error){$('#new-error').textContent=error.message;return}
 rows.push(row);
 if(initial.value!==null){
  const year=Number($('#year').value);
  records[key(row,selectedMonth,year)]={...blank(),value:row.group===7?null:initial.value,manual:row.group===7?initial.value:null,valueFormula:initial.formula};
  if(row.group!==0)archived.delete(year*12+selectedMonth);
 }
 $('#new').close();$('#newform').reset();render();toast('Conta cadastrada.');
};render();

$('#delete-row').onclick=()=>{
  if(!active)return;
  const {row,m}=active;
  const card=row.group===7;
  $('#delete-title').textContent=card?'Excluir cartão ou faturas':'Excluir conta ou lançamentos';
  $('#delete-current').textContent=card?'Excluir somente a fatura deste mês':'Excluir somente o lançamento deste mês';
  $('#delete-future').textContent=card?'Excluir faturas deste mês em diante':'Excluir lançamentos deste mês em diante';
  $('#delete-all').textContent=card?'Excluir cartão e todo o histórico':'Excluir conta e todo o histórico';
  $('#delete-description').textContent=`${row.name} · ${months[m]} de ${active.y}. As duas primeiras opções mantêm o cadastro e os meses anteriores. Excluir todo o histórico remove também a linha da tabela e todos os valores, pagamentos e parcelas de todos os anos. Essa exclusão não pode ser desfeita. Em contas fixas, excluir deste mês em diante encerra a repetição.`;
  $('#delete-dialog').showModal();
};
function deleteEntries(future){
  if(!active)return;
  const {row,m,y:year}=active;
  const cutoff=year*12+m;
  if(future)stopRecurrences(row,cutoff);
  for(const k of Object.keys(records)){
    const [id,y,month]=k.split('-').map(Number);
    if(id!==row.id)continue;
    const period=y*12+month;
    if(future?period>=cutoff:period===cutoff)delete records[k];
  }
  if(!future&&(recurrenceAt(row,cutoff)||(row.cardRecurrences||[]).some(r=>cutoff>=r.start&&(r.end===null||cutoff<=r.end))))records[key(row,m,year)]={...blank(),excluded:true};
  $('#delete-dialog').close();$('#editor').close();
  render();
  toast(future?'Lançamentos deste mês em diante excluídos.':'Lançamento deste mês excluído.');
}
function deleteAccount(){
  if(!active)return;
  const index=rows.findIndex(r=>r.id===active.row.id);if(index<0)return;
  const row=rows[index],label=row.group===7?'cartão':'conta';
  if(!confirm(`Excluir definitivamente ${row.name}? Isso removerá o ${label} da tabela e apagará todos os valores, pagamentos e parcelas, inclusive dos meses anteriores. Esta ação não pode ser desfeita.`))return;
  for(const k of Object.keys(records))if(Number(k.split('-')[0])===row.id)delete records[k];
  rows.splice(index,1);
  $('#delete-dialog').close();$('#editor').close();render();
  toast(row.group===7?'Cartão e histórico excluídos.':'Conta e histórico excluídos.');
}
$('#delete-all').onclick=deleteAccount;
$('#delete-current').onclick=()=>deleteEntries(false);
$('#delete-future').onclick=()=>deleteEntries(true);
$('#delete-cancel').onclick=()=>$('#delete-dialog').close();

$('#show-archived').onchange=render;
$('#show-hidden').onchange=render;
function sortAccounts(){rows.sort((a,b)=>a.group-b.group||a.name.localeCompare(b.name,'pt-BR',{sensitivity:'base',numeric:true}));render();toast('Contas e cartões organizados de A a Z em cada categoria.')}

$('#archive-month').onclick=()=>{
 const p=Number($('#year').value)*12+selectedMonth;
 if(archived.has(p)){archived.delete(p);render();toast('Mês reaberto.');return}
 if(!canArchive(p))return;
 if(!confirm(`Arquivar ${periodLabel(p)}? A coluna ficará oculta. O histórico e os totais serão preservados.`))return;
 archived.add(p);render();toast('Mês arquivado. Consulte em Mostrar meses arquivados.');
};

function allowedRowGroups(){return groups.map((_,i)=>i)}
function changeRowGroup(row,group){
 if((row.group===7)!==(group===7)){
  for(const [k,c] of Object.entries(records)){
   if(Number(k.split('-')[0])!==row.id)continue;
   const value=exists(row,c)?total(row,c):null;
   if(group===7){c.manual=value;delete c.usePurchaseSum}else{c.value=value;c.valueFormula=null}
  }
 }
 row.group=group;
}
function openRowEdit(id){
 const row=rows.find(r=>r.id===id);if(!row)return;
 editingRowId=id;
 $('#row-editor-title').textContent=row.group===7?'Editar cartão':'Editar conta';
 $('#row-hidden').checked=!!row.hidden;$('#row-name').value=row.name;$('#row-description').value=row.description??'';
 $('#row-group').innerHTML=allowedRowGroups(row).map(i=>`<option value="${i}">${groups[i]}</option>`).join('');
 $('#row-group').value=String(row.group);$('#row-group').disabled=false;
 $('#row-edit-help').textContent='A categoria será atualizada em todos os meses. Ao mudar entre conta e cartão, os valores, pagamentos e parcelas serão preservados. Mover entre renda e despesa altera os totais.';
 $('#row-edit-error').textContent='';$('#row-editor').showModal();
}
$('#row-edit-cancel').onclick=()=>{$('#row-editor').close();editingRowId=null};
$('#row-edit-form').onsubmit=e=>{
 e.preventDefault();
 const row=rows.find(r=>r.id===editingRowId);if(!row)return;
 const name=$('#row-name').value.trim(),group=Number($('#row-group').value);
 if(!name||name.length>120){$('#row-edit-error').textContent='Informe um nome de até 120 caracteres.';return}
 if(!allowedRowGroups(row).includes(group)){$('#row-edit-error').textContent='Selecione uma categoria válida para esta conta.';return}
 const description=$('#row-description').value;if(description.length>2000){$('#row-edit-error').textContent='A descrição deve ter no máximo 2.000 caracteres.';return}changeRowGroup(row,group);row.name=name;row.description=description;row.hidden=$('#row-hidden').checked;
 const reopened=[];reopenRecurringMonths(row,reopened);$('#row-editor').close();render();toast(reopened.length?'Cadastro atualizado. Meses reabertos por pendências: '+reopened.map(periodLabel).join(', '):'Cadastro atualizado.');
};

// Restricted sums, evaluated in integer cents. Never execute user input as code.
function parseExpectedValue(input){
 const text=String(input).trim();
 if(!text)return {value:null,formula:null};
 if(text.length>500)throw Error('Use uma soma de até 500 caracteres.');
 const formula=text.startsWith('=')?text:null;
 const parts=(formula?text.slice(1):text).split('+');
 if(!formula&&parts.length>1)throw Error('Comece com = para calcular uma soma.');
 let cents=0;
 for(const part of parts){
  let number=part.trim();
  if(!/^(?:\d+(?:,\d{1,2})?|\d+\.\d{1,2}|\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)$/.test(number))throw Error('Confira a soma. Use apenas valores com até dois centavos separados por +. Ex.: =1500+250,50.');
  if(number.includes(',')||/^\d{1,3}(?:\.\d{3})+$/.test(number))number=number.replaceAll('.','').replace(',','.');
  const [whole,decimal='']=number.split('.');
  const term=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  if(!Number.isSafeInteger(term)||!Number.isSafeInteger(cents+term))throw Error('O valor informado é muito alto.');
  cents+=term;
 }
 return {value:cents/100,formula};
}
function previewExpectedValue(){
 const output=$('#value-result');
 try{const parsed=parseExpectedValue($('#value').value);output.textContent=parsed.value===null?'':`Resultado: ${fmt(parsed.value)}`;output.classList.remove('invalid')}
 catch(error){output.textContent=error.message;output.classList.add('invalid')}
}
$('#value').oninput=()=>{previewExpectedValue();fillAccountPartValues()};

function updateDueHelp(){
 $('#due-help').hidden=$('#due-scope').value!=='future';
}
$('#due-scope').onchange=updateDueHelp;

function applyDueEdit(previousDue){
 const {row,m,y}=active;
 const dueDates=row.dueDates??row.cardDueDates??[];
 if(draft.due===previousDue)return;
 delete draft.dueOverride;
 delete draft.cardDueOverride;
 if($('#due-scope').value!=='future'){
  if(!draft.due)draft.dueOverride=true;
  return;
 }
 const start=y*12+m;
 const [dueYear,dueMonth,day]=draft.due.split('-').map(Number);
 const offset=day?dueYear*12+dueMonth-1-start:0;
 row.dueDates=[...dueDates.filter(rule=>rule.start<start),{start,offset,day:day||null}];
 delete row.cardDueDates;

 for(const [k,entry] of Object.entries(records)){
  const [id,year,month]=k.split('-').map(Number);
  const period=year*12+month;
  if(id!==row.id||period<=start||entry.paid||entry.excluded||archived.has(period))continue;
  entry.due=day?recurringDue(period+offset,day):'';
  delete entry.dueOverride;
  delete entry.cardDueOverride;
 }
}

function recurrenceAt(row,period){return (row.recurrences||[]).find(rule=>period>=rule.start&&(rule.end===null||period<=rule.end))}
function recurringDue(period,day){const y=Math.floor(period/12),m=period%12;const last=new Date(y,m+1,0).getDate();return `${y}-${String(m+1).padStart(2,'0')}-${String(Math.min(day,last)).padStart(2,'0')}`}
function stopRecurrences(row,period){row.cardRecurrences=(row.cardRecurrences||[]).filter(r=>r.start<period).map(r=>({...r,end:r.end===null?period-1:Math.min(r.end,period-1)}));row.recurrences=(row.recurrences||[]).filter(r=>r.start<period).map(r=>({...r,end:r.end===null?period-1:Math.min(r.end,period-1)}))}
function reopenRecurringMonths(row,reopened){for(const period of [...archived]){const c=rec(row,period%12,Math.floor(period/12));if(row.group!==0&&exists(row,c)&&!c.paid){archived.delete(period);if(!reopened.includes(period))reopened.push(period)}}}
function periodInput(period){
 return period==null?'':`${Math.floor(period/12)}-${String(period%12+1).padStart(2,'0')}`;
}
function readEndMonth(value,start){
 if(!value)return null;
 const match=/^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
 const end=match?Number(match[1])*12+Number(match[2])-1:NaN;
 if(!Number.isSafeInteger(end)||end<start)throw Error('O último mês deve ser igual ou posterior ao mês inicial.');
 return end;
}
function updateRepeatEnd(){
 const monthly=$('#repeat-monthly'),end=$('#repeat-end-label');
 end.hidden=!(monthly.checked&&(!monthly.disabled||$('#repeat-scope').value==='future'));
}
$('#repeat-monthly').onchange=()=>{updateRepeatEnd();updateAccountParts()};
const maxAccountInstallments=420;
$('#account-parts').max=String(maxAccountInstallments);
$('#account-parts').oninput=updateAccountParts;
$('#account-parts-mode').onchange=updateAccountParts;
$('#repeat-scope').onchange=updateRepeatEnd;
function setupRepeatEditor(){
 const rule=recurrenceAt(active.row,active.y*12+active.m);
 $('#repeat-edit').hidden=active.row.group===7;
 $('#repeat-monthly').checked=!!rule;$('#repeat-monthly').disabled=!!rule;
 $('#repeat-scope').value='current';$('#repeat-scope-label').hidden=!rule;
 $('#repeat-end').value=periodInput(rule?.end);updateRepeatEnd();
 $('#repeat-help').textContent=rule?'O pagamento vale somente para este mês. Para encerrar a repetição, use Excluir e escolha este mês e os próximos.':'A repetição começa neste mês. Informe valor e vencimento; os próximos lançamentos ficam pendentes.';
}
function updateAccountParts(){
 const unavailable=active?.row.group===7||!active||!!draft?.installment||$('#repeat-monthly').checked;
 const input=$('#account-parts');
 input.disabled=unavailable;
 $('#account-parts-label').hidden=unavailable;
 if(unavailable)input.value='1';
 const count=Number(input.value);
 const multiple=!unavailable&&Number.isInteger(count)&&count>=2&&count<=maxAccountInstallments;
 const custom=multiple&&$('#account-parts-mode').value==='custom';
 $('#account-value-label').textContent=multiple?(custom?'Valor por parcela (R$)':'Valor total (R$)'):'Valor previsto (R$)';
 $('#account-parts-mode-label').hidden=!multiple;
 $('#account-parts-help').hidden=!multiple;
 $('#account-parts-help').textContent=custom
  ?'Os meses começam com o valor por parcela informado acima. Você pode ajustar cada mês.'
  :'Informe o valor total acima. Ele será dividido entre os meses selecionados.';
 $('#account-parts-custom').hidden=!custom;
 if(!custom)return;
 const start=active.y*12+active.m;
 const overrides=new Map();
 for(const field of document.querySelectorAll('#account-parts-fields input')){
  if(field.value&&field.value!==field.defaultValue)overrides.set(field.id,field.value);
 }
 $('#account-parts-fields').innerHTML=Array.from({length:count},(_,i)=>
  `<label>${i+1} de ${count} · ${periodLabel(start+i)}<input id="account-part-${i+1}" type="text" maxlength="500" inputmode="decimal"></label>`
 ).join('');
 fillAccountPartValues();
 for(const [id,value] of overrides){
  const field=$('#'+id);
  if(field)field.value=value;
 }
}
function fillAccountPartValues(){
 if($('#account-parts-custom').hidden)return;
 let amount='';
 try{
  const value=parseExpectedValue($('#value').value).value;
  if(value!==null)amount=value.toFixed(2).replace('.',',');
 }catch{ /* The value field already displays the validation error. */ }
 for(const field of document.querySelectorAll('#account-parts-fields input')){
  const inherited=!field.value||field.value===field.defaultValue;
  field.defaultValue=amount;
  if(inherited)field.value=amount;
 }
}
function prepareAccountInstallments(){
 const installments=Number($('#account-parts').value);
 const fail=message=>{$('#error').textContent=message;return null};
 if(installments===1)return [];
 if(!Number.isInteger(installments)||installments<2||installments>maxAccountInstallments)return fail(`Informe entre 1 e ${maxAccountInstallments} parcelas.`);
 const {row,m,y}=active,start=y*12+m;
 const cents=Math.round((draft.value??0)*100);
 const custom=$('#account-parts-mode').value==='custom';
 let amounts;
 if(custom){
  try{
   amounts=Array.from({length:installments},(_,i)=>{
    const value=$('#account-part-'+(i+1))?.value?.trim();
    const amount=value?Math.round((parseExpectedValue(value).value??0)*100):cents;
    if(!Number.isSafeInteger(amount)||amount<1)throw Error('Informe um valor de pelo menos R$ 0,01 para a parcela '+(i+1)+'.');
    return amount;
   });
  }catch(error){return fail(error.message)}
 }else{
  if(!Number.isSafeInteger(cents)||cents<installments)return fail('Informe um valor total de pelo menos R$ 0,01 por parcela.');
  amounts=Array.from({length:installments},(_,i)=>Math.floor(cents/installments)+(i<cents%installments?1:0));
 }
 if(draft.installment||$('#repeat-monthly').checked||rec(row,m,y).paid)return fail('Use um lançamento sem pagamento ou repetição para criar parcelas.');
 if(draft.due&&!draft.due.startsWith(periodInput(start)+'-'))return fail('Informe o primeiro vencimento dentro do mês selecionado.');
 if(draft.description.length>1985)return fail('Deixe espaço na descrição para a numeração das parcelas.');
 const description=draft.description;
 const day=draft.due?Number(draft.due.slice(-2)):null;
 const future=[];
 for(let offset=1;offset<installments;offset++){
  const period=start+offset,year=Math.floor(period/12),month=period%12,destination=key(row,month,year);
  const next=rec(row,month,year);
  if(Object.hasOwn(records,destination)||exists(row,next)||next.excluded){
   return fail('Já há um lançamento em '+periodLabel(period)+'. Nenhuma parcela foi criada.');
  }
  future.push({key:destination,period});
 }
 const entryFor=(offset,period)=>({
  value:amounts[offset]/100,
  valueFormula:null,
  description:(description?description+' · ':'')+(offset+1)+' de '+installments,
  due:day?recurringDue(period,day):'',
  installment:{part:offset+1,parts:installments}
 });
 Object.assign(draft,entryFor(0,start));
 return future.map((item,index)=>({...item,entry:{...blank(),...entryFor(index+1,item.period)}}));
}
function applyRepeatEdit(){
 const row=active.row,period=active.y*12+active.m,old=recurrenceAt(row,period);
 const future=old?$('#repeat-scope').value==='future':$('#repeat-monthly').checked;
 if(!future)return true;
 if(draft.value===null||(!old&&!draft.due.startsWith(periodInput(period)+'-'))){$('#error').textContent='Para repetir, informe o valor e um vencimento dentro do mês selecionado.';return false}
 const day=old?.day??Number(draft.due.slice(-2));
 let end;
 try{end=readEndMonth($('#repeat-end').value,period)}catch(error){$('#error').textContent=error.message;return false}
 row.recurrences=(row.recurrences||[]).filter(rule=>rule.start<period).map(rule=>({...rule,end:rule.end===null?period-1:Math.min(rule.end,period-1)}));
 row.recurrences.push({start:period,end,value:draft.value,formula:draft.valueFormula,description:draft.description,day,dueDateStart:old?old.dueDateStart:period});
 if(old&&old.end===end)for(const [k,entry] of Object.entries(records)){
  const [id,y,m]=k.split('-').map(Number);
  const month=y*12+m;
  if(id!==row.id||month<=period||(end!==null&&month>end)||entry.paid||entry.excluded||entry.installment||archived.has(month))continue;
  entry.value=draft.value;
  entry.valueFormula=draft.valueFormula;
  entry.description=draft.description;
 }
 return true;
}

function resetPurchaseForm(){
  $('#purchaseTitle').value='';
  $('#purchaseValue').value='';
  $('#parts').value='1';
  $('#purchase-fixed').checked=false;
  $('#purchase-end').value='';
  purchaseRepeatControl();
}
function purchaseRepeatControl(){const fixed=$('#purchase-fixed').checked;$('#parts').disabled=fixed;$('#parts-label').hidden=fixed;$('#purchase-end-label').hidden=!fixed;$('#buy').textContent=fixed?'Adicionar cobrança fixa':'Adicionar compra e parcelas'}
$('#purchase-fixed').onchange=purchaseRepeatControl;

let purchaseEditIndex=null;
function openPurchaseEdit(index){
 const p=draft?.purchases[index];if(!p)return;
 purchaseEditIndex=index;
 $('#purchase-edit-name').value=p.title;$('#purchase-edit-amount').value=p.cents/100;
 $('#purchase-edit-info').textContent=p.recurring||p.parts>1?'Informe o valor desta parcela ou cobrança mensal.':'Informe o valor de cada parcela ou mensalidade. As próximas começam na fatura seguinte.';
 $('#purchase-edit-kind').value='single';$('#purchase-edit-parts').value='2';
 $('#purchase-edit-scope').value='current';$('#purchase-edit-scope-label').hidden=!(p.recurring||p.parts>1);
 const start=active.y*12+active.m;
 const rule=[...(draft.pendingCardRules||[]),...(active.row.cardRecurrences||[])].find(rule=>rule.id===p.group&&rule.start<=start&&(rule.end===null||start<=rule.end));
 $('#purchase-edit-end').value=periodInput(rule?.end);updatePurchaseEditEnd();
 $('#purchase-edit-error').textContent='';
 $('#purchase-editor').showModal();
}
function updatePurchaseEditEnd(){
 const purchase=draft?.purchases[purchaseEditIndex];
 const convertible=!!purchase&&!purchase.recurring&&purchase.parts===1;
 const type=$('#purchase-edit-kind').value;
 $('#purchase-edit-kind-label').hidden=!convertible;
 const installments=convertible&&type==='installments';
 $('#purchase-edit-parts-label').hidden=!installments;
 $('#purchase-edit-parts').disabled=!installments;
 const recurring=!!purchase?.recurring&&$('#purchase-edit-scope').value==='future';
 $('#purchase-edit-end-label').hidden=!(recurring||convertible&&type==='monthly');
}
$('#purchase-edit-scope').onchange=updatePurchaseEditEnd;
$('#purchase-edit-kind').onchange=updatePurchaseEditEnd;
$('#purchase-edit-cancel').onclick=()=>$('#purchase-editor').close();
$('#purchase-edit-form').onsubmit=e=>{
 e.preventDefault();
 const p=draft?.purchases[purchaseEditIndex];if(!p)return;
 const title=$('#purchase-edit-name').value.trim(),value=Number($('#purchase-edit-amount').value),cents=Math.round(value*100);
 if(!title||!Number.isFinite(value)||!Number.isSafeInteger(cents)||cents<1){$('#purchase-edit-error').textContent='Informe a descrição e um valor maior que zero.';return}
 const future=$('#purchase-edit-scope').value==='future'&&(p.recurring||p.parts>1);
 const type=!p.recurring&&p.parts===1?$('#purchase-edit-kind').value:'single';
 const installmentCount=Number($('#purchase-edit-parts').value);
 if(type==='installments'&&(!Number.isInteger(installmentCount)||installmentCount<2||installmentCount>48)){
  $('#purchase-edit-error').textContent='Informe entre 2 e 48 parcelas.';return;
 }
 let end;
 if(type==='monthly'||future&&p.recurring){
  try{end=readEndMonth($('#purchase-edit-end').value,active.y*12+active.m)}catch(error){$('#purchase-edit-error').textContent=error.message;return}
 }
 if(p.title!==title||p.cents!==cents)delete p.checked;
 p.title=title;p.cents=cents;
 if(type==='installments'){
  p.group=crypto.randomUUID();
  p.parts=installmentCount;
  const planned=draft.future??=[];
  for(let offset=1;offset<installmentCount;offset++){
   planned.push({title,cents,group:p.group,part:offset+1,parts:installmentCount,offset});
  }
 }
 if(type==='monthly'){
  p.group=crypto.randomUUID();
  p.recurring=true;
  (draft.pendingCardRules??=[]).push({id:p.group,title,cents,start:active.y*12+active.m,end});
 }
 if(future){
  (draft.purchaseOperations??=[]).push({group:p.group,title,cents,recurring:p.recurring,end});
  if(draft.future)draft.future=draft.future.map(x=>x.group===p.group?{...x,title,cents}:x);
 }
 $('#purchase-editor').close();bill();toast('Alteração preparada. Clique em Salvar alterações na fatura para confirmar.');
};
function applyPurchaseOperations(){
 const cutoff=active.y*12+active.m,row=active.row;
 for(const op of draft.purchaseOperations||[]){
  for(const [k,c] of Object.entries(records)){
   const [id,y,m]=k.split('-').map(Number),period=y*12+m;
   if(id!==row.id||period<=cutoff||c.paid&&(op.remove||op.recurring)||op.recurring&&op.end!=null&&period>op.end)continue;
   c.purchases=op.remove
    ?c.purchases.filter(p=>p.group!==op.group)
    :c.purchases.map(p=>p.group===op.group?{...p,title:op.title,cents:op.cents,checked:p.title===op.title&&p.cents===op.cents&&p.checked}:p);
  }
  const next=[];
  for(const rule of row.cardRecurrences||[]){
   if(rule.id!==op.group||(rule.end!==null&&rule.end<cutoff)){next.push(rule);continue}
   if(rule.start<cutoff)next.push({...rule,end:cutoff-1});
   if(!op.remove)next.push({...rule,start:Math.max(cutoff,rule.start),title:op.title,cents:op.cents,end:op.end===undefined?rule.end:op.end});
  }
  row.cardRecurrences=next;
 }
}
