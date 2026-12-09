'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const modulePath=pathToFileURL(path.join(__dirname,'../../site/assets/js/payment-bank-only-edit.mjs'));
test('bank-only changes return narrow patch without amount, IPC or workflow',async()=>{
 const {buildBankOnlyPaymentPatch}=await import(modulePath);
 const old={bankAccount:'OLD BANK',project:'P',contractNo:'C',ipcNo:'001',amount:250,processPaper:'done',paymentMonth:'2026-11'};
 assert.deepEqual(buildBankOnlyPaymentPatch(old,{...old,bankAccount:'NEW BANK'}),{bankAccount:'NEW BANK'});
 assert.equal(buildBankOnlyPaymentPatch(old,{...old,bankAccount:'NEW BANK',amount:251}),null);
 assert.equal(buildBankOnlyPaymentPatch(old,{...old,bankAccount:'NEW BANK',ipcNo:'002'}),null);
 assert.equal(buildBankOnlyPaymentPatch(old,{...old,bankAccount:'NEW BANK',contractNo:'C2'}),null);
 assert.equal(buildBankOnlyPaymentPatch(old,{...old,bankAccount:'NEW BANK',processPaper:'pending'}),null);
 assert.equal(buildBankOnlyPaymentPatch(old,old),null);
 assert.equal(buildBankOnlyPaymentPatch(null,{bankAccount:'NEW'}),null);
});
test('empty legacy optional fields are tolerated but nonblank changes are not',async()=>{
 const {buildBankOnlyPaymentPatch}=await import(modulePath);
 assert.deepEqual(buildBankOnlyPaymentPatch({bankAccount:'OLD'}, {bankAccount:'NEW',remark:''}),{bankAccount:'NEW'});
 assert.equal(buildBankOnlyPaymentPatch({bankAccount:'OLD'}, {bankAccount:'NEW',remark:'new'}),null);
});
test('desktop Payment bank-only branch updates one field; other edits retain transaction guard',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site/payment.html'),'utf8');
 assert.match(html,/import \{buildBankOnlyPaymentPatch,buildBankOnlyFormSnapshotPatch\} from "\.\/assets\/js\/payment-bank-only-edit\.mjs\?v=20261204-bank-baseline"/);
 assert.match(html,/const bankOnlyPatch = buildBankOnlyPaymentPatch\(\s*existingPayment,contractBankComparisonData\s*\)/);
 assert.match(html,/else if\(bankOnlyPatch\)\{[\s\S]*?await updateDoc\(doc\(db,"payments",editingId\),\{[\s\S]*?\.\.\.bankOnlyPatch,[\s\S]*?\}\);[\s\S]*?\}else\{[\s\S]*?await runTransaction\(db, async transaction =>/);
 assert.match(html,/if\(!sameTimestamp\(livePayment\.updatedAt,editingUpdatedAtAtOpen\)\)/);
});

test('MEP raw form baseline detects only real bank changes despite legacy stored fields',async()=>{
 const {buildBankOnlyFormSnapshotPatch}=await import(modulePath);
 const cases=[[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false},"OLD",{"bankAccount":"NEW"}],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000001,"bankAccount":"NEW","processApproval":"","noMEPException":false},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP040","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Other","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"done","noMEPException":false},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":true},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"","processApproval":"","noMEPException":false},"OLD",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},"different",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false},"NEW",null],[{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"OLD","processApproval":"","noMEPException":false},{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false,"extra":1},"OLD",null],[null,{"entryType":"mep","project":"PHU HUNG","code":"MEP039","costType":"间接费","company":"Supplier","amount":9000000,"bankAccount":"NEW","processApproval":"","noMEPException":false},"OLD",null]];
 for(const [opened,current,stored,want] of cases)assert.deepEqual(buildBankOnlyFormSnapshotPatch(opened,current,stored),want);
});
test('MEP baseline is captured after hydration and before Save normalization, with cached conflict guard',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../../site/payment.html'),'utf8');
 const open=html.slice(html.indexOf('async function openEditModal('),html.indexOf('function clearForm()'));
 assert.ok(open.indexOf('applyPaymentResultRoleUI();')<open.indexOf('form:captureMEPBankEditForm()'));
 const save=html.slice(html.indexOf('savePaymentBtn.addEventListener('));
 assert.ok(save.indexOf('const snapshotBankPatch')<save.indexOf('const resolvedMEPCostType'));
 assert.match(save,/snapshotBankPatch && \(!existingPayment \|\| !sameTimestamp/);
 assert.match(save,/const bankOnlyPatch = buildBankOnlyPaymentPatch\(\s*existingPayment,contractBankComparisonData\s*\) \|\| snapshotBankPatch;/);
});
