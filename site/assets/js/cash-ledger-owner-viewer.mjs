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
export function buildLedgerXlsx(model){
 if(!model?.rows?.length||model.rows.length>MAX_ROWS||![14,15].includes(model.n)||model.rows.some(r=>r.length!==model.n))fail();
 const sheetName=model.project.replace(/[\\/?:*\[\]]/g,"_").slice(0,31)||"Cash flow",ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships";
 const doc=x=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+x;
 const rxml=model.rows.map((row,r)=>'<row r="'+(r+1)+'"'+(r===0?' ht="28" customHeight="1"':"")+'>'+row.map((cell,c)=>{
  const value=cell.value,style=r===0?1:r===1?2:r<=3?3:r===model.rows.length-1?(typeof value==="number"?7:6):typeof value==="number"?5:4;
  const a=' r="'+col(c)+(r+1)+'" s="'+style+'"';
  if(typeof value==="number"&&Number.isFinite(value))return '<c'+a+'><v>'+value+'</v></c>';
  if(typeof value==="boolean")return '<c'+a+' t="b"><v>'+(value?1:0)+'</v></c>';
  return '<c'+a+' t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
 }).join("")+'</row>').join("");
 const merges=model.merges.length?'<mergeCells count="'+model.merges.length+'">'+model.merges.map(m=>'<mergeCell ref="'+col(m.c)+(m.r+1)+':'+col(m.ce-1)+m.re+'"/>').join("")+'</mergeCells>':"";
 const cols='<cols>'+model.widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.round(w/7*10)/10+'" customWidth="1"/>').join("")+'</cols>';
 const styles='<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.######;-#,##0.######;0"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><name val="Arial"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE0EFE5"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E3D9"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF1F8"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCCD4D9"/></left><right style="thin"><color rgb="FFCCD4D9"/></right><top style="thin"><color rgb="FFCCD4D9"/></top><bottom style="thin"><color rgb="FFCCD4D9"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0"/><xf numFmtId="164" fontId="1" fillId="4" borderId="1" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 return zipStored([
 ["[Content_Types].xml",doc('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>')],
 ["_rels/.rels",doc('<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
 ["xl/workbook.xml",doc('<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="'+xml(sheetName)+'" sheetId="1" r:id="rId1"/></sheets></workbook>')],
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
export function ledgerSelection(rows,range){
 if(!range)return {count:0,numeric:0,sum:0,average:0,tsv:""};
 const r0=Math.max(0,Math.min(range.a.r,range.b.r)),r1=Math.min(rows.length-1,Math.max(range.a.r,range.b.r)),c0=Math.max(0,Math.min(range.a.c,range.b.c)),c1=Math.min((rows[0]?.row.length||0)-1,Math.max(range.a.c,range.b.c));
 let count=0,numeric=0,sum=0;const lines=[];
 for(let r=r0;r<=r1;r++){const line=[];for(let c=c0;c<=c1;c++){const cell=rows[r].row[c];if(cell.value!=="")count++;if(typeof cell.value==="number"&&Number.isFinite(cell.value)){numeric++;sum+=cell.value;}line.push(cell.display.replace(/[\t\r\n]/g," "));}lines.push(line.join("\t"));}
 return {count,numeric,sum,average:numeric?sum/numeric:0,tsv:lines.join("\n")};
}
