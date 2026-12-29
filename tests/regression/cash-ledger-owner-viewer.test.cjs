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
test('viewer only accepts one visible verified main sheet and exports safe local arithmetic',async()=>{
 const {parseLedgerGrid,matchingLedgerRows,buildLedgerXlsx}=await import(modulePath);
 const fixture=sample();const model=parseLedgerGrid(fixture,'TEST','TEST');
 assert.equal(model.n,14);assert.equal(model.rows.at(-1)[13].value,100);assert.equal(matchingLedgerRows(model,'HYPERLINK').length,2);
 const bytes=Buffer.from(buildLedgerXlsx(model));assert.equal(bytes.readUInt32LE(),0x04034b50);
 const zip=bytes.toString('utf8');assert.match(zip,/sheet name="TEST"/);assert.match(zip,/t="inlineStr"/);assert.match(zip,/HYPERLINK/);assert.match(zip,/<f>SUM\(G5:G5\)<\/f>|<f>SUM\(G5:G6\)<\/f>/);assert.doesNotMatch(zip,/<f>[^<]*HYPERLINK|DATA_CASHCONTROL|HISTORY_BACKUP|sheet2.xml|externalLink/);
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

test('verified export generates balance and sum formulas only when values match, including FOXCONN',async()=>{
 const {ledgerExportFormulas,buildLedgerXlsx,ledgerExportNumberStyle,ledgerAutoWidth}=await import(modulePath);
 const cell=v=>({value:v,display:String(v)}),make=n=>{
  const rows=Array.from({length:7},()=>Array.from({length:n},()=>cell("")));
  rows[4][6]=cell(1000);rows[4][7]=cell(0);rows[4][n-1]=cell(1000);
  rows[5][6]=cell(0);rows[5][n-2]=cell(12.34);rows[5][n-1]=cell(987.66);
  rows[6][6]=cell(1000);rows[6][7]=cell(0);rows[6][n-2]=cell(12.34);rows[6][n-1]=cell(987.66);
  return {project:n===15?'FOXCONN':'TEST',n,rows,merges:[],widths:Array(n).fill(100)};
 };
 for(const n of [14,15]){
  const m=make(n),before=JSON.stringify(m),end=n===15?'N':'M',bal=n===15?'O':'N',f=ledgerExportFormulas(m);
  assert.equal(f.get('4:'+(n-1)),'G5-SUM(H5:'+end+'5)');
  assert.equal(f.get('5:'+(n-1)),bal+'5+G6-SUM(H6:'+end+'6)');
  assert.equal(f.get('6:'+(n-1)),bal+'6');assert.equal(f.get('6:6'),'SUM(G5:G6)');
  const zip=Buffer.from(buildLedgerXlsx(m)).toString('utf8');
  assert.ok(zip.includes('<c r="H5" s="8"><v>0</v></c>'));
  assert.ok(zip.includes('<numFmt numFmtId="165" formatCode="#,##0;-#,##0;"/>'));
  assert.ok(zip.includes('<f>'+bal+'5+G6-SUM(H6:'+end+'6)</f><v>987.66</v>'));
  assert.ok(!zip.includes('sheetProtection'));assert.equal(JSON.stringify(m),before);
  m.rows[5][n-1]=cell(988);assert.equal(ledgerExportFormulas(m).has('5:'+(n-1)),false);
  m.rows[6][6]=cell(999);assert.equal(ledgerExportFormulas(m).has('6:6'),false);
 }
 assert.equal(ledgerExportNumberStyle(0,true,false),8);assert.equal(ledgerExportNumberStyle(12.34,true,false),9);assert.equal(ledgerExportNumberStyle(0,false,true),7);
 const m=make(14);m.rows[5][2]=cell('a very long contract reference');
 assert.ok(ledgerAutoWidth(m,2,s=>s.length*8)>200);
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');assert.ok(html.includes('resize.addEventListener("dblclick"'));
});

test('ledger owns one viewport, locks page scroll and restores directory on close',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.ok(html.includes('html.cash-ledger-fullscreen,html.cash-ledger-fullscreen body{overflow:hidden!important'));
 assert.ok(html.includes('#cashDirectoryDialog.ledger-fullscreen>.cash-directory-box>:not(#cashLedgerViewer){display:none!important}'));
 assert.ok(html.includes('#cashDirectoryDialog.ledger-fullscreen #cashLedgerViewer{position:absolute;inset:0;width:100%;height:100%'));
 assert.ok(html.includes('.ledger-grid{flex:1 1 0;overflow:auto;overscroll-behavior:contain'));
 assert.ok(html.includes('ledgerViewer.hidden=false;setLedgerFullscreen(true)'));
 assert.ok(html.includes('ledgerViewer.hidden=true;setLedgerFullscreen(false)'));
 assert.ok(html.includes('document.documentElement.classList.toggle("cash-ledger-fullscreen",open)'));
 const close=html.slice(html.indexOf('function closeCashDirectory('),html.indexOf('function clearCashDirectory('));
 assert.ok(close.includes('closeLedger()'));
});

test('ledger period row stays single-line when column is narrowed',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.ok(html.includes('.ledger-grid .ledger-period td,.ledger-grid .ledger-period th{height:26px;max-height:26px;padding:3px 8px;background:#f5f9f6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:19px}'));
 assert.ok(html.includes('td.title=display'));
});

test('ledger chrome is compact and normal status is time only; selection shows sum only',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 const stats=html.slice(html.indexOf('function renderLedgerStats()'),html.indexOf('function paintLedgerRange()'));
 assert.ok(stats.includes('ledgerRange&&s.numeric?t("ledgerSum")'));
 assert.ok(!stats.includes('ledgerAverage')&&!stats.includes('ledgerCount'));
 assert.ok(html.includes('ledgerStatus.textContent=stamp.toLocaleTimeString'));
 assert.ok(!html.includes('ledgerStatus.textContent=t("ledgerRows")'));
 const toolbar=html.slice(html.indexOf('<section id="cashLedgerViewer"'),html.indexOf('id="cashLedgerFilter"'));
 assert.ok(toolbar.includes('<div class="ledger-end"><span id="cashLedgerStatus"'));
 assert.ok(toolbar.includes('id="cashLedgerDownload"'));
 assert.ok(html.includes('ledgerStatus.dataset.error'));
});

test('footer cell preview uses source coordinate and complete visible text after filtering/sorting',async()=>{
 const {parseLedgerGrid,ledgerActiveCell,ledgerViewRows}=await import(modulePath);
 const m=parseLedgerGrid(sample(),'TEST','TEST'),copy=structuredClone(m.rows[4]);
 copy[1]={value:'LONG COMPANY NAME THAT DOES NOT FIT',display:'LONG COMPANY NAME THAT DOES NOT FIT'};
 copy[6]={value:200,display:'200'};m.rows.splice(5,0,copy);
 const rows=ledgerViewRows(m,{sort:{col:6,dir:-1}});
 assert.deepEqual(ledgerActiveCell(m,rows,{a:{r:0,c:1},b:{r:1,c:2}}),{address:'B6',text:'LONG COMPANY NAME THAT DOES NOT FIT'});
 assert.deepEqual(ledgerActiveCell(m,rows,null),{address:'',text:''});
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.ok(html.includes('id="cashLedgerCellValue" type="text" readonly'));
 assert.ok(html.includes('ledgerActiveCell(ledgerModel,ledgerRows,ledgerRange)'));
 assert.ok(html.includes('ledgerCellValue.value="";ledgerCellValue.removeAttribute("title")'));
});

test('multi-axis ranges, equal-size targets and variable row offsets stay correct with filtered rows',async()=>{
 const {ledgerAxisRange,ledgerResizeTargets,ledgerRowOffsets,ledgerRowAt,parseLedgerGrid,buildLedgerXlsx}=await import(modulePath);
 const order=[0,1,2,3,4,18,21,99];
 assert.deepEqual(ledgerAxisRange(order,21,4),[4,18,21]);
 assert.deepEqual(ledgerAxisRange(order,4,8),[]);
 assert.deepEqual(ledgerResizeTargets(new Set([4,21,8]),21,order),[4,21]);
 assert.deepEqual(ledgerResizeTargets(new Set([4,21]),18,order),[18]);
 const offsets=ledgerRowOffsets([{i:4},{i:18},{i:21}],new Map([[18,60],[21,22]]));
 assert.deepEqual(offsets,[0,30,90,112]);
 for(const [y,index] of [[0,0],[29,0],[30,1],[89,1],[90,2],[112,2]])assert.equal(ledgerRowAt(offsets,y),index);
 const model=parseLedgerGrid(sample(),'TEST','TEST'),before=JSON.stringify(model);
 const zip=Buffer.from(buildLedgerXlsx({...model,rowHeights:new Map([[4,48]])})).toString('utf8');
 assert.ok(zip.includes('<row r="5" ht="36" customHeight="1">'));assert.equal(JSON.stringify(model),before);
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.ok(html.includes('bindLedgerResize(resize,"row"'));assert.ok(html.includes('bindLedgerResize(resize,"col"'));
 assert.ok(html.includes('ledgerOffsets[end]-ledgerOffsets[start]'));assert.ok(html.includes('e.ctrlKey||e.metaKey'));
 assert.ok(!html.includes('class="ledger-cell-fx"'));assert.ok(html.includes('font-weight:700;color:#174c37;font-size:13px'));
});

test('hidden column projection preserves merged title, visible coordinates, sums and Excel data',async()=>{
 const {ledgerVisibleColumns,ledgerHideColumns,ledgerProjectedCells,ledgerNextVisibleColumn,ledgerSelection,buildLedgerXlsx,parseLedgerGrid}=await import(modulePath);
 const model=parseLedgerGrid(sample(),'TEST','TEST'),before=JSON.stringify(model),hidden=ledgerHideColumns(14,new Set(),[0,7,8]);
 const visible=ledgerVisibleColumns(14,hidden);assert.deepEqual(visible,[1,2,3,4,5,6,9,10,11,12,13]);
 assert.equal(ledgerHideColumns(14,hidden,visible).size,hidden.size);
 const merged=ledgerProjectedCells({...model,merges:[{r:0,c:0,re:1,ce:14},{r:2,c:7,re:3,ce:13}]},0,visible);
 assert.deepEqual(merged,[{c:1,source:0,colSpan:11,rowSpan:1}]);
 assert.equal(ledgerProjectedCells(model,3,visible).length,11);
 assert.equal(ledgerNextVisibleColumn(14,hidden,6,1),9);assert.equal(ledgerNextVisibleColumn(14,hidden,9,-1),6);
 const rows=[{row:[{value:10,display:'10'},{value:20,display:'20'},{value:30,display:'30'}]}];
 const stats=ledgerSelection(rows,{a:{r:0,c:0},b:{r:0,c:2}},new Set([1]));assert.equal(stats.sum,40);assert.equal(stats.tsv,'10\t30');
 const zip=Buffer.from(buildLedgerXlsx({...model,hiddenColumns:hidden})).toString('utf8');assert.match(zip,/<col min="8" max="8"[^>]*hidden="1"/);assert.ok(zip.includes('<c r="H5"'));assert.equal(JSON.stringify(model),before);
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');assert.ok(html.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));assert.ok(html.includes('id="cashLedgerShowColumns"'));assert.ok(html.includes('ledgerHiddenColumns.clear();applyLedgerView()'));assert.ok(html.includes('ledgerSelection(ledgerRows,ledgerRange,ledgerHiddenColumns)'));
});

test('Excel-style unhide restores only hidden runs bracketed by selected adjacent visible columns',async()=>{
 const {ledgerUnhideTargets}=await import(modulePath);
 const hidden=new Set([2,3,6,8]);
 assert.deepEqual(ledgerUnhideTargets(10,hidden,[1,4]),[2,3]);
 assert.deepEqual(ledgerUnhideTargets(10,hidden,[1,7]),[]);
 assert.deepEqual(ledgerUnhideTargets(10,hidden,[1,4,5,7]),[2,3,6]);
 assert.deepEqual(ledgerUnhideTargets(10,new Set([0,9]),[1,8]),[0,9]);
 assert.deepEqual([...hidden],[2,3,6,8]);
});
test('clipboard handles whole columns, rows, all virtual rows, numeric values and hidden columns',async()=>{
 const {parseLedgerGrid,ledgerViewRows,ledgerClipboardText}=await import(modulePath);
 const m=parseLedgerGrid(sample(),'TEST','TEST');
 const base=structuredClone(m.rows[4]);base[6]={value:1234567.25,display:'1,234,567.25'};
 for(let i=0;i<80;i++)m.rows.splice(m.rows.length-1,0,structuredClone(base));
 const rows=ledgerViewRows(m);
 const all=new Set(Array.from({length:m.n},(_,i)=>i));
 const text=ledgerClipboardText(m,rows,null,all,new Set(),new Set([2]));
 assert.equal(text.split('\n').length,rows.length+4);
 assert.equal(text.split('\n')[4].split('\t').length,m.n-1);
 assert.ok(text.includes('1234567.25'));
 const col=ledgerClipboardText(m,rows,null,new Set([6]),new Set(),new Set());
 assert.equal(col.split('\n').length,rows.length+4);assert.ok(col.includes('1234567.25'));
 const row=ledgerClipboardText(m,rows,null,new Set(),new Set([4]),new Set([2]));
 assert.equal(row.split('\n').length,1);assert.equal(row.split('\t').length,m.n-1);
 const range=ledgerClipboardText(m,rows,{a:{r:1,c:6},b:{r:1,c:6}},new Set(),new Set(),new Set());
 assert.equal(range,'1234567.25');
 const html=fs.readFileSync(path.resolve(__dirname,'../../site/index.html'),'utf8');
 assert.ok(html.includes('key==="a"'));assert.ok(html.includes('key==="c"'));assert.ok(html.includes('openLedgerColumnMenu(c,e)'));assert.ok(html.includes('ledgerUnhideTargets(ledgerModel.n,ledgerHiddenColumns,targets)'));
});
