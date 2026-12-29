'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {handleDirectory,authorize}=require('../api/internal-links.js');
const PATH='internal-links-v1.json', link={project:'Test',url:'https://docs.google.com/spreadsheets/d/test-id/edit'};
const role=r=>async()=>r;
const list=(blob,r='admin')=>handleDirectory({body:{action:'list'},jwt:'unused',blob,authorizeRole:role(r)});
const rejectRead=async()=>{throw Error('Get failed')};
const exact=links=>({statusCode:200,stream:new Response(JSON.stringify({schema:1,links})).body,blob:{etag:'saved',size:100}});
test('empty store defaults to all 5 original entries without writing',async()=>{
 const a=await list({get:async()=>null});assert.deepEqual(a.links.map(x=>x.project),['PHU HUNG','H14-3','EATON','CN8-2 · CR5-1B · S19-3','MD4-1']);assert.equal(a.version,null);assert.equal(a.canManage,true);
});
test('failed initial GET or 404 with verified missing object recovers only existing seed',async()=>{
 for(const get of [rejectRead,async()=>({statusCode:404})]){
  const a=await list({get,list:async options=>{assert.equal(options.prefix,PATH);return {blobs:[],hasMore:false}}},'staff');
  assert.equal(a.links.length,5);assert.equal(a.canManage,false);
 }
});
test('existing saved directory is never hidden or replaced',async()=>{
 const result=await list({get:async()=>exact([link])});assert.deepEqual(result.links,[link]);assert.equal(result.version,'saved');
 await assert.rejects(list({get:rejectRead,list:async()=>({blobs:[{pathname:PATH}],hasMore:false})}),{statusCode:503,internalLinksCode:'IL_STORAGE_READ'});
});
test('failed or incomplete storage listing fails closed',async()=>{
 for(const result of [null,{blobs:[],hasMore:true},{blobs:[],hasMore:undefined}]){
  await assert.rejects(list({get:rejectRead,list:async()=>result}),{statusCode:503});
 }
 await assert.rejects(list({get:rejectRead,list:rejectRead}),{statusCode:503});
});
test('malformed data does not fall back to seed',async()=>{
 await assert.rejects(list({get:async()=>({statusCode:200,stream:new Response('invalid').body,blob:{etag:'e',size:7}})}),{statusCode:503,internalLinksCode:'IL_STORAGE_FORMAT'});
});
test('staff cannot save and admin stale revision cannot overwrite',async()=>{
 const body={action:'save',version:null,links:[link]};
 await assert.rejects(handleDirectory({body,blob:{},authorizeRole:role('staff')}),{statusCode:403});
 await assert.rejects(handleDirectory({body,blob:{get:async()=>exact([])},authorizeRole:role('admin')}),{statusCode:409});
});
test('admin saves atomically with correct ETag and unchanged private access',async()=>{
 const result=await handleDirectory({body:{action:'save',version:'saved',links:[link]},authorizeRole:role('admin'),blob:{get:async()=>exact([]),put:async(path,raw,opts)=>{
 assert.equal(path,PATH);assert.deepEqual(JSON.parse(raw),{schema:1,links:[link]});assert.equal(opts.access,'private');assert.equal(opts.ifMatch,'saved');assert.equal(opts.allowOverwrite,true);return {etag:'next'};
 }}});
 assert.equal(result.version,'next');
});
test('role reads only after token verification; reject unauthorized, inactive, disabled',async()=>{
 const jwt='x.'+Buffer.from(JSON.stringify({sub:'uid-1234'})).toString('base64url')+'.x';
 const verify=async(token,config)=>{assert.equal(token,jwt);assert.equal(config.uid,'uid-1234');assert.equal(config.project,'cscecmep-payment')};
 for(const r of ['admin','staff'])assert.equal(await authorize(jwt,async()=>({ok:true,json:async()=>({fields:{role:{stringValue:r}}})}),verify),r);
 for(const fields of [{role:{stringValue:'other'}},{role:{stringValue:'admin'},disabled:{booleanValue:true}},{role:{stringValue:'staff'},active:{booleanValue:false}}])
  await assert.rejects(authorize(jwt,async()=>({ok:true,json:async()=>({fields})}),verify),{statusCode:403,internalLinksCode:'IL_PROFILE_ROLE'});
 await assert.rejects(authorize(jwt,async()=>{throw Error('must not read')},async()=>{throw Object.assign(Error('invalid'),{statusCode:403})}),{statusCode:403,internalLinksCode:'IL_AUTH_TOKEN'});
});
test('profile read uses only role fields, retries transient GET through same-token batchGet',async()=>{
 const jwt='x.'+Buffer.from(JSON.stringify({sub:'uid-1234'})).toString('base64url')+'.x';
 let calls=0;
 const r=await authorize(jwt,async(url,opts)=>{
  calls++;assert.equal(opts.headers.Authorization,'Bearer '+jwt);
  if(calls===1){assert.match(url,/authUsers\/uid-1234\?mask.fieldPaths=role/);return {ok:false,status:503};}
  assert.match(url,/documents:batchGet$/);assert.equal(opts.method,'POST');
  const body=JSON.parse(opts.body);assert.deepEqual(body.mask.fieldPaths,['role','disabled','active']);assert.deepEqual(body.documents,['projects/cscecmep-payment/databases/(default)/documents/authUsers/uid-1234']);
  return {ok:true,json:async()=>[{found:{name:body.documents[0],fields:{role:{stringValue:'admin'}}}}]};
 },async()=>{});
 assert.equal(r,'admin');assert.equal(calls,2);
});
test('profile denial and quota errors never trigger fallback or authorize',async()=>{
 const jwt='x.'+Buffer.from(JSON.stringify({sub:'uid-1234'})).toString('base64url')+'.x';
 for(const status of [401,403,404,429]){
  let calls=0;
  await assert.rejects(authorize(jwt,async()=>{calls++;return {ok:false,status}},async()=>{}),{internalLinksCode:'IL_PROFILE_HTTP_'+status});
  assert.equal(calls,1);
 }
});
