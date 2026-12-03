// Shared presentation-only rules. No database writes or listeners.
export function contractReviewFingerprint(item){
 return JSON.stringify(["project","contractNo","company","bankAccount","contractName","costType","contractType"].map(k=>String(item?.[k]||"")));
}
export function contractNeedsClassification(item){
 return /^其他\s*\/\s*待分类$/.test(String(item?.costType||"").trim());
}
export function contractReviewState(item){
 if(!String(item?.id||"").startsWith("payment-new-")||item?.source!=="payment_excel_paste")return "";
 if(contractNeedsClassification(item))return "pending";
 return item.contractReviewed===true&&item.contractReviewFingerprint===contractReviewFingerprint(item)?"reviewed":"pending";
}
export function countPendingContracts(rows){
 return (rows||[]).reduce((n,item)=>n+(contractReviewState(item)==="pending"?1:0),0);
}
// Timestamp only: editing the payment date, amount, or updatedAt must never move a row.
function creationTime(value){
 if(value==null||value==="")return null;
 if(typeof value.seconds==="number")return value.seconds*1000+Number(value.nanoseconds||0)/1e6;
 if(typeof value.toMillis==="function")return value.toMillis();
 const n=value instanceof Date?value.getTime():typeof value==="number"?value:Date.parse(value);
 return Number.isFinite(n)?n:null;
}
export function comparePaymentCreation(a,b){
 const av=creationTime(a?.createdAt),bv=creationTime(b?.createdAt);
 // Older legacy rows with no creation timestamp remain before dated new rows.
 if(av===null&&bv!==null)return -1;
 if(bv===null&&av!==null)return 1;
 if(av!==null&&bv!==null&&av!==bv)return av-bv;
 const ai=String(a?.id||""),bi=String(b?.id||"");
 return ai<bi?-1:ai>bi?1:0;
}
export function defaultPaymentOrder(rows){
 return [...rows].sort(comparePaymentCreation);
}
