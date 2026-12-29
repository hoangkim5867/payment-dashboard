'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../site/cash-control.html'),'utf8');
const extract=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return html.slice(i,j)};
const data=[
 {id:'s1',type:'salary',project:'CN8-2',staffGroup:'vn',payrollMonth:'2026-11',actualDate:'2026-12-14'},
 {id:'s2',type:'salary',project:'CN8-2',staffGroup:'cn',payrollMonth:'2026-09',actualDate:'2026-10-14'},
 {id:'b1',type:'bonus',project:'CN8-2',staffGroup:'cn',bonusYear:'2025',actualDate:'2026-12-20'},
 {id:'t1',type:'tax',project:'CN8-2',staffGroup:'vn',payrollMonth:'2026-11',taxPeriod:'2026-Q4',linkedSalaryId:'s1',amountVnd:1200},
 {id:'t2',type:'tax',project:'CN8-2',staffGroup:'cn',payrollMonth:'2026-09',taxPeriod:'2026-Q4',sourceType:'excel',amountVnd:2300},
 {id:'t3',type:'tax',project:'CN8-2',staffGroup:'cn',payrollMonth:'2026-12',taxPeriod:'2026-Q4',linkedBonusId:'b1',amountVnd:3400},
 {id:'t4',type:'tax',project:'CN8-2',staffGroup:'unknown',payrollMonth:'2026-10',taxPeriod:'2026-Q4',amountVnd:4500},
 {id:'t5',type:'tax',project:'OTHER',staffGroup:'vn',payrollMonth:'2026-11',taxPeriod:'2026-Q4',amountVnd:5600,actualDate:'2027-01-15'}
];
const ctx={cashLang:'vi',cashCloudState:{salaryRecords:structuredClone(data)},normProject:x=>String(x||'').trim(),num:x=>Number(x||0),legacySalary:()=>[{project:'CN8-2',period:'2026-08',subCode:'TH',amount:100,recognizedMonth:'2027-01',status:'planned'}],monthOf:x=>String(x||'').slice(0,7),pad:x=>String(x).padStart(2,'0')};
vm.createContext(ctx);
vm.runInContext([extract('function normalizePayrollStaffGroup(','function payrollStaffGroupLabel('),extract('function normalizeImportText(','\nfunction normalizeImportDate('),extract('function excelExportMonthText(','function excelLinkedPayrollRecord('),extract('function payrollQuarterCode(','function payrollKey('),extract('function payrollPlannedMonth(','function payrollTaxScheduleText('),extract('function taxOutstandingOrigin(','function taxOutstandingBreakdownFromRows(')].join('\n'),ctx);
const byAmount=(rows,n)=>rows.find(r=>r.amount===n);
test('source payroll month, annual bonus year, nationally identified groups and unknowns are display-only',()=>{
 const original=JSON.stringify(ctx.cashCloudState.salaryRecords);
 const rows=ctx.outstandingTaxRows('CN8-2');assert.equal(rows.reduce((s,x)=>s+x.amount,0),11500);
 const salary=byAmount(rows,1200),imported=byAmount(rows,2300),bonus=byAmount(rows,3400),unknown=byAmount(rows,4500),legacy=byAmount(rows,100);
 assert.equal(ctx.taxOutstandingOriginLabel(salary,'vi'),'Lương VN');
 assert.equal(ctx.taxOutstandingPeriodLabel(salary,'vi'),'Tháng 11/2026');
 assert.equal(salary.dueMonth,'2027-01');assert.equal(salary.quarter,'2026 · Q4');
 assert.equal(ctx.taxOutstandingOriginLabel(imported,'zh'),'中方工资');
 assert.equal(ctx.taxOutstandingOriginLabel(bonus,'vi'),'Thưởng TQ');
 assert.equal(ctx.taxOutstandingPeriodLabel(bonus,'vi'),'Năm 2025');assert.equal(bonus.period,'2026-12');
 assert.equal(ctx.taxOutstandingPeriodLabel(bonus,'zh'),'2025年');
 assert.equal(ctx.taxOutstandingOriginLabel(bonus,'en'),'Bonus CN');
 assert.equal(ctx.taxOutstandingOriginLabel(unknown,'vi'),'Chưa xác định');
 assert.equal(ctx.taxOutstandingOriginLabel(legacy,'vi'),'Chưa xác định');
 assert.equal(ctx.taxOutstandingOriginLabel(ctx.taxOutstandingOrigin({...data[4],payrollMonth:'2026-11'},data),'vi'),'Chưa rõ lương/thưởng TQ');
 assert.equal(ctx.outstandingTaxRows('OTHER').length,0);
 assert.equal(ctx.outstandingTaxRowsAsOf('2026-12-29','OTHER')[0].amount,5600);
 assert.equal(JSON.stringify(ctx.cashCloudState.salaryRecords),original);
});
test('tax sheet and modal use the same display helpers and keep money aligned',()=>{
 const sheet=extract('/* 04 · Unpaid tax:', '    const debts=debtPositions()');
 assert.match(sheet,/taxOutstandingOriginLabel\(x,lang\)/);
 assert.match(sheet,/taxOutstandingPeriodLabel\(x,lang\)/);
 assert.match(sheet,/excelFormatMoneyColumns\(wsTax,\[5\],taxDetailHeaderRow\+1,taxGrandRow\)/);
 assert.match(sheet,/\[T.taxGrand,'','','','',taxGrandTotal\]/);
 const modal=extract('function openTaxOutstanding(',"\nlet actualOutOverviewProject=");
 assert.match(modal,/taxOutstandingOriginLabel\(x,cashLang\)/);assert.match(modal,/taxOutstandingPeriodLabel\(x,cashLang\)/);
 assert.match(modal,/colspan="3">Tổng chưa nộp/);
});

test('actual sheet-building block maps detail values and totals to F without changing summary totals',()=>{
 const block=extract('/* 04 · Unpaid tax:', '    const debts=debtPositions()');
 const labels={vi:{taxSummaryTitle:'Tổng hợp',taxSummaryHeads:['Dự án','Còn chưa nộp','Số kỳ','Dự kiến nộp'],taxDetailTitle:'Chi tiết',taxDetailHeads:['Dự án','Kỳ thuế','Khoản thuế của','Kỳ lương/thưởng','Dự kiến nộp','Còn chưa nộp'],taxSubtotal:'Tổng dự án',taxGrand:'TỔNG CỘNG',taxEmpty:'Không có thuế chưa nộp',taxTitle:'Thuế',taxSheet:'04_Thuế chưa nộp'}};
 // Use the actual browser XLSX library when supplied locally; CI needs no
 // external dependency and tests the exact array and format-column mapping.
 let XL; if(process.env.CASH_XLSX_BUNDLE){const c={};vm.createContext(c);vm.runInContext(fs.readFileSync(process.env.CASH_XLSX_BUNDLE,'utf8'),c);XL=c.XLSX;}
 else XL={utils:{aoa_to_sheet:rows=>({rows}),encode_cell:({r,c})=>String.fromCharCode(65+c)+(r+1),book_append_sheet:(wb,ws)=>{wb.result=ws;}}};
 const wb=process.env.CASH_XLSX_BUNDLE?XL.utils.book_new():{};
 Object.assign(ctx,{XLSX:XL,window:{XLSX:XL},wb,T:labels.vi,month:'2026-12',scope:'CN8-2',lang:'vi',hasProjectFilter:true,selectedSet:new Set(['CN8-2'])});
 if(process.env.CASH_XLSX_BUNDLE)vm.runInContext(extract('function excelApplyBaseStyle(','function excelBuildProjectSummary('),ctx);
 else Object.assign(ctx,{excelStyleTitle(){},excelApplyBaseStyle(){},excelStyleHeader(){},excelFormatMoneyColumns(){}});
 vm.runInContext('{'+block+'}',ctx);
 let rows;
 if(process.env.CASH_XLSX_BUNDLE){const bytes=XL.write(wb,{type:'array',bookType:'xlsx'});const reopened=XL.read(bytes,{type:'array'});rows=XL.utils.sheet_to_json(reopened.Sheets[reopened.SheetNames[0]],{header:1,defval:''});}
 else rows=wb.result.rows;
 const header=rows.find(x=>x[2]==='Khoản thuế của');assert.equal(header[5],'Còn chưa nộp');
 assert.equal(rows.find(x=>x[2]==='Lương VN')[3],'Tháng 11/2026');
 assert.equal(rows.find(x=>x[2]==='Thưởng TQ')[3],'Năm 2025');
 assert.equal(rows.find(x=>x[2]==='Thưởng TQ')[5],3400);
 assert.equal(rows.find(x=>x[0]==='CN8-2'&&x[1]===11500)[1],11500);
 assert.equal(rows.find(x=>x[0]==='TỔNG CỘNG')[5],11500);
});
