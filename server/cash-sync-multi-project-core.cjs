'use strict';
/* Offline, reusable Cash Control -> Google view/mirror engine.
 * Does not fetch, write or authorize Google data. Never mutates original history.
 * Google write adapter must independently verify Admin, destination, metadata,
 * current source, expected history/mirror fingerprints and returned balances.
 */
const {createHash}=require('node:crypto');
const {labPresentationValues,isLabContractCode}=require('./cash-sync-design-fee.cjs');
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fail=msg=>{throw Object.assign(new Error(msg),{code:'SYNC_REVIEW_REQUIRED'})};
const round=x=>Math.round(x*1e6)/1e6;
const name=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase();
function date(v){
  if(Number.isInteger(v)&&v>=20000&&v<100000)
    return new Date(Date.UTC(1899,11,30)+v*86400000).toISOString().slice(0,10);
  if(typeof v!=='string')return '';
  const s=v.trim();let m=/^(20\d\d)-(\d\d?)-(\d\d?)$/.exec(s),y,mo,d;
  if(m){y=+m[1];mo=+m[2];d=+m[3]}
  else{
    m=/^(\d\d?)[/.-](\d\d?)[/.-](20\d\d)$/.exec(s);
    if(!m)return '';d=+m[1];mo=+m[2];y=+m[3];
  }
  const dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return '';
  return [y,String(mo).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
}
const cash=v=>{
  if(typeof v==='number'&&Number.isFinite(v))return v;
  if(typeof v==='string'&&/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.trim()))
    return Number(v);
  return NaN;
};
function parseValues(row,{history=false,foxconn=false}={}){
  if(!Array.isArray(row)||row.length<(history?foxconn?15:14:13))
    fail('Giao dịch không đủ cột.');
  const d=date(row[0]);if(!d)fail('Ngày giao dịch không hợp lệ.');
  const values=[d,...row.slice(1,6).map(v=>String(v??''))];
  for(let i=6;i<=13;i++){
    if(i===13&&!foxconn){values.push(0);continue}
    const v=row[i],n=history&&(v===null||v===undefined||v==='')?0:cash(v);
    if(!Number.isFinite(n))fail('Ô tiền nguồn Google/Cash Control không hợp lệ.');
    values.push(n);
  }
  return values;
}
/**
 * Owner's standing policy: an existing October 2026 ledger starts syncing
 * from November; a project without October starts from October. Consider
 * both original history and already-posted technical mirror, without ever
 * modifying either. Invalid historic dates cannot claim a completed month.
 */
function startMonthFromGoogle({history=[],mirror=[]}={}){
 if(!Array.isArray(history)||!Array.isArray(mirror))fail('Invalid Google history');
 const oct='2026-10';
 const originalHasOctober=history.some(row=>Array.isArray(row)&&
  date(row[0])?.slice(0,7)===oct);
 const mirrorHasOctober=mirror.some(row=>
  date(row?.values?.[0])?.slice(0,7)===oct);
 return originalHasOctober||mirrorHasOctober?'2026-11':'2026-10';
}
const net=v=>round(v[6]-v.slice(7,14).reduce((n,m)=>n+m,0));
function isElysianMixedRepayment(v,project){
 return name(project)==='ELYSIAN'&&Array.isArray(v)&&
  v[0]==='2026-10-26'&&name(v[1])==='内部调剂'&&
  !name(v[2])&&name(v[3])==='FOXCONN归还ELYSIAN借款'&&
  !name(v[4])&&name(v[5])==='收回借款'&&
  v[6]===5700000000&&v[10]===337680598&&
  [7,8,9,11,12,13].every(i=>v[i]===0);
}

function isCn82MixedReceipt(fee,receipt,project){
 return name(project)==='CN8-2'&&Array.isArray(fee)&&Array.isArray(receipt)&&
  fee[0]==='2026-07-10'&&name(fee[1])==='授信额度使用费'&&name(fee[3])==='授信额度使用费'&&
  fee[6]===13028162680&&fee[11]===263195206&&[7,8,9,10,12,13].every(i=>fee[i]===0)&&
  receipt[0]==='2026-07-21'&&name(receipt[1])==='内部结算 IPC01'&&name(receipt[3])==='内部结算'&&name(receipt[5])==='收款'&&receipt.slice(6).every(n=>n===0);
}
const idSignature=v=>JSON.stringify([v[0],...v.slice(1,6).map(name),...labPresentationValues(v).slice(6)]);
// A backdated Oct/Nov posting may be missing from the ORIGINAL Google ledger.
// Append it ONLY to machine-owned VIEW/MIRROR if there is no plausible
// duplicate in original history or an earlier mirrored posting.
// Balance proof is separately enforced against the independent monthly
// Cash Control balance by the Production API. This check cannot authorize a
// write by itself.
const postingKey=v=>JSON.stringify([v[0],...labPresentationValues(v).slice(6,14)]);
const contractIpcKey=v=>{
 const contract=name(v[2]),ipc=name(v[4]);
 return contract&&ipc?JSON.stringify([v[0],contract,ipc]):'';
};
const looksTransfer=v=>/归还|借款|还款|hoàn vay|hoan vay|điều chuyển|dieu chuyen|repay|transfer/i
 .test(v.slice(1,6).map(name).join(' '));
const possibleDuplicate=(current,historyRows,mirrorRows)=>{
 const cp=contractIpcKey(current),money=postingKey(current);
 const netAmount=Math.abs(net(current));
 for(const row of [...historyRows,...mirrorRows]){
  const original=row.values;
  if(original[0]!==current[0])continue;
  if(postingKey(original)===money)return 'SAME_DAY_AMOUNT_COLUMNS_DIFFERENT_LABEL';
  if(cp&&contractIpcKey(original)===cp)return 'SAME_CONTRACT_IPC_DIFFERENT_PAYMENT';
  if(name(original[1])===name(current[1])&&
     name(original[3])===name(current[3])&&name(current[3]))
   return 'SAME_DAY_COMPANY_DESCRIPTION_CHANGED_AMOUNT';
  if((looksTransfer(original)||looksTransfer(current))&&
     netAmount>0&&Math.abs(Math.abs(net(original))-netAmount)<0.000001)
   return 'POSSIBLE_ALREADY_POSTED_TRANSFER';
 }
 return '';
};
function auditHistory(raw,{foxconn=false,openingBalance=null}={}){
  if(!Array.isArray(raw)||raw.length>20000)fail('Sổ Google vượt giới hạn kiểm tra.');
  const entries=[];let firstOpening=null,prev=null,maxDate='';
  for(const [i,row] of raw.entries()){
    if(!Array.isArray(row)||!date(row[0]))continue;
    const values=parseValues(row,{history:true,foxconn});
    const balance=cash(row[foxconn?14:13]);
    if(!Number.isFinite(balance))fail('Sổ Google thiếu số dư lịch sử tại hàng '+(i+1));
    if(prev===null)firstOpening=round(balance-net(values));
    else if(Math.abs(round(prev+net(values))-balance)>0.000001)
      fail('Lịch sử Google lệch số dư tại hàng '+(i+1));
    prev=balance;maxDate=maxDate>values[0]?maxDate:values[0];
    entries.push({sheetRow:i+1,values,balance});
  }
  if(!entries.length){
    if(!Number.isFinite(openingBalance))fail('Sổ trống cần số dư đầu kỳ được xác nhận.');
    firstOpening=openingBalance;prev=openingBalance;
  }
  return {entries,openingBalance:firstOpening,closingBalance:prev,maxDate,
    fingerprint:sha(raw)};
}
function validateMirror(raw,projectKey){
  if(!Array.isArray(raw)||raw.length>20000)fail('Tab mirror không hợp lệ.');
  const entries=[],index=new Map();
  for(const record of raw){
    const id=String(record?.id??''),project=name(record?.project);
    if(!id||id.length>500||index.has(id)||project!==projectKey||
       typeof record.hash!=='string'||!record.hash)
      fail('Mirror có ID trùng hoặc sai dự án.');
    const values=parseValues(record.values,{foxconn:true});
    if(sha(values)!==record.hash)
      fail('Mirror đã bị sửa tay hoặc hash nguồn không còn khớp.');
    const status=String(record.status??'');
    if(status!=='synced'&&!/^history(?:Updated)?:[1-9]\d*$/.test(status))
      fail('Trạng thái mirror không hợp lệ.');
    const entry={id,project,values,hash:record.hash,status};
    index.set(id,entry);entries.push(entry);
  }
  return {entries,index,fingerprint:sha(raw)};
}
// Only canonical Payment member IDs can authorize a cross-month correction.
// Group changes (one member split from/added to a grouped row) require review,
// not a new posting. Never derive a Payment identity from dates or amounts.
function paymentMembers(id,projectKey){
  const raw=String(id||''),marker=raw.indexOf(':expense:pay_');
  if(marker<0||name(raw.slice(0,marker))!==projectKey)return [];
  const parts=raw.slice(marker+1).split('+');
  if(!parts.length||parts.some((p,i)=>!/^expense:pay_[A-Za-z0-9_-]{1,180}$/.test(p)||
      (i>0&&parts[i-1]>=p)))return [];
  return parts;
}
function planMonth({project,month,source,history,mirror=[],foxconn=false,openingBalance=null,allowCorrections=false,allowCrossMonthPaymentCorrections=false}){
  const projectKey=name(project);
  if(!projectKey||projectKey.length>180||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)||
     month<'2026-10'||!Array.isArray(source)||source.length>20000)
    fail('Dự án, kỳ hoặc nguồn Cash Control không hợp lệ.');
  const historical=auditHistory(history,{foxconn,openingBalance});
  const stored=validateMirror(mirror,projectKey);
  const monthlyOld=stored.entries.filter(r=>r.values[0].startsWith(month+'-'));
  const ids=new Set(),sourceSignatures=new Set(),sourceById=new Map(),paymentMembersById=new Map();
  for(const rec of source){
    const id=String(rec?.id??'');
    if(id.length<3||id.length>500||ids.has(id)||name(rec.project)!==projectKey||
       rec.month!==month)fail('Nguồn Cash Control có ID trùng/sai dự án/tháng.');
    ids.add(id);
    const values=parseValues(rec.values,{foxconn});
    if(!values[0].startsWith(month+'-'))fail('Giao dịch ngoài kỳ nguồn.');
    const sig=idSignature(values);
    if(sourceSignatures.has(sig))fail('Hai ID nguồn có cùng chữ ký giao dịch.');
    sourceSignatures.add(sig);
    sourceById.set(id,{id,values,hash:sha(values)});
    const members=paymentMembers(id,projectKey);
    if(rec.sourceClass==='PAYMENT'&&members.length&&Array.isArray(rec.members)&&
       JSON.stringify(rec.members)===JSON.stringify(members))paymentMembersById.set(id,members);
  }
  for(const prev of monthlyOld)if(!sourceById.has(prev.id))
    fail('Mirror có ID không còn trong nguồn tháng này; không tự xóa. Nếu đổi ngày sang tháng khác, hãy đồng bộ tháng có ngày thanh toán mới trước.');
  const historySignatures=new Map(),usedHistorical=new Set();
  for(const item of historical.entries){
    const sig=idSignature(item.values);
    if(!historySignatures.has(sig))historySignatures.set(sig,[]);
    historySignatures.get(sig).push(item.sheetRow);
  }
  // Bound historical rows remain reserved by IDs synced in earlier sessions.
  for(const item of stored.entries){
    if(!item.status.startsWith('history'))continue;
    const position=Number(item.status.split(':')[1]);
    const original=historical.entries.find(x=>x.sheetRow===position);
    if(!original||usedHistorical.has(position))fail('Mirror tham chiếu dòng lịch sử bị thiếu/trùng.');
    if(item.status.startsWith('history:')&&
       idSignature(original.values)!==idSignature(item.values))
      fail('Dòng Google lịch sử bị thay đổi sau khi gắn ID.');
    usedHistorical.add(position);
  }
  const combinedMirror=stored.entries.filter(r=>!r.values[0].startsWith(month+'-'));
  const changes=[],reviews=[],bindings=[],corrections=[];
  for(const current of sourceById.values()){
    const before=stored.index.get(current.id);
    if(before){
      // Cash Control export language may change between Vietnamese and Chinese.
      // The original posted transaction is already mirrored by IMMUTABLE ID.
      // Translation or description-only changes must NOT create another Google
      // write or rewrite a posted value. Date/amount changes to an existing ID
      // are corrections, not missing postings: require explicit reconciliation.
      const financiallyIdentical=
        before.values.length===current.values.length&&
        before.values[0]===current.values[0]&&
        before.values.slice(6).every((n,i)=>
          Math.abs(n-current.values[i+6])<0.000001);
      // A LAB category-only repair must keep the contract, date, total and all other buckets.
      const labEquivalent=isLabContractCode(before.values[2])&&name(before.values[2])===name(current.values[2])&&before.values[0]===current.values[0]&&labPresentationValues(before.values).slice(6).every((n,i)=>Math.abs(n-labPresentationValues(current.values)[i+6])<0.000001);
      if(financiallyIdentical||labEquivalent){
        combinedMirror.push({...before,project:projectKey});
        continue;
      }
      // Same-month corrections retain their existing behavior. A cross-month
      // correction is narrower: a machine-posted, single Payment document,
      // same company/contract/IPC and identical monetary columns. The server
      // separately re-attests that document in its new paid month before write.
      const crossMonth=!before.values[0].startsWith(month+'-');
      const members=paymentMembersById.get(current.id)||[];
      const dateOnlyMove=crossMonth&&allowCrossMonthPaymentCorrections&&members.length===1&&
        paymentMembers(before.id,projectKey)[0]===members[0]&&
        [1,2,4].every(i=>name(before.values[i])&&name(before.values[i])===name(current.values[i]))&&
        before.values[6]===0&&net(before.values)<0&&
        before.values.slice(6).every((n,i)=>Math.abs(n-current.values[i+6])<0.000001);
      const conflicts=dateOnlyMove&&[...historical.entries,...stored.entries.filter(x=>x.id!==current.id)]
        .some(r=>contractIpcKey(r.values)===contractIpcKey(current.values)&&
          r.values[0]===current.values[0]&&
          r.values.slice(6).every((n,i)=>Math.abs(n-current.values[i+6])<0.000001));
      if(allowCorrections&&before.status==='synced'&&
         (!crossMonth||dateOnlyMove&&!conflicts)){
        // For a cross-month move, the old row was retained by the initial
        // other-month filter. Remove ONLY this same ID before replacing it.
        if(crossMonth){
          const oldIndex=combinedMirror.findIndex(r=>r.id===current.id);
          if(oldIndex<0)fail('Không tìm thấy ID Payment gốc để chuyển tháng.');
          combinedMirror.splice(oldIndex,1);
        }
        corrections.push({id:current.id,previousHash:before.hash,
          before:{date:before.values[0],amounts:before.values.slice(6,14)},
          after:{date:current.values[0],amounts:current.values.slice(6,14)}});
        combinedMirror.push({...current,project:projectKey,status:'synced'});
        changes.push({id:current.id,action:'correct',status:'synced'});
      }else{
        reviews.push({id:current.id,reason:'EXISTING_SOURCE_ID_FINANCIAL_CHANGE'});
        combinedMirror.push({...before,project:projectKey});
      }
      continue;
    }
    // A changed grouping may give a moved payment a new composite ID.
    // Block any shared original Payment member with an existing mirror row.
    const members=paymentMembersById.get(current.id)||[];
    if(members.length&&stored.entries.some(old=>old.id!==current.id&&
        paymentMembers(old.id,projectKey).some(member=>members.includes(member)))){
      reviews.push({id:current.id,reason:'PAYMENT_MEMBER_ALREADY_SYNCED_REVIEW_GROUP'});
      continue;
    }
    const found=(historySignatures.get(idSignature(current.values))||[])
      .filter(position=>!usedHistorical.has(position));
    if(found.length>1){reviews.push({id:current.id,reason:'AMBIGUOUS_HISTORY'});continue}
    if(found.length===1){
      const position=found[0];usedHistorical.add(position);
      const item={...current,project:projectKey,status:'history:'+position};
      combinedMirror.push(item);bindings.push({id:item.id,googleRow:position});
      changes.push({id:item.id,action:'bind-history',status:item.status});
      continue;
    }
    if(current.values[6]!==0&&current.values.slice(7).some(n=>n!==0)){
      reviews.push({id:current.id,reason:'MIXED_INCOME_EXPENSE_ROW'});continue;
    }
    const backdated=current.values[0]<=historical.maxDate;
    // Never append either component of the owner-confirmed mixed history row.
    if(backdated&&historical.entries.some(r=>r.sheetRow===745&&isElysianMixedRepayment(r.values,projectKey))&&
       ((current.values[0]==='2026-10-26'&&current.values[6]===5700000000&&current.values.slice(7).every(n=>n===0))||
        (['2026-10-20','2026-10-26'].includes(current.values[0])&&current.values[10]===337680598&&[6,7,8,9,11,12,13].every(i=>current.values[i]===0)))){
      reviews.push({id:current.id,reason:'ELYSIAN_CONFIRMED_HISTORIC_SPLIT_ALREADY_PRESENT'});continue;
    }
    // Backfill applies from the approved start month into every later paid
    // month. Exact release/month eligibility is checked by the Production
    // server, not by a frozen October/November list in this pure planner.
    if(backdated){
      const collision=possibleDuplicate(current.values,historical.entries,
        combinedMirror.filter(x=>x.status==='synced'));
      if(collision){
        reviews.push({id:current.id,reason:collision});
        continue;
      }
    }
    const item={...current,project:projectKey,status:'synced'};
    combinedMirror.push(item);
    changes.push({id:item.id,
      action:backdated?'append-backfill':'append',status:'synced'});
  }
  if(reviews.length)
    return Object.freeze({project:projectKey,month,status:'REVIEW_REQUIRED',
      reviews,changes:[],bindings:[],canWrite:false,approvedWrites:0,
      requiresOtherProjects:false,historyFingerprint:historical.fingerprint,
      mirrorFingerprint:stored.fingerprint});
  const view=historical.entries.map(item=>({
    values:item.values.slice(),origin:'HISTORY',
    sourceId:'HISTORIC_ROW_'+item.sheetRow,googleRow:item.sheetRow
  }));
  for(const item of combinedMirror){
    if(item.status.startsWith('history')){
      const index=view.findIndex(r=>r.googleRow===Number(item.status.split(':')[1]));
      if(index<0)fail('Mirror gắn ID không có dòng lịch sử.');
      if(item.status.startsWith('historyUpdated:'))view[index].values=item.values.slice();
      view[index].sourceId=item.id;
    }else view.push({values:item.values.slice(),origin:'CASH_CONTROL',sourceId:item.id});
  }
  const historySize=historical.entries.length;
  const preserved=view.slice(0,historySize);
  const extras=view.slice(historySize).sort((a,b)=>
    a.values[0].localeCompare(b.values[0])||a.sourceId.localeCompare(b.sourceId));
  const rows=[...preserved,...extras];let balance=historical.openingBalance;
  const calculated=rows.map((entry,i)=>{
    const index=i+2;
    balance=round(balance+net(entry.values));
    const formula=i?'=O'+(index-1)+'+G'+index+'-SUM(H'+index+':N'+index+')':
      '=$R$2+G2-SUM(H2:N2)';
    return {...entry,balance,formula,cells:[...entry.values,'',entry.origin,entry.sourceId,
      i===0?historical.openingBalance:'']};
  });
  // Source/history/rows are still READ-ONLY evidence: a later authorized
  // adapter must check original and mirror revisions before any write.
  return Object.freeze({project:projectKey,month,status:'CANDIDATES_ONLY',
    changes,bindings,corrections,mirrorNext:combinedMirror,viewRows:calculated,
    historicalOpening:historical.openingBalance,
    historicalClosing:historical.closingBalance,closingBalance:balance,
    historyFingerprint:historical.fingerprint,
    mirrorFingerprint:stored.fingerprint,
    requiresOtherProjects:false,canWrite:false,approvedWrites:0});
}
module.exports={startMonthFromGoogle,planMonth,auditHistory,parseValues,net,idSignature,sha,isElysianMixedRepayment,isCn82MixedReceipt};
