// Presentation-only row marks. No payment status, date, amount, or lookup mutations.
export const HIGHLIGHT_FIELD = "paymentHighlightColor";
export const PALETTE = Object.freeze(["#fff0ad","#ffd7bb","#d9edce","#d8e9ff","#f4d6e7","#e7dcf8","#ffcaca","#d5efea"]);
export function normalizeHighlight(value){
  return typeof value==="string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}
export function filterHighlight(rows,filter){
  if(filter==="none")return rows.filter(row=>!normalizeHighlight(row[HIGHLIGHT_FIELD]));
  if(filter==="marked")return rows.filter(row=>normalizeHighlight(row[HIGHLIGHT_FIELD]));
  const color=normalizeHighlight(filter);
  return color?rows.filter(row=>normalizeHighlight(row[HIGHLIGHT_FIELD])===color):rows;
}
export function summarizeHighlights(rows){
  const groups=new Map();
  for(const row of rows){
    const color=normalizeHighlight(row[HIGHLIGHT_FIELD])||"none";
    const group=groups.get(color)||{color,count:0,total:0};
    group.count++;group.total+=Number(row.amount)||0;groups.set(color,group);
  }
  return [...groups.values()].sort((a,b)=>a.color==="none"?1:b.color==="none"?-1:a.color.localeCompare(b.color));
}
export function paintHighlight(row, value){
  const color=normalizeHighlight(value);if(!color)return;
  // Pale tint for dark custom colors so existing financial text remains legible.
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  const luminance=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  const mix=luminance<175?.65:0;
  const fill=mix?"rgb("+rgb.map(c=>Math.round(c*(1-mix)+255*mix)).join(",")+")":color;
  row.dataset.paymentHighlight=color;
  for(const cell of row.cells){
    cell.style.setProperty("background",fill,"important");
    cell.style.setProperty("color","#382c24","important");
  }
  for(const el of row.querySelectorAll("td > strong, td > .ipc-value, td > span.amount-value")){
    el.style.setProperty("color","#382c24","important");
  }
  row.cells[0]?.style.setProperty("box-shadow","inset 3px 0 "+color,"important");
}
const COPY={
 vi:{mark:"Tô màu đánh dấu",filter:"Lọc theo màu",all:"Tất cả màu",marked:"Có tô màu",none:"Chưa tô màu",clear:"Xóa màu",apply:"Áp dụng",close:"Đóng",custom:"Màu tùy chọn",selected:"Đã chọn",count:"khoản",total:"Tổng tiền kế hoạch",empty:"Chọn ít nhất một hồ sơ đang hiển thị.",saving:"Đang lưu…",failed:"Không thể lưu màu.",active:"Đang lọc màu",done:"Đã lưu màu"},
 en:{mark:"Highlight rows",filter:"Filter by color",all:"All colors",marked:"Highlighted",none:"Not highlighted",clear:"Clear color",apply:"Apply",close:"Close",custom:"Custom color",selected:"Selected",count:"rows",total:"Planned total",empty:"Select at least one visible payment.",saving:"Saving…",failed:"Could not save color.",active:"Color filter",done:"Color saved"},
 zh:{mark:"标记颜色",filter:"按颜色筛选",all:"全部颜色",marked:"已标色",none:"未标色",clear:"清除颜色",apply:"应用",close:"关闭",custom:"自选颜色",selected:"已选择",count:"笔",total:"计划金额合计",empty:"请至少选择一条当前显示的付款记录。",saving:"保存中…",failed:"颜色保存失败。",active:"颜色筛选",done:"颜色已保存"}
};
const COLOR_NAMES={
  vi:["Vàng","Cam","Xanh lá","Xanh dương","Hồng","Tím","Đỏ","Xanh ngọc"],
  en:["Yellow","Orange","Green","Blue","Pink","Purple","Red","Teal"],
  zh:["黄色","橙色","绿色","蓝色","粉色","紫色","红色","青色"]
};
export function createPaymentHighlightUI({headerMenu,filterBefore,language,canEdit,canView,scopeRows,getFilter,setFilter,save,formatMoney}){
  const copy=()=>COPY[language()]||COPY.vi;
  const colorName=value=>(COLOR_NAMES[language()]||COLOR_NAMES.vi)[PALETTE.indexOf(value)]||value;
  const make=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt)el.textContent=txt;if(cls)el.className=cls;return el;};
  const button=(txt,fn)=>{const b=make("button",txt);b.type="button";b.addEventListener("click",fn);return b;};
  const filterField=make("label","","ph-header-filter");
  const filterLabel=make("span"),filterSelect=make("select"),filterDot=make("span","","ph-dot");
  filterSelect.id="paymentHighlightFilter";
  filterField.append(filterLabel,filterDot,filterSelect);
  headerMenu.insertBefore(filterField,filterBefore);
  const popup=make("div","","ph-context-menu");popup.hidden=true;popup.setAttribute("role","group");
  const style=make("style");
  style.textContent=".ph-header-filter{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:5px 7px;margin:8px 0;font:inherit}.ph-header-filter>span:first-child{grid-column:1/-1;font-size:12px}.ph-header-filter select{min-width:0;width:100%;font:inherit;padding:5px;border:1px solid #c9c9c9;border-radius:5px;background:var(--surface,#fff);color:var(--text,#333)}.ph-header-filter[hidden],.ph-context-menu[hidden]{display:none!important}.ph-dot{display:inline-block;width:14px;height:14px;border:1px solid #b8a991;border-radius:4px}.ph-context-menu{position:fixed;z-index:2147483647;box-sizing:border-box;width:min(258px,calc(100vw - 16px));max-height:calc(100vh - 16px);overflow:auto;padding:11px;border:1px solid #d6d1c7;border-radius:9px;background:#fff;color:#352c24;box-shadow:0 8px 28px #0003;font:13px system-ui,sans-serif}.ph-context-menu p{margin:0 0 9px}.ph-context-menu button{cursor:pointer;font:inherit;color:inherit;background:#fff;border:1px solid #d6d1c7;border-radius:5px;padding:5px 8px;min-height:29px}.ph-context-menu button:disabled,.ph-context-menu input:disabled{opacity:.55;cursor:default}.ph-context-menu .ph-palette{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin:10px 0}.ph-context-menu .ph-swatch{width:100%;height:25px;min-height:25px;padding:0}.ph-context-menu .ph-swatch[aria-pressed=true]{outline:2px solid #855627;outline-offset:1px}.ph-context-menu .ph-custom,.ph-context-menu .ph-actions{display:flex;align-items:center;gap:7px;margin-top:8px}.ph-context-menu .ph-custom input{width:35px;height:27px;padding:1px}.ph-context-menu .ph-error{margin-top:8px;color:#a42620;white-space:pre-wrap;overflow-wrap:anywhere}.ph-context-menu .ph-muted{color:#706052;font-size:12px}";
  document.head.append(style);document.body.append(popup);
  let busy=false,markRows=[];
  function sync(){
    const c=copy();filterLabel.textContent=c.filter;filterSelect.setAttribute("aria-label",c.filter);
    filterField.hidden=!canView();filterDot.style.background=normalizeHighlight(getFilter())||"#fff";
    if(!canEdit())close();
  }
  function refreshFilter(){
    sync();if(!canView())return;
    const c=copy(),rows=scopeRows(),groups=summarizeHighlights(rows),active=getFilter(),total=rs=>rs.reduce((sum,r)=>sum+(Number(r.amount)||0),0);
    filterSelect.replaceChildren();
    const add=(value,label,count,sum)=>{
      const option=make("option",label+" ("+count+") · "+formatMoney(sum));
      option.value=value;
      const color=normalizeHighlight(value);if(color)option.style.background=color;
      filterSelect.append(option);
    };
    add("",c.all,rows.length,total(rows));
    const marked=filterHighlight(rows,"marked");add("marked",c.marked,marked.length,total(marked));
    const colored=groups.filter(g=>g.color!=="none");
    for(const group of colored)add(group.color,colorName(group.color),group.count,group.total);
    if(normalizeHighlight(active)&&!colored.some(g=>g.color===active))add(active,colorName(active),0,0);
    const none=groups.find(g=>g.color==="none");add("none",c.none,none?.count||0,none?.total||0);
    filterSelect.value=active;
  }
  filterSelect.addEventListener("change",()=>{if(canView()){setFilter(filterSelect.value);sync();}});
  function close(){if(!busy){popup.hidden=true;markRows=[];}}
  function openMark(event,rows){
    if(busy||!canEdit()||!rows.length)return;
    event.preventDefault();event.stopPropagation();
    const c=copy();markRows=rows.slice();popup.replaceChildren();
    popup.setAttribute("aria-label",c.mark);
    popup.append(make("p",c.mark),make("p",c.selected+": "+rows.length+" "+c.count,"ph-muted"));
    const palette=make("div","","ph-palette"),custom=make("input");custom.type="color";
    const chosen=normalizeHighlight(rows[0]?.[HIGHLIGHT_FIELD])||PALETTE[0];custom.value=chosen;
    const error=make("p","","ph-error");error.hidden=true;error.setAttribute("role","status");
    async function commit(value){
      if(busy||!canEdit())return;
      busy=true;error.hidden=false;error.textContent=c.saving;
      popup.querySelectorAll("button,input").forEach(x=>x.disabled=true);
      try{await save(markRows,value);popup.hidden=true;markRows=[];}
      catch(e){error.textContent=c.failed+" "+(e?.message||"");}
      finally{busy=false;popup.querySelectorAll("button,input").forEach(x=>x.disabled=false);sync();}
    }
    for(const color of PALETTE){
      const sw=button("",()=>commit(color));sw.className="ph-swatch";sw.style.background=color;sw.title=colorName(color);
      sw.setAttribute("aria-label",colorName(color));sw.setAttribute("aria-pressed",String(rows.every(r=>normalizeHighlight(r[HIGHLIGHT_FIELD])===color)));palette.append(sw);
    }
    const label=make("label",c.custom,"ph-custom");label.append(custom,button(c.apply,()=>commit(custom.value)));
    const actions=make("div","","ph-actions");actions.append(button(c.clear,()=>commit("")),button(c.close,close));
    popup.append(palette,label,actions,error);
    popup.hidden=false;
    const anchor=event.target?.getBoundingClientRect?.();
    const x=event.clientX||anchor?.left||8,y=event.clientY||anchor?.bottom||8;
    const rect=popup.getBoundingClientRect();
    popup.style.left=Math.max(8,Math.min(x,window.innerWidth-rect.width-8))+"px";
    popup.style.top=Math.max(8,Math.min(y,window.innerHeight-rect.height-8))+"px";
  }
  document.addEventListener("pointerdown",e=>{if(!popup.contains(e.target))close();});
  document.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  window.addEventListener("resize",close);
  document.addEventListener("scroll",e=>{if(!popup.contains(e.target))close();},true);
  sync();return {sync,refreshFilter,openMark,reset(){close();sync();}};
}
