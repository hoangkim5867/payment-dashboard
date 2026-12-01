'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{generateKeyPairSync,verify}=require('node:crypto');
const {credentials,jwtAssertion,readLedger,FIELD_MASK,SCOPE}=require('../../server/cash-ledger-google-readonly.cjs');
const {handleDirectory}=require('../../server/cash-directory-access.cjs');
const pair=generateKeyPairSync('rsa',{modulusLength:2048});
const env={CASH_LEDGER_GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({type:'service_account',client_email:'ledger-viewer@test-project.iam.gserviceaccount.com',private_key:pair.privateKey.export({type:'pkcs8',format:'pem'}),token_uri:'https://oauth2.googleapis.com/token'})};
const item={project:'TEST',url:'https://docs.google.com/spreadsheets/d/abc123/edit'};
const row=a=>({values:a.map(v=>({effectiveValue:typeof v==='number'?{numberValue:v}:{stringValue:v},formattedValue:String(v)}))});
const fixture=()=>{let h=Array(14).fill('');h[0]='日期';h[7]='支出';h[13]='余额';let t=Array(14).fill('');t[0]='合计';t[13]=100;return {sheets:[{properties:{title:'TEST',hidden:false},data:[{rowData:[row(['TEST项目现金流明细表']),row(['期间']),row(h),row([]),row(t)]}]}]};};
test('service credential fixed readonly scope, signed assertion, no delegation',()=>{
 const c=credentials(env),jwt=jwtAssertion(c,1800000000000),[h,p,s]=jwt.split('.'),body=JSON.parse(Buffer.from(p,'base64url'));
 assert.equal(body.scope,SCOPE);assert.equal(body.aud,'https://oauth2.googleapis.com/token');assert.equal(body.sub,undefined);assert.equal(body.exp-body.iat,3600);
 assert.equal(verify('RSA-SHA256',Buffer.from(h+'.'+p),pair.publicKey,Buffer.from(s,'base64url')),true);
 assert.throws(()=>credentials({}),e=>e.ledgerCode==='LEDGER_NOT_CONFIGURED');
 assert.throws(()=>credentials({CASH_LEDGER_GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({...JSON.parse(env.CASH_LEDGER_GOOGLE_SERVICE_ACCOUNT_JSON),token_uri:'https://evil.invalid'})}),e=>e.ledgerCode==='LEDGER_NOT_CONFIGURED');
 assert.equal((FIELD_MASK.match(/\(/g)||[]).length,(FIELD_MASK.match(/\)/g)||[]).length);
});
test('service read returns sanitized visible model and caches only successful reads',async()=>{
 let calls=[];const fetcher=async(u,o)=>{calls.push([u,o]);if(u.includes('oauth2.googleapis.com'))return {ok:true,json:async()=>({access_token:'test-token-12345678901234567890',expires_in:3600})};return {ok:true,json:async()=>fixture()};};
 const a=await readLedger({item,env,fetcher,now:1800000000000}),b=await readLedger({item,env,fetcher,now:1800000001000});
 assert.equal(a.rows.at(-1)[13].value,100);assert.deepEqual(a,b);assert.equal(calls.length,2);assert.equal(calls[1][1].method,undefined);
 assert.equal(new URL(calls[1][0]).searchParams.get('ranges'),"'TEST'!A:N");
 assert.doesNotMatch(JSON.stringify(a),/abc123|access_token|private_key|DATA_CASHCONTROL|HISTORY_BACKUP/);assert.equal(a.tab,undefined);
});
test('owner authorization happens before service reader; staff, bad project and extra fields denied',async()=>{
 const makeJwt=uid=>'a.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.b';
 const profile={name:'projects/p/databases/(default)/documents/authUsers/owner1',updateTime:'1',fields:{role:{stringValue:'admin'}}};
 let reads=0,ledger=0,checks=0;
 const args={config:{uid:'owner1',project:'p'},env,projects:[item],verifyToken:async()=>{},fetcher:async()=>{reads++;return {ok:true,json:async()=>profile};},ledgerConfig:()=>{checks++;},ledgerReader:async({item:p})=>{ledger++;return {project:p.project};}};
 const body={action:'ledger_preview',project:'TEST'};
 await assert.rejects(handleDirectory({...args,jwt:makeJwt('staff1'),body}),e=>e.statusCode===403);
 await assert.rejects(handleDirectory({...args,jwt:makeJwt('owner1'),body:{...body,spreadsheetId:'evil'}}),e=>e.statusCode===403);
 await assert.rejects(handleDirectory({...args,jwt:makeJwt('owner1'),body:{...body,project:'OTHER'}}),e=>e.statusCode===403);
 assert.equal(reads,0);assert.equal(ledger,0);assert.equal(checks,0);
 assert.deepEqual(await handleDirectory({...args,jwt:makeJwt('owner1'),body}),{ledger:{project:'TEST'}});
 assert.equal(reads,1);assert.equal(ledger,1);
 profile.fields.disabled={booleanValue:true};await assert.rejects(handleDirectory({...args,jwt:makeJwt('owner1'),body}),e=>e.statusCode===403);assert.equal(ledger,1);
});
