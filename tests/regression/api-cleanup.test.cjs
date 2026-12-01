'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),router=require('../../api/cash-shared-test.js');
const names=['google-probe','history-audit','idempotency','real-compare'];
function response(){return {code:200,body:null,setHeader(){},status(n){this.code=n;return this},json(v){this.body=v;return this}}}
test('only ten explicitly approved deployed API entries; legacy routes preserved; Web Push removed',()=>{
 const files=fs.readdirSync(path.join(root,'api')).filter(x=>x.endsWith('.js'));
 assert.deepEqual(files.sort(),['cash-shared-test.js','cash-sheet-directory.js','cash-sync-multi-project.js','cash-sync-original-audit.js','cash-sync-original-live.js','cash-sync-release-status.js','cash-sync-s13-original-readonly.js','cash-sync-s13-test.js','cash-sync-source-readonly.js','cash-sync-write.js'].sort());
 const config=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8'));
 for(const n of names){
  assert.ok(!files.includes('cash-shared-test-'+n+'.js'));
  assert.ok(fs.existsSync(path.join(root,'server','cash-shared-test-'+n+'.cjs')));
  assert.ok(config.rewrites.some(x=>x.source==='/api/cash-shared-test-'+n&&x.destination==='/api/cash-shared-test?operation='+n));
 }
 assert.ok(!files.includes('payment-reminder-push.js'));
 assert.ok(!fs.existsSync(path.join(root,'site/payment-reminder-push/sw.js')));
 for(const file of ['site/assets/js/payment-reminder-pilot.mjs','deployment/payment-reminder-pilot-inject.cjs','site/assets/js/payment-reminder-push-client.mjs','server/payment-reminder-push.cjs'])assert.ok(!fs.existsSync(path.join(root,file)),file);
 const build=fs.readFileSync(path.join(root,'deployment/build-site.cjs'),'utf8');
 const source=fs.readFileSync(path.join(root,'site/payment.html'),'utf8');
 assert.doesNotMatch(build,/injectPaymentReminder|payment-reminder-pilot/);
 assert.doesNotMatch(source,/paymentReminderPilot|createPaymentReminder|paymentReminderSettingsBtn|payment-reminder-push/);
});
test('router rejects production and rejects unknown or ambiguous operations; delegates original request without bypassing origin gate',async()=>{
 const old=process.env.VERCEL_ENV;
 try{
  process.env.VERCEL_ENV='production';
  for(const operation of names){const res=response();await router({method:'POST',query:{operation}},res);assert.equal(res.code,403);assert.equal(res.body.error,'PREVIEW_ONLY')}
  process.env.VERCEL_ENV='preview';
  for(const operation of ['__proto__','constructor','missing',undefined,['google-probe','idempotency']]){const res=response();await router({method:'POST',query:{operation}},res);assert.equal(res.code,404)}
  for(const operation of names){const res=response();await router({method:'POST',query:{operation},headers:{}},res);assert.equal(res.code,403);assert.equal(res.body.error,'CROSS_ORIGIN')}
  const res=response();await router({method:'GET',query:{operation:'idempotency'}},res);assert.equal(res.code,405);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old}
});

test('directory Google field mask is balanced and balance parser accepts actual grid layout',()=>{
 const html=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
 const mask=html.match(/includeGridData:"true",fields:"([^"]+)"/)?.[1];
 assert.equal(mask,'sheets(properties(title,hidden),data(startRow,startColumn,rowData(values(effectiveValue))))');
 let depth=0;for(const c of mask){if(c==='(')depth++;if(c===')')depth--;assert.ok(depth>=0)}assert.equal(depth,0);
 const begin=html.indexOf('function parseDirectoryBalance('),end=html.indexOf('function loadDirectoryGoogle(',begin);
 assert.ok(begin>=0&&end>begin);
 const parse=require('node:vm').runInNewContext('('+html.slice(begin,end).trim()+')');
 const cell=v=>({values:[{effectiveValue:typeof v==='number'?{numberValue:v}:{stringValue:v}}]});
 const fixture=(col,v,hidden=false)=>({sheets:[{properties:{title:'TEST',hidden},data:[{rowData:[cell('TEST项目现金流明细表'),cell('期间：2026-11'),cell('日期'),{},cell('合计')]},{startColumn:col,rowData:[{},{},cell('余额'),{},cell(v)]}]}]});
 assert.equal(parse(fixture(13,22805265),'TEST',13),22805265);
 assert.equal(parse(fixture(14,-100),'TEST',14),-100);
 assert.equal(parse(fixture(13,0),'TEST',13),0);
 assert.equal(parse(fixture(13,10,true),'TEST',13),null);
});

test('private directory cache is account-bound, URL-bound, finite, and expires after seven days',()=>{
 const html=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
 const begin=html.indexOf('function decodeDirectoryBalanceCache('),end=html.indexOf('function readDirectoryCache(',begin);
 const parse=require('node:vm').runInNewContext('('+html.slice(begin,end).trim()+')',{URL,DIRECTORY_BALANCE_CACHE_MAX_AGE:7*24*60*60*1000});
 const now=1800000000000,rows=[{project:'A',url:'https://docs.google.com/spreadsheets/d/abc/edit'},{project:'B',url:'https://docs.google.com/spreadsheets/d/def/edit'}];
 const cache={uid:'owner',at:now-86400000,items:[{project:'A',id:'abc',value:0},{project:'B',id:'def',value:-10}]};
 assert.equal(parse(JSON.stringify(cache),'owner',rows,now).balances.get('A'),0);
 assert.equal(parse(JSON.stringify(cache),'owner',rows,now).balances.get('B'),-10);
 assert.equal(parse(JSON.stringify(cache),'staff',rows,now),null);
 assert.equal(parse(JSON.stringify(cache),'owner',rows,now+7*86400000),null);
 assert.equal(parse(JSON.stringify(cache),'owner',[rows[0],{...rows[1],url:'https://docs.google.com/spreadsheets/d/new/edit'}],now),null);
 assert.equal(parse(JSON.stringify({...cache,items:[{...cache.items[0],value:'0'},cache.items[1]]}),'owner',rows,now),null);
 assert.equal(parse(JSON.stringify({...cache,items:cache.items.map(x=>({...x,value:null}))}),'owner',rows,now),null);
});

test('cash permission preview projects only draft grants and never returns actual Google URL',()=>{
 const html=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
 const start=html.indexOf('function previewCashPermissions('),end=html.indexOf('function fillPermissionSelect(',start);
 const preview=require('node:vm').runInNewContext('('+html.slice(start,end).trim()+')');
 const rows=[{project:'A',url:'private-A'},{project:'B',url:'private-B'},{project:'C',url:'private-C'}];
 const draft=new Map([['A',new Map([['u','balance']])],['B',new Map([['u','sheet'],['v','balance']])],['C',new Map([['u','unknown']])]]);
 assert.deepEqual(JSON.parse(JSON.stringify(preview(rows,draft,'u'))),[{project:'A',mode:'balance'},{project:'B',mode:'sheet'}]);
 assert.equal(preview(rows,draft,'other').length,0);
 assert.equal(preview(rows,draft,'').length,0);
 const code=html.slice(html.indexOf('const cashPermissionToggle='),html.indexOf('const legacyDirectoryTabs='));
 assert.doesNotMatch(code,/setDoc\(|updateDoc\(|addDoc\(|writeBatch\(|runTransaction\(|onSnapshot\(/);
 assert.match(code,/if\(!cashDirectoryOwner\|\|!auth.currentUser/);
 assert.match(html,/id="cashDirectoryTrigger" data-private-card hidden/);
});

test('cash directory server signs grants for one UID and strips URL for balance-only',()=>{
 const {signGrant,readGrant,staffRows}=require('../../server/cash-directory-access.cjs');
 const key=Buffer.alloc(32,11),now=1800000000000;
 const projects=[{project:'A',url:'private-a'},{project:'B',url:'private-b'},{project:'C',url:'private-c'}];
 const grant=[{project:'A',mode:'balance',balance:0,asOf:now},{project:'B',mode:'sheet',balance:-10,asOf:now}];
 const raw=signGrant('staff1',grant,projects,key,now);
 assert.deepEqual(staffRows(readGrant(raw,'staff1',projects,key,now),projects),[{...grant[0]},{...grant[1],url:'private-b'}]);
 assert.deepEqual(readGrant(raw,'staff2',projects,key,now),[]);
 const tampered=JSON.parse(raw);tampered.tag=Buffer.alloc(16,2).toString('base64url');
 assert.deepEqual(readGrant(JSON.stringify(tampered),'staff1',projects,key,now),[]);
 assert.equal(JSON.parse(raw).grants,undefined);
 assert.equal(JSON.parse(raw).hasAccess,true);
 assert.deepEqual(readGrant(JSON.stringify({v:1,grants:grant}),'staff1',projects,key,now),[]);
 assert.throws(()=>signGrant('staff1',[{project:'unknown',mode:'sheet',balance:null,asOf:null}],projects,key,now));
});
test('cash directory staff may only read own signed rows and cannot save permissions',async()=>{
 const {handleDirectory,signGrant}=require('../../server/cash-directory-access.cjs');
 const env={CASH_DIRECTORY_GRANT_HMAC:'11'.repeat(32)},key=Buffer.from(env.CASH_DIRECTORY_GRANT_HMAC,'hex'),now=1800000000000;
 const projects=[{project:'A',url:'private-a'},{project:'B',url:'private-b'}],config={project:'demo-project',uid:'owner1'};
 const raw=signGrant('staff1',[{project:'A',mode:'balance',balance:5,asOf:now}],projects,key,now);
 const jwt='a.'+Buffer.from(JSON.stringify({sub:'staff1'})).toString('base64url')+'.b';
 const calls=[];
 const fetcher=async(url)=>{calls.push(url);return {ok:true,json:async()=>({name:'projects/demo-project/databases/(default)/documents/authUsers/staff1',updateTime:'2026-12-01T00:00:00Z',fields:{role:{stringValue:'staff'},cashDirectoryGrantV1:{stringValue:raw}}})}};
 const verifyToken=async(token,c)=>{assert.equal(c.uid,'staff1');assert.equal(c.project,'demo-project')};
 const base={jwt,config,env,projects,fetcher,verifyToken,now};
 assert.deepEqual(await handleDirectory(base),{owner:false,projects:[{project:'A',mode:'balance',balance:5,asOf:now}]});
 await assert.rejects(handleDirectory({...base,body:{action:'save_permissions',changes:[]}}),e=>e.statusCode===403);
 assert.ok(calls.every(u=>u.endsWith('/authUsers/staff1')));
});

test('cash directory owner saves one masked profile field atomically; rejects stale or disabled targets',async()=>{
 const {handleDirectory,readGrant,signGrant}=require('../../server/cash-directory-access.cjs');
 const env={CASH_DIRECTORY_GRANT_HMAC:'22'.repeat(32)},key=Buffer.from(env.CASH_DIRECTORY_GRANT_HMAC,'hex'),now=1800000000000;
 const projects=[{project:'A',url:'private-a'},{project:'B',url:'private-b'}],config={project:'demo-project',uid:'owner1'};
 const jwt='a.'+Buffer.from(JSON.stringify({sub:'owner1'})).toString('base64url')+'.b';
 const grant=[{project:'A',mode:'sheet',balance:0,asOf:now}];
 const body={action:'save_permissions',changes:[{uid:'staff1',base:'',grants:grant}]};
 let savedRaw='',disabled=false,commits=[];
 const fetcher=async(url,options)=>{
  if(url.endsWith('documents:commit')){const b=JSON.parse(options.body);commits.push(b);
   assert.equal(b.writes.length,1);const w=b.writes[0];
   assert.deepEqual(w.updateMask,{fieldPaths:['cashDirectoryGrantV1']});
   assert.deepEqual(Object.keys(w.update.fields),['cashDirectoryGrantV1']);
   assert.equal(w.currentDocument.updateTime,'2026-12-01T00:00:00Z');
   savedRaw=w.update.fields.cashDirectoryGrantV1.stringValue;
   return {ok:true,json:async()=>({writeResults:[{}]})};
  }
  const uid=url.split('/').at(-1);
  return {ok:true,json:async()=>({name:'projects/demo-project/databases/(default)/documents/authUsers/'+uid,updateTime:'2026-12-01T00:00:00Z',fields:uid==='owner1'?{role:{stringValue:'admin'}}:{role:{stringValue:'staff'},disabled:{booleanValue:disabled},cashDirectoryGrantV1:{stringValue:savedRaw}}})};
 };
 const args={jwt,body,config,env,projects,fetcher,verifyToken:async()=>{},now};
 const first=await handleDirectory(args);
 assert.equal(first.saved[0].value,savedRaw);
 assert.deepEqual(readGrant(savedRaw,'staff1',projects,key,now),grant);
 const decoded=await handleDirectory({...args,body:{action:'decode_permissions',accounts:[{uid:'staff1',raw:savedRaw}]}});
 assert.deepEqual(decoded,{accounts:[{uid:'staff1',grants:grant}]});
 await assert.rejects(handleDirectory(args),e=>e.statusCode===409);assert.equal(commits.length,1);
 disabled=true;
 await assert.rejects(handleDirectory({...args,body:{action:'save_permissions',changes:[{uid:'staff1',base:savedRaw,grants:[]}]}}),e=>e.statusCode===403);
 disabled=false;
 await handleDirectory({...args,body:{action:'save_permissions',changes:[{uid:'staff1',base:savedRaw,grants:[]}]}});
 assert.deepEqual(readGrant(savedRaw,'staff1',projects,key,now),[]);
 assert.equal(JSON.parse(savedRaw).hasAccess,false);assert.equal(commits.length,2);
});

test('cash directory removes redundant copy without changing owner or staff balance permissions',()=>{
 const html=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
 const modal=html.slice(html.indexOf('id="cashDirectoryDialog"'),html.indexOf('id="authGate"'));
 assert.doesNotMatch(modal,/CASH CONTROL · GOOGLE SHEETS|data-i18n="cashDirectoryFooter"/);
 assert.match(html,/cashDirectoryBalanceNote.hidden=!cashDirectoryOwner/);
 assert.match(html,/cashDirectoryBalanceNote.textContent=cashDirectoryOwner\?/);
 assert.match(html,/value:"balance",label:t\("cashPermissionBalance"\)/);
 assert.match(html,/data.projects.map\(x=>\[x.project,typeof x.balance/);
});

test('cash grant management summarizes saved grants, edits and revocations without network calls',()=>{
 const html=fs.readFileSync(path.join(root,'site/index.html'),'utf8');
 const start=html.indexOf('function summarizeCashPermissions('),end=html.indexOf('function renderCashPermissionManagement(',start);
 assert.ok(start>0&&end>start);
 const {summarizeCashPermissions:summary,changeCashPermissionDraft:change,revokeCashPermissionDraft:revoke}=require('node:vm').runInNewContext(html.slice(start,end)+';({summarizeCashPermissions,changeCashPermissionDraft,revokeCashPermissionDraft})');
 const rows=[{project:'A'},{project:'B'}],accounts=[{uid:'u',label:'One',login:'one',grants:[{project:'A',mode:'sheet'},{project:'B',mode:'balance'}]},{uid:'v',label:'Two',login:'two',grants:[{project:'A',mode:'balance'}]}];
 const draft=new Map([['A',new Map([['u','sheet'],['v','balance']])],['B',new Map([['u','balance']])]]);
 let r=summary(rows,accounts,draft);
 assert.equal(r.savedAccounts,2);assert.equal(r.savedProjects,2);assert.equal(r.pending,0);assert.equal(r.groups.length,2);
 change(draft,'u','B','none');r=summary(rows,accounts,draft,'project','B');
 assert.equal(r.pending,1);assert.equal(r.groups[0].rows[0].after,'none');assert.equal(r.groups[0].rows[0].before,'balance');
 // Revoke entire account even with filters hiding other grants.
 revoke(draft,'u');r=summary(rows,accounts,draft,'account','one');
 assert.equal(r.pending,2);assert.equal(r.groups[0].rows.length,2);assert.equal(draft.get('A').get('v'),'balance');
 assert.equal(accounts[0].grants.length,2);
 change(draft,'u','A','sheet');assert.equal(summary(rows,accounts,draft).pending,1);
 const code=html.slice(start,html.indexOf('function renderCashPermission(){',end));
 assert.doesNotMatch(code,/fetch\(|getDoc\(|getDocs\(|setDoc\(|updateDoc\(|onSnapshot\(/);
 assert.match(html,/id="cashPermissionManageTab"/);
 assert.match(html,/cashPermissionSave.addEventListener\("click",\(\)=>\{void saveCashPermissions\(\);\}\)/);
});
