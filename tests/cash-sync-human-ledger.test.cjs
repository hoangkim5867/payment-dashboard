'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const core=require('../server/cash-sync-multi-project-core.cjs');
const human=require('../server/cash-sync-human-ledger.cjs');
const adapt=require('../server/cash-sync-multi-project-adapter.cjs');
const ORIGINAL=[
 ['2026-10-01','供应商','LAB-01','保函手续费','IPC001','间接费',0,0,0,0,100,0,0,-100],
 ['2026-10-20','供应商','LAB-02','10月材料款','IPC002','材料款',0,0,200,0,0,0,0,-300]
];
const v=(date,amount,company='Chi phí nhân sự')=>[date,'Lương Việt Nam','',`Lương Việt Nam · Tháng 11/2026`,'',company,0,0,0,0,amount,0,0,0];
const paid=v('2026-11-13',1234);
const future=v('2026-11-18',4321);
const record=(id,values)=>({id,project:'ELYSIAN',month:'2026-11',values,hash:core.sha(values),status:'synced'});
const previous=record('ELYSIAN:expense:already-posted',paid);
const previousPlan=core.planMonth({project:'ELYSIAN',month:'2026-11',
 source:[previous],history:ORIGINAL,mirror:[previous]});
const nextPlan=core.planMonth({project:'ELYSIAN',month:'2026-11',
 source:[previous,{...record('ELYSIAN:expense:new',future)}],
 history:ORIGINAL,mirror:[previous]});
function render(plan){
 const rows=[['ELYSIAN项目现金流明细表'],['期间：2026-10 ~ 2026-11'],
 ['日期','公司名称','合同编号','合同内容','IPC','类型','收入','支出','','','','','','余额'],
 ['','','','','','','','分包款','材料款','其他直接费用','间接费','财务费用','其他应付款']];
 const formulas=[[],[],['余额'],[]],opening=plan.historicalOpening;
 let sum=opening;
 for(let i=0;i<plan.viewRows.length;i++){
  const item=plan.viewRows[i],r=item.values,n=i+5;
  sum+=core.net(r);
  const fmt=human.rowFormula(i,false,opening);
  rows.push([...r.slice(0,13),sum]);
  formulas.push([fmt]);
 }
 const tot=['合计','','','','','',0,0,200,0,1334,0,0,sum];
 rows.push(tot);formulas.push(['=N'+(plan.viewRows.length+4)]);
 return {rows,formulas};
}
const meta={sheets:[
 {properties:{sheetId:41,title:'ELYSIAN_HISTORY_BACKUP',hidden:true}},
 {properties:{sheetId:10000,title:'DATA_CASHCONTROL',hidden:true}},
 {properties:{sheetId:10001,title:'ELYSIAN',hidden:false}}]};
test('new November payment appended to named Chinese main tab and hidden mirror, never historical backup',()=>{
 const old=render(previousPlan);
 human.verifyHumanView(old.rows,old.formulas,previousPlan,{project:'ELYSIAN'});
 const snapshot={meta,view:old.rows,formulas:old.formulas};
 const out=human.compileHumanBatch({plan:nextPlan,previousPlan,snapshot,historySheetId:41});
 assert.equal(out.human,true);
 assert.equal(out.requests.length,6);
 assert.equal(out.requests[3].repeatCell.cell.userEnteredFormat.textFormat.bold,false);
 assert.equal(out.requests[4].repeatCell.cell.userEnteredFormat.textFormat.bold,true);
 assert.deepEqual(out.requests.filter(x=>x.updateCells).map(x=>x.updateCells.range.sheetId),[10000,10001]);
 assert.ok(out.requests.every(x=>!x.updateCells||x.updateCells.range.sheetId!==41));
 const ledger=out.requests[1].updateCells.rows;
 assert.equal(ledger.length,nextPlan.viewRows.length+5);
 assert.equal(ledger[ledger.length-2].values[1].userEnteredValue.stringValue,'越籍员工工资');
 assert.equal(ledger[ledger.length-2].values[5].userEnteredValue.stringValue,'职工薪酬');
 assert.equal(ledger[ledger.length-2].values[13].userEnteredValue.formulaValue,'=N7+G8-SUM(H8:M8)');
 assert.equal(ledger.at(-1).values[0].userEnteredValue.stringValue,'合计');
 assert.equal(out.requests[0].updateCells.rows.length,3);
 const border=out.requests.at(-1).updateBorders;
 assert.deepEqual(border.range,{sheetId:10001,startRowIndex:4,endRowIndex:ledger.length,startColumnIndex:0,endColumnIndex:14});
 for(const side of ['top','bottom','left','right','innerHorizontal','innerVertical'])assert.equal(border[side].style,'SOLID');
});
test('manual amount or total formula edits prevent posting',()=>{
 const changed=render(previousPlan);
 changed.rows[4][10]=2000;
 assert.throws(()=>human.verifyHumanView(changed.rows,changed.formulas,previousPlan,{project:'ELYSIAN'}),/Số tiền/);
 const invalid=render(previousPlan);invalid.formulas.at(-1)[0]='=1';
 assert.throws(()=>human.verifyHumanView(invalid.rows,invalid.formulas,previousPlan,{project:'ELYSIAN'}),/Dòng tổng/);
});
test('changed workbook layout or hidden-history gid rejects',()=>{
 const wrong=structuredClone(meta);wrong.sheets[0].properties.hidden=false;
 assert.throws(()=>human.requireHumanMetadata(wrong,{project:'ELYSIAN',historySheetId:41}),/cấu trúc/);
 const noMirror=structuredClone(meta);noMirror.sheets.splice(1,1);
 assert.throws(()=>human.requireHumanMetadata(noMirror,{project:'ELYSIAN',historySheetId:41}),/cấu trúc/);
});

test('empty new project sheet preserves positive/negative opening without fake transaction',()=>{
  for(const opening of [22805265,-341996474,0]){
    const project='289';
    const plan=core.planMonth({project,month:'2026-11',source:[],
      history:[],mirror:[],openingBalance:opening});
    const totalFormula=human.emptyTotalFormula(opening);
    const rows=[
      [project+'项目现金流明细表'],
      ['期间：2026-11 ~ 2026-11'],
      ['日期','公司名称','合同编号','合同内容','IPC','类型','收入','支出','','','','','','余额'],
      ['','','','','','','','分包款','材料款','其他直接费用','间接费','财务费用','其他应付款'],
      ['合计','','','','','',0,0,0,0,0,0,0,opening]
    ];
    const formulas=[[],[],[],[],[totalFormula]];
    assert.equal(human.verifyHumanView(rows,formulas,plan,{project}),true);
    const posted=[...Array(13).fill(0)];posted[0]='2026-11-18';
    posted[1]='公司';posted[3]='内部结算IPC1';posted[5]='收款';posted[6]=12;
    const nextPlan=core.planMonth({project,month:'2026-11',
      source:[{id:project+':expense:future',project,month:'2026-11',
        values:posted,hash:core.sha([...posted,0])}],
      history:[],mirror:[],openingBalance:opening});
    assert.equal(nextPlan.status,'CANDIDATES_ONLY');
    const meta={sheets:[
      {properties:{sheetId:0,title:project+'_HISTORY_BACKUP',hidden:true}},
      {properties:{sheetId:10000,title:'DATA_CASHCONTROL',hidden:true}},
      {properties:{sheetId:10001,title:project}}
    ]};
    const prepared=human.compileHumanBatch({plan:nextPlan,
      previousPlan:plan,snapshot:{meta,view:rows,formulas},
      historySheetId:0});
    assert.equal(prepared.requests.length,6);
    assert.ok(prepared.requests.every(req=>
      !req.updateCells||req.updateCells.range.sheetId!==0));
    assert.equal(prepared.requests[1].updateCells.rows.length,6);
  }
});

test('PHU HUNG accepts its verified original underscored backup, never another project alias',()=>{
 const ph={sheets:[
  {properties:{sheetId:1049774332,title:'PHU_HUNG_HISTORY_BACKUP',hidden:true}},
  {properties:{sheetId:1001,title:'DATA_CASHCONTROL',hidden:true}},
  {properties:{sheetId:1000,title:'PHU HUNG',hidden:false}}
 ]};
 assert.deepEqual(human.requireHumanMetadata(ph,{project:'PHU HUNG',
  historySheetId:1049774332}),{mirrorId:1001,viewId:1000});
 assert.throws(()=>human.requireHumanMetadata(ph,{project:'EATON',
  historySheetId:1049774332}),/cấu trúc/);
 const visibleOriginal=structuredClone(ph);
 visibleOriginal.sheets[0].properties.hidden=false;
 assert.throws(()=>human.requireHumanMetadata(visibleOriginal,{project:'PHU HUNG',
  historySheetId:1049774332}),/cấu trúc/);
});

test('PHU HUNG live Q5 zero-opening formula is valid only for first row with intact balances',()=>{
 const project='PHU HUNG',month='2026-11';
 const src=[{id:'PHU HUNG:expense:manual_1',project,month,
  values:['2026-11-16','越籍员工工资','','2026年10月越籍员工工资',
   '','职工薪酬',0,0,0,0,548412000,0,0]}];
 const plan=core.planMonth({project,month,source:src,history:[],openingBalance:0});
 const data=[['PHU HUNG项目现金流明细表'],['期间：2026-11 ~ 2026-11'],
  ['日期','','','','','','','','','','','','','余额'],
  [],[...plan.viewRows[0].values.slice(0,13),-548412000],
  ['合计','','','','','',0,0,0,0,548412000,0,0,-548412000]];
 const formulas=[[],[],[],[],['=$Q$5+G5-SUM(H5:M5)'],['=N5']];
 assert.equal(human.verifyHumanView(data,formulas,plan,{project}),true);
 const otherTitle=structuredClone(data);otherTitle[0][0]='EATON项目现金流明细表';
 assert.throws(()=>human.verifyHumanView(otherTitle,formulas,plan,{project:'EATON'}),/Công thức/);
 const tampered=structuredClone(data);tampered[4][13]=-548411999;
 assert.throws(()=>human.verifyHumanView(tampered,formulas,plan,{project}),/Số dư/);
 const arbitrary=structuredClone(formulas);arbitrary[4][0]='=$Q$6+G5-SUM(H5:M5)';
 assert.throws(()=>human.verifyHumanView(data,arbitrary,plan,{project}),/Công thức/);
});


test('case aliases use same canonical project and exact original gid, never another project',()=>{
 const alias={sheets:[
 {properties:{sheetId:41,title:'Krista_HISTORY_BACKUP',hidden:true}},
 {properties:{sheetId:10000,title:'DATA_CASHCONTROL',hidden:true}},
 {properties:{sheetId:10001,title:'Krista',hidden:false}}]};
 assert.deepEqual(human.requireHumanMetadata(alias,{project:'KRISTA',historySheetId:41}),{mirrorId:10000,viewId:10001});
 const renamed=structuredClone(alias);renamed.sheets[0].properties.title='KRISTA_HISTORY_BACKUP';renamed.sheets[2].properties.title='KRISTA';
 assert.deepEqual(human.requireHumanMetadata(renamed,{project:'Krista',historySheetId:41}),{mirrorId:10000,viewId:10001});
 assert.throws(()=>human.requireHumanMetadata(renamed,{project:'ELYSIAN',historySheetId:41}));
 renamed.sheets.push({properties:{sheetId:10002,title:'Krista'}});
 assert.throws(()=>human.requireHumanMetadata(renamed,{project:'KRISTA',historySheetId:41}));
});
test('empty ledger generates numeric opening formula, accepts verified legacy zero only',()=>{
 const project='KRISTA',month='2026-11';
 for(const opening of [0,22805265,-454130010]){
  const plan=core.planMonth({project,month,source:[],history:[],mirror:[],openingBalance:opening});
  const previousRows=[['Krista项目现金流明细表'],['期间：2026-11 ~ 2026-11'],['日期','','','','','','','','','','','','','余额'],[],['合计','','','','','',0,0,0,0,0,0,0,opening]];
  const formula=opening===0?'=N4':'='+opening;
  assert.equal(human.verifyHumanView(previousRows,[[],[],[],[],[formula]],plan,{project}),true);
  const out=human.humanRows(plan,plan,previousRows,{project});
  assert.equal(out[0].values[0].userEnteredValue.stringValue,'KRISTA项目现金流明细表');
  assert.equal(out[1].values[0].userEnteredValue.stringValue,'期间：2026-11 ~ 2026-11');
  assert.equal(out[4].values[13].userEnteredValue.formulaValue,'='+opening);
  assert.equal(out[4].values[6].userEnteredValue.formulaValue,'=0');
 }
});

test('ELYSIAN owner-confirmed mixed historical repayment and Q3 tax split only in human view',()=>{
 const history=Array.from({length:744},()=>[]);
 const mixed=['2026-10-26','内部调剂','','FOXCONN归还ELYSIAN借款','','收回借款',
  5700000000,0,0,0,337680598,0,0,20545663280];
 history.push(mixed);
 const original=structuredClone(history);
 const plan=core.planMonth({project:'ELYSIAN',month:'2026-11',source:[],history});
 const opening=15183343878;
 assert.equal(plan.historicalOpening,opening);
 assert.equal(plan.closingBalance,20545663280);
 const head=[['ELYSIAN项目现金流明细表'],['期间：2026-10 ~ 2026-11'],
  ['日期','','','','','','','','','','','','','余额'],[]];
 const total=['合计','','','','','',5700000000,0,0,0,337680598,0,0,20545663280];
 const legacy=[...head,mixed,total];
 const oldFormulas=[[],[],[],[],[human.rowFormula(0,false,opening)],['=N5']];
 assert.equal(human.verifyHumanView(legacy,oldFormulas,plan,{project:'ELYSIAN'}),true);
 const out=human.humanRows(plan,plan,legacy,{project:'ELYSIAN'});
 const value=c=>c.userEnteredValue?.numberValue??c.userEnteredValue?.stringValue??'';
 const values=out.map(r=>r.values.map(value));
 assert.equal(out.length,7);
 assert.equal(values[4][0],'2026-10-20');
 assert.equal(values[4][6],0);
 assert.equal(values[4][10],337680598);
 assert.equal(values[4][5],'职工薪酬');
 assert.equal(values[4][3],'2026年第3季度个人所得税');
 assert.equal(values[5][6],5700000000);
 assert.equal(values[5][10],0);
 values[4][13]=14845663280;
 values[5][13]=20545663280;
 values[6]=total;
 const formulas=out.map(r=>[r.values[13]?.userEnteredValue?.formulaValue||'']);
 assert.equal(human.verifyHumanView(values,formulas,plan,{project:'ELYSIAN'}),true);
 const priorTax=[...values[4]];priorTax[0]='2026-10-26';priorTax[13]=20545663280;
 const priorReceipt=[...values[5]];priorReceipt[13]=20883343878;
 const prior=[...head,priorReceipt,priorTax,total];
 assert.equal(human.verifyHumanView(prior,formulas,plan,{project:'ELYSIAN'}),true);
 const migrated=human.humanRows(plan,plan,prior,{project:'ELYSIAN'});
 assert.equal(value(migrated[4].values[0]),'2026-10-20');
 values[5][1]='用户自定义';
 const again=human.humanRows(plan,plan,values,{project:'ELYSIAN'});
 assert.equal(value(again[5].values[1]),'用户自定义');
 assert.equal(again.length,7);
 const tampered=structuredClone(values);tampered[5][10]++;
 assert.throws(()=>human.verifyHumanView(tampered,formulas,plan,{project:'ELYSIAN'}),/Số tiền/);
 assert.deepEqual(history,original);
 assert.equal(plan.mirrorNext.length,0);
 const octSource={id:'ELYSIAN:expense:manual_PIT',project:'ELYSIAN',month:'2026-10',
  values:['2026-10-20','个人所得税','','2026年第3季度个人所得税','','职工薪酬',0,0,0,0,337680598,0,0,0]};
 const replay=core.planMonth({project:'ELYSIAN',month:'2026-10',source:[octSource],history});
 assert.equal(replay.status,'REVIEW_REQUIRED');
 assert.equal(replay.reviews[0].reason,'ELYSIAN_CONFIRMED_HISTORIC_SPLIT_ALREADY_PRESENT');
});

test('CN8-2 confirmed receipt moves from historical fee to existing IPC01 row without changing totals',()=>{
 const history=Array.from({length:8},()=>[]);
 const fee=['2026-07-10','授信额度使用费','授信额度使用费','授信额度使用费','','財務費用',13028162680,0,0,0,0,263195206,0,12479495084];
 const receipt=['2026-07-21','内部结算 IPC01','内部结算','内部结算','','收款',0,0,0,0,0,0,0,12479495084];
 history.push(fee,receipt);const original=structuredClone(history);
 const plan=core.planMonth({project:'CN8-2',month:'2026-11',source:[],history});
 const head=[['CN8-2项目现金流明细表'],[],['日期','','','','','','','','','','','','','余额'],[]];
 const total=['合计','','','','','',13028162680,0,0,0,0,263195206,0,12479495084];
 const old=[...head,fee,receipt,total],formulas=[[],[],[],[],[human.rowFormula(0,false,-285472390)],[human.rowFormula(1,false,-285472390)],['=N6']];
 assert.equal(human.verifyHumanView(old,formulas,plan,{project:'CN8-2'}),true);
 const out=human.humanRows(plan,plan,old,{project:'CN8-2'});
 const val=x=>x.userEnteredValue?.numberValue??x.userEnteredValue?.stringValue??'';
 const rows=out.map(r=>r.values.map(val));rows[4][13]=-548667596;rows[5][13]=12479495084;rows[6]=total;
 assert.equal(rows[4][6],0);assert.equal(rows[5][6],13028162680);
 assert.equal(human.verifyHumanView(rows,formulas,plan,{project:'CN8-2'}),true);
 assert.deepEqual(history,original);
});
test('new mixed income and expense row fails closed',()=>{
 const project='TEST',month='2026-11';
 const values=['2026-11-20','X','','mixed','','收款',100,0,0,0,20,0,0];
 const plan=core.planMonth({project,month,history:[],openingBalance:0,source:[{id:'mixed',project,month,values}]});
 assert.equal(plan.status,'REVIEW_REQUIRED');assert.equal(plan.reviews[0].reason,'MIXED_INCOME_EXPENSE_ROW');
});
