'use strict';
/* Manual Admin-only multi-project Google Sheets writer.
 * Preview is read-only. Commit is independently disabled until the server
 * explicit release flag is set after TEST confirmation.
 * Original worksheet is NEVER updated, renamed, hidden or deleted.
 */
const {readConfig,verifyFirebaseAdminToken}=require('../server/cash-sync-guard.cjs');
const core=require('../server/cash-sync-multi-project-core.cjs');
const adapter=require('../server/cash-sync-multi-project-adapter.cjs');
const human=require('../server/cash-sync-human-ledger.cjs');
const {canWriteTarget,canWriteMonthlyTarget}=require('../server/cash-sync-multi-targets.cjs');
const {inspect:inspectBatchSource}=require('../server/cash-sync-batch-source-reader.cjs');
const {canWriteS13Test,testGateChecks}=require('../server/cash-sync-s13-test-target.cjs');
const {verifyTestAdmin}=require('../server/cash-sync-s13-test-admin.cjs');
const {inspect:inspectVerifiedSource}=require('./cash-sync-source-readonly.js')._internals;
const {planMonth,parseValues,sha,net}=core;
const {MIRROR,VIEW,parseStoredMirror,verifyExistingView,compileBatch}=adapter;
const prefix='https://sheets.googleapis.com/v4/spreadsheets/';
const die=(message,code=409)=>{throw Object.assign(new Error(message),{statusCode:code})};
function validBody(payload){
 if(!payload||Array.isArray(payload)||typeof payload!=='object'||
    JSON.stringify(payload).length>850000)die('Dữ liệu đồng bộ không hợp lệ.',413);
 const {action,project,month,spreadsheetId,historySheetId,source,signature,expectedMonthClosing}=payload;
 if(!['preview','commit'].includes(action)||typeof project!=='string'||
    !project.trim()||project.length>180||
    !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||month<'2026-10'||
    typeof spreadsheetId!=='string'||!/^[A-Za-z0-9_-]{20,100}$/.test(spreadsheetId)||
    !Number.isSafeInteger(historySheetId)||historySheetId<0||
    !Array.isArray(source)||source.length>3000||
    expectedMonthClosing!==undefined&&!Number.isFinite(expectedMonthClosing)||
    action==='commit'&&(!/^[a-f0-9]{64}$/.test(signature)||!['SYNC_THIS_PROJECT','SYNC_CORRECTIONS_THIS_PROJECT'].includes(payload.confirm)))
  die('Thiếu ID dự án, tháng, file Google hoặc xác nhận ký số.',400);
 // Export Excel review packages carry row positions, NOT immutable source IDs.
 // Never let a signed preview or a release flag turn those positions into writes.
 if(action==='commit'&&source.some(row=>
   typeof row?.id!=='string'||!row.id.trim()||
   /^excel-row:/i.test(row.id.trim())))
   die('Thiếu ID giao dịch Cash Control gốc; chỉ có vị trí dòng Excel, KHÔNG ghi.',409);
 return payload;
}
// The Sheets per-user minute quota can be exhausted by many project
// preflights, even with zero writes. Back off ONLY idempotent GETs on 429
// and transient 5xx, honoring Retry-After. Never repeat batchUpdate POST.
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function google(bearer,id,extra,method='GET',body=null){
 const read=method==='GET',maxAttempts=read?5:1;
 for(let attempt=0;attempt<maxAttempts;attempt++){
  let result;
  try{
   result=await fetch(prefix+encodeURIComponent(id)+extra,{
    method,headers:{Authorization:bearer,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(read?12000:28000)
   });
  }catch{
   if(!read||attempt===maxAttempts-1)die('Kết nối Google Sheets bị gián đoạn.',502);
   await pause(Math.min(1000*2**attempt,8000));continue;
  }
  if(result?.ok){
   try{return await result.json()}
   catch{die('Google Sheets trả về dữ liệu không đọc được.',502)}
  }
  const retryable=read&&[429,500,502,503,504].includes(result.status);
  if(retryable&&attempt<maxAttempts-1){
   const retryAfter=Number(result.headers?.get?.('retry-after'));
   const recommended=Number.isFinite(retryAfter)&&retryAfter>0?
     retryAfter*1000:2500*2**attempt;
   await pause(Math.max(1250,Math.min(12000,recommended)));
   continue;
  }
  const reason=result.status===429?'vượt giới hạn lượt đọc; chưa gửi lệnh ghi': 
    result.status===401||result.status===403?'phiên Google hoặc quyền truy cập cần kiểm tra':
    'yêu cầu không thành công';
  die('Google Sheets HTTP '+result.status+' · '+reason+'.',502);
 }
}
const tabById=(meta,id)=>meta.sheets?.find(x=>x.properties?.sheetId===id)?.properties;
const tabByTitle=(meta,title)=>meta.sheets?.find(x=>x.properties?.title===title)?.properties;
const range=(title,cols)=>"'"+title.replace(/'/g,"''")+"'!"+cols;
async function state(bearer,id,historySheetId,project=''){
 const meta=await google(bearer,id,
  '?fields=spreadsheetId,properties(title),sheets(properties(sheetId,title,hidden,gridProperties(rowCount,columnCount)))');
 if(meta.spreadsheetId!==id)die('Google file ID không khớp.');
 const historic=tabById(meta,historySheetId);
 if(!historic||[MIRROR,VIEW].includes(historic.title))
  die('Chưa xác minh được tab lịch sử theo gid.');
 const mirrored=tabByTitle(meta,MIRROR);
 const legacy=tabByTitle(meta,VIEW);
 const main=project&&human.canonicalTab(meta,project);
 const modern=!!(mirrored&&!legacy&&main&&
  human.isHistoryTitle(historic.title,project)&&
  historic.hidden===true&&main.sheetId!==historic.sheetId);
 // Some established workbooks still expose the original history tab and
 // a machine-readable CASHCONTROL_VIEW. After a verified one-time layout
 // migration, the same original gid is hidden and CASHCONTROL_VIEW becomes
 // the visible Chinese ledger, without changing any history, mirror or link.
 const legacyHistoryNames={'OCEAN LINK':'Ocean Link','H14-3':'H14-3',
   SSIS:'SSIS','红鹤别墅1.1区':'红鹤别墅'};
 const migratedLegacy=!!(mirrored&&legacy&&historic.hidden===true&&
   historic.title===legacyHistoryNames[project]&&
   legacy.hidden!==true&&mirrored.hidden===true);
 const view=legacy||(modern?main:null);
 const humanView=modern||migratedLegacy;
 if(project==='PHU HUNG'&&mirrored&&!view&&
    tabByTitle(meta,'PHU HUNG')&&
    tabByTitle(meta,'PHU_HUNG_HISTORY_BACKUP'))
  die('PHU HUNG đã có tab tổng hợp PHU HUNG và mirror kỹ thuật từ đợt triển khai trước. Dùng chức năng đồng bộ PHU HUNG hiện có, không tạo CASHCONTROL_VIEW thứ hai.');
 if(Boolean(mirrored)!==Boolean(view))
  die('Google có tab kỹ thuật dở dang, không tự sửa.');
 if(mirrored&&mirrored.hidden!==true)die('Tab dữ liệu kỹ thuật không còn được ẩn.');
 if(view&&view.hidden===true)die('Tab tổng hợp đã bị ẩn bất thường.');
 if([historic,mirrored,view].some(x=>x&&x.gridProperties?.rowCount>20000))
  die('Tab Google quá 20.000 dòng.');
 const ranges=[range(historic.title,'A1:O20000')];
 if(mirrored)ranges.push(range(MIRROR,'A1:S20000'));
 if(view)ranges.push(range(view.title,humanView?'A1:O20000':'A1:R20000'));
 const params=new URLSearchParams({
  valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'
 });
 for(const item of ranges)params.append('ranges',item);
 const [values,formulas]=await Promise.all([
  google(bearer,id,'/values:batchGet?'+params),
  view?google(bearer,id,'/values/'+encodeURIComponent(
    range(view.title,
     (humanView&&project!=='FOXCONN'?'N':'O')+'1:'+
     (humanView&&project!=='FOXCONN'?'N':'O')+'20000'))+
    '?valueRenderOption=FORMULA'):Promise.resolve(null)
 ]);
 if(values.spreadsheetId!==id||values.valueRanges?.length!==ranges.length)
  die('Google Sheets trả thiếu vùng dữ liệu đối chiếu.',502);
 const [raw,oldMirror,oldView]=values.valueRanges;
 const mirror=mirrored?parseStoredMirror(oldMirror.values||[],{
   project,history:raw.values||[]
 }):[];
 if(mirrored&&!mirror)die('Mirror trống hoặc sai header; không ghi.');
 return {meta,history:raw.values||[],mirror,view:oldView?.values||[],
  formulas:formulas?.values||[],hasTabs:!!mirrored,humanView};
}
const equalCells=(a,b)=>a.length===b.length&&a.every((row,i)=>
 Array.isArray(row)&&Array.isArray(b[i])&&row.length===b[i].length&&
 row.every((value,j)=>typeof value==='number'&&typeof b[i][j]==='number'?
  Math.abs(value-b[i][j])<0.000001:String(value??'')===String(b[i][j]??'')));
async function prepare(bearer,input){
 const snapshot=await state(bearer,input.spreadsheetId,input.historySheetId,input.project);
 const foxconn=input.project.normalize('NFKC').trim().toUpperCase()==='FOXCONN';
 const opening=input.openingBalance===null||input.openingBalance===undefined?
  null:Number(input.openingBalance);
 if(opening!==null&&!Number.isFinite(opening))die('Số dư đầu kỳ không hợp lệ.');
 const normalized=input.source.map(record=>{
  const values=parseValues(record?.values,{foxconn});
  if(record.hash!==sha(values))die('Nguồn Cash Control thay đổi trong lúc chuẩn bị: '+
   String(record?.id||'').slice(0,45));
  return {...record,values};
 });
 if(snapshot.hasTabs){
  const monthRows=snapshot.mirror.filter(r=>
   String(r.values?.[0]||'').slice(0,7)===input.month).map(r=>({
    id:r.id,project:r.project,month:input.month,values:r.values
   }));
  const existing=planMonth({project:input.project,month:input.month,
   source:monthRows,history:snapshot.history,mirror:snapshot.mirror,
   foxconn,openingBalance:opening});
  if(existing.status!=='CANDIDATES_ONLY')
   die('VIEW kỹ thuật hiện tại có giao dịch chưa xác minh.');
  if(snapshot.humanView)
   human.verifyHumanView(snapshot.view,snapshot.formulas,existing,
    {project:input.project,foxconn});
  else verifyExistingView(snapshot.view,snapshot.formulas,existing);
 }
 const plan=planMonth({project:input.project,month:input.month,
  source:normalized,history:snapshot.history,mirror:snapshot.mirror,
  foxconn,openingBalance:opening,
  allowCorrections:input.project!=='S13-2',
  allowCrossMonthPaymentCorrections:input.project!=='S13-2'});
 if(plan.status!=='CANDIDATES_ONLY')
  return {blocked:plan.reviews,plan,snapshot};
 let batch;
 if(snapshot.humanView){
   const monthRows=snapshot.mirror.filter(r=>
     String(r.values?.[0]||'').slice(0,7)===input.month).map(r=>({
     id:r.id,project:r.project,month:input.month,values:r.values
   }));
   const previousPlan=planMonth({project:input.project,month:input.month,
     source:monthRows,history:snapshot.history,mirror:snapshot.mirror,
     foxconn,openingBalance:opening});
   batch=human.compileHumanBatch({plan,previousPlan,snapshot,
     historySheetId:input.historySheetId,foxconn});
 }else batch=compileBatch({plan,metadata:snapshot.meta,
  historySheetId:input.historySheetId});
 return {plan,snapshot,batch,blocked:[]};
}
async function handler(req,res,testOnly=false){
 // Only server-attested pre-write failures can safely let the next project run.
 let googleWriteAttempted=false;
 res.setHeader('Cache-Control','no-store,max-age=0');
 res.setHeader('Content-Type','application/json; charset=utf-8');
 if(req.method!=='POST')return res.status(405).json({error:'Only POST supported.'});
 if(!req.headers.host||req.headers.origin!=='https://'+req.headers.host)
  return res.status(403).json({error:'Cross-origin request rejected.'});
 try{
  const token=String(req.headers['x-firebase-id-token']||'');
  if(testOnly)await verifyTestAdmin(token,process.env);
  else await verifyFirebaseAdminToken(token,readConfig(process.env));
  const authorization=String(req.headers.authorization||'');
  if(!/^Bearer [A-Za-z0-9._~-]{20,4096}$/.test(authorization))
   die('Google OAuth token missing.',401);
  const input=validBody(typeof req.body==='string'?JSON.parse(req.body):req.body);
  // Never route a mixed-case/whitespace/fullwidth S13-2 alias through the
  // generic Payment-only gate. Its three-posting release was scoped to the
  // EXACT canonical project name and pinned original four IDs.
  if(!testOnly&&input.action==='commit'&&
     String(input.project).normalize('NFKC').trim().toUpperCase()==='S13-2'&&
     input.project!=='S13-2')
    die('S13-2 Production yêu cầu tên dự án chuẩn; KHÔNG ghi.',409);
  const writeConfigured=testOnly?
   canWriteS13Test(process.env,input):
   input.project==='S13-2'?
     canWriteTarget(process.env,input.project,input.spreadsheetId,input.historySheetId):
     canWriteMonthlyTarget(process.env,input.project,input.spreadsheetId,
       input.historySheetId,input.month);
  if(input.action==='commit'&&!writeConfigured)
   die('Dự án/file Google chưa được cho phép ghi trên máy chủ hoặc chưa bật phát hành.',503);
  // S13 production can only commit the three October salary/tax postings that
  // were independently verified from two protected Firestore source documents.
  // This gate is separate from the manual 35-project runner's sourceComplete flag.
  // NEVER infer that all Payment aliases or the whole project are complete.
  if(!testOnly&&input.action==='commit'&&
     String(input.project).normalize('NFKC').trim().toUpperCase()==='S13-2'){
   if(input.project!=='S13-2')
    die('S13-2 Production yêu cầu tên dự án chuẩn; KHÔNG ghi.',409);
   if(input.month!=='2026-10'||
      input.spreadsheetId!=='1s7-EZqTfS_6raZDxpK74m5gxDoAbRwBIJptCkG2lyUg'||
      input.historySheetId!==1543850344||
      !Number.isSafeInteger(input.revision)||input.revision<0||
      input.expectedMonthClosing!==-72663856||
      input.source.length!==3)
    die('S13-2 Production chỉ cho phép ba khoản đã xác minh của tháng 10/2026.',409);
   const integrity=await inspectVerifiedSource({
    env:process.env,firebaseJwt:token,
    action:'s13_integrity',revision:input.revision,
    source:input.source.map(r=>({id:r.id,values:r.values}))
   });
   if(integrity?.pinnedSourceMatched!==true||integrity.verifiedSourceItems!==4||
      integrity.groupedGoogleRows!==3||
      integrity.scopedCashEntriesMatched!==true||
      integrity.extraPrivateAndLegacyCashEntries!==0||
      integrity.sourceRevision!==input.revision||
      integrity.canSync!==false||integrity.sourceComplete!==false||
      integrity.googleWrites!==0)
    die('Nguồn S13-2 chưa được chứng thực độc lập; KHÔNG ghi.',409);
  }
  const current=await prepare(authorization,input);
  // A pre-existing October in original Google or in our immutable mirrored
  // postings means this project starts from November. Otherwise backfill
  // begins October. Never touch the old historical tab or re-post that month.
  const projectStartMonth=core.startMonthFromGoogle({
    history:current.snapshot.history,mirror:current.snapshot.mirror
  });
  if(!testOnly&&input.action==='commit'&&input.project!=='S13-2'&&
     input.month<projectStartMonth)
   die('PROJECT_MONTH_ALREADY_IN_GOOGLE_START_FROM_'+
      projectStartMonth.replace('-','_'),409);
  if(testOnly&&(!/S13[-_ ]?2/i.test(String(current.snapshot.meta.properties?.title||''))||
     !/TEST/i.test(String(current.snapshot.meta.properties?.title||''))))
   die('Chỉ được ghi vào bản sao S13-2 TEST có tên xác minh qua Google metadata.');
  if(testOnly&&Math.abs(core.auditHistory(current.snapshot.history).closingBalance-65583133)>0.00001)
   die('S13-2 TEST không khớp số dư sổ gốc trước ba khoản (65.583.133 VND).');
  if(current.blocked.length)
   return res.status(409).json({error:'Có khoản cần đối chiếu, không ghi.',
    project:input.project,blocked:current.blocked.slice(0,30),writes:0,writeAttempted:false});
  const {plan,snapshot,batch}=current;
  const monthClosingBalance=plan.viewRows.reduce((balance,row)=>
   row.values[0].slice(0,7)<=input.month?balance+net(row.values):balance,plan.historicalOpening);
  // A long VND ledger and Cash Control's monthly totals sum in different
  // orders. Allow sub-cent floating-point noise, not monetary differences.
  if(input.expectedMonthClosing!==undefined&&
     Math.abs(monthClosingBalance-input.expectedMonthClosing)>0.001){
   const format=n=>n.toLocaleString('vi-VN',{maximumFractionDigits:6});
   die('Số dư cuối tháng lệch · Google '+format(monthClosingBalance)+
     ' đ · Cash Control '+format(input.expectedMonthClosing)+' đ.');
  }
  const summary={project:plan.project,month:plan.month,
   historical:plan.viewRows.filter(x=>x.origin==='HISTORY').length,
   generated:plan.viewRows.length,changes:plan.changes.length,
   // Bind-existing-history is technical bookkeeping, NOT a new payment.
   // Never tell Admin to approve 70 "new" rows when 68 already exist.
   newRows:plan.changes.filter(x=>x.action==='append'||x.action==='append-backfill').length,
   backfillRows:plan.changes.filter(x=>x.action==='append-backfill').length,
   corrections:plan.corrections||[],
   correctedRows:(plan.corrections||[]).length,
   boundExisting:plan.changes.filter(x=>x.action==='bind-history').length,
   closingBalance:plan.closingBalance,monthClosingBalance,originalUntouched:true};
  if(input.action==='preview')
   return res.status(200).json({mode:'preview',summary,signature:batch.fingerprint,
    writeConfigured,...(testOnly&&!writeConfigured?{testGateChecks:testGateChecks(process.env,input)}:{}),writes:0});
  if(plan.corrections?.length&&input.action==='commit'&&
     input.confirm!=='SYNC_CORRECTIONS_THIS_PROJECT')
   die('Khoản đã đồng bộ có thay đổi số tiền/ngày; cần Admin duyệt riêng từng khoản.',409);
  if(input.action==='commit'&&input.confirm==='SYNC_CORRECTIONS_THIS_PROJECT'&&
     !plan.corrections?.length)
   die('Không có khoản điều chỉnh để xác nhận riêng.',409);
  if(input.signature!==batch.fingerprint)
   die('Google hoặc nguồn Cash Control đã thay đổi sau bước xem trước.');
  if(!plan.changes.length&&snapshot.hasTabs)
   return res.status(200).json({mode:'unchanged',summary,writes:0});
  if(!testOnly&&input.project!=='S13-2'){
   // Original Google history is independently compared by prepare(); the
   // source proof is required for new machine postings and corrections,
   // including a moved Payment ID verified in its new paid month. Historical
   // bindings do not mutate the original worksheet.
   const missingIds=new Set(plan.changes.filter(change=>
     change.action==='append'||change.action==='append-backfill'||change.action==='correct')
     .map(change=>change.id));
   const missingRows=input.source.filter(row=>missingIds.has(row.id));
   if(missingRows.length!==missingIds.size)
    die('Số giao dịch mới không khớp ID Cash Control gốc.',409);
   if(missingRows.length){
    if(!Number.isSafeInteger(input.revision)||input.revision<0||
       missingRows.length>1000||
       missingRows.some(row=>!Array.isArray(row?.members)||
         row.members.length<1||typeof row.sourceClass!=='string'))
     die('Thiếu ID chứng từ gốc của giao dịch mới; KHÔNG ghi.',409);
    const verified=await inspectBatchSource({
      env:process.env,jwt:token,
      input:{action:'verify_monthly_projects',
        candidateOnly:true,month:input.month,
        revision:input.revision,projects:[{
          project:input.project,
          records:missingRows.map(row=>({
            id:row.id,project:row.project,month:row.month,
            sourceClass:row.sourceClass,members:row.members,
            // Google writer uses 14 normalized fields; source proof accepts
            // 13 fields for standard ledgers or 14 for FOXCONN and independently re-normalizes them.
            values:row.values.slice(0,input.project==='FOXCONN'?14:13),hash:row.hash
          }))
        }]}
    });
    if(verified.kind!=='INDEPENDENT_MONTHLY_SOURCE_BATCH_READONLY_V1'||
       verified.newlyAppendedOnly!==true||
       verified.month!==input.month||verified.revision!==input.revision||
       verified.projects?.length!==1||
       verified.projects[0]?.project!==input.project||
       verified.projects[0]?.verified!==true||
       verified.googleWrites!==0||verified.canWrite!==false){
      // Expose only finite, machine-defined blocker CODES to the signed
      // Admin. Never return source rows, financial values, member IDs or
      // Firestore document paths. A refusal is BEFORE any Google batchUpdate.
      const diagnostic=Array.isArray(verified.projects?.[0]?.blockers)?
        verified.projects[0].blockers.filter(code=>
          typeof code==='string'&&/^[A-Z0-9_]{3,96}$/.test(code)).slice(0,12):[];
      const error=Error('ID nguồn Payment/Cash Control của dòng MỚI chưa đạt; KHÔNG ghi.');
      error.statusCode=409;error.sourceBlockers=diagnostic.length?
        diagnostic:['SOURCE_ATTESTATION_CONTRACT_MISMATCH'];
      error.sourceRowsChecked=missingRows.length;
      throw error;
    }
   }
  }
  // Atomic Google batchUpdate only touches machine-owned grid IDs.
  // After this point, a timeout may hide a successful Google write.
  googleWriteAttempted=true;
  await google(authorization,input.spreadsheetId,':batchUpdate','POST',
   {requests:batch.requests,includeSpreadsheetInResponse:false});
  // Verify exact mirror data, spreadsheet formula layout and closing balance.
  const after=await state(authorization,input.spreadsheetId,input.historySheetId,input.project);
  if(JSON.stringify(after.history)!==JSON.stringify(snapshot.history))
   die('Google đã nhận lệnh nhưng tab lịch sử đã thay đổi; KHÔNG thử ghi lại.');
  const expected=adapter.normalizeMirror(plan);
  const afterMatrix=[adapter.MIRROR_HEADER,...after.mirror.map(r=>[
   r.id,r.project,String(r.values[0]).slice(0,7),...r.values,r.hash,r.status])];
  if(!equalCells(expected,afterMatrix))
   die('Google đã nhận lệnh nhưng đọc lại mirror chưa khớp; KHÔNG thử ghi lại.');
  if(after.humanView)
   human.verifyHumanView(after.view,after.formulas,plan,{
     project:input.project,foxconn:input.project==='FOXCONN'});
  else verifyExistingView(after.view,after.formulas,plan);
  return res.status(200).json({mode:'verified',summary,writes:1});
 }catch(error){
  const code=[400,401,403,409,413,502,503].includes(error?.statusCode)?
   error.statusCode:error?.code==='SYNC_REVIEW_REQUIRED'?409:500;
  const message=code===500?'Không xác minh được Google Sheets.':String(error.message||'Chặn đồng bộ.');
  return res.status(code).json({error:message+(googleWriteAttempted?
   ' Đã gửi yêu cầu ghi. Đọc lại Google trước khi thử tiếp.':' Chưa gửi yêu cầu ghi.'),
   writeAttempted:googleWriteAttempted,
   ...(googleWriteAttempted?{}:{writes:0}),
   ...(!googleWriteAttempted&&Array.isArray(error?.sourceBlockers)?
      {sourceBlockers:error.sourceBlockers,sourceRowsChecked:error.sourceRowsChecked}:{})});
 }
};

module.exports=(req,res)=>handler(req,res,false);
module.exports.testHandler=(req,res)=>handler(req,res,true);
