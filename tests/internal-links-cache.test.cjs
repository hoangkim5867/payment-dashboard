'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../site/index.html'),'utf8');
const source=html.slice(html.indexOf('    // Internal link cache start.'),html.indexOf('    // Internal link cache end.'));
function fixture(){
 const data=new Map(),localStorage={get length(){return data.size},key:i=>[...data.keys()][i],getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const ctx=vm.createContext({localStorage,URL,Date});
 vm.runInContext(source+';globalThis.cache={ilReadCache,ilWriteCache,ilDropCache,ilPurgeOtherCaches,ilKey,ilCleanData,IL_FRESH_MS,IL_MAX_MS}',ctx);
 return {...ctx.cache,localStorage};
}
const staff={links:[{project:'MD4-1',url:'https://docs.google.com/spreadsheets/d/abc/edit'}],version:'v1',canManage:false};
const now=100000000;
test('cache fresh, stale, expires; reads never renew age',()=>{
 const f=fixture();assert.equal(f.ilWriteCache('uidA','staff',staff,now),true);
 assert.equal(f.ilReadCache('uidA','staff',now).fresh,true);
 assert.equal(f.ilReadCache('uidA','staff',now+f.IL_FRESH_MS).fresh,false);
 assert.equal(f.ilReadCache('uidA','staff',now+f.IL_MAX_MS),null);
 assert.equal(f.localStorage.length,0);
});
test('UID and role isolated; signout and account switch purge',()=>{
 const f=fixture();f.ilWriteCache('uidA','staff',staff,now);
 assert.equal(f.ilReadCache('uidB','staff',now),null);
 assert.equal(f.ilReadCache('uidA','admin',now),null);
 f.ilWriteCache('uidA','staff',staff,now);f.ilWriteCache('uidB','staff',staff,now);
 f.ilPurgeOtherCaches('uidB');assert.equal(f.localStorage.length,1);
 f.ilPurgeOtherCaches('');assert.equal(f.localStorage.length,0);
});
test('cached admin never grants manage, mismatched server role not stored',()=>{
 const f=fixture();assert.equal(f.ilWriteCache('uidA','admin',staff,now),false);
 assert.equal(f.ilWriteCache('uidA','admin',{...staff,canManage:true},now),true);
 assert.equal(f.ilReadCache('uidA','admin',now).data.canManage,false);
 assert.equal(JSON.parse(f.localStorage.getItem(f.ilKey('uidA'))).canManage,undefined);
});
test('corrupt, duplicate, unsafe link or future timestamp rejected; empty directory valid',()=>{
 const f=fixture();assert.equal(f.ilWriteCache('uidA','staff',{...staff,links:[{project:'bad',url:'javascript:alert(1)'}]},now),false);
 assert.equal(f.ilWriteCache('uidA','staff',{...staff,links:[...staff.links,...staff.links]},now),false);
 f.ilWriteCache('uidA','staff',{...staff,links:[]},now);
 assert.equal(f.ilReadCache('uidA','staff',now).data.links.length,0);
 assert.equal(f.ilReadCache('uidA','staff',now-1),null);
 f.localStorage.setItem(f.ilKey('uidA'),'{');assert.equal(f.ilReadCache('uidA','staff',now),null);
});
test('Index wiring: open, refresh, quota, cooldown, revoke, staff/admin',async()=>{
 const data=new Map(),session=new Map();
 function storage(map){return {get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
 class El{
  constructor(){this.hidden=false;this.disabled=false;this.children=[];this.dataset={};this.events={};}
  addEventListener(k,f){this.events[k]=f;}
  replaceChildren(...x){this.children=x;}
  append(...x){this.children.push(...x);}
  querySelectorAll(){return [];}
  setAttribute(){}
  focus(){}
 }
 const nodes=new Map(),document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id);},createElement:()=>new El()};
 let requests=0,status=200,role='admin',version='v1',rows=staff.links;
 const auth={currentUser:{uid:'admin',getIdToken:async()=> 'test'}};
 const ctx=vm.createContext({document,localStorage:storage(data),sessionStorage:storage(session),auth,URL,Date,AbortSignal,t:x=>x,confirm:()=>true,fetch:async(url,opt)=>{
  requests++;const body=JSON.parse(opt.body);
  if(status===200&&body.action==='save'){assert.equal(body.version,version);rows=body.links;version='v2';}
  return {status,ok:status===200,headers:{get:()=> '300'},json:async()=>status===200?{links:rows,version,canManage:role==='admin'}:{code:status===429?'IL_PROFILE_HTTP_429':'IL_PROFILE_ROLE'}};
 }});
 const logic=html.slice(html.indexOf('    // Shared link directory:'),html.indexOf('    const authGate='));
 vm.runInContext(logic+';ilUid="admin";ilRole="admin";globalThis.fx={ilLoad,ilReset,ilKey,ilPurgeOtherCaches,ilManage,ilRefresh,ilList,ilEditor,ilStatus,ilDraft,ilReadCache,ilRows:()=>ilRows,expire(){const k=ilKey(ilUid),v=JSON.parse(localStorage.getItem(k));v.savedAt-=IL_FRESH_MS+1;localStorage.setItem(k,JSON.stringify(v));},clearCooldown(){sessionStorage.removeItem(ilQuotaKey(auth.currentUser));ilQuotaMemory={uid:"",until:0}},switchStaff(){auth.currentUser={uid:"staff",getIdToken:async()=>"test"};ilUid="staff";ilRole="staff";ilPurgeOtherCaches(ilUid);ilReset();},draft(){ilDraftRows=[{...ilRows[0],project:"updated"}]}}',ctx);
 const f=ctx.fx;
 f.ilReset();assert.equal(await f.ilLoad(),true);assert.equal(requests,1);
 f.ilReset();assert.equal(await f.ilLoad(),true);assert.equal(requests,1);
 await f.ilManage.events.click();assert.equal(requests,2);assert.equal(f.ilEditor.hidden,false);
 f.draft();await f.ilEditor.events.submit({preventDefault(){}});assert.equal(requests,3);assert.equal(f.ilRows()[0].project,'updated');
 f.ilReset();f.expire();status=429;assert.equal(await f.ilLoad(),false);assert.equal(requests,4);assert.equal(f.ilRows()[0].project,'updated');assert.equal(f.ilStatus.textContent,'linksCachedOffline');
 f.ilReset();await f.ilLoad();assert.equal(requests,4);
 f.clearCooldown();status=403;await f.ilLoad(true);assert.equal(f.ilRows().length,0);assert.equal(f.ilStatus.textContent,'linksDenied');assert.equal(data.size,0);
 role='staff';status=200;f.switchStaff();await f.ilLoad();assert.equal(f.ilManage.hidden,true);assert.equal(requests,6);
 await f.ilEditor.events.submit({preventDefault(){}});assert.equal(requests,6);
});
