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
test('both Payment pages use shared default ordering and a bounded Admin-only notice; master supports direct pending filter',()=>{
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  assert.match(s,/function sortAllPaymentsInPlace\(\)\{\s*allPayments\.sort\(comparePaymentCreation\)/);
  assert.match(s,/return defaultPaymentOrder\(rows\)/);
  assert.match(s,/if\(!isAdmin\(\)\|\|paymentReviewSessionUid!==currentAuthUser\?\.uid\)return;/);
  assert.match(s,/where\("source","==","payment_excel_paste"\),limit\(101\)/);
  assert.match(s,/contract-master\.html\?review=pending/);
  assert.equal((s.match(/id="paymentContractReviewNotice"/g)||[]).length,1);
 }
 const s=fs.readFileSync(path.join(__dirname,'../../site/contract-master.html'),'utf8');
 assert.match(s,/new URLSearchParams\(location.search\)\.get\("review"\)==="pending"/);
 assert.match(s,/contractReviewFilter"\)\.value="pending"/);
 assert.match(s,/contractReviewFingerprint:contractReviewFingerprint\(live\)/);
});

test('review notice is mounted in visible actions and hides only known zero or non-Admin',()=>{
 for(const file of ['payment.html','payment-mobile-renderer.html']){
  const s=fs.readFileSync(path.join(__dirname,'../../site',file),'utf8');
  assert.match(s,/<div style="display:flex;gap:8px;flex-wrap:wrap;">\s*<button id="paymentContractReviewNotice"/);
  assert.match(s,/document\.getElementById\("paymentContractReviewNotice"\),\s*\/\* Primary \*\/\s*addBtn,/);
  const source=s.slice(s.indexOf('function renderPaymentContractReviewNotice(){'),s.indexOf('function resetPaymentContractReviewSession(uid){'));
  for(const [admin,uid,count,truncated,expected] of [[false,'a',3,false,false],[true,'b',3,false,false],[true,'a',0,false,false],[true,'a',3,false,true],[true,'a',null,false,true],[true,'a',0,true,true]]){
   const style={setProperty(key,val){this[key]=val;},removeProperty(key){delete this[key];}};
   const button={style,hidden:true,textContent:''};
   const run=new Function('document','isAdmin','paymentReviewSessionUid','currentAuthUser','paymentReviewCount','paymentReviewTruncated','currentLanguage',source+'\nrenderPaymentContractReviewNotice();');
   run({getElementById:()=>button},()=>admin,'a',{uid},count,truncated,'vi');
   assert.equal(button.hidden,!expected);
   assert.equal(style.display,expected?'inline-flex':'none');
   if(expected&&count>0)assert.match(button.textContent,/Hợp đồng chờ kiểm tra \(3\)/);
   if(expected&&count===0)assert.doesNotMatch(button.textContent,/\(0\)/);
  }
 }
});
