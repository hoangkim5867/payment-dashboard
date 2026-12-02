'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
for(const page of ['payment.html','payment-mobile-renderer.html'])for(const failChunk of [1,2,0])test(page+' actual import handler recovery, failed chunk '+failChunk,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8'),start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 assert(start>0&&end>start);let handler,chunk=0,committed=[],logs=[],alerts=[],refresh=0,undo=0;
 const stored=new Map(),button={textContent:'Import',disabled:false,addEventListener:(event,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelPreviewReusedDuplicateHistory:false,excelImportConfirmInProgress:false,excelImportPreviewGeneration:1,excelImportInputSignature:()=> 'unchanged',pasteExcelModal:{classList:{contains:()=>true}},excelImportRows:Array.from({length:850},(_,i)=>({errors:[],warnings:[],data:{amount:i,paymentMonth:'2026-10'}})),
 requestCrossMonthImportDecision:async()=>true,markCrossMonthImportsAsSupplemental:()=>{},t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'test-staff',email:'test@example.invalid'},
 db:{},paymentsRef:{},doc:()=>({id:'test-'+Math.random()}),serverTimestamp:()=>({serverTime:true}),lastImportBatchId:'',localStorage:{setItem:(k,v)=>stored.set(k,v)},updateUndoImportButton:()=>undo++,
 writeBatch:()=>{const staged=[];return {set:(ref,data)=>staged.push(data),commit:async()=>{chunk++;if(chunk===failChunk)throw Error('Injected chunk failure');committed.push(...staged)}}},
 logActivity:async(...args)=>logs.push(args),loadPayments:async()=>refresh++,importDefaultMonth:{value:'2026-10'},CURRENT_MONTH:'2026-10',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},
 upsertVendor:async()=>{},syncImportedPaymentsToContracts:async()=>({added:0,updated:0,unchanged:0,updateDetails:[]}),contractMasterSyncDetailsText:()=>'',excelPasteArea:{value:'test'},closeExcelPasteImportModal:()=>{}};
 vm.runInNewContext(html.slice(start,end),ctx);await handler();assert.equal(button.disabled,false);assert.equal(button.textContent,'Import');
 if(failChunk===1){assert.equal(committed.length,0);assert.equal(stored.size,0);assert(!alerts[0].includes('Saved'));}
 else if(failChunk===2){assert.equal(committed.length,400);assert.equal(stored.get('paymentHistoryLastImportBatchId'),committed[0].importBatchId);assert(alerts[0].includes('Saved 400 rows'));assert(logs.some(x=>x[0]==='IMPORT_PARTIAL'));assert(refresh>0&&undo>0);}
 else{assert.equal(committed.length,850);assert.equal(logs.filter(x=>x[0]==='ADD').length,850);assert.equal(new Set(committed.map(x=>x.importBatchId)).size,1);}
 assert(committed.every(x=>x.createdByUid==='test-staff'));
});

for(const page of ['payment.html','payment-mobile-renderer.html'])for(const scenario of ['different amount','same amount','new warning','cancel','invalid row','lookup failure','changed amount','vanished warning','edited input','closed dialog'])test(page+' supplemental IPC fresh confirmation: '+scenario,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8');
 const start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 const hs=html.indexOf('function excelImportReviewSignature('),he=html.indexOf('\n}',hs)+2;
 const row={rowNumber:1,errors:[],warnings:[],data:{project:'EATON',contractNo:'C-1',ipcNo:'IPC003',amount:97009729,paymentMonth:'2026-12'},crossMonthDuplicate:{paymentMonth:'2026-05',amount:scenario==='same amount'?97009729:518271156}};
 if(scenario==='new warning')row.crossMonthDuplicate=null;
 const fresh=JSON.parse(JSON.stringify(row));
 fresh.crossMonthDuplicate={paymentMonth:'2026-05',amount:scenario==='same amount'?97009729:518271156,updatedAt:{seconds:99}};
 if(scenario==='invalid row')fresh.errors=['duplicate pasted row'];
 if(scenario==='changed amount')fresh.data.amount=100;
 if(scenario==='vanished warning')fresh.crossMonthDuplicate=null;
 let handler,shown=true,input='original',dialogs=0,committed=0,marked=0,alerts=[];
 const button={disabled:false,textContent:'Import',addEventListener:(_,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelImportConfirmInProgress:false,excelImportPreviewGeneration:1,excelImportInputSignature:()=>input,pasteExcelModal:{classList:{contains:()=>shown}},excelPreviewReusedDuplicateHistory:false,PAYMENT_INDEX_V2_QUERY_CODE_ENABLED:true,importDuplicateHistoryLoaded:false,excelImportRows:[row],
 renderExcelImportPreview:async()=>{ctx.excelImportPreviewGeneration++;ctx.excelImportRows=[fresh];if(scenario==='edited input')input='edited';return scenario!=='lookup failure';},
 requestCrossMonthImportDecision:async rows=>{dialogs++;assert.equal(rows[0].crossMonthDuplicate.amount,fresh.crossMonthDuplicate.amount);if(scenario==='closed dialog')shown=false;return scenario!=='cancel';},
 markCrossMonthImportsAsSupplemental:()=>marked++,t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'test',email:''},db:{},paymentsRef:{},doc:()=>({id:'new'}),serverTimestamp:()=>({}),lastImportBatchId:'',localStorage:{setItem:()=>{}},updateUndoImportButton:()=>{},
 writeBatch:()=>({set:()=>{},commit:async()=>committed++}),logActivity:async()=>{},loadPayments:async()=>{},importDefaultMonth:{value:'2026-12'},CURRENT_MONTH:'2026-12',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},upsertVendor:async()=>{},syncImportedPaymentsToContracts:async()=>({added:0,updated:0,unchanged:0,updateDetails:[]}),contractMasterSyncDetailsText:()=>'',excelPasteArea:{value:'test'},closeExcelPasteImportModal:()=>{shown=false;}};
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
 const controls={};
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
 const pay=await ctx.ncWritePayment(ref,{...data,contractId:ref.id});assert.equal(docs.get(pay.path).contractId,ref.id);assert.equal(docs.get(ref.path).company,'Supplier');assert.equal(records.length,2);
 await assert.rejects(()=>ctx.ncWritePayment(ref,{...data,contractId:ref.id}),/already exists/);assert.equal(records.length,2);
 assert.throws(()=>ctx.ncValidate({...data,contractNo:'c new 001'}),/already exists/);
});
test('Contract Master pending review fingerprint changes only when material information changes',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site/contract-master.html'),'utf8'),start=html.indexOf('function contractReviewFingerprint('),end=html.indexOf('function updateContractReviewLabels()',start);
 const ctx={};vm.createContext(ctx);vm.runInContext(html.slice(start,end),ctx);
 const row={id:'payment-new-a',source:'payment_excel_paste',project:'EATON',contractNo:'C1',bankAccount:'123',personInCharge:'Staff'};
 assert.equal(ctx.contractReviewState(row),'pending');assert.equal(ctx.contractReviewState({...row,id:'old'}),'');
 const checked={...row,contractReviewed:true,contractReviewFingerprint:ctx.contractReviewFingerprint(row)};
 assert.equal(ctx.contractReviewState(checked),'reviewed');assert.equal(ctx.contractReviewState({...checked,bankAccount:'456'}),'pending'); const pending={...checked,costType:'其他 / 待分类'}; pending.contractReviewFingerprint=ctx.contractReviewFingerprint(pending); assert.equal(ctx.contractReviewState(pending),'pending');assert.equal(ctx.contractReviewState({...checked,personInCharge:'Someone'}),'reviewed');
});
