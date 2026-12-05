'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const shared=()=>import('../../site/assets/js/payment-review-order.mjs');
test('review count follows exact existing fingerprint and only Payment-created contracts',async()=>{
 const {contractReviewFingerprint,contractReviewState,countPendingContracts}=await shared();
 const fresh={id:'payment-new-1',source:'payment_excel_paste',project:'A',contractNo:'LAB-001',company:'Vendor',costType:'劳务款',contractType:'LAB'};
 const reviewed={...fresh,contractReviewed:true,contractReviewFingerprint:contractReviewFingerprint(fresh)};
 assert.equal(contractReviewState(fresh),'pending');
 assert.equal(contractReviewState(reviewed),'reviewed');
 assert.equal(contractReviewState({...reviewed,bankAccount:'changed'}),'pending');
 assert.equal(contractReviewState({...reviewed,costType:'其他 / 待分类'}),'pending');
 assert.equal(contractReviewState({...fresh,id:'manual-1'}),'');
 assert.equal(countPendingContracts([fresh,reviewed,{...fresh,id:'manual-2'}]),1);
});
test('default Payment order is stable on refresh and unaffected by financial or status edits',async()=>{
 const {defaultPaymentOrder,comparePaymentCreation}=await shared();
 const old={id:'old',createdAt:{seconds:10,nanoseconds:0},processPaymentDate:'2026-12-31'};
 const mid={id:'middle',createdAt:{seconds:11,nanoseconds:0}};
 const fresh={id:'fresh',createdAt:{seconds:12,nanoseconds:0}};
 const legacy={id:'legacy'};
 const expected=['legacy','old','middle','fresh'];
 assert.deepEqual(defaultPaymentOrder([fresh,mid,legacy,old]).map(x=>x.id),expected);
 assert.deepEqual(defaultPaymentOrder([{...old,processPaymentDate:'2026-01-01',updatedAt:999999,amount:500},fresh,legacy,mid]).map(x=>x.id),expected);
 assert.deepEqual(defaultPaymentOrder([legacy,old,mid,fresh].reverse()).map(x=>x.id),expected);
 assert.ok(comparePaymentCreation({...fresh,id:'a'},{...fresh,id:'b'})<0);
});
test('both Payment pages use shared default ordering and an exact scoped Admin-only notice; master supports direct pending filter',()=>{
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  assert.match(s,/function sortAllPaymentsInPlace\(\)\{\s*allPayments\.sort\(comparePaymentCreation\)/);
  assert.match(s,/return defaultPaymentOrder\(rows\)/);
  assert.match(s,/if\(!isAdmin\(\)\|\|paymentReviewSessionUid!==currentAuthUser\?\.uid\)return;/);
  assert.match(s,/getDocsFromServer\(query\(contractsRef,where\("source","==","payment_excel_paste"\)\)\)/);
  assert.doesNotMatch(s,/paymentReviewTruncated/);
  assert.match(s,/contract-master\.html\?review=pending/);
  assert.equal((s.match(/id="paymentContractReviewNotice"/g)||[]).length,1);
 }
 const s=fs.readFileSync(path.join(__dirname,'../../site/contract-master.html'),'utf8');
 assert.match(s,/new URLSearchParams\(location.search\)\.get\("review"\)==="pending"/);
 assert.match(s,/contractReviewFilter"\)\.value="pending"/);
 assert.match(s,/contractReviewFingerprint:contractReviewFingerprint\(live\)/);
});

test('toolbar only shows verified positive count; errors go into Admin tools',()=>{
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  assert.match(s,/<div style="display:flex;gap:8px;flex-wrap:wrap;">\s*<button id="paymentContractReviewNotice"/);
  assert.match(s,/document\.getElementById\("paymentContractReviewNotice"\),\s*\/\* Primary \*\/\s*addBtn,/);
  assert.match(s,/id="toolsContractReviewErrorBtn"/);
  const source=s.slice(s.indexOf('function renderPaymentContractReviewNotice(){'),s.indexOf('function resetPaymentContractReviewSession(uid){'));
  for(const [admin,uid,count,error,expected,fallbackExpected] of [[false,'a',3,false,false,false],[false,'a',null,true,false,false],[true,'b',3,false,false,false],[true,'b',null,true,false,false],[true,'a',0,false,false,false],[true,'a',3,false,true,false],[true,'a',null,false,false,false],[true,'a',null,true,false,true]]){
   const make=()=>({style:{setProperty(key,val){this[key]=val;},removeProperty(key){delete this[key];}},hidden:true,textContent:''});
   const button=make(),fallback=make();
   const run=new Function('document','isAdmin','paymentReviewSessionUid','currentAuthUser','paymentReviewCount','paymentReviewError','currentLanguage',source+'\nrenderPaymentContractReviewNotice();');
   run({getElementById:id=>id==='paymentContractReviewNotice'?button:fallback},()=>admin,'a',{uid},count,error,'vi');
   assert.equal(button.hidden,!expected);
   assert.equal(button.style.display,expected?'inline-flex':'none');
   assert.equal(fallback.hidden,!fallbackExpected);
   if(expected)assert.match(button.textContent,/Hợp đồng chờ kiểm tra \(3\)/);
   if(fallbackExpected)assert.match(fallback.textContent,/Chưa lấy được số hợp đồng/);
  }
 }
});

test('pending count uses aggregate only after verified marker, falls back safely, deduplicates, and skips Staff',async()=>{
 const {countPendingContracts,contractReviewFingerprint,contractReviewIndexReady,CONTRACT_REVIEW_INDEX_MARKER}=await shared();
 const fresh={source:'payment_excel_paste',project:'A',contractNo:'LAB-001',company:'Vendor',costType:'劳务款',contractType:'LAB'};
 const docs=Array.from({length:125},(_,i)=>{const id='payment-new-'+i;const data={...fresh};if(i<124){data.contractReviewed=true;data.contractReviewFingerprint=contractReviewFingerprint(data);}return {id,data:()=>data};});
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  assert.match(s,/getCountFromServer\(query\(contractsRef,where\("contractReviewPending","==",true\)\)\)/);
  const source=s.slice(s.indexOf('async function refreshPaymentContractReviewNotice(){'),s.indexOf('document.getElementById("paymentContractReviewNotice").addEventListener'));
  const run=new Function('countPendingContracts','docs','contractReviewIndexReady','CONTRACT_REVIEW_INDEX_MARKER',`
   return (async()=>{
    let paymentReviewSessionUid='a',currentAuthUser={uid:'a'},paymentReviewCount=null,paymentReviewError=false,paymentReviewGeneration=0,paymentReviewRequest=null,contractsLoaded=false,contractsReviewCacheUid='';
    let scans=0,markers=0,aggregates=0,fail=false,admin=true,ready=false;const contractsRef={},db={};
    const isAdmin=()=>admin,renderPaymentContractReviewNotice=()=>{},updatePaymentReviewFromContractCache=()=>{paymentReviewCount=7;};
    const where=(...a)=>a;
    const query=(ref,...filters)=>filters[0].join('|');
    const doc=(...a)=>a;
    const getDocFromServer=async()=>{markers++;return {exists:()=>true,data:()=>({ready,version:1})};};
    const getDocsFromServer=async q=>{if(q!=='source|==|payment_excel_paste')throw Error('wrong scope');scans++;if(fail)throw Error('offline');return {forEach:cb=>docs.forEach(cb)};};
    const getCountFromServer=async q=>{if(q!=='contractReviewPending|==|true')throw Error('wrong index');aggregates++;if(fail)throw Error('offline');return {data:()=>({count:2})};};
    const console={warn:()=>{}};
    ${source}
    await Promise.all([refreshPaymentContractReviewNotice(),refreshPaymentContractReviewNotice()]);
    const legacy=[paymentReviewCount,paymentReviewError,scans,markers,aggregates];
    ready=true;await refreshPaymentContractReviewNotice();
    const fast=[paymentReviewCount,paymentReviewError,scans,markers,aggregates];
    fail=true;await refreshPaymentContractReviewNotice();
    const failed=[paymentReviewCount,paymentReviewError,scans,markers,aggregates];
    fail=false;admin=false;await refreshPaymentContractReviewNotice();
    const staff=[scans,markers,aggregates];
    admin=true;contractsLoaded=true;contractsReviewCacheUid='a';await refreshPaymentContractReviewNotice();
    return {legacy,fast,failed,staff,cache:[paymentReviewCount,scans,markers,aggregates]};
   })();
  `);
  const results=await run(countPendingContracts,docs,contractReviewIndexReady,CONTRACT_REVIEW_INDEX_MARKER);
  assert.deepEqual(results,{legacy:[1,false,1,1,0],fast:[2,false,1,2,1],failed:[null,true,1,3,2],staff:[1,3,2],cache:[7,1,3,2]});
 }
});
test('material changes reopen reviewed contracts and backfill preserves existing review state',async()=>{
 const {contractReviewFingerprint,contractReviewState,contractReviewPatch,expectedContractReviewPending,contractReviewIndexReady}=await shared();
 const fresh={id:'payment-new-1',source:'payment_excel_paste',project:'A',contractNo:'LAB-001',company:'Vendor',costType:'劳务款',contractType:'LAB'};
 const reviewed={...fresh,contractReviewed:true,contractReviewFingerprint:contractReviewFingerprint(fresh)};
 assert.equal(expectedContractReviewPending(fresh),true);
 assert.equal(expectedContractReviewPending(reviewed),false);
 assert.deepEqual(contractReviewPatch(reviewed,{company:'Changed'}),{contractReviewPending:true});
 assert.deepEqual(contractReviewPatch(reviewed,{personInCharge:'New PIC'}),{});
 assert.deepEqual(contractReviewPatch({...reviewed,id:'manual'},{company:'Changed'}),{});
 assert.equal(contractReviewState({...reviewed,contractReviewPending:true}),'pending');
 assert.equal(contractReviewState({...reviewed,contractReviewPending:false}),'reviewed');
 assert.equal(contractReviewIndexReady({ready:true,version:1}),true);
 assert.equal(contractReviewIndexReady({ready:true,version:2}),false);
});
