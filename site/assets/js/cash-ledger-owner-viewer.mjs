// Owner-only browser prototype. No persisted ledger, no network except explicit
// Google Sheets readonly request, no source workbook export.
const MAX_ROWS=10000;
const fail=()=>{throw Error("MAIN_VIEW_UNVERIFIED")};
export function parseLedgerGrid(data,project,tab){
 const n=project==="FOXCONN"?15:14;
 if(!Array.isArray(data?.sheets)||data.sheets.length!==1)fail();
 const sheet=data.sheets[0];
 if(sheet.properties?.title!==tab||sheet.properties?.hidden===true||!Array.isArray(sheet.data)||sheet.data.length!==1)fail();
 const grid=sheet.data[0];
 if((grid.startRow||0)!==0||(grid.startColumn||0)!==0||!Array.isArray(grid.rowData)||grid.rowData.length>MAX_ROWS+1)fail();
 if((grid.columnMetadata||[]).slice(0,n).some(c=>c.hiddenByUser||c.hiddenByFilter))fail();
 const rows=grid.rowData.map((row,r)=>Array.from({length:n},(_,c)=>{
  const cell=row.values?.[c],v=cell?.effectiveValue,fmt=cell?.formattedValue;
  if(v?.errorValue)fail();
  let value=v?.numberValue??v?.stringValue??v?.boolValue??"";
  if(typeof value==="number"&&!Number.isFinite(value))fail();
  // Dates are rendered as their actual visible text, avoiding Excel serial/timezone changes.
  if(typeof value==="number"&&["DATE","TIME","DATE_TIME"].includes(cell?.effectiveFormat?.numberFormat?.type))value=String(fmt??value);
  return {value,display:String(fmt??value)};
 }));
 while(rows.length&&rows.at(-1).every(c=>c.value===""))rows.pop();
 if(rows.length<5||rows.length>MAX_ROWS)fail();
 const norm=v=>String(v??"").normalize("NFKC").trim().toLowerCase();
 if(norm(rows[0][0].value)!==norm(project+"项目现金流明细表")||norm(rows[2][0].value)!=="日期"||norm(rows[2][7].value)!=="支出"||norm(rows[2][n-1].value)!=="余额"||!["合计","总计"].includes(norm(rows.at(-1)[0].value))||typeof rows.at(-1)[n-1].value!=="number")fail();
 // No silently exposing filtered/hidden rows in a public-facing export.
 if((grid.rowMetadata||[]).slice(0,rows.length).some(r=>r.hiddenByUser||r.hiddenByFilter))fail();
 const merges=(sheet.merges||[]).filter(m=>(m.startRowIndex||0)<rows.length&&(m.startColumnIndex||0)<n).map(m=>{
  const r=m.startRowIndex||0,c=m.startColumnIndex||0,re=m.endRowIndex,ce=m.endColumnIndex;
  if(r<0||c<0||!Number.isInteger(re)||!Number.isInteger(ce)||re<=r||ce<=c||re>rows.length||ce>n||re>4)fail();
  return {r,c,re,ce};
 });
 const widths=Array.from({length:n},(_,i)=>Math.max(80,Math.min(460,Number(grid.columnMetadata?.[i]?.pixelSize)||[110,190,240,330,110,120][i]||142)));
 return {project,tab,rows,merges,widths,n,at:Date.now()};
}
export function matchingLedgerRows(model,search){
 const q=String(search??"").trim().normalize("NFKC").toLowerCase();
 return model.rows.map((row,i)=>({row,i})).slice(4).filter(({row,i})=>i===model.rows.length-1||!q||row.some(c=>c.display.normalize("NFKC").toLowerCase().includes(q)));
}
const xml=s=>String(s??"").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const col=c=>String.fromCharCode(65+c);
const enc=new TextEncoder();
function crc32(data){let c=0xffffffff;for(const b of data){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zipStored(entries){
 const parts=[],central=[];let offset=0,cs=0;
 for(const [path,source] of entries){
  const name=enc.encode(path),data=enc.encode(source),crc=crc32(data);
  const l=new Uint8Array(30+name.length),d=new DataView(l.buffer);
  d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint32(14,crc,true);d.setUint32(18,data.length,true);d.setUint32(22,data.length,true);d.setUint16(26,name.length,true);l.set(name,30);
  const c=new Uint8Array(46+name.length),v=new DataView(c.buffer);
  v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);c.set(name,46);
  parts.push(l,data);central.push(c);offset+=l.length+data.length;cs+=c.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,cs,true);e.setUint32(16,offset,true);
 const out=new Uint8Array(offset+cs+22);let i=0;for(const p of [...parts,...central,end]){out.set(p,i);i+=p.length;}return out;
}
// Only generate known, local arithmetic formulas; never copy Google formula strings,
// external links, hidden tabs, or executable text from the source workbook.
// Check each computed value before adding a formula. Historical adjustments remain literal.
export function ledgerExportFormulas(model){
 const map=new Map(),last=model.rows.length-1,b=model.n-1,bal=col(b),end=col(b-1);
 const value=(r,c)=>model.rows[r]?.[c]?.value;
 const amount=(r,c)=>{const v=value(r,c);return v===""?0:typeof v==="number"&&Number.isFinite(v)?v:NaN;};
 const put=(r,c,formula,computed)=>{const original=value(r,c);
  if(typeof original==="number"&&Number.isFinite(computed)&&Math.abs(original-computed)<=Math.max(1e-8,Number.EPSILON*Math.max(Math.abs(original),Math.abs(computed))*4))
   map.set(r+":"+c,formula);
 };
 for(let r=4;r<last;r++){
  const x=r+1,prev=r===4?0:value(r-1,b);
  if(typeof prev!=="number")continue;
  let expenses=0;for(let c=7;c<b;c++)expenses+=amount(r,c);
  put(r,b,(r===4?"":bal+r+"+")+"G"+x+"-SUM(H"+x+":"+end+x+")",prev+amount(r,6)-expenses);
 }
 if(last>4){
  for(let c=6;c<b;c++){let sum=0;for(let r=4;r<last;r++)sum+=amount(r,c);put(last,c,"SUM("+col(c)+"5:"+col(c)+last+")",sum);}
  put(last,b,bal+last,value(last-1,b));
 }
 return map;
}
export function ledgerExportNumberStyle(value,movement,total){
 // Separate integer and fractional formats: optional decimal placeholders after a
 // decimal point can leave a trailing separator in Excel for integer cells.
 // The third format section hides zero movements without removing numeric values.
 if(total)return Number.isInteger(value)?7:10;
 if(movement)return Number.isInteger(value)?8:9;
 return Number.isInteger(value)?5:11;
}
export function ledgerAutoWidth(model,c,measure){
 if(!Number.isInteger(c)||c<0||c>=model.n)return 100;
 let width=36;
 for(let r=2;r<model.rows.length;r++){
  if(model.merges.some(m=>r>=m.r&&r<m.re&&c>=m.c&&c<m.ce&&(m.ce-m.c>1)))continue;
  const text=ledgerCellDisplay(model,model.rows[r][c],r,c);
  for(const line of String(text).split(/\r?\n/))width=Math.max(width,measure(line,r<4)+(r===3?38:22));
 }
 return Math.ceil(Math.min(900,Math.max(48,width)));
}
export function buildLedgerXlsx(model){
 if(!model?.rows?.length||model.rows.length>MAX_ROWS||![14,15].includes(model.n)||model.rows.some(r=>r.length!==model.n))fail();
 const sheetName=model.project.replace(/[\\/?:*\[\]]/g,"_").slice(0,31)||"Cash flow",ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
 const doc=x=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+x;
 const formulas=ledgerExportFormulas(model);
 const rxml=model.rows.map((row,r)=>'<row r="'+(r+1)+'"'+(Number.isFinite(model.rowHeights?.get?.(r))?' ht="'+Math.max(16.5,Math.min(180,model.rowHeights.get(r)*0.75))+'" customHeight="1"':r===0?' ht="28" customHeight="1"':"")+'>'+row.map((cell,c)=>{
  const value=cell.value,total=r===model.rows.length-1,style=r===0?1:r===1?2:r<=3?3:typeof value==="number"?ledgerExportNumberStyle(value,c>=6&&c<model.n-1,total):total?6:4;
  const a=' r="'+col(c)+(r+1)+'" s="'+style+'"';
  if(typeof value==="number"&&Number.isFinite(value)){const f=formulas.get(r+":"+c);return '<c'+a+'>'+(f?'<f>'+xml(f)+'</f>':"")+'<v>'+value+'</v></c>';}
  if(value==="")return '<c'+a+'/>';
  if(typeof value==="boolean")return '<c'+a+' t="b"><v>'+(value?1:0)+'</v></c>';
  return '<c'+a+' t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
 }).join("")+'</row>').join("");
 const merges=model.merges.length?'<mergeCells count="'+model.merges.length+'">'+model.merges.map(m=>'<mergeCell ref="'+col(m.c)+(m.r+1)+':'+col(m.ce-1)+m.re+'"/>').join("")+'</mergeCells>':"";
 const cols='<cols>'+model.widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.round(w/7*10)/10+'" customWidth="1"'+(model.hiddenColumns?.has?.(i)?' hidden="1"':"")+'/>').join("")+'</cols>';
 const styles='<styleSheet xmlns="'+ns+'"><numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0;-#,##0;0"/><numFmt numFmtId="165" formatCode="#,##0;-#,##0;"/><numFmt numFmtId="166" formatCode="#,##0.0###########;-#,##0.0###########;"/><numFmt numFmtId="167" formatCode="#,##0.0###########;-#,##0.0###########;0"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><name val="Arial"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0EFE5"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E3D9"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF1F8"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCCD4D9"/></left><right style="thin"><color rgb="FFCCD4D9"/></right><top style="thin"><color rgb="FFCCD4D9"/></top><bottom style="thin"><color rgb="FFCCD4D9"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0"/><xf numFmtId="164" fontId="1" fillId="4" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="167" fontId="1" fillId="4" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 return zipStored([
 ["[Content_Types].xml",doc('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')],
 ["_rels/.rels",doc('<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
 ["xl/workbook.xml",doc('<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="'+xml(sheetName)+'" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>')],
 ["xl/_rels/workbook.xml.rels",doc('<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>')],
 ["xl/styles.xml",doc(styles)],
 ["xl/worksheets/sheet1.xml",doc('<worksheet xmlns="'+ns+'"><dimension ref="A1:'+col(model.n-1)+model.rows.length+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+cols+'<sheetData>'+rxml+'</sheetData>'+merges+'</worksheet>')]
 ]);
}

/** Local-only view operations. The source model and original total are never mutated. */
// Zero movements are visually empty, but running balances and original totals remain explicit.
export function ledgerCellDisplay(model,cell,i,c){
 return i>=4&&i<model.rows.length-1&&c>=6&&c<model.n-1&&cell.value===0?"":cell.display;
}
export function ledgerMonth(cell){
 const s=String(cell?.display??"").trim().normalize("NFKC");
 let m=s.match(/^(\d{4})[-/.年](\d{1,2})(?:[-/.月]\d{1,2}日?)?(?:\s.*)?$/);
 if(m&&+m[2]>=1&&+m[2]<=12)return m[1]+"-"+m[2].padStart(2,"0");
 m=s.match(/^\d{1,2}[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/);
 if(m&&+m[1]>=1&&+m[1]<=12)return m[2]+"-"+m[1].padStart(2,"0");
 return "";
}
export function ledgerViewRows(model,{search="",filters=new Map(),month="",sort=null}={}){
 const total=model.rows.length-1;
 const q=String(search??"").trim().normalize("NFKC").toLowerCase();
 const out=model.rows.map((row,i)=>({row,i})).slice(4,-1).filter(({row,i})=>(!q||row.some((cell,c)=>ledgerCellDisplay(model,cell,i,c).normalize("NFKC").toLowerCase().includes(q)))&&(!month||ledgerMonth(row[0])===month)&&[...filters].every(([c,allowed])=>allowed.has(ledgerCellDisplay(model,row[c],i,c))));
 if(sort&&Number.isInteger(sort.col)&&sort.col>=0&&sort.col<model.n){
  const c=sort.col,dir=sort.dir===-1?-1:1,collator=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});
  const dateKey=cell=>{const month=ledgerMonth(cell),s=cell.display.trim();if(!month)return null;const a=s.match(/^\d{4}[-/.年]\d{1,2}[-/.月](\d{1,2})/),b=s.match(/^(\d{1,2})[-/.]\d{1,2}[-/.]\d{4}/);return month+"-"+String(a?.[1]||b?.[1]||"01").padStart(2,"0");};
  out.sort((a,b)=>{const x=a.row[c],y=b.row[c];if(x.value===""||y.value==="")return x.value===""?(y.value===""?a.i-b.i:1):-1;
   const dx=c===0?dateKey(x):null,dy=c===0?dateKey(y):null;
   const cmp=dx&&dy?dx.localeCompare(dy):typeof x.value==="number"&&typeof y.value==="number"?x.value-y.value:collator.compare(x.display,y.display);
   return cmp*dir||a.i-b.i;
  });
 }
 return [...out,{row:model.rows[total],i:total}];
}
export function ledgerSelection(rows,range,hidden=new Set()){
 if(!range)return {count:0,numeric:0,sum:0,average:0,tsv:""};
 const r0=Math.max(0,Math.min(range.a.r,range.b.r)),r1=Math.min(rows.length-1,Math.max(range.a.r,range.b.r)),c0=Math.max(0,Math.min(range.a.c,range.b.c)),c1=Math.min((rows[0]?.row.length||0)-1,Math.max(range.a.c,range.b.c));
 let count=0,numeric=0,sum=0;const lines=[];
 for(let r=r0;r<=r1;r++){const line=[];for(let c=c0;c<=c1;c++){if(hidden.has(c))continue;const cell=rows[r].row[c];if(cell.value!=="")count++;if(typeof cell.value==="number"&&Number.isFinite(cell.value)){numeric++;sum+=cell.value;}line.push(cell.display.replace(/[\t\r\n]/g," "));}lines.push(line.join("\t"));}
 return {count,numeric,sum,average:numeric?sum/numeric:0,tsv:lines.join("\n")};
}

/** Source-coordinate cell preview: filtering/sorting never renumbers the source address. */
export function ledgerActiveCell(model,rows,range){
 const p=range?.a,entry=p&&rows?.[p.r],cell=entry?.row?.[p?.c];
 if(!model||!cell||!Number.isInteger(entry.i)||!Number.isInteger(p.c)||p.c<0||p.c>=model.n)return {address:"",text:""};
 return {address:col(p.c)+(entry.i+1),text:ledgerCellDisplay(model,cell,entry.i,p.c)};
}

/** Selection spans the visible order, not hidden/filtered rows. */
export function ledgerAxisRange(order,a,b){
 const x=order.indexOf(a),y=order.indexOf(b);
 return x<0||y<0?[]:order.slice(Math.min(x,y),Math.max(x,y)+1);
}
export function ledgerResizeTargets(selected,index,order){
 const valid=new Set(order);
 return selected.has(index)?[...selected].filter(i=>valid.has(i)):[index];
}
export function ledgerRowOffsets(rows,heights,defaultHeight=30){
 const offsets=[0];for(const {i} of rows)offsets.push(offsets.at(-1)+(heights.get(i)??defaultHeight));return offsets;
}
export function ledgerRowAt(offsets,y){
 if(offsets.length<=1)return 0;
 let lo=0,hi=offsets.length-1;while(lo<hi){const mid=Math.floor((lo+hi+1)/2);if(offsets[mid]<=y)lo=mid;else hi=mid-1;}
 return Math.min(lo,offsets.length-2);
}

/** Hidden columns are view preferences only; original source coordinates stay stable. */
export function ledgerVisibleColumns(n,hidden=new Set()){
 return Array.from({length:n},(_,i)=>i).filter(i=>!hidden.has(i));
}
export function ledgerHideColumns(n,hidden,targets){
 const valid=new Set(ledgerVisibleColumns(n,hidden)),next=new Set(hidden);
 for(const c of targets)if(valid.has(c))next.add(c);
 return ledgerVisibleColumns(n,next).length?next:new Set(hidden);
}
export function ledgerProjectedCells(model,r,visible){
 const out=[];
 for(const c of visible){
  const merge=r===3?null:model.merges.find(x=>r>=x.r&&r<x.re&&c>=x.c&&c<x.ce);
  if(!merge){out.push({c,source:c,colSpan:1,rowSpan:1});continue;}
  const cols=visible.filter(x=>x>=merge.c&&x<merge.ce);
  if(r!==merge.r||c!==cols[0])continue;
  out.push({c,source:merge.c,colSpan:cols.length,rowSpan:Math.max(1,Math.min(merge.re,3)-merge.r)});
 }
 return out;
}
export function ledgerNextVisibleColumn(n,hidden,c,delta){
 const visible=ledgerVisibleColumns(n,hidden),i=visible.indexOf(c);
 return visible[Math.max(0,Math.min(visible.length-1,i+delta))]??c;
}

/** Reveal hidden runs bracketed by selected neighboring visible columns.
 * At either sheet edge, the selected adjacent visible column is sufficient.
 */
export function ledgerUnhideTargets(n,hidden,selected){
 const picked=new Set(selected),visible=ledgerVisibleColumns(n,hidden),out=[];
 for(let i=0;i<visible.length-1;i++){
  const a=visible[i],b=visible[i+1];
  if(picked.has(a)&&picked.has(b))for(let c=a+1;c<b;c++)out.push(c);
 }
 if(visible.length&&picked.has(visible[0]))for(let c=0;c<visible[0];c++)out.push(c);
 if(visible.length&&picked.has(visible.at(-1)))for(let c=visible.at(-1)+1;c<n;c++)out.push(c);
 return out.sort((a,b)=>a-b);
}
/** Clipboard uses the in-memory view (including offscreen virtual rows), not DOM.
 * Whole-column selections include header rows, hidden columns are skipped.
 * Numbers remain ungrouped so spreadsheet apps can paste real numeric values.
 */
export function ledgerClipboardText(model,rows,range,columns=new Set(),selectedRows=new Set(),hidden=new Set()){
 if(!model)return "";
 let entries=rows,cols=ledgerVisibleColumns(model.n,hidden);
 if(range){
  const r0=Math.max(0,Math.min(range.a.r,range.b.r)),r1=Math.min(rows.length-1,Math.max(range.a.r,range.b.r));
  const c0=Math.min(range.a.c,range.b.c),c1=Math.max(range.a.c,range.b.c);
  entries=rows.slice(r0,r1+1);cols=cols.filter(c=>c>=c0&&c<=c1);
 }else{
  entries=[...model.rows.slice(0,4).map((row,i)=>({row,i})),...rows];
  if(columns.size)cols=cols.filter(c=>columns.has(c));
  else if(selectedRows.size)entries=entries.filter(({i})=>selectedRows.has(i));
  else return "";
 }
 return entries.map(({row,i})=>cols.map(c=>{
  const cell=row[c],display=ledgerCellDisplay(model,cell,i,c);
  return (typeof cell.value==="number"&&Number.isFinite(cell.value)&&display!==""?String(cell.value):display).replace(/[\t\r\n]/g," ");
 }).join("\t")).join("\n");
}
