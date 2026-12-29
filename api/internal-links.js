'use strict';
const {verifyFirebaseAdminToken}=require('../server/cash-sync-guard.cjs');
const PROJECT='cscecmep-payment', PATH='internal-links-v1.json';
const INITIAL=Object.freeze([
  {
    "project": "PHU HUNG",
    "url": "https://docs.google.com/spreadsheets/d/1MAmprYCcy4WlA8vHiZ6UWAoFpD-QqF2yu2Q5CtI0V1Q/edit?gid=0#gid=0"
  },
  {
    "project": "H14-3",
    "url": "https://docs.google.com/spreadsheets/d/17x3pbx_-OlYSo60mA7kfFMHddz9rCVITKsQUx_cGiC4/edit?gid=0#gid=0"
  },
  {
    "project": "EATON",
    "url": "https://docs.google.com/spreadsheets/d/1iRxyqn_iF3UDUViwkfTMuRB8gSJfdEyImSVaftvtyRI/edit?gid=1350186176#gid=1350186176"
  },
  {
    "project": "CN8-2 · CR5-1B · S19-3",
    "url": "https://docs.google.com/spreadsheets/d/1hIHqV6ePxLl1zRh3AM2xhZH4SSpOKOlMkEgw_sHek7s/edit?usp=sharing"
  },
  {
    "project": "MD4-1",
    "url": "https://docs.google.com/spreadsheets/d/19huuzx9fAt1DzpERL3Z7DMeiNwF-2F4GiLIVketzx8w/edit?usp=sharing"
  }
]);
function fail(status,code){throw Object.assign(Error('Internal links request rejected'),{statusCode:status,internalLinksCode:code});}
function cleanLinks(rows){
 if(!Array.isArray(rows)||rows.length>100)fail(400);
 const seen=new Set();
 return rows.map(row=>{
  if(!row||typeof row.project!=='string'||typeof row.url!=='string')fail(400);
  const project=row.project.trim(),url=row.url.trim(),key=project.normalize('NFKC').toUpperCase();
  if(!project||project.length>100||/[\x00-\x1f\x7f]/.test(project)||seen.has(key)||url.length>1500)fail(400);
  let parsed;try{parsed=new URL(url)}catch{fail(400)}
  if(parsed.origin!=='https://docs.google.com'||parsed.username||parsed.password||!/^\/spreadsheets\/d\/[A-Za-z0-9_-]+\/edit\/?$/.test(parsed.pathname))fail(400);
  seen.add(key);return {project,url:parsed.href};
 });
}
function tokenUid(jwt){
 try{if(typeof jwt!=='string'||jwt.length>8192)fail(403);const parts=jwt.split('.');if(parts.length!==3)fail(403);const uid=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8')).sub;if(!/^[A-Za-z0-9_-]{4,128}$/.test(uid))fail(403);return uid;}catch{fail(403)}
}
async function authorize(jwt,fetcher=fetch,verifyToken=verifyFirebaseAdminToken){
 let uid;try{uid=tokenUid(jwt);await verifyToken(jwt,{project:PROJECT,uid},{fetcher});}catch(error){fail(error?.statusCode===403?403:503,'IL_AUTH_TOKEN');}
 const document='projects/'+PROJECT+'/databases/(default)/documents/authUsers/'+encodeURIComponent(uid);
 const base='https://firestore.googleapis.com/v1/';
 const headers={Authorization:'Bearer '+jwt};
 const mask=['role','disabled','active'];
 let p,r;
 // Read only role/active/disabled, not unrelated profile balances or grants.
 // A server-side REST transport failure may be recovered via the equivalent,
 // rules-checked batchGet for this same UID and same Firebase ID token.
 try{r=await fetcher(base+document+'?'+mask.map(f=>'mask.fieldPaths='+f).join('&'),{headers,signal:AbortSignal.timeout(8000)});}
 catch(error){
  console.warn('Internal links profile GET transport failure:',/^[A-Z0-9_]+$/.test(error?.cause?.code||'')?error.cause.code:'NETWORK');
 }
 if(r?.ok){
  try{p=(await r.json()).fields||{};}catch{console.warn('Internal links profile GET invalid response');}
 }else if(r){
  console.warn('Internal links profile GET HTTP:',r.status);
  if([401,403,404].includes(r.status))fail(403,'IL_PROFILE_HTTP_'+r.status);
  if(r.status===429)fail(503,'IL_PROFILE_HTTP_429');
  if(r.status!==400&&r.status<500)fail(503,'IL_PROFILE_HTTP_'+r.status);
 }
 if(!p){
  try{
   const response=await fetcher(base+'projects/'+PROJECT+'/databases/(default)/documents:batchGet',
    {method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({documents:[document],mask:{fieldPaths:mask}}),signal:AbortSignal.timeout(8000)});
   if(!response.ok){
    console.warn('Internal links profile batchGet HTTP:',response.status);
    fail([401,403,404].includes(response.status)?403:503,'IL_PROFILE_HTTP_'+response.status);
   }
   const items=await response.json();
   if(!Array.isArray(items)||items.length!==1||items[0]?.found?.name!==document)fail(403,'IL_PROFILE_READ');
   p=items[0].found.fields||{};
   console.info('Internal links role verified via batchGet after GET failure');
  }catch(error){if(error?.internalLinksCode)throw error;fail(503,'IL_PROFILE_READ');}
 }
 const role=String(p.role?.stringValue||'').toLowerCase();
 if(!['admin','staff'].includes(role)||('disabled' in p&&p.disabled?.booleanValue!==false)||('active' in p&&p.active?.booleanValue!==true))fail(403,'IL_PROFILE_ROLE');
 return role;
}
async function readDirectory(blob){
 // An empty private store can report an error on GET before the first saved
 // directory exists. Only use the original seed after a successful listing
 // confirms the exact pathname is absent. Never hide an existing saved file
 // or a failed storage/auth check behind a stale seed.
 let item,readFailed=false;
 try{item=await blob.get(PATH,{access:'private',useCache:false});}
 catch{readFailed=true;}
 if(readFailed||item?.statusCode===404){
  let listing;
  try{listing=await blob.list({prefix:PATH,limit:100});}catch{fail(503,'IL_STORAGE_READ');}
  if(!Array.isArray(listing?.blobs)||listing.hasMore!==false||listing.blobs.some(b=>!b||typeof b.pathname!=='string'||b.pathname===PATH))fail(503,'IL_STORAGE_READ');
  console.info('Internal links: storage GET failed; exact pathname absent in verified listing.');
  return {links:cleanLinks(INITIAL),version:null};
 }
 if(!item)return {links:cleanLinks(INITIAL),version:null};
 if(item.statusCode!==200||!item.stream||!item.blob?.etag||item.blob.size>200000)fail(503,'IL_STORAGE_FORMAT');
 const raw=await new Response(item.stream).text();if(raw.length>200000)fail(503,'IL_STORAGE_FORMAT');
 let data;try{data=JSON.parse(raw)}catch{fail(503,'IL_STORAGE_FORMAT')}
 if(data?.schema!==1)fail(503,'IL_STORAGE_FORMAT');
 try{return {links:cleanLinks(data.links),version:item.blob.etag};}catch{fail(503,'IL_STORAGE_FORMAT')}
}
async function handleDirectory({body,jwt,blob,authorizeRole=authorize}){
 const role=await authorizeRole(jwt);
 if(!body||!['list','save'].includes(body.action))fail(400);
 if(body.action==='save'&&role!=='admin')fail(403);
 if(body.action==='list')return {...await readDirectory(blob),canManage:role==='admin'};
 const links=cleanLinks(body.links);
 const current=await readDirectory(blob);
 if(body.version!==current.version)fail(409);
 if(JSON.stringify(links)===JSON.stringify(current.links))return {...current,canManage:true};
 let saved;
 try{saved=await blob.put(PATH,JSON.stringify({schema:1,links}),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:current.version!==null,...(current.version?{ifMatch:current.version}:{})});}
 catch(error){if(error?.name==='BlobPreconditionFailedError'||/already exists|precondition|etag/i.test(String(error?.message)))fail(409);fail(503)}
 if(!saved?.etag)fail(503);
 return {links,version:saved.etag,canManage:true};
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('Vary','Origin');
 if(req.method!=='POST')return res.status(405).json({error:'METHOD'});
 if(process.env.VERCEL_ENV!=='production'||!req.headers.host||req.headers.origin!=='https://'+req.headers.host)return res.status(403).json({error:'ACCESS',code:'IL_REQUEST_ORIGIN'});
 try{
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
  let blob;try{blob=await import('@vercel/blob');}catch{fail(503,'IL_STORAGE_SDK');}
  const result=await handleDirectory({body,jwt:String(req.headers['x-firebase-id-token']||''),blob});
  return res.status(200).json(result);
 }catch(error){const status=[400,403,409,503].includes(error?.statusCode)?error.statusCode:503;
  const code=error?.internalLinksCode||('IL_'+(status===409?'CONFLICT':status===400?'INVALID':status===403?'ACCESS':'UNAVAILABLE'));
  if(status===503)console.warn('Internal links request failed:',code);
  return res.status(status).json({error:status===409?'CONFLICT':status===400?'INVALID':status===403?'ACCESS':'UNAVAILABLE',code});}
}
module.exports=handler;
module.exports.cleanLinks=cleanLinks;
module.exports.handleDirectory=handleDirectory;
module.exports.authorize=authorize;
