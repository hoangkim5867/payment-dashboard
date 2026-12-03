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

test('review read counts past 101, shares concurrent requests, fails without fake zero, and retries on refresh',async()=>{
 const {countPendingContracts,contractReviewFingerprint}=await shared();
 const fresh={source:'payment_excel_paste',project:'A',contractNo:'LAB-001',company:'Vendor',costType:'劳务款',contractType:'LAB'};
 const docs=Array.from({length:125},(_,i)=>{const id='payment-new-'+i;const data={...fresh};if(i<124){data.contractReviewed=true;data.contractReviewFingerprint=contractReviewFingerprint(data);}return {id,data:()=>data};});
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  const source=s.slice(s.indexOf('async function refreshPaymentContractReviewNotice(){'),s.indexOf('document.getElementById("paymentContractReviewNotice").addEventListener'));
  const run=new Function('countPendingContracts','docs',`
   return (async()=>{
    let paymentReviewSessionUid='a',currentAuthUser={uid:'a'},paymentReviewCount=null,paymentReviewError=false,paymentReviewGeneration=0,paymentReviewRequest=null,contractsLoaded=false,contractsReviewCacheUid='';
    let calls=0,fail=false,admin=true;const contractsRef={};
    const isAdmin=()=>admin,renderPaymentContractReviewNotice=()=>{},updatePaymentReviewFromContractCache=()=>{paymentReviewCount=7;};
    const where=(...a)=>a;
    const query=(ref,...filters)=>{if(filters.length!==1||filters[0].join('|')!=='source|==|payment_excel_paste')throw Error('wrong scope');return ref;};
    const getDocsFromServer=async()=>{calls++;if(fail)throw Error('offline');return {forEach:cb=>docs.forEach(cb)};};
    const console={warn:()=>{}};
    ${source}
    await Promise.all([refreshPaymentContractReviewNotice(),refreshPaymentContractReviewNotice()]);
    const first=[paymentReviewCount,paymentReviewError,calls];
    fail=true;await refreshPaymentContractReviewNotice();
    const failed=[paymentReviewCount,paymentReviewError,calls];
    fail=false;await refreshPaymentContractReviewNotice();
    const retried=[paymentReviewCount,paymentReviewError,calls];
    admin=false;await refreshPaymentContractReviewNotice();
    const staffCalls=calls;
    admin=true;contractsLoaded=true;contractsReviewCacheUid='a';await refreshPaymentContractReviewNotice();
    return {first,failed,retried,staffCalls,cache:[paymentReviewCount,calls]};
   })();
  `);
  const results=await run(countPendingContracts,docs);
  assert.deepEqual(results,{first:[1,false,1],failed:[null,true,2],retried:[1,false,3],staffCalls:3,cache:[7,3]});
 }
});
