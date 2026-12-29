'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const sdk=require('firebase/firestore');
const base={project:'TEST',contractNo:'LAB-001',company:'Test vendor',bankAccount:'',contractName:'Test',costType:'劳务款',contractType:'劳务-001',source:'payment_excel_paste',status:'Active',createdByUid:'staff'};
const readRules=kind=>fs.readFileSync(path.join(__dirname,'../../security/firestore.rules.CONTRACT_REVIEW_'+kind+'_REVIEW_ONLY'),'utf8');
for(const kind of ['TRANSITION','STRICT']){
 test(kind+' review index rules keep Staff writes and prevent false negative flags',async()=>{
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Local emulator required');
  const rules=readRules(kind);
  const env=await initializeTestEnvironment({projectId:'demo-contract-review-'+kind.toLowerCase(),firestore:{host:'127.0.0.1',port:8080,rules}});
  try{
   await env.clearFirestore();
   const owner=rules.match(/function trustedProfileAdmin\(\)\{\s*return approvedUser\(\) && request.auth.uid == "([^"]+)"/)[1];
   await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await sdk.setDoc(sdk.doc(db,'authUsers/staff'),{role:'Staff',active:true,disabled:false});
    await sdk.setDoc(sdk.doc(db,'authUsers/'+owner),{role:'Admin',active:true,disabled:false});
   });
   const staff=env.authenticatedContext('staff').firestore(),admin=env.authenticatedContext(owner).firestore();
   const c=(db,id)=>sdk.doc(db,'contracts/'+id);
   const marker=sdk.doc(admin,'systemConfig/contractReviewIndexV1');
   const activation=ready=>({ready,version:1,updatedAt:sdk.serverTimestamp(),updatedByUid:owner});
   await sdk.setDoc(marker,activation(false));
   await assert.rejects(sdk.getDoc(sdk.doc(staff,'systemConfig/contractReviewIndexV1')));
   if(kind==='TRANSITION')await assert.rejects(sdk.setDoc(marker,activation(true)));
   else await sdk.setDoc(marker,activation(true));
   const legacy=c(staff,'payment-new-legacy');
   if(kind==='TRANSITION')await sdk.setDoc(legacy,base);
   else await assert.rejects(sdk.setDoc(legacy,base));
   await assert.rejects(sdk.setDoc(c(staff,'payment-new-false'),{...base,contractReviewPending:false}));
   await sdk.setDoc(c(staff,'payment-new-indexed'),{...base,contractReviewPending:true});
   await assert.rejects(sdk.updateDoc(c(staff,'payment-new-indexed'),{contractReviewPending:false,lastSyncedFrom:'payment_excel_paste',lastSyncedByUid:'staff'}));
   const checked=c(admin,'payment-new-indexed');
   await sdk.updateDoc(checked,{contractReviewed:true,contractReviewFingerprint:'fixture',contractReviewPending:false});
   const sync={bankAccount:'123',lastSyncedFrom:'payment_excel_paste',lastSyncedByUid:'staff',updatedAt:sdk.serverTimestamp()};
   if(kind==='STRICT')await assert.rejects(sdk.updateDoc(c(staff,'payment-new-indexed'),sync));
   await sdk.updateDoc(c(staff,'payment-new-indexed'),{...sync,contractReviewPending:true});
   await assert.rejects(sdk.updateDoc(checked,{contractReviewPending:sdk.deleteField()}));
   await sdk.updateDoc(checked,{contractReviewed:true,contractReviewFingerprint:'fixture2',contractReviewPending:false});
   if(kind==='STRICT')await assert.rejects(sdk.updateDoc(checked,{contractName:'changed'}));
   await sdk.updateDoc(checked,{contractName:'changed',contractReviewPending:true});
   const count=await sdk.getCountFromServer(sdk.query(sdk.collection(admin,'contracts'),sdk.where('contractReviewPending','==',true)));
   assert.equal(count.data().count,1);
   await sdk.deleteDoc(checked);
   assert.equal((await sdk.getCountFromServer(sdk.query(sdk.collection(admin,'contracts'),sdk.where('contractReviewPending','==',true)))).data().count,0);
  }finally{await env.cleanup();}
 });
}
