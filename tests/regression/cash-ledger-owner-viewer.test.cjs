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
test('viewer remains pinned-owner-only and leaves staff directory route unchanged',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.match(html,/function ledgerOwner\(\)\{return cashDirectoryOwner&&auth.currentUser\?\.uid===/);
 assert.match(html,/ledgerEntry.hidden=!ledgerOwner\(\)/);
 assert.match(html,/if\(!ledgerOwner\(\)\|\|ledgerViewer.hidden\|\|!ledgerModel\)return/);
 assert.match(html,/link.href=item.url/);
 const start=html.indexOf('const ledgerViewer='),end=html.indexOf('function renderCashDirectory()',start);
 assert.doesNotMatch(html.slice(start,end),/setDoc\(|updateDoc\(|getDocs\(|localStorage\.|spreadsheets\.batchUpdate/);
 const fields=html.slice(start,end).match(/fields:"([^"]+)"/)?.[1];let depth=0;for(const c of fields||""){if(c==="(")depth++;if(c===")")depth--;assert.ok(depth>=0);}assert.equal(depth,0);
});
