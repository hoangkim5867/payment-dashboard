'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
// Handler regression tests inject the atomic commit boundary, not the old batch-only writer.
function installAtomicHandlerMock(ctx,{prepareFail=false}={}){
 ctx.allContracts=[];
 ctx.updatePaymentReviewFromContractCache=()=>{};
 ctx.prepareAtomicExcelMasters=async()=>{if(prepareFail)throw Error('Injected contract lookup failure');return new Map()};
 ctx.commitAtomicExcelChunk=async(rows,map,importBatchId)=>{
  const batch=ctx.writeBatch(),audit=[];
  for(const item of rows){
   const payment={...item.data,createdByUid:ctx.currentAuthUser.uid,importBatchId};
   const ref=ctx.doc(ctx.paymentsRef);batch.set(ref,payment);
   audit.push({payment:{...payment,id:ref.id},crossMonthDuplicate:item.crossMonthDuplicate});
  }
  await batch.commit();
  return {audit,added:0,updated:0,unchanged:0,updateDetails:[],masters:[]};
 };
}
for(const page of ['payment.html','payment-mobile-renderer.html'])for(const failChunk of [1,2,0,'contract','audit','vendor','refresh','local'])test(page+' actual import handler recovery, scenario '+failChunk,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8'),start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 assert(start>0&&end>start);let handler,chunk=0,committed=[],logs=[],alerts=[],refresh=0,undo=0,closed=0;
 const n=typeof failChunk==='string'?15:850,area={value:'test'};
 const stored=new Map(),button={textContent:'Import',disabled:false,addEventListener:(event,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelPreviewReusedDuplicateHistory:false,excelImportConfirmInProgress:false,excelImportPreviewGeneration:1,excelImportInputSignature:()=> 'unchanged',pasteExcelModal:{classList:{contains:()=>true}},excelImportRows:Array.from({length:n},(_,i)=>({errors:[],warnings:[],data:{amount:i,paymentMonth:'2026-10',paymentType:failChunk==='vendor'?'other':'normal',company:'Test Vendor'}})),
 requestCrossMonthImportDecision:async()=>true,markCrossMonthImportsAsSupplemental:()=>{},t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'test-staff',email:'test@example.invalid'},
 db:{},paymentsRef:{},doc:()=>({id:'test-'+Math.random()}),serverTimestamp:()=>({serverTime:true}),lastImportBatchId:'',localStorage:{setItem:(k,v)=>{if(failChunk==='local')throw Error('Injected storage failure');stored.set(k,v)}},updateUndoImportButton:()=>undo++,
 writeBatch:()=>{const staged=[];return {set:(ref,data)=>staged.push(data),commit:async()=>{chunk++;if(chunk===failChunk)throw Error('Injected chunk failure');committed.push(...staged)}}},
 logActivity:async(...args)=>{if(failChunk==='audit'&&args[0]==='ADD')throw Error('Injected audit failure');logs.push(args)},loadPayments:async()=>{refresh++;if(failChunk==='refresh')throw Error('Injected refresh failure')},importDefaultMonth:{value:'2026-10'},CURRENT_MONTH:'2026-10',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},
 upsertVendor:async()=>{if(failChunk==='vendor')throw Error('Injected vendor failure')},syncImportedPaymentsToContracts:async()=>{if(failChunk==='contract')throw Error('Injected contract failure');return {added:0,updated:0,unchanged:0,updateDetails:[]}},contractMasterSyncDetailsText:()=>'',excelPasteArea:area,closeExcelPasteImportModal:()=>closed++};
 installAtomicHandlerMock(ctx,{prepareFail:failChunk==='contract'});
 vm.runInNewContext(html.slice(start,end),ctx);await handler();assert.equal(button.disabled,false);assert.equal(button.textContent,'Import');
 if(failChunk===1||failChunk==='contract'){assert.equal(committed.length,0);assert.equal(stored.size,0);assert(!alerts[0].includes('Saved'));}
 else if(failChunk===2){assert.equal(committed.length,150);assert.equal(stored.get('paymentHistoryLastImportBatchId'),committed[0].importBatchId);assert(alerts[0].includes('Saved 150 rows'));assert(logs.some(x=>x[0]==='IMPORT_PARTIAL'));assert(refresh>0&&undo>0);assert.equal(area.value,'');assert(closed>0);}
 else if(typeof failChunk==='string'){assert.equal(committed.length,15);assert.equal(alerts.length,1);assert(alerts[0].includes('All 15 payment rows were saved'));assert(alerts[0].includes('Do not import again'));assert(logs.some(x=>x[0]==='IMPORT_POST_SAVE_WARNING'&&x[2].includes('committed=15; total=15; stage='+failChunk)));assert(!logs.some(x=>x[0]==='IMPORT_PARTIAL'));assert.equal(area.value,'');assert(closed>0);assert(undo>0);}
 else{assert.equal(committed.length,850);assert.equal(logs.filter(x=>x[0]==='ADD').length,850);assert.equal(new Set(committed.map(x=>x.importBatchId)).size,1);}
 assert(committed.every(x=>x.createdByUid==='test-staff'));
});

for(const page of ['payment.html','payment-mobile-renderer.html'])test(page+' import summary localized and legacy safe',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('function activityDetailText(item){'),end=html.indexOf('\n    if(String(item?.action',start);
 assert(start>0&&end>start);
 for(const currentLanguage of ['vi','zh','en']){
  const f=vm.runInNewContext('('+html.slice(start,end)+'\n})',{currentLanguage});
  const legacy=f({action:'IMPORT_PARTIAL',detail:'Batch=IMP-example; committed=15'});
  const newer=f({action:'IMPORT_POST_SAVE_WARNING',detail:'Batch=IMP-example; committed=15; total=15; stage=contract; code=permission-denied'});
  assert(legacy.includes('15')&&!legacy.includes('IMP-example'));assert(newer.includes('15/15')&&!newer.includes('IMP-example'));
 }
 assert(html.includes('(isExcelExport || isPlanReviewCommit || isImportSummary)'));
});

for(const page of ['payment.html','payment-mobile-renderer.html'])test(page+' exact outstanding duplicates distinguish valid instalments',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('function findExactOutstandingImportDuplicate('),end=html.indexOf('function findSameMonthDuplicateImport(',start);
 assert(start>0&&end>start);
 const ctx={normalize:v=>String(v??'').trim().toLowerCase(),paymentContractKey:(p,c)=>[p,c].map(v=>String(v).replace(/\s/g,'').toLowerCase()).join('|'),isPaymentPaid:p=>!!p.paid,isPaymentCancelled:p=>!!p.cancelled,isPaymentCarriedForward:p=>!!p.carried,currentLanguage:'vi'};
 vm.runInNewContext(html.slice(start,end),ctx);
 const d={paymentMonth:'2026-12',project:'EATON PARK P1',contractNo:'SUPL-016',ipcNo:'IPC008',amount:46192000};
 for(const [p,expected] of [[d,true],[{...d,project:'EATONPARKP1',amount:'46192000'},true],[{...d,amount:1},false],[{...d,paid:true},false],[{...d,deleted:true},false],[{...d,cancelled:true},false],[{...d,carried:true},false],[{...d,paymentMonth:'2026-11'},false],[{...d,ipcNo:'IPC009'},false],[{...d,contractNo:'SUPL-999'},false]]){
  assert.equal(!!ctx.findExactOutstandingImportDuplicate(d,[p]),expected);
 }
 assert(ctx.findExactOutstandingImportDuplicate(d,[{...d,paid:true},d]));
 assert(!ctx.findExactOutstandingImportDuplicate({...d,amount:''},[d]));
});

for(const page of ['payment.html','payment-mobile-renderer.html'])for(const scenario of ['all_blocked','mixed','cancel','other_error','contract_review','legitimate'])test(page+' exact duplicate import guard '+scenario,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8'),start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 let handler,committed=[],alerts=[],prompts=[],supplemental=[];
 const rows=Array.from({length:15},(_,i)=>({errors:[],warnings:[],data:{amount:i+1,paymentMonth:'2026-12'},exactOutstandingDuplicate:scenario==='all_blocked'||(scenario!=='legitimate'&&i<5)?{id:'old-'+i}:null}));
 if(scenario==='other_error')rows[10].errors.push('invalid');
 if(scenario==='contract_review')rows[10].warnings.push('review');
 if(scenario==='legitimate')rows[1].crossMonthDuplicate={id:'paid'};
 const button={textContent:'Import',disabled:false,addEventListener:(event,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelPreviewReusedDuplicateHistory:false,excelImportConfirmInProgress:false,excelImportPreviewGeneration:1,excelImportInputSignature:()=> 'unchanged',pasteExcelModal:{classList:{contains:()=>true}},excelImportRows:rows,
 requestCrossMonthImportDecision:async rows=>{supplemental.push(...rows);return true},markCrossMonthImportsAsSupplemental:()=>{},t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'staff'},db:{},paymentsRef:{},doc:()=>({id:'new'}),serverTimestamp:()=>({}),lastImportBatchId:'',localStorage:{setItem:()=>{}},updateUndoImportButton:()=>{},writeBatch:()=>{const staged=[];return{set:(r,d)=>staged.push(d),commit:async()=>committed.push(...staged)}},logActivity:async()=>{},loadPayments:async()=>{},importDefaultMonth:{value:'2026-12'},CURRENT_MONTH:'2026-12',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},upsertVendor:async()=>{},syncImportedPaymentsToContracts:async()=>({added:0,updated:0,unchanged:0}),contractMasterSyncDetailsText:()=>'',excelPasteArea:{value:'test'},closeExcelPasteImportModal:()=>{},exactOutstandingImportMessage:n=>n+' duplicates',window:{confirm:m=>{prompts.push(m);return scenario!=='cancel'}}};
 installAtomicHandlerMock(ctx);
 vm.runInNewContext(html.slice(start,end),ctx);await handler();
 const expected=scenario==='mixed'?10:scenario==='legitimate'?15:0;
 assert.equal(committed.length,expected);assert.equal(supplemental.length,expected);
 if(scenario==='mixed'){assert.equal(prompts.length,1);assert(committed.every(d=>d.amount>5));}
 if(scenario==='cancel')assert.equal(prompts.length,1);
 if(['all_blocked','other_error','contract_review','legitimate'].includes(scenario))assert.equal(prompts.length,0);
});

for(const page of ['payment.html','payment-mobile-renderer.html'])for(const scenario of ['different amount','same amount','new warning','cancel','invalid row','lookup failure','changed amount','vanished warning','edited input','closed dialog','new exact duplicate'])test(page+' supplemental IPC fresh confirmation: '+scenario,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 const hs=html.indexOf('function excelImportReviewSignature('),he=html.indexOf('\n}',hs)+2;
 const row={rowNumber:1,errors:[],warnings:[],data:{project:'EATON',contractNo:'C-1',ipcNo:'IPC003',amount:97009729,paymentMonth:'2026-12'},crossMonthDuplicate:{paymentMonth:'2026-05',amount:scenario==='same amount'?97009729:518271156}};
 if(scenario==='new warning')row.crossMonthDuplicate=null;
 const fresh=JSON.parse(JSON.stringify(row));
 fresh.crossMonthDuplicate={paymentMonth:'2026-05',amount:scenario==='same amount'?97009729:518271156,updatedAt:{seconds:99}};
 if(scenario==='invalid row')fresh.errors=['duplicate pasted row'];
 if(scenario==='new exact duplicate')fresh.exactOutstandingDuplicate={id:'already-saved'};
 if(scenario==='changed amount')fresh.data.amount=100;
 if(scenario==='vanished warning')fresh.crossMonthDuplicate=null;
 let handler,shown=true,input='original',dialogs=0,committed=0,marked=0,alerts=[];
 const button={disabled:false,textContent:'Import',addEventListener:(_,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelImportConfirmInProgress:false,excelImportPreviewGeneration:1,excelImportInputSignature:()=>input,pasteExcelModal:{classList:{contains:()=>shown}},excelPreviewReusedDuplicateHistory:false,PAYMENT_INDEX_V2_QUERY_CODE_ENABLED:true,importDuplicateHistoryLoaded:false,excelImportRows:[row],
 renderExcelImportPreview:async()=>{ctx.excelImportPreviewGeneration++;ctx.excelImportRows=[fresh];if(scenario==='edited input')input='edited';return scenario!=='lookup failure';},
 requestCrossMonthImportDecision:async rows=>{dialogs++;assert.equal(rows[0].crossMonthDuplicate.amount,fresh.crossMonthDuplicate.amount);if(scenario==='closed dialog')shown=false;return scenario!=='cancel';},
 markCrossMonthImportsAsSupplemental:()=>marked++,t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'test',email:''},db:{},paymentsRef:{},doc:()=>({id:'new'}),serverTimestamp:()=>({}),lastImportBatchId:'',localStorage:{setItem:()=>{}},updateUndoImportButton:()=>{},
 writeBatch:()=>({set:()=>{},commit:async()=>committed++}),logActivity:async()=>{},loadPayments:async()=>{},importDefaultMonth:{value:'2026-12'},CURRENT_MONTH:'2026-12',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},upsertVendor:async()=>{},syncImportedPaymentsToContracts:async()=>({added:0,updated:0,unchanged:0,updateDetails:[]}),contractMasterSyncDetailsText:()=>'',excelPasteArea:{value:'test'},closeExcelPasteImportModal:()=>{shown=false;}};
 installAtomicHandlerMock(ctx);
 vm.runInNewContext(html.slice(hs,he)+'\n'+html.slice(start,end),ctx);
 await handler();
 const allowed=['different amount','same amount','new warning'].includes(scenario);
 assert.equal(committed,allowed?1:0);assert.equal(marked,allowed?1:0);
 assert.equal(dialogs,['different amount','same amount','new warning','cancel','closed dialog'].includes(scenario)?1:0);
 assert.equal(ctx.excelImportConfirmInProgress,false);
});

for(const page of ['payment.html','payment-mobile-renderer.html'])test(page+' manual new contract validation, canonical identity and atomic creation',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('function ncText(key)'),end=html.indexOf('\nncBind();',start);
 assert(start>0&&end>start);
 const controls={repairPaymentContractBtn:{addEventListener:()=>{}}};
 const docs=new Map(),pending=[],records=[];
 const ctx={currentLanguage:'en',allContracts:[],allVendors:[],document:{getElementById:id=>controls[id.replace('newPaymentContract','')]},crypto:require('node:crypto').webcrypto,TextEncoder,Uint8Array,contractsRef:{path:'contracts'},paymentsRef:{path:'payments'},db:{},currentOperatorName:'Staff',currentAuthUser:{uid:'staff'},normalize:x=>String(x||'').trim().toLowerCase(),normalizeSmartContractNo:x=>String(x||'').toLowerCase().replace(/[^a-z0-9]/g,''),paymentContractKey:(p,c)=>String(p).toLowerCase()+'||'+String(c).toLowerCase().replace(/[^a-z0-9]/g,''),serverTimestamp:()=>1,
 doc:(collection,id)=>({id:id||'pay-'+records.length,path:collection.path+'/'+(id||'pay-'+records.length)}),
 runTransaction:async(db,callback)=>{const ops=[];await callback({get:async ref=>({exists:()=>docs.has(ref.path)}),set:(ref,data)=>ops.push([ref,data])});for(const [ref,data]of ops){docs.set(ref.path,data);records.push(ref.path)}}
 };
 vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const data={project:'EATON',contractNo:'C-NEW-001',company:'Supplier',bankAccount:'12345678',contractName:'Work',costType:'材料款',contractType:'材料-001',personInCharge:'Staff',ipcNo:'IPC001',amount:500};
 assert.doesNotThrow(()=>ctx.ncValidate(data));
 ctx.ncVendorAccounts=()=>["12345678"];
 ctx.findPossibleContractMasterMatch=()=>null;
 ctx.normalizeSmartProject=ctx.normalize;
 ctx.normalizeSmartText=ctx.normalize;
 const prefixRows=[{project:"CR5-1B",contractNo:"CSCECVN-S.E.A-CR5-1B-MEP-LAB-001"},{project:"CR5-1B",contractNo:"CSCECVN-S.E.A-CR5-1B-MEP-SUPL-003"},{project:"PHU HUNG",contractNo:"CSCECVN-S.E.A-PH-MEP-ADM-004"}];
 assert.equal(ctx.ncProjectContractPrefix("CR5-1B",prefixRows),"CSCECVN-S.E.A-CR5-1B-MEP-");
 assert.equal(ctx.ncProjectContractPrefix("PHU HUNG",prefixRows),"CSCECVN-S.E.A-PH-MEP-");
 assert.equal(ctx.ncProjectContractPrefix("unknown",prefixRows),"");
 assert.equal(ctx.ncProjectContractPrefix("CR5-1B",[...prefixRows,{project:"CR5-1B",contractNo:"CSCECVN-S.E.A-OTHER-MEP-LAB-002"}]),"");
 assert.throws(()=>ctx.ncValidate({...data,contractNo:"CSCECVN-S.E.A-PH-MEP-",costType:"其他 / 待分类",contractType:""}),/actual contract number/);
 assert.throws(()=>ctx.ncValidate({...data,contractNo:"CSCECVN-S.E.A-PH-MEP-LAB-",costType:"其他 / 待分类",contractType:""}),/actual contract number/);
 ctx.importBankAccountDigits=x=>String(x||"").replace(/\D/g,"");
 assert.equal(ctx.ncWarnings({...data,bankAccount:""}).length,0);
 assert.equal(ctx.ncWarnings(data).length,0);
 assert.match(ctx.ncWarnings({...data,bankAccount:"87654321"})[0],/account differs/);
 assert.doesNotMatch(html,/newPaymentContractChecked|ncEl\("Checked"\)/);
 assert.match(html,/if\(!confirm\(summary\)\)return null;/);
 assert.match(html,/newContractFormSignature!==ncSaveSignature\(\)/);
 assert.throws(()=>ctx.ncValidate({...data,contractNo:''}),/actual contract number/);
 ctx.ncValidate(data);
 assert.deepEqual(Array.from(ctx.ncCostTypes()),['分包款','材料款','劳务款','机械款','设计费','租赁费','其他直接费','间接费','其他 / 待分类']);
 assert.equal(ctx.ncDeriveContractType('分包款','CSCECVN-SUPB-002'),'分包-002');
 assert.equal(ctx.ncDeriveContractType('分包款','CSCECVN-SUBP-002'),'分包-002');
 assert.equal(ctx.ncDeriveContractType('材料款','CSCECVN-SUPL-042'),'材料-042');
 assert.equal(ctx.ncDeriveContractType('劳务款','CSCECVN-LAB-006'),'劳务-006');
 assert.equal(ctx.ncDeriveContractType('机械款','CSCECVN-MECH-002'),'机械-002');
 assert.equal(ctx.ncDeriveContractType('设计费','CSCECVN-DES-003'),'设计-003');
 assert.equal(ctx.ncDeriveContractType('材料款','CSCECVN-SUPL-'),'');
 ctx.ncValidate({...data,contractType:'自定义-001'});
 assert.throws(()=>ctx.ncValidate({...data,contractType:''}),/Enter the contract type/);
 ctx.ncValidate({...data,costType:'其他 / 待分类',contractType:''});
 assert.equal(ctx.ncDeriveContractType('租赁费','CSCECVN-ADM-004','租赁办公室集装箱'),'临建费-004');
 assert.equal(ctx.ncDeriveContractType('间接费','CSCECVN-ADM-002','租集装箱库房'),'临建费-002');
 assert.equal(ctx.ncDeriveContractType('其他 / 待分类','CSCECVN-ADM-004','办公室集装箱'),'');
 const ref=await ctx.paymentCreatedContractRef(data),alias=await ctx.paymentCreatedContractRef({...data,contractNo:'c new 001'});
 assert.equal(ref.id,alias.id);assert.match(ref.id,/^payment-new-[0-9a-f]{64}$/);
 const master=ctx.buildPaymentCreatedContract(data);assert.equal(master.source,'payment_excel_paste');assert.equal(master.createdByUid,'staff');assert.equal(master.contractReviewed,undefined);
 ctx.updatePaymentReviewFromContractCache=()=>{};
 const pay=await ctx.ncWritePayment(ref,{...data,contractId:ref.id});assert.equal(docs.get(pay.path).contractId,ref.id);assert.equal(docs.get(ref.path).company,'Supplier');assert.equal(records.length,2);
 await assert.rejects(()=>ctx.ncWritePayment(ref,{...data,contractId:ref.id}),/already exists/);assert.equal(records.length,2);
 assert.throws(()=>ctx.ncValidate({...data,contractNo:'c new 001'}),/already exists/);
});
test('Contract Master pending review fingerprint changes only when material information changes',async()=>{
 const ctx=await import('../../site/assets/js/payment-review-order.mjs');
 const row={id:'payment-new-a',source:'payment_excel_paste',project:'EATON',contractNo:'C1',bankAccount:'123',personInCharge:'Staff'};
 assert.equal(ctx.contractReviewState(row),'pending');assert.equal(ctx.contractReviewState({...row,id:'old'}),'');
 const checked={...row,contractReviewed:true,contractReviewFingerprint:ctx.contractReviewFingerprint(row)};
 assert.equal(ctx.contractReviewState(checked),'reviewed');assert.equal(ctx.contractReviewState({...checked,bankAccount:'456'}),'pending'); const pending={...checked,costType:'其他 / 待分类'}; pending.contractReviewFingerprint=ctx.contractReviewFingerprint(pending); assert.equal(ctx.contractReviewState(pending),'pending');assert.equal(ctx.contractReviewState({...checked,personInCharge:'Someone'}),'reviewed');
});

for(const page of ['payment.html','payment-mobile-renderer.html'])test(page+' atomic import master creation, duplicate identity and rollback',async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('async function prepareAtomicExcelMasters('),end=html.indexOf('async function syncImportedPaymentsToContracts(',start);
 assert(start>0&&end>start);
 const docs=new Map();let sequence=0,fail=false,queries=0,transactions=0,batches=0;
 const normalize=x=>String(x||'').trim().toLowerCase();
 const key=(p,c)=>normalize(p)+'||'+normalize(c).replace(/[^a-z0-9]/g,'');
 const snap=(ref)=>({exists:()=>docs.has(ref.path),data:()=>docs.get(ref.path)});
 const writer=()=>{const ops=[];return {ops,set:(ref,data)=>ops.push([ref,data]),update:(ref,data)=>ops.push([ref,{...docs.get(ref.path),...data}])};};
 const commit=ops=>{if(fail)throw Error('Injected atomic commit failure');for(const [ref,data]of ops)docs.set(ref.path,data);};
 const ctx={Map,Set,normalize,paymentContractKey:key,contractsRef:{path:'contracts'},paymentsRef:{path:'payments'},db:{},currentAuthUser:{uid:'staff',email:''},currentOperatorName:'Staff',serverTimestamp:()=>1,t:k=>k,editMasterCopy:k=>k,
 doc:(col,id)=>({id:id||'p'+(++sequence),path:col.path+'/'+(id||'p'+sequence)}),
 paymentCreatedContractRef:async d=>({id:'payment-new-'+key(d.project,d.contractNo),path:'contracts/payment-new-'+key(d.project,d.contractNo)}),
 buildPaymentCreatedContract:d=>({...d,source:'payment_excel_paste',contractReviewPending:true}),
 contractReviewPatch:(old,patch)=>Object.keys(patch).some(k=>['company','bankAccount','contractName','costType','contractType'].includes(k))&&old.source==='payment_excel_paste'?{contractReviewPending:true}:{},
 freshPaymentMasters:async projects=>{queries++;return [...docs].filter(([p,d])=>p.startsWith('contracts/')&&projects.includes(d.project)).map(([p,d])=>({...d,id:p.slice(10)}));},
 runTransaction:async(db,fn)=>{transactions++;const w=writer();let writes=false;const result=await fn({get:async ref=>{assert(!writes,'all reads before writes');return snap(ref)},set:(...args)=>{writes=true;w.set(...args)},update:(...args)=>{writes=true;w.update(...args)}});commit(w.ops);return result;},
 writeBatch:()=>{batches++;const w=writer();return {...w,commit:async()=>commit(w.ops)}}
 };
 vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const row={data:{paymentType:'contract',project:'H14-3',contractNo:'C-025',company:'DNP',contractName:'Work',costType:'材料款',bankAccount:'123',contractType:'材料-025',amount:147162947,__newContractMaster:true}};
 const rows=[row,{data:{...row.data,ipcNo:'IPC002',amount:1}}];
 const map=await ctx.prepareAtomicExcelMasters(rows);assert.equal(queries,1);
 const result=await ctx.commitAtomicExcelChunk(rows,map,'B1');
 assert.equal(result.added,1);assert.equal(result.audit.length,2);
 assert.equal(docs.size,3);assert.equal(result.audit[0].payment.contractId,result.audit[1].payment.contractId);
 assert.equal(docs.get('contracts/'+result.audit[0].payment.contractId).contractReviewPending,true);
 assert.equal(result.audit[0].payment.__newContractMaster,undefined);
 const next=await ctx.commitAtomicExcelChunk([row],map,'B2');assert.equal(next.added,0);assert.equal(docs.size,4);
 assert.equal(next.audit[0].payment.contractId,result.audit[0].payment.contractId);
 const before=docs.size;fail=true;
 await assert.rejects(()=>ctx.commitAtomicExcelChunk([{data:{...row.data,contractNo:'C-999'}}],map,'B3'),/atomic commit failure/);
 assert.equal(docs.size,before);assert(!map.has(key('H14-3','C-999')));
 fail=false;
 const mep=[{data:{paymentType:'other',project:'H14-3',contractNo:'MEP-001',amount:1}}];
 const empty=await ctx.prepareAtomicExcelMasters(mep);assert.equal(queries,1);
 await ctx.commitAtomicExcelChunk(mep,empty,'MEP');assert.equal(batches,1);assert.equal(transactions,3);
});
