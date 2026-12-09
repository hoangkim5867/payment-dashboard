'use strict';
/* Regression for the actual production Cash Control Excel cost bucket.
   Runs during the Vercel build; no Firebase or Google access. */
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(path.resolve(__dirname,'../site/cash-control.html'),'utf8');
const extract=(start,end)=>{
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'Cannot locate '+start);
 return html.slice(a,b);
};
const source=[
 html.split('\n').find(line=>line.startsWith('function isLabContractCode(')),
 extract('function excelLinkedPayrollRecord(x){','function excelPayrollLabel('),
 extract('function paymentAutoClassification(p,currentCategory=\'\'){','/* A transferred Payment'),
 extract('function excelProjectCostBucket(txn){','function excelProjectDailyRows(')
].join('\n');
const ctx={cashCloudState:{salaryRecords:[{id:'b1',type:'bonus'}]},normProject:s=>s,monthOf:s=>String(s).slice(0,7),snapshotIso:x=>x};
vm.createContext(ctx);vm.runInContext(source,ctx);
const bucket=ctx.excelProjectCostBucket;
assert.equal(bucket({source:'payroll',subCode:'THUONG',category:'Thưởng'}),'indirect');
assert.equal(bucket({linkedModule:'payroll',linkedRecordId:'b1',category:'Chi phí khác'}),'indirect');
assert.equal(bucket({source:'payroll',category:'奖金'}),'indirect');
assert.equal(bucket({source:'payroll',subCode:'L',category:'Lương'}),'indirect');
assert.equal(bucket({source:'manual',category:'其他应付款',description:'Đặt cọc khác'}),'other');
assert.equal(bucket({source:'payment',category:'材料款'}),'material');
assert.equal(bucket({source:'payment',category:'分包款'}),'subcontract');
console.log('PASS: Payroll bonus exports as indirect (间接费); unrelated costs unchanged.');

// Explicit-category priority and established special rules (synthetic data only).
for(const [row,expected] of [
  [
    {
      "source": "manual",
      "direction": "out",
      "category": "Chi phí tài chính",
      "description": "Phí bảo lãnh hợp đồng vật tư"
    },
    "financial"
  ],
  [
    {
      "source": "payment",
      "category": "材料款",
      "description": "Phí bảo lãnh"
    },
    "material"
  ],
  [
    {
      "source": "payment",
      "category": "分包款",
      "description": "vật tư"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "contractNo": "TEST-LAB-01",
      "category": "劳务款"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "contractNo": "TEST-SUBP-01",
      "category": "分包款"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "category": "劳务款"
    },
    "labor"
  ],
  [
    {
      "source": "payment",
      "category": "设计费",
      "description": "材料"
    },
    "otherDirect"
  ],
  [
    {
      "source": "payment",
      "category": "设备款"
    },
    "material"
  ],
  [
    {
      "source": "manual",
      "category": "Máy móc"
    },
    "otherDirect"
  ],
  [
    {
      "source": "manual",
      "category": "Vận chuyển & kho bãi"
    },
    "otherDirect"
  ],
  [
    {
      "source": "manual",
      "category": "Chi hành chính"
    },
    "indirect"
  ],
  [
    {
      "source": "manual",
      "category": "Lán trại & điều hành công trường"
    },
    "indirect"
  ],
  [
    {
      "source": "manual",
      "category": "Phí ngân hàng",
      "description": "Vật tư"
    },
    "financial"
  ],
  [
    {
      "source": "manual",
      "category": "其他应付款",
      "description": "vật tư"
    },
    "other"
  ],
  [
    {
      "source": "manual",
      "category": "Thuế GTGT ngoại tỉnh"
    },
    "taxDeposit"
  ],
  [
    {
      "source": "manual",
      "category": "中方保险"
    },
    "indirect"
  ],
  [
    {
      "source": "manual",
      "category": "越籍保险"
    },
    "indirect"
  ],
  [
    {
      "source": "manual",
      "category": "个人所得税"
    },
    "indirect"
  ],
  [
    {
      "source": "payroll",
      "category": "Chi phí khác",
      "description": "vật tư"
    },
    "indirect"
  ],
  [
    {
      "source": "history_cash",
      "category": "材料款"
    },
    "taxDeposit"
  ],
  [
    {
      "source": "manual",
      "category": "Payment",
      "description": "Phí bảo lãnh"
    },
    "financial"
  ],
  [
    {
      "source": "manual",
      "category": "Chưa phân loại",
      "description": "vật tư"
    },
    "material"
  ],
  [
    {
      "source": "payment",
      "project": "FOXCONN",
      "category": "Payment"
    },
    "other"
  ],
  [
    {
      "source": "manual",
      "category": "Không xác định"
    },
    "other"
  ]
]){
 assert.equal(bucket(row),expected,JSON.stringify(row));
}
console.log('PASS: Explicit cost categories outrank descriptions; LAB, payroll and tax/deposit rules preserved.');

// Generic advance/construction/service categories: contract code first, then actual content.
for(const [row,expected] of [
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "预付款",
      "contractNo": "ELYSIAN-MEP-SUBP-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "预付款",
      "contractNo": "ELYSIAN-MEP-LAB-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "预付款",
      "contractNo": "ELYSIAN-MEP-SUPL-001",
      "contractName": "材料"
    },
    "material"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "预付款",
      "contractNo": "ELYSIAN-MEP-ADM-001",
      "contractName": "材料"
    },
    "indirect"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "预付款",
      "contractNo": "ELYSIAN-MEP-OTH-001",
      "contractName": "材料"
    },
    "otherDirect"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "工程款",
      "contractNo": "ELYSIAN-MEP-SUBP-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "工程款",
      "contractNo": "ELYSIAN-MEP-LAB-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "工程款",
      "contractNo": "ELYSIAN-MEP-SUPL-001",
      "contractName": "材料"
    },
    "material"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "工程款",
      "contractNo": "ELYSIAN-MEP-ADM-001",
      "contractName": "材料"
    },
    "indirect"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "工程款",
      "contractNo": "ELYSIAN-MEP-OTH-001",
      "contractName": "材料"
    },
    "otherDirect"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "服务费",
      "contractNo": "ELYSIAN-MEP-SUBP-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "服务费",
      "contractNo": "ELYSIAN-MEP-LAB-001",
      "contractName": "材料"
    },
    "subcontract"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "服务费",
      "contractNo": "ELYSIAN-MEP-SUPL-001",
      "contractName": "材料"
    },
    "material"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "服务费",
      "contractNo": "ELYSIAN-MEP-ADM-001",
      "contractName": "材料"
    },
    "indirect"
  ],
  [
    {
      "source": "payment",
      "direction": "out",
      "category": "服务费",
      "contractNo": "ELYSIAN-MEP-OTH-001",
      "contractName": "材料"
    },
    "otherDirect"
  ],
  [
    {
      "source": "manual",
      "category": "服务费",
      "description": "Dịch vụ thiết kế hệ thống điện"
    },
    "otherDirect"
  ],
  [
    {
      "source": "manual",
      "category": "服务费",
      "description": "Phí vận chuyển vật tư"
    },
    "otherDirect"
  ],
  [
    {
      "source": "manual",
      "category": "服务费",
      "description": "Phí ngân hàng cho hợp đồng vật tư"
    },
    "financial"
  ],
  [
    {
      "source": "manual",
      "category": "服务费",
      "description": "Dịch vụ quản lý văn phòng"
    },
    "indirect"
  ],
  [
    {
      "source": "manual",
      "category": "服务费",
      "description": "Dịch vụ chưa rõ nội dung"
    },
    "other"
  ],
  [
    {
      "source": "payment",
      "category": "服务费",
      "description": "Công ty Vật tư - IPC01",
      "contractName": "设计服务"
    },
    "otherDirect"
  ],
  [
    {
      "source": "payment",
      "category": "服务费",
      "description": "Công ty Vật tư - IPC01"
    },
    "other"
  ],
  [
    {
      "source": "payment",
      "category": "预付款",
      "contractNo": "X-SUBP-SUPL-1"
    },
    "other"
  ],
  [
    {
      "source": "payment",
      "category": "财务费用",
      "contractNo": "X-SUPL-01",
      "description": "材料"
    },
    "financial"
  ],
  [
    {
      "source": "payment",
      "category": "服务费",
      "contractNo": "X-XSUBP-01",
      "contractName": "运输服务"
    },
    "otherDirect"
  ]
]) assert.equal(bucket(row),expected,JSON.stringify(row));

for(const [row,expected] of [
  [
    {
      "costType": "服务费",
      "project": "ELYSIAN",
      "company": "Vật tư ABC",
      "contractName": "设计服务"
    },
    "otherDirect"
  ],
  [
    {
      "costType": "服务费",
      "project": "ELYSIAN",
      "company": "Vật tư ABC",
      "note": "Phí vận chuyển vật tư"
    },
    "otherDirect"
  ],
  [
    {
      "costType": "工程款",
      "project": "ELYSIAN",
      "contractNo": "TEST-SUPL-001"
    },
    "material"
  ],
  [
    {
      "costType": "预付款",
      "project": "ELYSIAN",
      "contractNo": "TEST-SUBP-001"
    },
    "subcontract"
  ]
]) assert.equal(bucket(ctx.normalizePayment(row)),expected,JSON.stringify(row));
console.log('PASS: Generic payment stages/services use contract family then transaction content.');

const {category:serverCategory}=require('../server/cash-sync-project-source-attestation.cjs');
for(const costType of ['预付款','工程款','服务费']){
 for(const [code,col] of [['SUBP',7],['LAB',7],['SUPL',8],['ADM',10],['OTH',9]]){
  const row={costType,contractNo:'TEST-MEP-'+code+'-001',contractName:'材料',project:'ELYSIAN'};
  const bucketToCol={subcontract:7,material:8,labor:9,otherDirect:9,indirect:10,financial:11,other:12};
  assert.equal(bucketToCol[bucket(ctx.normalizePayment(row))],col);
  assert.equal(serverCategory(row,'ELYSIAN'),col);
 }
}
for(const [row,col] of [
 [{costType:'服务费',contractName:'设计服务'},9],
 [{costType:'设计费',contractName:'材料合同'},9],
 [{costType:'财务费用',contractName:'材料合同'},11],
 [{costType:'分包款',contractName:'设计服务'},7],
 [{costType:'服务费',note:'Phí vận chuyển vật tư'},9],
 [{costType:'其他应付款',contractName:'施工深化设计服务合同'},9],
 [{costType:'服务费',company:'材料ABC'},null],
 [{costType:'服务费',contractName:'设计和银行手续费'},null],
 [{costType:'Payment'},null]
]){
 assert.equal(serverCategory(row,'ELYSIAN'),col,JSON.stringify(row));
 const expected={7:'subcontract',8:'material',9:'otherDirect',10:'indirect',11:'financial',12:'other'}[col]||'other';
 assert.equal(bucket(ctx.normalizePayment({...row,project:'ELYSIAN'})),expected,JSON.stringify(row));
}
assert.equal(serverCategory({costType:'间接费',contractName:'进口税'},'FOXCONN'),null);
console.log('PASS: Server independent proof and Excel use the same classification; unresolved items remain blocked.');
