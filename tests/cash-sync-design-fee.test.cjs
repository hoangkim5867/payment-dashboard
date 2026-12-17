'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {isDesignFee,presentationValues}=require('../server/cash-sync-design-fee.cjs');
const {category}=require('../server/cash-sync-project-source-attestation.cjs');
const {planMonth}=require('../server/cash-sync-multi-project-core.cjs');
const human=require('../server/cash-sync-human-ledger.cjs');
const pay=160503771;
const source=['2026-10-29','PROMEC','CSCECVN-S.E.A-PH-MEP-DC-001',
 'PHU HUNG 项目-施工深化设计服务合同','IPC003','设计费',
 0,0,0,0,0,0,pay];
test('设计费 is direct cost in all supported languages, unrelated payables stay put',()=>{
 for(const x of ['设计费','设计费用','設計費','PHU HUNG 项目-施工深化设计服务合同',
  'Phí thiết kế','Dịch vụ thiết kế','design fee','design services'])
   assert.equal(isDesignFee(x),true,x);
 for(const x of ['材料款','间接费','保函手续费','其他应付款','奖金'])
   assert.equal(isDesignFee(x),false,x);
 assert.equal(category({costType:'其他应付款',
   contractName:'PHU HUNG 项目-施工深化设计服务合同'},'PHU HUNG'),9);
 assert.equal(category({costType:'设计费'},'ELYSIAN'),9);
 assert.equal(category({costType:'分包款'},'PHU HUNG'),7);
});
test('presentation moves exactly PHU HUNG 160,503,771 from other payable to other direct',()=>{
 const corrected=presentationValues([...source,0]);
 assert.equal(corrected[9],pay);
 assert.equal(corrected[12],0);
 assert.equal(corrected[9]+corrected[12],pay);
 assert.equal(source[9],0);
 assert.equal(source[12],pay);
 assert.equal(presentationValues(['2026-10-29','','','保函费','','其他应付款',
    0,0,0,0,0,0,pay])[12],pay);
});
test('human report accepts both immutable original and corrected design display without changing balance',()=>{
 const historic=[...source,1000],original=structuredClone(historic);
 const plan=planMonth({project:'PHU HUNG',month:'2026-11',source:[],history:[historic]});
 const opening=plan.historicalOpening;
 const prefix=[['PHU HUNG项目现金流明细表'],['期间：2026-10 ~ 2026-10'],
   ['日期','','','','','','','','','','','','','余额'],[]];
 const oldRow=[...source.slice(0,13),1000];
 const old=[...prefix,oldRow,['合计','','','','','',0,0,0,0,0,0,pay,1000]];
 const formulas=[[],[],[],[],[human.rowFormula(0,false,opening)],['=N5']];
 assert.equal(human.verifyHumanView(old,formulas,plan,{project:'PHU HUNG'}),true);
 const display=structuredClone(old);
 display[4][9]=pay;display[4][12]=0;
 display[5][9]=pay;display[5][12]=0;
 assert.equal(human.verifyHumanView(display,formulas,plan,{project:'PHU HUNG'}),true);
 const generated=human.humanRows(plan,plan,old,{project:'PHU HUNG'});
 assert.equal(generated[4].values[9].userEnteredValue.numberValue,pay);
 assert.equal(generated[4].values[12].userEnteredValue.numberValue,0);
 assert.deepEqual(historic,original);
 const wrong=structuredClone(display);wrong[4][9]=pay+1;
 assert.throws(()=>human.verifyHumanView(wrong,formulas,plan,{project:'PHU HUNG'}),/phân loại/);
});
test('migrated old-view workbooks accept only exact hidden originals and machine mirror',()=>{
 for(const [project,historical] of [['OCEAN LINK','Ocean Link'],
   ['H14-3','H14-3'],['SSIS','SSIS'],['红鹤别墅1.1区','红鹤别墅']]){
   const meta={sheets:[
     {properties:{sheetId:42,title:historical,hidden:true}},
     {properties:{sheetId:10000,title:'DATA_CASHCONTROL',hidden:true}},
     {properties:{sheetId:10001,title:'CASHCONTROL_VIEW'}}
   ]};
   assert.deepEqual(human.requireHumanMetadata(meta,{project,historySheetId:42}),
      {mirrorId:10000,viewId:10001});
   meta.sheets[0].properties.hidden=false;
   assert.throws(()=>human.requireHumanMetadata(meta,{project,historySheetId:42}),/cấu trúc/);
 }
});

test('historical design fee erroneously in indirect is projected into direct, preserving original',()=>{
 for(const [label,amount] of [['设计费',231000000],['服务合同',209697660]]){
  const v=['2025-01-23','PROMEC','-DC-001','图纸深化设计服务合同','IPC001',label,
   0,0,0,0,amount,0,0,400000000];
  const unchanged=structuredClone(v);
  const corrected=presentationValues(v);
  assert.equal(corrected[9],amount);
  assert.equal(corrected[10],0);
  assert.equal(corrected[12],0);
  assert.deepEqual(v,unchanged);
  assert.equal(corrected.slice(6,13).reduce((n,x)=>n+x,0),
   v.slice(6,13).reduce((n,x)=>n+x,0));
 }
});

test('LAB segment is subcontract, preserves row sum and leaves original source untouched',()=>{
 const {isLabContractCode,presentationValues}=require('../server/cash-sync-design-fee.cjs');
 const {category}=require('../server/cash-sync-project-source-attestation.cjs');
 for(const code of ['CSCECVN-S.E.A-EATON PARK P1-MEP-LAB-001','PH-LAB-003','mep/lab/002']){
  assert.equal(isLabContractCode(code),true);assert.equal(category({contractNo:code,costType:'劳务款'},'TEST'),7);
  assert.equal(category({contractNo:code,costType:'其他直接费用'},'TEST'),7);
  const row=['2026-11-01','X',code,'劳务合同','IPC1','劳务款',0,100,0,900,0,0,0,0];const copy=row.slice();const out=presentationValues(row);assert.equal(out[7],1000);assert.equal(out[9],0);assert.deepEqual(row,copy);assert.equal(out.slice(7,14).reduce((a,b)=>a+b,0),row.slice(7,14).reduce((a,b)=>a+b,0));
 }
 for(const code of ['LABOR-01','COLLAB-01','SLAB-1','MEP-MAT-001',''])assert.equal(isLabContractCode(code),false);
 assert.equal(category({contractNo:'MEP-DES-001',costType:'设计费'},'TEST'),9);
});

test('LAB correction accepts prior raw mirror and historical binding, projects corrected display without duplicate or hash change',()=>{
 const {sha,planMonth}=require('../server/cash-sync-multi-project-core.cjs');
 const v=['2026-11-01','X','MEP-LAB-001','劳务合同','IPC1','劳务款',0,0,0,900,0,0,0,0];
 const fixed=v.slice();fixed[7]=900;fixed[9]=0;
 const hist=[...v.slice(0,13),1000];
 const mirror=[{id:'a-1',project:'TEST',values:v,hash:sha(v),status:'history:1'}];
 const args={project:'TEST',month:'2026-11',source:[{id:'a-1',project:'TEST',month:'2026-11',values:fixed}],history:[hist],mirror};
 const p=planMonth(args);assert.equal(p.status,'CANDIDATES_ONLY');assert.equal(p.viewRows.length,1);assert.equal(p.changes.length,0);assert.equal(p.mirrorNext[0].hash,sha(v));assert.equal(p.closingBalance,1000);
 const migrated=planMonth({...args,mirror:[{...mirror[0],values:fixed,hash:sha(fixed)}]});assert.equal(migrated.status,'CANDIDATES_ONLY');assert.equal(migrated.viewRows.length,1);
 const bound=planMonth({...args,mirror:[]});assert.equal(bound.status,'CANDIDATES_ONLY');assert.equal(bound.bindings.length,1);
 const posted=planMonth({...args,history:[],openingBalance:1900,mirror:[{...mirror[0],status:'synced'}]});assert.equal(posted.status,'CANDIDATES_ONLY');assert.equal(posted.changes.length,0);
 const old=[['TEST项目现金流明细表'],[],['日期','','','','','','','','','','','','','余额'],[],hist,['合计','','','','','',0,0,0,900,0,0,0,1000]];
 const formulas=[[],[],[],[],[human.rowFormula(0,false,1900)],['=N5']];
 const display=structuredClone(old);display[4][7]=900;display[4][9]=0;display[5][7]=900;display[5][9]=0;
 assert.equal(human.verifyHumanView(old,formulas,posted,{project:'TEST'}),true);assert.equal(human.verifyHumanView(display,formulas,posted,{project:'TEST'}),true);
 assert.equal(human.humanRows(posted,posted,old,{project:'TEST'})[4].values[7].userEnteredValue.numberValue,900);
 const bad=structuredClone(display);bad[4][7]++;assert.throws(()=>human.verifyHumanView(bad,formulas,posted,{project:'TEST'}));
 const different=fixed.slice();different[7]++;assert.equal(planMonth({...args,source:[{...args.source[0],values:different}]}).status,'REVIEW_REQUIRED');
});
