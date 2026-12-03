'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
for(const page of ['payment.html','payment-mobile-renderer.html'])for(const failChunk of [1,2,0,'contract','vendor','refresh','local'])test(page+' actual import handler recovery, scenario '+failChunk,async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site',page),'utf8'),start=html.indexOf('confirmExcelImportBtn.addEventListener('),end=html.indexOf('\n);',start)+4;
 assert(start>0&&end>start);let handler,chunk=0,committed=[],logs=[],alerts=[],refresh=0,undo=0,closed=0;
 const n=typeof failChunk==='string'?15:850,area={value:'test'};
 const stored=new Map(),button={textContent:'Import',disabled:false,addEventListener:(event,fn)=>handler=fn};
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelPreviewReusedDuplicateHistory:false,excelImportRows:Array.from({length:n},(_,i)=>({errors:[],warnings:[],data:{amount:i,paymentMonth:'2026-10',paymentType:failChunk==='vendor'?'other':'normal',company:'Test Vendor'}})),
 requestCrossMonthImportDecision:async()=>true,markCrossMonthImportsAsSupplemental:()=>{},t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'test-staff',email:'test@example.invalid'},
 db:{},paymentsRef:{},doc:()=>({id:'test-'+Math.random()}),serverTimestamp:()=>({serverTime:true}),lastImportBatchId:'',localStorage:{setItem:(k,v)=>{if(failChunk==='local')throw Error('Injected storage failure');stored.set(k,v)}},updateUndoImportButton:()=>undo++,
 writeBatch:()=>{const staged=[];return {set:(ref,data)=>staged.push(data),commit:async()=>{chunk++;if(chunk===failChunk)throw Error('Injected chunk failure');committed.push(...staged)}}},
 logActivity:async(...args)=>logs.push(args),loadPayments:async()=>{refresh++;if(failChunk==='refresh')throw Error('Injected refresh failure')},importDefaultMonth:{value:'2026-10'},CURRENT_MONTH:'2026-10',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},
 upsertVendor:async()=>{if(failChunk==='vendor')throw Error('Injected vendor failure')},syncImportedPaymentsToContracts:async()=>{if(failChunk==='contract')throw Error('Injected contract failure');return {added:0,updated:0,unchanged:0,updateDetails:[]}},contractMasterSyncDetailsText:()=>'',excelPasteArea:area,closeExcelPasteImportModal:()=>closed++};
 vm.runInNewContext(html.slice(start,end),ctx);await handler();assert.equal(button.disabled,false);assert.equal(button.textContent,'Import');
 if(failChunk===1){assert.equal(committed.length,0);assert.equal(stored.size,0);assert(!alerts[0].includes('Saved'));}
 else if(failChunk===2){assert.equal(committed.length,400);assert.equal(stored.get('paymentHistoryLastImportBatchId'),committed[0].importBatchId);assert(alerts[0].includes('Saved 400 rows'));assert(logs.some(x=>x[0]==='IMPORT_PARTIAL'));assert(refresh>0&&undo>0);assert.equal(area.value,'');assert(closed>0);}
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
 const ctx={confirmExcelImportBtn:button,ensureOperator:()=>true,excelPreviewReusedDuplicateHistory:false,excelImportRows:rows,
 requestCrossMonthImportDecision:async rows=>{supplemental.push(...rows);return true},markCrossMonthImportsAsSupplemental:()=>{},t:k=>k,currentLanguage:'en',currentAuthUser:{uid:'staff'},db:{},paymentsRef:{},doc:()=>({id:'new'}),serverTimestamp:()=>({}),lastImportBatchId:'',localStorage:{setItem:()=>{}},updateUndoImportButton:()=>{},writeBatch:()=>{const staged=[];return{set:(r,d)=>staged.push(d),commit:async()=>committed.push(...staged)}},logActivity:async()=>{},loadPayments:async()=>{},importDefaultMonth:{value:'2026-12'},CURRENT_MONTH:'2026-12',alert:m=>alerts.push(m),console:{error:()=>{},warn:()=>{}},upsertVendor:async()=>{},syncImportedPaymentsToContracts:async()=>({added:0,updated:0,unchanged:0}),contractMasterSyncDetailsText:()=>'',excelPasteArea:{value:'test'},closeExcelPasteImportModal:()=>{},exactOutstandingImportMessage:n=>n+' duplicates',window:{confirm:m=>{prompts.push(m);return scenario!=='cancel'}}};
 vm.runInNewContext(html.slice(start,end),ctx);await handler();
 const expected=scenario==='mixed'?10:scenario==='legitimate'?15:0;
 assert.equal(committed.length,expected);assert.equal(supplemental.length,expected);
 if(scenario==='mixed'){assert.equal(prompts.length,1);assert(committed.every(d=>d.amount>5));}
 if(scenario==='cancel')assert.equal(prompts.length,1);
 if(['all_blocked','other_error','contract_review','legitimate'].includes(scenario))assert.equal(prompts.length,0);
});
