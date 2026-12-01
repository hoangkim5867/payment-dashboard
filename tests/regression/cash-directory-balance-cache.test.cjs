'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {handleDirectory,readBalanceSnapshot,sealBalanceSnapshot}=require('../../server/cash-directory-access.cjs');
const key=Buffer.from('22'.repeat(32),'hex'),now=1800000000000,owner='owner1',projects=[{project:'A',url:'https://docs.google.com/spreadsheets/d/a1/edit'},{project:'B',url:'https://docs.google.com/spreadsheets/d/b1/edit'}],config={project:'demo-project',uid:owner},env={CASH_DIRECTORY_GRANT_HMAC:key.toString('hex')};
const jwt=uid=>'a.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.b';
test('durable encrypted owner balances: unchanged versions skip reads and writes, failures retain snapshot, targeted reads force refresh',async()=>{
 let raw=sealBalanceSnapshot([{project:'A',id:'a1',balance:100,asOf:now-1000,version:'10'},{project:'B',id:'b1',balance:20,asOf:now-2000,version:'20'}],owner,key),reads=[],versions=new Map([['a1','10'],['b1','21']]),writes=0,profiles=0,fail=true;
 const fetcher=async(url,opt)=>{if(url.endsWith(':commit')){writes++;const w=JSON.parse(opt.body).writes[0];assert.deepEqual(w.updateMask,{fieldPaths:['cashDirectoryBalanceSnapshotV1']});assert.equal(w.currentDocument.updateTime,'1');raw=w.update.fields.cashDirectoryBalanceSnapshotV1.stringValue;return {ok:true,json:async()=>({writeResults:[{}]})};}profiles++;return {ok:true,json:async()=>({name:'projects/demo-project/databases/(default)/documents/authUsers/'+owner,updateTime:'1',fields:{role:{stringValue:'admin'},cashDirectoryBalanceSnapshotV1:{stringValue:raw}}})};};
 const call=(body,uid=owner)=>handleDirectory({jwt:jwt(uid),body,config,env,projects,fetcher,now,verifyToken:async()=>{},versionReader:async()=>versions,balanceReader:async({item})=>{reads.push(item.project);return item.project==='B'&&fail?null:item.project==='A'?100:25;}});
 const first=await call({action:'directory'});assert.equal(first.balances.length,2);assert.equal(reads.length,0);assert.equal(writes,0);
 const failed=await call({action:'refresh_balances',project:'all'});assert.deepEqual(reads,['B']);assert.equal(failed.unchanged,1);assert.equal(failed.failed,1);assert.equal(failed.balances[1].balance,20);assert.equal(writes,0);
 fail=false;const changed=await call({action:'refresh_balances',project:'all'});assert.equal(changed.balances[1].balance,25);assert.equal(writes,1);
 versions=new Map([['a1','10'],['b1','21']]);const stable=await call({action:'refresh_balances',project:'all'});assert.equal(stable.unchanged,2);assert.equal(stable.checked,0);assert.equal(writes,1);
 await call({action:'refresh_balances',project:'A'});assert.equal(reads.at(-1),'A');assert.equal(writes,2);
 await assert.rejects(call({action:'refresh_balances',project:'all'},'staff1'),e=>e.statusCode===403);
 assert.deepEqual(readBalanceSnapshot(raw,'other',projects,key,now),[]);
 assert.deepEqual(readBalanceSnapshot(raw,owner,[{...projects[0],url:'https://docs.google.com/spreadsheets/d/new/edit'}],key,now),[]);
 assert.ok(profiles>=5);assert.deepEqual(Object.keys(JSON.parse(raw)).sort(),["data","iv","tag","v"]);
});
test('no metadata cannot falsely claim unchanged, even with a cached value',async()=>{
 const raw=sealBalanceSnapshot([{project:'A',id:'a1',balance:100,asOf:now-1000,version:null}],owner,key);let calls=0,writes=0;
 const r=await handleDirectory({jwt:jwt(owner),body:{action:'refresh_balances',project:'all'},config,env,projects:[projects[0]],now,verifyToken:async()=>{},versionReader:async()=>new Map(),balanceReader:async()=>{calls++;return 100;},fetcher:async(url)=>{if(url.endsWith(':commit'))writes++;return {ok:true,json:async()=>({name:'owner',updateTime:'1',fields:{role:{stringValue:'admin'},cashDirectoryBalanceSnapshotV1:{stringValue:raw}}})};}});
 assert.equal(calls,1);assert.equal(writes,0);assert.equal(r.unchanged,0);assert.equal(r.metadataAvailable,false);
});
