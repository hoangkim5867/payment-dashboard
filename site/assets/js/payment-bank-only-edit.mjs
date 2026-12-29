// Return a minimal, index-neutral patch only for a strictly bank-only edit.
// A conservative comparison falls back to the existing guarded transaction
// if ANY other field has changed (including fields rebuilt from Contract).
export function buildBankOnlyPaymentPatch(previous, form) {
  if(!previous || !form || typeof previous!=='object' || typeof form!=='object')return null;
  if(typeof form.bankAccount!=='string' || form.bankAccount===String(previous.bankAccount??''))return null;
  for(const [field,value] of Object.entries(form)) {
    if(field==='bankAccount')continue;
    const before=previous[field];
    if(value===before)continue;
    // Old rows may encode blank optional fields as missing or null.
    if((value==='' || value==null) && (before==='' || before==null))continue;
    if(typeof value==='number' && typeof before==='number' && Object.is(value,before))continue;
    return null;
  }
  return {bankAccount:form.bankAccount};
}

// Compare the raw visible form at open/save, not normalized legacy storage fields.
export function buildBankOnlyFormSnapshotPatch(opened,current,storedBank){
 if(!opened||!current||typeof opened!=="object"||typeof current!=="object")return null;
 const keys=Object.keys(opened);
 if(!keys.includes("bankAccount")||keys.length!==Object.keys(current).length)return null;
 if(keys.some(k=>!Object.prototype.hasOwnProperty.call(current,k)||(k!=="bankAccount"&&!Object.is(opened[k],current[k]))))return null;
 if(typeof opened.bankAccount!=="string"||typeof current.bankAccount!=="string")return null;
 const bank=current.bankAccount.trim();
 if(!bank||bank===opened.bankAccount.trim()||bank===String(storedBank??"").trim())return null;
 return {bankAccount:bank};
}
