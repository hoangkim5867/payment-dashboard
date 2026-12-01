'use strict';
// Canonical classification of genuine design-fee payments. Preserve the
// original Cash Control/Google history; the historic view is presentation-only.
const DESIGN=/(?:设计|設計)(?:费用|費用|费|費|服务|服務|合同)|(?:深化|深化施工)设计|(?:phí|chi phí|dịch vụ)\s*thiết\s*kế|(?:phi|chi phi|dich vu)\s*thiet\s*ke|design\s*(?:fees?|services?|consult(?:ancy|ing))/iu;
const txt=v=>String(v??'').normalize('NFKC').trim();
function isDesignFee(...values){
 return DESIGN.test(values.map(txt).join(' '));
}
function isLabContractCode(code){return /(?:^|[^A-Z0-9])LAB(?:[^A-Z0-9]|$)/i.test(String(code??'').normalize('NFKC').trim());}
// Presentation corrections conserve total outflow; never edit the source/backup.
function labPresentationValues(values){
 if(Array.isArray(values)&&values.length>=13&&isLabContractCode(values[2])){
  const sub=Number(values[7]||0),other=Number(values[9]||0);
  if(Number.isFinite(sub)&&Number.isFinite(other)&&other!==0&&Number.isFinite(sub+other)){
   const out=values.slice();out[7]=sub+other;out[9]=0;return out;
  }
  return values;
 }
 return values;
}
function presentationValues(values){
 if(Array.isArray(values)&&isLabContractCode(values[2]))return labPresentationValues(values);
 if(!Array.isArray(values)||values.length<13||
    !isDesignFee(values[5],values[3]))return values;
 const direct=Number(values[9]||0);
 const wrong=[10,12].filter(i=>Number(values[i]||0)>0);
 if(!Number.isFinite(direct)||direct!==0||wrong.length!==1)return values;
 const source=wrong[0],amount=Number(values[source]);
 if(!Number.isFinite(amount)||amount<=0)return values;
 const out=values.slice();out[9]=amount;out[source]=0;
 return out;
}
module.exports={DESIGN,isDesignFee,isLabContractCode,labPresentationValues,presentationValues};
