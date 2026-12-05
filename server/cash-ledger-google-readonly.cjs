'use strict';
// Dedicated read-only Google principal; no Firebase admin credentials, Drive scope,
// impersonation, user tokens or client-supplied file identifiers.
const {createSign,createPrivateKey,createHash}=require('node:crypto');
const SCOPE='https://www.googleapis.com/auth/spreadsheets.readonly';
const TOKEN_URL='https://oauth2.googleapis.com/token';
const LEGACY=new Set(['OCEAN LINK','H14-3','SSIS','红鹤别墅1.1区']);
const FIELD_MASK='sheets(properties(title,hidden),merges,data(startRow,startColumn,rowMetadata(hiddenByUser,hiddenByFilter),columnMetadata(pixelSize,hiddenByUser,hiddenByFilter),rowData(values(effectiveValue,formattedValue,effectiveFormat(numberFormat(type))))))';
const MAX_BYTES=3*1024*1024,TTL=60000;
const fail=(code,statusCode=502)=>{throw Object.assign(Error(code),{statusCode,ledgerCode:code})};
function credentials(env){
 const raw=env.CASH_LEDGER_GOOGLE_SERVICE_ACCOUNT_JSON;
 if(typeof raw!=='string'||!raw.trim())fail('LEDGER_NOT_CONFIGURED',503);
 try{
  const c=JSON.parse(raw);
  if(c.type!=='service_account'||typeof c.client_email!=='string'||!/^[-a-z0-9.]+@[-a-z0-9.]+\.iam\.gserviceaccount\.com$/i.test(c.client_email)||typeof c.private_key!=='string'||c.private_key.length>12000||c.token_uri!==TOKEN_URL)throw Error('Invalid');
  const key=createPrivateKey(c.private_key);
  if(key.asymmetricKeyType!=='rsa')throw Error('Invalid');
  return {email:c.client_email,key,fingerprint:createHash('sha256').update(raw).digest('hex')};
 }catch{fail('LEDGER_NOT_CONFIGURED',503);}
}
function jwtAssertion(c,now,scope=SCOPE){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),iat=Math.floor(now/1000);
 const body=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:c.email,scope,aud:TOKEN_URL,iat,exp:iat+3600});
 const signer=createSign('RSA-SHA256');signer.update(body);signer.end();return body+'.'+signer.sign(c.key).toString('base64url');
}
const tokenCache=new Map(),tokenPending=new Map();
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.metadata.readonly';
const dataCache=new Map(),pending=new Map();
async function tokenFor(c,fetcher,now,scope=SCOPE){
 const key=c.fingerprint+'|'+scope,cached=tokenCache.get(key);
 if(cached?.until>now+60000)return cached.token;
 if(tokenPending.has(key))return tokenPending.get(key);
 const promise=(async()=>{
  const r=await fetcher(TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwtAssertion(c,now,scope)}).toString(),signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'});
  if(!r.ok)fail('LEDGER_GOOGLE_AUTH_FAILED',503);
  const p=await r.json();
  if(typeof p.access_token!=='string'||p.access_token.length<20||p.access_token.length>8192||!Number.isFinite(p.expires_in)||p.expires_in<=60)fail('LEDGER_GOOGLE_AUTH_FAILED',503);
  if(tokenCache.size>=8)tokenCache.delete(tokenCache.keys().next().value);tokenCache.set(key,{token:p.access_token,until:now+Math.min(3600,p.expires_in)*1000});return p.access_token;
 })();
 tokenPending.set(key,promise);
 try{return await promise;}finally{if(tokenPending.get(key)===promise)tokenPending.delete(key);}
}
async function limitedJSON(res){
 const header=Number(res.headers?.get?.('content-length')||0);
 if(header>16*1024*1024)fail('LEDGER_TOO_LARGE',422);
 if(!res.body?.getReader){const p=await res.json();if(Buffer.byteLength(JSON.stringify(p))>16*1024*1024)fail('LEDGER_TOO_LARGE',422);return p;}
 const reader=res.body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16*1024*1024){await reader.cancel();fail('LEDGER_TOO_LARGE',422);}chunks.push(Buffer.from(value));}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
 finally{reader.releaseLock();}
}
async function readUncached(item,c,fetcher,now){
 const id=new URL(item.url).pathname.split('/')[3];
 if(!/^[A-Za-z0-9_-]+$/.test(id))fail('LEDGER_SOURCE_INVALID');
 const token=await tokenFor(c,fetcher,now);
 const tabs=LEGACY.has(item.project)?['CASHCONTROL_VIEW',item.project]:[item.project],last=item.project==='FOXCONN'?'O':'N';
 const {parseLedgerGrid}=await import('../site/assets/js/cash-ledger-owner-viewer.mjs');
 for(const tab of tabs){
  const q=new URLSearchParams({includeGridData:'true',fields:FIELD_MASK});
  q.append('ranges',"'"+tab.replace(/'/g,"''")+"'!A:"+last);
  const r=await fetcher('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+'?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
  if(r.status===400&&tabs.length>1&&tab===tabs[0])continue;
  if(r.status===403||r.status===404)fail('LEDGER_GOOGLE_ACCESS_DENIED',503);
  if(!r.ok)fail('LEDGER_GOOGLE_READ_FAILED',502);
  let model;try{model=parseLedgerGrid(await limitedJSON(r),item.project,tab);}catch(e){if(e.ledgerCode)throw e;fail('LEDGER_MAIN_UNVERIFIED',422);}
  // Do not return source tab title, IDs, formulas, credentials, or Google response.
  const safe={project:model.project,rows:model.rows,merges:model.merges,widths:model.widths,n:model.n,at:now};
  const bytes=Buffer.byteLength(JSON.stringify(safe));if(bytes>MAX_BYTES)fail('LEDGER_TOO_LARGE',422);
  return safe;
 }
 fail('LEDGER_MAIN_UNVERIFIED',422);
}
async function readLedger({item,env,fetcher=fetch,now=Date.now()}){
 const c=credentials(env),key=c.fingerprint+'|'+item.project+'|'+item.url;
 for(const [k,v] of dataCache)if(v.expires<=now)dataCache.delete(k);
 const cached=dataCache.get(key);if(cached)return cached.model;
 if(pending.has(key))return pending.get(key);
 // Caller must authorize before calling this helper, including cache hits.
 if(pending.size>=4)fail('LEDGER_BUSY',503);
 const promise=readUncached(item,c,fetcher,now);
 pending.set(key,promise);
 try{const model=await promise;while(dataCache.size>=4)dataCache.delete(dataCache.keys().next().value);dataCache.set(key,{model,expires:now+TTL});return model;}
 finally{pending.delete(key);}
}
function parseDirectoryBalance(data,tab,col){
  const sheet=data?.sheets?.find(x=>x.properties?.title===tab);
  if(!sheet||sheet.properties.hidden===true||!Array.isArray(sheet.data))return null;
  const getColumn=index=>{
    const out=[];
    for(const grid of sheet.data){
      if((grid.startColumn||0)!==index)continue;
      (grid.rowData||[]).forEach((row,i)=>{const v=row.values?.[0]?.effectiveValue;out[(grid.startRow||0)+i]=v?.numberValue??v?.stringValue??null;});
    }
    return out;
  };
  const a=getColumn(0),b=getColumn(col),norm=x=>String(x??"").trim().normalize("NFKC").toLowerCase();
  const header=a.findIndex((v,i)=>["日期","date","ngày","ngày tháng"].includes(norm(v))&&["余额","balance","số dư"].includes(norm(b[i])));
  if(header<0)return null;
  let last=a.length-1;while(last>header&&!norm(a[last]))last--;
  if(last<=header||!["合计","总计","total","tổng cộng"].includes(norm(a[last])))return null;
  const value=b[last];
  if(typeof value!=="number"||!Number.isFinite(value))return null;
  if(b.slice(last+1).some(v=>typeof v==="number"))return null;
  return value;
}
const BALANCE_MASK='sheets(properties(title,hidden),data(startRow,startColumn,rowData(values(effectiveValue))))';
const itemId=item=>new URL(item.url).pathname.split('/')[3];
// Drive versions are only an optimization. No version or metadata failure => read the actual cells.
async function readDirectoryVersions({env,projects,fetcher=fetch,now=Date.now()}){
 const ids=new Set(projects.map(itemId)),out=new Map();
 try{
  const c=credentials(env),token=await tokenFor(c,fetcher,now,DRIVE_SCOPE);
  let page='';
  for(let i=0;i<3;i++){
   const q=new URLSearchParams({q:"trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet'",fields:'nextPageToken,files(id,version)',pageSize:'1000',spaces:'drive'});
   if(page)q.set('pageToken',page);
   const r=await fetcher('https://www.googleapis.com/drive/v3/files?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!r.ok)return new Map();
   const data=await limitedJSON(r);
   if(!Array.isArray(data.files))return new Map();
   for(const f of data.files)if(ids.has(f.id)&&typeof f.version==='string'&&/^\d{1,40}$/.test(f.version))out.set(f.id,f.version);
   page=data.nextPageToken;if(!page||out.size===ids.size)break;
  }
 }catch{return new Map();}
 return out;
}
async function readDirectoryBalance({item,env,fetcher=fetch,now=Date.now()}){
 const c=credentials(env),id=itemId(item);
 if(!/^[A-Za-z0-9_-]+$/.test(id))return null;
 const token=await tokenFor(c,fetcher,now),col=item.project==='FOXCONN'?14:13,letter=col===14?'O':'N';
 const tabs=LEGACY.has(item.project)?['CASHCONTROL_VIEW',item.project]:[item.project];
 for(const tab of tabs){
  const escaped="'"+tab.replace(/'/g,"''")+"'",q=new URLSearchParams({includeGridData:'true',fields:BALANCE_MASK});
  q.append('ranges',escaped+'!A:A');q.append('ranges',escaped+'!'+letter+':'+letter);
  const r=await fetcher('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+'?'+q,{headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6000)});
  if(r.status===400&&tabs.length>1&&tab===tabs[0])continue;
  if(!r.ok)return null;
  const value=parseDirectoryBalance(await limitedJSON(r),tab,col);
  return typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<=1e18?value:null;
 }
 return null;
}
module.exports={readLedger,credentials,jwtAssertion,FIELD_MASK,SCOPE,readDirectoryBalance,readDirectoryVersions,parseDirectoryBalance,BALANCE_MASK};
