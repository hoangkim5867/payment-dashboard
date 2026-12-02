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
 extract('function excelProjectCostBucket(txn){','function excelProjectDailyRows(')
].join('\n');
const ctx={cashCloudState:{salaryRecords:[{id:'b1',type:'bonus'}]}};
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
