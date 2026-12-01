'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const modulePath='../../site/assets/js/cash-ledger-owner-viewer.mjs';
const row=(cells)=>({values:cells.map(v=>({effectiveValue:typeof v==='number'?{numberValue:v}:{stringValue:v},formattedValue:String(v)}))});
function sample(){
 const a=Array(14).fill('');a[0]='日期';a[7]='支出';a[13]='余额';
 const data=Array(14).fill('');data[0]='2026-11-01';data[3]='=HYPERLINK("danger")';data[6]=100;data[13]=100;
 const total=Array(14).fill('');total[0]='合计';total[6]=100;total[13]=100;
 return {sheets:[{properties:{title:'TEST',hidden:false},merges:[{startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:14}],data:[{rowData:[row(['TEST项目现金流明细表']),row(['期间：2026-11']),row(a),row([]),row(data),row(total)]}]}]};
}
test('viewer only accepts one visible verified main sheet and exports cached effective values',async()=>{
 const {parseLedgerGrid,matchingLedgerRows,buildLedgerXlsx}=await import(modulePath);
 const fixture=sample();const model=parseLedgerGrid(fixture,'TEST','TEST');
 assert.equal(model.n,14);assert.equal(model.rows.at(-1)[13].value,100);assert.equal(matchingLedgerRows(model,'HYPERLINK').length,2);
 const bytes=Buffer.from(buildLedgerXlsx(model));assert.equal(bytes.readUInt32LE(),0x04034b50);
 const zip=bytes.toString('utf8');assert.match(zip,/sheet name="TEST"/);assert.match(zip,/t="inlineStr"/);assert.match(zip,/HYPERLINK/);assert.doesNotMatch(zip,/<f>|DATA_CASHCONTROL|HISTORY_BACKUP|sheet2.xml|externalLink/);
 fixture.sheets[0].properties.hidden=true;assert.throws(()=>parseLedgerGrid(fixture,'TEST','TEST'));
 const bad=sample();bad.sheets.push({properties:{title:'DATA_CASHCONTROL',hidden:true}});assert.throws(()=>parseLedgerGrid(bad,'TEST','TEST'));
 const hidden=sample();hidden.sheets[0].data[0].columnMetadata=[{hiddenByUser:true}];assert.throws(()=>parseLedgerGrid(hidden,'TEST','TEST'));
});
test('viewer uses assigned sheet grants and hides original Google link for staff',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.match(html,/function ledgerOwner\(\)\{return cashDirectoryOwner&&auth.currentUser\?\.uid===/);
 assert.match(html,/ledgerEntry.hidden=true/);assert.match(html,/openLedgerProject\(item.project,btn\)/);assert.match(html,/function ledgerCanOpen\(project\)/);assert.match(html,/x.mode==="sheet"/);assert.doesNotMatch(html,/id="cashLedger(?:Prev|Next)"|ledgerPageSize/);
 assert.match(html,/if\(!ledgerCanOpen\(ledgerProject.value\)\|\|ledgerViewer.hidden\|\|!ledgerModel\)return/);
 assert.doesNotMatch(html,/link.href=item.url/);assert.match(html,/const original=ledgerOwner\(\)\?/);
 const start=html.indexOf('const ledgerViewer='),end=html.indexOf('function renderCashDirectory()',start);
 assert.doesNotMatch(html.slice(start,end),/setDoc\(|updateDoc\(|getDocs\(|localStorage\.|spreadsheets\.batchUpdate/);
 const fields=html.slice(start,end).match(/fields:"([^"]+)"/)?.[1];let depth=0;for(const c of fields||""){if(c==="(")depth++;if(c===")")depth--;assert.ok(depth>=0);}assert.equal(depth,0);
});

test('local filters, month sorting and range selection preserve the original ledger and total',async()=>{
 const {parseLedgerGrid,ledgerMonth,ledgerViewRows,ledgerSelection,buildLedgerXlsx}=await import(modulePath);
 const model=parseLedgerGrid(sample(),'TEST','TEST'),copy=structuredClone(model.rows[4]);copy[0]={value:'02/10/2026',display:'02/10/2026'};copy[6]={value:30,display:'30'};
 model.rows.splice(4,0,copy);const before=JSON.stringify(model),bytes=buildLedgerXlsx(model);
 assert.equal(ledgerMonth(copy[0]),'2026-10');
 assert.equal(ledgerViewRows(model,{month:'2026-10'}).length,2);
 assert.equal(ledgerViewRows(model,{filters:new Map([[6,new Set(['100'])]])}).length,2);
 const sorted=ledgerViewRows(model,{sort:{col:6,dir:-1}});assert.equal(sorted[0].row[6].value,100);assert.equal(sorted.at(-1).i,model.rows.length-1);
 const stats=ledgerSelection(sorted,{a:{r:0,c:6},b:{r:1,c:6}});assert.equal(stats.sum,130);assert.equal(stats.count,2);assert.equal(stats.average,65);assert.equal(stats.tsv,'100\n30');
 assert.equal(JSON.stringify(model),before);assert.deepEqual(buildLedgerXlsx(model),bytes);
});

test('zero transaction movements display blank and filter as blank; source balance, totals and export remain unchanged',async()=>{
 const {parseLedgerGrid,ledgerCellDisplay,ledgerViewRows,buildLedgerXlsx}=await import(modulePath);
 const model=parseLedgerGrid(sample(),'TEST','TEST');model.rows[4][7]={value:0,display:'0'};model.rows[4][13]={value:0,display:'0'};model.rows.at(-1)[7]={value:0,display:'0'};
 const before=JSON.stringify(model),bytes=buildLedgerXlsx(model);
 assert.equal(ledgerCellDisplay(model,model.rows[4][7],4,7),'');
 assert.equal(ledgerCellDisplay(model,model.rows[4][13],4,13),'0');
 assert.equal(ledgerCellDisplay(model,model.rows.at(-1)[7],model.rows.length-1,7),'0');
 assert.equal(ledgerViewRows(model,{filters:new Map([[7,new Set([''])]])}).length,2);
 assert.equal(ledgerViewRows(model,{filters:new Map([[7,new Set(['0'])]])}).length,1);
 assert.equal(JSON.stringify(model),before);assert.deepEqual(buildLedgerXlsx(model),bytes);
});
test('freeze entire header through row four and put one filter per column in row four only',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.match(html,/\.ledger-grid thead\{position:sticky;top:0/);
 const letters=html.slice(html.indexOf('const head=document.createElement("thead"),letters'),html.indexOf('head.append(letters)'));
 assert.doesNotMatch(letters,/ledger-col-filter/);
 const row=html.slice(html.indexOf('function appendLedgerRow'),html.indexOf('function renderLedgerWindow'));
 assert.match(row,/if\(i===3\)/);assert.match(row,/openLedgerFilter\(c,btn\)/);
 assert.match(html,/btn.textContent=typeof amount==="number"\?formatted:t\("cashPermissionNoBalance"\);/);
});
