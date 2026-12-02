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
