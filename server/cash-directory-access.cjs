'use strict';
// UID-bound, authenticated encrypted project grants; Firestore authUsers is the existing protected
// account registry. Only pinned owner may issue grants. No new collections or API routes.
const {createCipheriv,createDecipheriv,randomBytes}=require('node:crypto');
const {verifyFirebaseAdminToken}=require('./cash-sync-guard.cjs');
const {readLedger,credentials:ledgerCredentials,readDirectoryBalance,readDirectoryVersions}=require('./cash-ledger-google-readonly.cjs');
const BALANCE_FIELD='cashDirectoryBalanceSnapshotV1';
const FIELD='cashDirectoryGrantV1';
const deny=()=>{throw Object.assign(Error('Access denied.'),{statusCode:403})};
const unavailable=()=>{throw Object.assign(Error('Directory unavailable.'),{statusCode:503})};
const conflict=()=>{throw Object.assign(Error('Account changed. Reload and retry.'),{statusCode:409})};
const uidOK=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{4,128}$/.test(uid);
const secret=env=>{const k=env.CASH_DIRECTORY_GRANT_HMAC;if(typeof k!=='string'||!/^[0-9a-f]{64}$/.test(k))unavailable();return Buffer.from(k,'hex')};
function cleanGrants(grants,projects,now=Date.now()){
 if(!Array.isArray(grants)||grants.length>projects.length)deny();
 const allowed=new Set(projects.map(p=>p.project)),seen=new Set();
 const normalized=grants.map(g=>{
  if(!g||!allowed.has(g.project)||seen.has(g.project)||!['balance','sheet'].includes(g.mode))deny();
  seen.add(g.project);
  if(g.balance===null){if(g.asOf!==null)deny();}
  else if(typeof g.balance!=='number'||!Number.isFinite(g.balance)||Math.abs(g.balance)>1e18||
    !Number.isSafeInteger(g.asOf)||g.asOf<0||g.asOf>now+60000)deny();
  return {project:g.project,mode:g.mode,balance:g.balance,asOf:g.asOf};
 });
 return normalized.sort((a,b)=>a.project<b.project?-1:a.project>b.project?1:0);
}
// AEAD: profiles expose only whether a grant exists, not its projects or balances.
// Authentication includes the target Firebase UID and the format version.
function aad(uid){return Buffer.from('cash-directory/v1:'+uid,'utf8')}
function signGrant(uid,grants,projects,key,now){
 if(!uidOK(uid))deny();
 const clean=cleanGrants(grants,projects,now),iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(aad(uid));
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(clean),'utf8'),cipher.final()]);
 return JSON.stringify({v:1,hasAccess:clean.length>0,iv:iv.toString('base64url'),ciphertext:ciphertext.toString('base64url'),tag:cipher.getAuthTag().toString('base64url')});
}
function readGrant(raw,uid,projects,key,now){
 if(typeof raw!=='string'||raw.length>20000||!uidOK(uid))return [];
 try{
  const p=JSON.parse(raw);
  if(p.v!==1||typeof p.hasAccess!=='boolean'||typeof p.iv!=='string'||typeof p.ciphertext!=='string'||typeof p.tag!=='string')return [];
  const iv=Buffer.from(p.iv,'base64url'),tag=Buffer.from(p.tag,'base64url'),data=Buffer.from(p.ciphertext,'base64url');
  if(iv.length!==12||tag.length!==16||!data.length)return [];
  const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAAD(aad(uid));decipher.setAuthTag(tag);
  const grants=cleanGrants(JSON.parse(Buffer.concat([decipher.update(data),decipher.final()]).toString('utf8')),projects,now);
  if(p.hasAccess!==(grants.length>0))return [];
  return grants;
 }catch{return []}
}
function staffRows(grants,projects){
 const allowed=new Map(grants.map(g=>[g.project,g]));
 return projects.flatMap(p=>{
  const g=allowed.get(p.project);if(!g)return [];
  return [{project:p.project,mode:g.mode,balance:g.balance,asOf:g.asOf}];
 });
}
function extractUID(jwt){
 try{if(typeof jwt!=='string'||jwt.length>8192)deny();const parts=jwt.split('.');if(parts.length!==3)deny();
  const uid=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).sub;if(!uidOK(uid))deny();return uid;
 }catch{deny()}
}
function activeRole(profile,role){
 const f=profile?.fields||{};
 return String(f.role?.stringValue||'').toLowerCase()===role&&
  (!('disabled' in f)||f.disabled?.booleanValue===false)&&
  (!('active' in f)||f.active?.booleanValue===true);
}
function profileRaw(profile){return profile?.fields?.[FIELD]?.stringValue||''}
async function readProfile(project,uid,jwt,fetcher){
 const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/databases/(default)/documents/authUsers/'+encodeURIComponent(uid),
  {headers:{Authorization:'Bearer '+jwt},signal:AbortSignal.timeout(8000),cache:'no-store'});
 if(!r.ok)deny();const p=await r.json();if(!p?.name||!p.updateTime)deny();return p;
}
// Separate AEAD namespace: a staff grant cannot be replayed as the owner's balance snapshot.
const balanceAAD=uid=>Buffer.from('cash-directory/balance/v1:'+uid,'utf8');
const sourceId=p=>new URL(p.url).pathname.split('/')[3];
function readBalanceSnapshot(raw,uid,projects,key,now){
 try{
  if(typeof raw!=='string'||raw.length>50000)return [];
  const p=JSON.parse(raw),iv=Buffer.from(p.iv,'base64url'),tag=Buffer.from(p.tag,'base64url');
  if(p.v!==1||iv.length!==12||tag.length!==16)return [];
  const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(balanceAAD(uid));d.setAuthTag(tag);
  const entries=JSON.parse(Buffer.concat([d.update(Buffer.from(p.data,'base64url')),d.final()]).toString('utf8'));
  if(!Array.isArray(entries)||entries.length>200)return [];
  const allowed=new Map(projects.map(x=>[x.project,x])),seen=new Set(),out=[];
  for(const e of entries){
   const item=allowed.get(e?.project);
   if(!item||seen.has(e.project)||e.id!==sourceId(item)||typeof e.balance!=='number'||!Number.isFinite(e.balance)||Math.abs(e.balance)>1e18||!Number.isSafeInteger(e.asOf)||e.asOf<0||e.asOf>now+60000||!(e.version===null||typeof e.version==='string'&&/^\d{1,40}$/.test(e.version)))continue;
   seen.add(e.project);out.push({project:e.project,id:e.id,balance:e.balance,asOf:e.asOf,version:e.version});
  }
  return out;
 }catch{return [];}
}
function sealBalanceSnapshot(entries,uid,key){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(balanceAAD(uid));
 const data=Buffer.concat([c.update(JSON.stringify(entries),'utf8'),c.final()]);
 return JSON.stringify({v:1,iv:iv.toString('base64url'),tag:c.getAuthTag().toString('base64url'),data:data.toString('base64url')});
}
const publicBalances=entries=>entries.map(({project,balance,asOf})=>({project,balance,asOf}));
async function refreshBalances({body,profile,uid,jwt,config,env,projects,key,fetcher,now,balanceReader,versionReader}){
 if(Object.keys(body).sort().join(',')!=='action,project'||typeof body.project!=='string')deny();
 const target=body.project==='all'?projects:projects.filter(p=>p.project===body.project);if(!target.length)deny();
 const raw=profile.fields?.[BALANCE_FIELD]?.stringValue||'',old=readBalanceSnapshot(raw,uid,projects,key,now),entries=new Map(old.map(e=>[e.project,e]));
 // A targeted refresh is an explicit force-read; it also works if Drive metadata is disabled.
 const deadline=Date.now()+35000;
 const versions=body.project==='all'?await versionReader({env,projects:target,fetcher,now}):new Map();
 let unchanged=0,checked=0,failed=0,cursor=0;
 const pending=target.filter(item=>{const previous=entries.get(item.project),version=versions.get(sourceId(item));if(version&&previous?.version===version){unchanged++;return false;}return true;});
 await Promise.all(Array.from({length:Math.min(6,pending.length)},async()=>{
  while(cursor<pending.length){
   const item=pending[cursor++];if(Date.now()>deadline){failed++;continue;}
   try{
    const balance=await balanceReader({item,env,fetcher,now});
    if(typeof balance!=='number'||!Number.isFinite(balance)||Math.abs(balance)>1e18){failed++;continue;}
    checked++;
    const previous=entries.get(item.project),version=versions.get(sourceId(item))||null;
    // Only change persisted entries when the amount or known revision changes.
    if(previous?.balance===balance&&previous.version===version)continue;
    entries.set(item.project,{project:item.project,id:sourceId(item),balance,asOf:now,version});
   }catch{failed++;}
  }
 }));
 const next=projects.flatMap(p=>entries.has(p.project)?[entries.get(p.project)]:[]);
 const changed=next.length!==old.length||next.some(e=>JSON.stringify(e)!==JSON.stringify(old.find(x=>x.project===e.project)));
 if(changed){
  const value=sealBalanceSnapshot(next,uid,key);
  const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(config.project)+'/databases/(default)/documents:commit',{method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify({writes:[{update:{name:profile.name,fields:{[BALANCE_FIELD]:{stringValue:value}}},updateMask:{fieldPaths:[BALANCE_FIELD]},currentDocument:{updateTime:profile.updateTime}}]}),signal:AbortSignal.timeout(8000)});
  if(!r.ok){if(r.status===409||r.status===400)conflict();unavailable();}
  if((await r.json())?.writeResults?.length!==1)unavailable();
 }
 return {balances:publicBalances(next),checked,unchanged,failed,metadataAvailable:versions.size>0,stored:changed};
}
async function handleDirectory({jwt,body,config,env,projects,fetcher=fetch,verifyToken=verifyFirebaseAdminToken,now=Date.now(),ledgerReader=readLedger,ledgerConfig=ledgerCredentials,balanceReader=readDirectoryBalance,versionReader=readDirectoryVersions}){
 const action=body?.action||'directory',uid=extractUID(jwt);
 if(!['directory','decode_permissions','save_permissions','ledger_preview','refresh_balances'].includes(action))deny();
 await verifyToken(jwt,{project:config.project,uid});
 if(uid===config.uid&&(action==='directory'||action==='refresh_balances')){
  const profile=await readProfile(config.project,uid,jwt,fetcher);if(!activeRole(profile,'admin'))deny();
  const key=secret(env);
  if(action==='directory')return {projects,owner:true,balances:publicBalances(readBalanceSnapshot(profile.fields?.[BALANCE_FIELD]?.stringValue||'',uid,projects,key,now))};
  return refreshBalances({body,profile,uid,jwt,config,env,projects,key,fetcher,now,balanceReader,versionReader});
 }
 if(action==='refresh_balances')deny();
 if(action==='ledger_preview'){
  if(Object.keys(body).sort().join(',')!=='action,project'||typeof body.project!=='string')deny();
  const item=projects.find(p=>p.project===body.project);if(!item)deny();
  const profile=await readProfile(config.project,uid,jwt,fetcher);
  if(uid===config.uid){if(!activeRole(profile,'admin'))deny();}
  else{
   if(!activeRole(profile,'staff'))deny();
   const grants=readGrant(profileRaw(profile),uid,projects,secret(env),now);
   if(!grants.some(g=>g.project===item.project&&g.mode==='sheet'))deny();
  }
  // Current UID-bound grant checked before every service read, including cache hits.
  ledgerConfig(env);
  return {ledger:await ledgerReader({item,env,fetcher,now})};
 }
 const key=secret(env);
 const profile=await readProfile(config.project,uid,jwt,fetcher);
 if(action==='directory'){
  if(!activeRole(profile,'staff'))deny();
  return {owner:false,projects:staffRows(readGrant(profileRaw(profile),uid,projects,key,now),projects)};
 }
 if(uid!==config.uid||!activeRole(profile,'admin'))deny();
 if(action==='decode_permissions'){
  if(!Array.isArray(body.accounts)||body.accounts.length>200)deny();
  const seen=new Set();
  return {accounts:body.accounts.map(a=>{
   if(!a||!uidOK(a.uid)||a.uid===config.uid||seen.has(a.uid)||typeof a.raw!=='string'||a.raw.length>20000)deny();
   seen.add(a.uid);return {uid:a.uid,grants:readGrant(a.raw,a.uid,projects,key,now)};
  })};
 }
 const changes=body.changes;
 if(!Array.isArray(changes)||!changes.length||changes.length>200)deny();
 const seen=new Set();
 const normalized=changes.map(c=>{
  if(!c||!uidOK(c.uid)||c.uid===config.uid||seen.has(c.uid)||typeof c.base!=='string'||c.base.length>20000)deny();
  seen.add(c.uid);
  return {uid:c.uid,base:c.base,value:signGrant(c.uid,c.grants,projects,key,now)};
 });
 const writes=[],saved=[];
 // Optimistic concurrency: check every target before one atomic masked commit.
 // The owner Firebase token, not a service account, is used for both operations.
 for(let i=0;i<normalized.length;i+=8){
  const group=await Promise.all(normalized.slice(i,i+8).map(async c=>{
   const target=await readProfile(config.project,c.uid,jwt,fetcher);
   if(!activeRole(target,'staff'))deny();
   if(profileRaw(target)!==c.base)conflict();
   const value=c.value;
   return {uid:c.uid,value,write:{update:{name:target.name,fields:{[FIELD]:{stringValue:value}}},updateMask:{fieldPaths:[FIELD]},currentDocument:{updateTime:target.updateTime}}};
  }));
  for(const g of group){writes.push(g.write);saved.push({uid:g.uid,value:g.value});}
 }
 const r=await fetcher('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(config.project)+'/databases/(default)/documents:commit',
  {method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},body:JSON.stringify({writes}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){if(r.status===409||r.status===400)conflict();deny();}
 const result=await r.json();
 if(result?.writeResults?.length!==writes.length)unavailable();
 return {saved};
}
module.exports={handleDirectory,cleanGrants,signGrant,readGrant,staffRows,activeRole,readBalanceSnapshot,sealBalanceSnapshot};
